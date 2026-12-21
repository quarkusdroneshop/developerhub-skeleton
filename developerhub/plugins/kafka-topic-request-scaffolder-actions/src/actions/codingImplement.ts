import { createTemplateAction } from '@backstage/plugin-scaffolder-node';
import type { Config } from '@backstage/config';
import {
  approveTask,
  buildCodingMessage,
  createServiceAuth,
  requirePullRequestUrl,
  extractPullRequestUrl,
  StreamInterruptedError,
  countRepeat,
  MAX_SAME_REPLY,
  sendChatMessage,
} from '../kafkaChatClient';
import { waitForCodingLlm } from '../codingLlm';

// 1 回の実装で承認が必要な操作は、clone / 変更 (複数) / コミット / push / PR / マージ。
// 暴走 (承認を無限に繰り返す) を防ぐため、上限を置く。
const MAX_APPROVAL_ROUNDS = 40;
// PR が無いまま応答が終わったときに、続きの実施を促す回数
const MAX_NUDGES = 3;
// 「続き」の依頼。Orchestrator の Pod が入れ替わると、スレッドの記憶が消え、短い文では、何を実装するか分からなくなる
// (リポジトリと仕様が無いと、Agent は「教えてください」と返して止まる)。毎回、リポジトリと仕様の名前を入れる。
function buildNudgeMessage(
  specName: string,
  repoSlug: string,
  instruction: string,
  initialCreation: boolean,
): string {
  return (
    // 先頭の一文は、Orchestrator のルーターが「コーディング」と判定する目印 (これが無いと、別のエージェントに回る)。
    'Developer Hub のウィザードからの実装依頼です。(続き) 承認します。説明やコードの提示は不要です。\n' +
    `対象リポジトリ: ${repoSlug} (/workspace/${repoSlug.split('/').pop()} に無ければ git_clone_repo)\n` +
    `仕様: specs/${specName}.yaml\n` +
    `追加の指示: ${instruction.trim() || '(なし)'}\n` +
    'ツール (git_clone_repo / git_create_branch / write_file / run_maven / git_commit / git_push_branch / github_create_pull_request) を呼んで、' +
    '実際にファイルを書き、テストを通し、PR の作成まで進めてください。調べ直しは、最小限にしてください。' +
    (initialCreation
      ? '\nこれは初期段階 (リポジトリ作成直後の最初の実装) です。PR を作成したら、github_merge_initial_pull_request でマージしてください。'
      : '')
  );
}

