import { waitForCodingLlm } from './codingLlm';
import {
  countRepeat,
  readWithIdleTimeout,
  requirePullRequestUrl,
  StreamInterruptedError,
} from './kafkaChatClient';

const resp = (body: object, ok = true, status = 200) =>
  ({ ok, status, json: async () => body }) as unknown as Response;

// 応答を順に返す fetch の代役。呼び出しを記録する
const seq = (answers: Response[]) => {
  const calls: string[] = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method} ${url}`);
    return answers[Math.min(calls.length - 1, answers.length - 1)];
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
};
const noSleep = async () => {};

describe('waitForCodingLlm', () => {
  it('returns at once when Qwen4 is ready, without asking to start it', async () => {
    const { calls, fetchFn } = seq([resp({ state: 'ready', deployment: 'd' })]);
    const st = await waitForCodingLlm('http://o/', undefined, { fetchFn, sleepFn: noSleep });
    expect(st.state).toBe('ready');
    expect(calls).toEqual(['GET http://o/api/v1/llm/coding/status']);
  });

  it('asks to start when stopped, then waits until ready', async () => {
    const { calls, fetchFn } = seq([
      resp({ state: 'stopped' }),
      resp({ state: 'starting' }),
      resp({ state: 'starting' }),
      resp({ state: 'ready', deployment: 'd' }),
    ]);
    const logs: string[] = [];
    const st = await waitForCodingLlm('http://o', undefined, {
      fetchFn,
      sleepFn: noSleep,
      log: m => logs.push(m),
    });
    expect(st.state).toBe('ready');
    expect(calls[1]).toBe('POST http://o/api/v1/llm/coding/up');
    expect(calls.filter(c => c.startsWith('POST'))).toHaveLength(1);
    expect(logs.some(m => m.includes('起動を要求'))).toBe(true);
  });

  it('does not ask again while it is already starting', async () => {
    const { calls, fetchFn } = seq([resp({ state: 'starting' }), resp({ state: 'ready' })]);
    await waitForCodingLlm('http://o', undefined, { fetchFn, sleepFn: noSleep });
    expect(calls.some(c => c.startsWith('POST'))).toBe(false);
  });

  it('fails with the reason when the GPU could not be secured', async () => {
    const { fetchFn } = seq([
      resp({ state: 'stopped' }),
      resp({ state: 'starting' }),
      resp({ state: 'failed', message: '容量不足' }),
    ]);
    await expect(
      waitForCodingLlm('http://o', undefined, { fetchFn, sleepFn: noSleep }),
    ).rejects.toThrow('容量不足');
  });

  it('fails when it takes longer than the limit', async () => {
    const { fetchFn } = seq([resp({ state: 'starting' })]);
    await expect(
      waitForCodingLlm('http://o', undefined, {
        fetchFn,
        sleepFn: noSleep,
        timeoutMs: 90_000,
        intervalMs: 30_000,
      }),
    ).rejects.toThrow('以内に使えるように');
  });

  it('fails on an HTTP error instead of waiting forever', async () => {
    const { fetchFn } = seq([resp({}, false, 503)]);
    await expect(
      waitForCodingLlm('http://o', undefined, { fetchFn, sleepFn: noSleep }),
    ).rejects.toThrow('HTTP 503');
  });

  it('sends the service credentials with every call', async () => {
    const seen: Array<Record<string, string>> = [];
    const fetchFn = (async (_u: string, init?: RequestInit) => {
      seen.push(init?.headers as Record<string, string>);
      return resp({ state: 'ready' });
    }) as unknown as typeof fetch;
    await waitForCodingLlm('http://o', async () => ({ Authorization: 'Bearer x' }), {
      fetchFn,
      sleepFn: noSleep,
    });
    expect(seen[0].Authorization).toBe('Bearer x');
  });

  it('puts the URL and the network cause into the error when fetch fails', async () => {
    const fetchFn = jest.fn(async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET', message: 'socket hang up' } });
    });
    await expect(
      waitForCodingLlm('https://orch.example/', undefined, { fetchFn: fetchFn as any, sleepFn: async () => {} }),
    ).rejects.toThrow(/https:\/\/orch\.example\/api\/v1\/llm\/coding\/status.*ECONNRESET socket hang up/);
  });

  it('logs the first status it reads', async () => {
    const logs: string[] = [];
    const fetchFn = jest.fn(async () => ({ ok: true, json: async () => ({ state: 'ready', message: 'ok' }) }));
    await waitForCodingLlm('https://orch.example', undefined, { fetchFn: fetchFn as any, log: m => logs.push(m) });
    expect(logs.join('\n')).toContain('Qwen4 の状態: ready');
  });
});

describe('requirePullRequestUrl', () => {
  it('PR の URL を返す', () => {
    expect(
      requirePullRequestUrl('PR を作成しました: https://github.com/o/r/pull/3'),
    ).toBe('https://github.com/o/r/pull/3');
  });

  it('PR が無ければ、応答の先頭を添えて失敗にする', () => {
    expect(() =>
      requirePullRequestUrl('指定されたファイルが見つからないようです。'),
    ).toThrow(/PR を作成しませんでした.*見つからない/);
  });
});

describe('countRepeat', () => {
  it('同じ内容が続くと数え、違う内容なら 1 に戻る', () => {
    let r = countRepeat(undefined, 'エラー  A');
    expect(r.count).toBe(1);
    r = countRepeat(r, 'エラー A');
    expect(r.count).toBe(2);
    r = countRepeat(r, 'エラー B');
    expect(r.count).toBe(1);
  });
});

describe('readWithIdleTimeout', () => {
  it('無通信が続くと、StreamInterruptedError になり、reader を閉じる', async () => {
    const cancel = jest.fn().mockResolvedValue(undefined);
    const reader = { read: () => new Promise<never>(() => undefined), cancel };
    await expect(readWithIdleTimeout(reader, 20)).rejects.toBeInstanceOf(
      StreamInterruptedError,
    );
    expect(cancel).toHaveBeenCalled();
  });

  it('時間内に届けば、そのまま返す', async () => {
    const reader = {
      read: () => Promise.resolve({ done: false, value: 1 }),
      cancel: jest.fn(),
    };
    await expect(readWithIdleTimeout(reader, 1000)).resolves.toEqual({
      done: false,
      value: 1,
    });
  });
});
