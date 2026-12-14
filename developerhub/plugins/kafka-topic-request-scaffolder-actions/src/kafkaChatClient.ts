export interface ChatResponse {
  thread_id: string;
  reply: string;
  intent: string;
  active_agent: string;
  requires_approval: boolean;
  approval_action: string;
  token_usage: number;
}

// クラスター側のネットワーク瞬断 (fetch自体が "TypeError: network error" /
// "TypeError: fetch failed" で失敗する) を吸収するためのリトライ回数・間隔。
// これらはHTTPレスポンス自体を受け取れていない、接続確立前後の失敗であり、
// サーバー側の処理はまだ開始していない(何らかの結果を返したエラーではない)
// ため、安全に再試行できる。SSEストリームを一部でも読めた後の失敗
// (途中経過イベントは受信済みだが最終結果の前に切断、等)は、既にサーバー側で
// 処理が進行・完了している可能性があるため、二重実行を避けるためリトライしない。
const CHAT_REQUEST_MAX_RETRIES = 3;
const CHAT_REQUEST_RETRY_DELAY_MS = 3000;

/** Authorization などの追加ヘッダーを返す関数。認証が不要な環境では省略する。 */
export type AuthHeaders = () => Promise<Record<string, string>>;

export interface OidcClientConfig {
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
}

/**
 * Keycloak の client credentials (サービスアカウント) でアクセストークンを取り、期限の少し前まで使い回す。
 * Orchestrator は AUTH_ENFORCE=true のため、署名付きのトークンが無いと 401 になる。
 * シークレットはログにも例外にも出さない。
 */
export function createServiceAuth(cfg: OidcClientConfig): AuthHeaders {
  let cached: { token: string; expiresAt: number } | undefined;
  return async () => {
    const now = Date.now();
    if (!cached || cached.expiresAt - 30_000 < now) {
      const res = await fetch(cfg.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
        }),
      }).catch(e => {
        throw describeFetchError('Keycloak からのトークンの取得', cfg.tokenUrl, e);
      });
      if (!res.ok) {
        throw new Error(`token request failed: ${res.status}`);
      }
      const j = (await res.json()) as { access_token?: string; expires_in?: number };
      if (!j.access_token) {
        throw new Error('token request failed: no access_token');
      }
      cached = {
        token: j.access_token,
        expiresAt: now + (j.expires_in ?? 60) * 1000,
      };
    }
    return { Authorization: `Bearer ${cached.token}` };
  };
}

