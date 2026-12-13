import { describeFetchError } from './kafkaChatClient';
import type { AuthHeaders } from './kafkaChatClient';

// Coding Agent の LLM (クラスタ内の Qwen4) が使える状態になるまで待つ。
// 止まっていれば、起動を要求する (Orchestrator が、AZ を順に試して確保する。10〜40 分かかる)。
export type CodingLlmState = 'ready' | 'starting' | 'failed' | 'stopped';

export interface CodingLlmStatus {
  state: CodingLlmState;
  message?: string;
  deployment?: string;
  elapsedSeconds?: number;
}

export interface WaitOptions {
  /** 待つ上限 (ミリ秒)。既定 50 分 */
  timeoutMs?: number;
  /** 状態を確認する間隔 (ミリ秒)。既定 30 秒 */
  intervalMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

async function call(
  fetchFn: typeof fetch,
  method: 'GET' | 'POST',
  url: string,
  authHeaders?: AuthHeaders,
): Promise<CodingLlmStatus> {
  const headers = {
    'Content-Type': 'application/json',
    ...(authHeaders ? await authHeaders() : {}),
  };
  const res = await fetchFn(url, {
    method,
    headers,
    ...(method === 'POST' ? { body: '{}' } : {}),
  }).catch(e => {
    throw describeFetchError(`Qwen4 の状態の確認 (${method})`, url, e);
  });
  if (!res.ok) {
    throw new Error(`Qwen4 の状態を取得できません: HTTP ${res.status} (${url})`);
  }
  return (await res.json()) as CodingLlmStatus;
}

/**
 * Qwen4 が使えるようになるまで待つ。使えれば、何もせず戻る。
 * 確保できなかった (failed) 場合は、待たずに、理由つきで失敗させる。上限を超えても失敗させる。
 */
export async function waitForCodingLlm(
  baseUrl: string,
  authHeaders?: AuthHeaders,
  opts: WaitOptions = {},
): Promise<CodingLlmStatus> {
  const {
    timeoutMs = 50 * 60 * 1000,
    intervalMs = 30 * 1000,
    fetchFn = fetch,
    sleepFn = sleep,
    log = () => {},
  } = opts;
  const base = baseUrl.replace(/\/$/, '');
  log('Qwen4 の状態を確認しています。');
  let st = await call(fetchFn, 'GET', `${base}/api/v1/llm/coding/status`, authHeaders);
  log(`Qwen4 の状態: ${st.state}${st.message ? ` (${st.message})` : ''}`);
  if (st.state === 'ready') {
    return st;
  }
  if (st.state === 'stopped' || st.state === 'failed') {
    log('Qwen4 が起動していません。起動を要求します (10〜40 分かかります)。');
    st = await call(fetchFn, 'POST', `${base}/api/v1/llm/coding/up`, authHeaders);
  }
  let waited = 0;
  while (st.state !== 'ready') {
    if (st.state === 'failed' || st.state === 'stopped') {
      throw new Error(
        `Qwen4 を起動できませんでした: ${st.message ?? st.state}。しばらくしてから、もう一度実行してください。`,
      );
    }
    if (waited >= timeoutMs) {
      throw new Error(
        `Qwen4 が ${Math.round(timeoutMs / 60000)} 分以内に使えるようになりませんでした。しばらくしてから、もう一度実行してください。`,
      );
    }
    log(`Qwen4 の起動を待っています (経過 ${Math.round(waited / 60000)} 分)...`);
    await sleepFn(intervalMs);
    waited += intervalMs;
    st = await call(fetchFn, 'GET', `${base}/api/v1/llm/coding/status`, authHeaders);
  }
  log(`Qwen4 が使えます (${st.deployment ?? ''})。`);
  return st;
}