export function createCodingImplementAction(config: Config) {
  const tokenUrl = config.getOptionalString('aiAgent.oidc.tokenUrl');
  const clientId = config.getOptionalString('aiAgent.oidc.clientId');
  const clientSecret = config.getOptionalString('aiAgent.oidc.clientSecret');
  const authHeaders =
    tokenUrl && clientId && clientSecret
      ? createServiceAuth({ tokenUrl, clientId, clientSecret })
      : undefined;
  return createTemplateAction({
    id: 'ai:coding:implement',
    description:
      'AI Agent (Coding Agent) に、仕様の実装と PR の作成を依頼する。ウィザードの送信を承認とみなし、承認が必要な操作を自動で承認する',
    schema: {
      input: {
        specName: z =>
          z.string().describe('実装する仕様の名前 (specs/<名前>.yaml)'),
        repoSlug: z =>
          z.string().describe('対象リポジトリ (owner/repo。作成済みのもの)'),
        instruction: z => z.string().optional().describe('追加の指示'),
        initialCreation: z =>
          z
            .boolean()
            .optional()
            .describe(
              '初期段階 (リポジトリ作成直後の最初の実装) か。true なら PR のマージまで行う。既定は false',
            ),
        confirm: z =>
          z
            .boolean()
            .describe(
              'コードの書き込み・push・PR の作成 (初期段階ではマージ) を許可する確認。true でないと実行しない',
            ),
      },
      output: {
        reply: z => z.string().describe('AI Agent からの最終応答'),
        pullRequestUrl: z =>
          z.string().optional().describe('作成された PR の URL'),
      },
    },
    async handler(ctx) {
      const baseUrl =
        config.getOptionalString('aiAgent.baseUrl') ??
        config.getOptionalString('kafkaTopicRequest.apiBaseUrl');
      if (!baseUrl) {
        throw new Error(
          'AI Agent の接続先 (app-config.yaml の aiAgent.baseUrl) が設定されていません。',
        );
      }
      const { specName, repoSlug, instruction, initialCreation, confirm } =
        ctx.input;
      // ウィザードの送信がそのまま承認になるため、明示の確認が無ければ何もしない
      if (confirm !== true) {
        throw new Error(
          'コードの書き込みと PR の作成の確認がありません。確認のチェックを入れてください。',
        );
      }
      if (!authHeaders) {
        throw new Error(
          'aiAgent.oidc が未設定です。Coding Agent は認証なしでは呼び出せません。',
        );
      }

      // このウィザードは、クラスタ内の Qwen4 が動いていることを前提にする。止まっていれば、起動して、使えるまで待つ
      // (起動に 10〜40 分かかる。進捗はタスクのログに出る)。確保できなければ、実装せずに失敗させる。
      await waitForCodingLlm(baseUrl, authHeaders, {
        log: message => ctx.logger.info(message),
      });

      const threadId = crypto.randomUUID();
      const message = buildCodingMessage(
        specName,
        repoSlug,
        instruction ?? '',
        initialCreation === true,
      );
      ctx.logger.info(
        `Coding Agent へ実装を依頼しています: ${specName} → ${repoSlug}`,
      );
      let res: { reply: string; requires_approval: boolean };
      try {
        res = await sendChatMessage(
          baseUrl,
          message,
          threadId,
          status => ctx.logger.info(status),
          authHeaders,
        );
      } catch (err) {
        if (!(err instanceof StreamInterruptedError)) throw err;
        // 応答の受信だけが途切れた。処理は Orchestrator 側で、承認待ちまで進んでいることが多い。
        // 依頼をやり直す (二重に実行する) のではなく、同じスレッドの承認を送って、状態を取り戻す。
        ctx.logger.warn(
          `${err.message}。同じスレッドの承認を送って、状態を取り戻します。thread_id=${threadId}`,
        );
        res = { reply: '', requires_approval: true };
      }

      let reply = res.reply;
      let pending = res.requires_approval;
      // PR の URL は、途中の応答に出ることがある (最後の応答は、マージに失敗した旨で終わる等)。最初に見えたものを覚える。
      let foundPrUrl = extractPullRequestUrl(reply);
      let rounds = 0;
      let same: { text: string; count: number } | undefined;
      // 承認待ちの間、承認を送り続ける
      const drain = async () => {
        while (pending) {
          if (++rounds > MAX_APPROVAL_ROUNDS) {
            throw new Error(
              `承認の回数が上限 (${MAX_APPROVAL_ROUNDS}) を超えたため中断しました。thread_id=${threadId}`,
            );
          }
          ctx.logger.info(`承認します (${rounds} 回目)...`);
          const approved = await approveTask(baseUrl, threadId, authHeaders);
          reply = approved.reply ?? approved.status;
          foundPrUrl = foundPrUrl ?? extractPullRequestUrl(reply);
          pending = approved.requires_approval === true;
          if (pending) {
            same = countRepeat(same, reply);
            if (same.count >= MAX_SAME_REPLY) {
              throw new Error(
                `同じ応答が ${same.count} 回続いたため中断しました (先へ進めません)。応答: ${same.text.slice(0, 300)}。thread_id=${threadId}`,
              );
            }
          }
        }
      };
      await drain();

      // 承認待ちにならず、PR も無いまま応答が終わることがある (コードの案を文章で出して終わる等)。
      // この画面の「作成」が承認なので、続きの実施を促す。ツールを呼ばせて、実装から PR まで進める。
      let nudges = 0;
      while (!foundPrUrl && nudges < MAX_NUDGES) {
        nudges++;
        ctx.logger.warn(
          `応答に PR がありません。実施を促します (${nudges}/${MAX_NUDGES})。応答: ${reply.slice(0, 120)}`,
        );
        try {
          res = await sendChatMessage(
            baseUrl,
            buildNudgeMessage(specName, repoSlug, instruction ?? '', initialCreation === true),
            threadId,
            status => ctx.logger.info(status),
            authHeaders,
          );
        } catch (err) {
          if (!(err instanceof StreamInterruptedError)) throw err;
          res = { reply: '', requires_approval: true };
        }
        reply = res.reply || reply;
        foundPrUrl = foundPrUrl ?? extractPullRequestUrl(reply);
        pending = res.requires_approval;
        await drain();
      }

      ctx.logger.info(reply);
      ctx.output('reply', reply);
      ctx.output('pullRequestUrl', foundPrUrl ?? requirePullRequestUrl(reply));
    },
  });
}