/** fetch の失敗 (TypeError: fetch failed) は、原因が cause に入っている。通信先と原因を、メッセージに出す (認証情報は含めない)。 */
export function describeFetchError(what: string, url: string, error: unknown): Error {
  const cause = (error as { cause?: { code?: string; message?: string } } | undefined)?.cause;
  const detail = [cause?.code, cause?.message].filter(Boolean).join(' ') || String((error as Error)?.message ?? error);
  let where = url;
  try {
    const u = new URL(url);
    where = `${u.origin}${u.pathname}`;
  } catch {
    /* そのまま */
  }
  return new Error(`${what}に失敗しました: ${where} (${detail})`);
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * /api/v1/chat は SSE (text/event-stream) で応答する。3秒以上かかる場合は
 * 途中経過として {"status": "..."} だけを含むイベントが挟まることがあり、
 * 最終結果には "reply" が含まれる。
 */
export async function sendChatMessage(
  baseUrl: string,
  message: string,
  threadId: string,
  onStatus?: (status: string) => void,
  authHeaders?: AuthHeaders,
): Promise<ChatResponse> {
  for (let attempt = 0; ; attempt++) {
    let streamStarted = false;
    try {
      const res = await fetch(`${baseUrl}/api/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authHeaders ? await authHeaders() : {}),
        },
        body: JSON.stringify({
          message,
          thread_id: threadId,
          enable_thinking: false,
          max_tokens_level: 'low',
        }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`chat request failed: ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await readWithIdleTimeout(reader);
        if (done) break;
        streamStarted = true;
        buffer += decoder.decode(value, { stream: true });
        let sepIndex: number;
        while ((sepIndex = buffer.indexOf('\n\n')) !== -1) {
          const rawEvent = buffer.slice(0, sepIndex);
          buffer = buffer.slice(sepIndex + 2);
          const dataLine = rawEvent
            .split('\n')
            .find(line => line.startsWith('data:'));
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine.slice(5).trim());
          if (payload.error) {
            throw new Error(payload.error);
          }
          if (payload.status && !payload.reply) {
            onStatus?.(payload.status);
            continue;
          }
          return payload as ChatResponse;
        }
      }
      throw new Error('chat request failed: empty stream');
    } catch (err) {
      if (err instanceof StreamInterruptedError) throw err;
      if (streamStarted && isNetworkError(err)) {
        throw new StreamInterruptedError(
          `Orchestrator からの応答が途中で切れました: ${(err as Error).message}`,
        );
      }
      const canRetry =
        !streamStarted &&
        isNetworkError(err) &&
        attempt < CHAT_REQUEST_MAX_RETRIES;
      if (!canRetry) {
        throw isNetworkError(err)
          ? describeFetchError('Orchestrator へのチャット依頼', `${baseUrl}/api/v1/chat`, err)
          : err;
      }
      onStatus?.(
        `ネットワークエラーが発生したため再試行します... (${attempt + 1}/${CHAT_REQUEST_MAX_RETRIES})`,
      );
      await sleep(CHAT_REQUEST_RETRY_DELAY_MS);
    }
  }
}

export interface ApproveResponse {
  thread_id: string;
  status: string;
  reply?: string;
  /** 承認のあとに、さらに承認が必要な操作が続くか (clone → 変更 → push → PR → マージ など) */
  requires_approval?: boolean;
}

export async function approveTask(
  baseUrl: string,
  threadId: string,
  authHeaders?: AuthHeaders,
): Promise<ApproveResponse> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authHeaders ? await authHeaders() : {}),
        },
        body: JSON.stringify({ thread_id: threadId, approved: true }),
      });
      if (!res.ok) {
        throw new Error(`approve request failed: ${res.status}`);
      }
      return res.json();
    } catch (err) {
      const canRetry = isNetworkError(err) && attempt < CHAT_REQUEST_MAX_RETRIES;
      if (!canRetry) {
        throw isNetworkError(err)
          ? describeFetchError('Orchestrator への承認の送信', `${baseUrl}/api/v1/approve`, err)
          : err;
      }
      await sleep(CHAT_REQUEST_RETRY_DELAY_MS);
    }
  }
}

export function buildRequestMessage(
  topicName: string,
  site: string,
  repoSlug: string | undefined,
  comment: string,
): string {
  const lines = [
    'Developer Hub からのトピック作成依頼です。',
    `トピック名: ${topicName}`,
    `対象サイト: ${site}`,
  ];
  if (repoSlug) {
    lines.push(`対象リポジトリ: ${repoSlug}`);
  }
  lines.push(`追加コメント: ${comment.trim() || '(なし)'}`);
  lines.push(
    'このトピックが対象サイトの実ブローカーに既に存在する場合は何もせず、' +
      '存在しない場合のみ、追加コメントおよび対象リポジトリのソースコード/README' +
      'から説明文を組み立てた上で新規作成してください。',
  );
  return lines.join('\n');
}

const SPEC_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const REPO_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const MAX_INSTRUCTION_CHARS = 2000;

/**
 * Coding Agent への実装依頼の文章を組み立てる。
 * 入力は、プロンプトに流し込む前に形式を検査する (仕様名とリポジトリ名は、決まった形式だけ)。
 * 追加の指示は自由文なので、「追加の指示」として区切って渡し、長さを制限する。
 */
export function buildCodingMessage(
  specName: string,
  repoSlug: string,
  instruction: string,
  initialCreation: boolean,
): string {
  if (!SPEC_NAME_RE.test(specName)) {
    throw new Error(
      `仕様名の形式が不正です (小文字英数字とハイフンのみ、64文字以内): ${specName}`,
    );
  }
  if (!REPO_SLUG_RE.test(repoSlug)) {
    throw new Error(`リポジトリの形式が不正です (owner/repo): ${repoSlug}`);
  }
  if (instruction.length > MAX_INSTRUCTION_CHARS) {
    throw new Error(
      `追加の指示は ${MAX_INSTRUCTION_CHARS} 文字以内にしてください`,
    );
  }
  const [owner, repo] = repoSlug.split('/');
  const lines = [
    'Developer Hub のウィザードからの実装依頼です。',
    `対象リポジトリ: ${owner}/${repo} (ウィザードが作成済み。まず git_clone_repo で取得してください)`,
    `仕様: /workspace/${repo}/specs/${specName}.yaml を load_feature_spec で読み、その仕様を実装して`,
    `追加の指示: ${instruction.trim() || '(なし)'}`,
    '仕様を満たすよう実装し、テストを書き、ビルドとテストを通した上で、作業ブランチを push して PR を作成してください。',
  ];
  lines.push(
    initialCreation
      ? 'これは初期段階 (リポジトリ作成直後の最初の実装) です。PR を作成したら、github_merge_initial_pull_request でマージしてください。'
      : 'マージはしないでください。PR の URL を返してください。',
  );
  return lines.join('\n');
}

/** 応答の文章から、GitHub の PR の URL を取り出す (無ければ undefined)。 */
export function extractPullRequestUrl(text: string): string | undefined {
  const m = /https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/pull\/\d+/.exec(
    text,
  );
  return m?.[0];
}

/**
 * 応答の文章から PR の URL を取り出す。無ければ、実装は終わっていないので、応答の先頭を添えて失敗にする
 * (ファイルが見つからない等の文章で終わったときに、成功として扱わない)。
 */
export function requirePullRequestUrl(text: string): string {
  const url = extractPullRequestUrl(text);
  if (!url) {
    const head = text.replace(/\s+/g, ' ').trim().slice(0, 300);
    throw new Error(
      `Coding Agent は PR を作成しませんでした。応答: ${head || '(空)'}`,
    );
  }
  return url;
}

/** 承認の応答が、同じ内容のまま続いた回数の上限。これを超えたら、先へ進めないと見て止める。 */
export const MAX_SAME_REPLY = 3;

/**
 * 承認のあとの応答が、直前と同じ内容 (同じツールが同じエラーで失敗し続けている等) かを数える。
 * 戻り値は、同じ内容が連続した回数 (違う内容なら 1)。
 */
export function countRepeat(
  previous: { text: string; count: number } | undefined,
  text: string,
): { text: string; count: number } {
  const norm = text.replace(/\s+/g, ' ').trim();
  return previous && previous.text === norm
    ? { text: norm, count: previous.count + 1 }
    : { text: norm, count: 1 };
}

/** 応答の受信が途中で止まった/切れたとき。処理は Orchestrator 側で続いている (または終わっている) かもしれない。 */
export class StreamInterruptedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamInterruptedError';
  }
}

/** 応答の無通信 (キープアライブも来ない) をこの時間続けたら、切れたと見なす。Orchestrator は 15 秒ごとに送る。 */
export const STREAM_IDLE_MS = 90_000;

/**
 * reader.read() を、無通信の制限つきで行う。経路の途中で接続が切れても、エラーにならずに待ち続けることがあるため。
 */
export async function readWithIdleTimeout<T>(
  reader: { read(): Promise<T>; cancel(): Promise<void> },
  idleMs: number = STREAM_IDLE_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reader.cancel().catch(() => undefined);
      reject(
        new StreamInterruptedError(
          `Orchestrator からの応答が ${Math.round(idleMs / 1000)} 秒間ありません (接続が途中で切れた可能性があります)`,
        ),
      );
    }, idleMs);
  });
  try {
    return await Promise.race([reader.read(), idle]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
