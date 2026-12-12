/**
 * GitHub REST API の小さなクライアント（候補探索スクリプト用）。
 * 429・二次レート制限（403）・5xx・通信エラーは Retry-After / x-ratelimit-reset / 指数バックオフで再試行し、
 * それでも失敗した呼び出しは「失敗」として返す（呼び出し側で不完全な結果を検知できるように）。
 */

export type GhResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; notFound: boolean; error: string };

export type GitHubClientOptions = {
  token?: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** 再試行の最大回数（最初の 1 回を除く） */
  maxRetries?: number;
  /** 1 回の待ち時間の上限。これより長く待つ必要があるときは失敗にする */
  maxWaitMs?: number;
  log?: (message: string) => void;
};

/** 待ち時間（ミリ秒）を決める。Retry-After → x-ratelimit-reset → 指数バックオフの順 */
export function retryDelayMs(headers: Headers, attempt: number, nowMs: number): number {
  const retryAfter = headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) return Math.max(0, date - nowMs);
  }
  const reset = Number(headers.get("x-ratelimit-reset"));
  if (headers.get("x-ratelimit-remaining") === "0" && Number.isFinite(reset) && reset > 0) {
    return Math.max(0, reset * 1000 - nowMs) + 1000;
  }
  return Math.min(60_000, 2000 * 2 ** attempt);
}

async function isRateLimited(res: Response): Promise<boolean> {
  if (res.status === 429) return true;
  if (res.status !== 403) return false;
  if (res.headers.get("x-ratelimit-remaining") === "0" || res.headers.has("retry-after")) return true;
  const body = await res
    .clone()
    .text()
    .catch(() => "");
  return /rate limit/i.test(body);
}

export function createGitHubClient(options: GitHubClientOptions = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  const maxRetries = options.maxRetries ?? 4;
  const maxWaitMs = options.maxWaitMs ?? 120_000;
  const log = options.log ?? ((m: string) => console.warn(m));
  let calls = 0;

  async function get<T>(path: string): Promise<GhResult<T>> {
    for (let attempt = 0; ; attempt++) {
      calls++;
      let res: Response | undefined;
      let networkError = "";
      try {
        res = await fetchImpl(`https://api.github.com${path}`, {
          headers: {
            Accept: "application/vnd.github+json",
            "User-Agent": "build-guide-yokocho-candidate-finder",
            "X-GitHub-Api-Version": "2022-11-28",
            ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
          },
        });
      } catch (e) {
        networkError = (e as Error).message || String(e);
      }

      if (res?.ok) return { ok: true, data: (await res.json()) as T };
      // 404: 存在しない・非公開、409: 空のリポジトリ（どちらも再試行しても変わらない正常な結果）
      if (res && (res.status === 404 || res.status === 409)) {
        return { ok: false, status: res.status, notFound: true, error: `HTTP ${res.status}` };
      }

      const retryable = !res || res.status >= 500 || (await isRateLimited(res));
      const error = res ? `HTTP ${res.status}` : `通信エラー: ${networkError}`;
      if (!retryable || attempt >= maxRetries) {
        return { ok: false, status: res?.status ?? 0, notFound: false, error };
      }
      const wait = res ? retryDelayMs(res.headers, attempt, now()) : Math.min(60_000, 2000 * 2 ** attempt);
      if (wait > maxWaitMs) {
        return { ok: false, status: res?.status ?? 0, notFound: false, error: `${error}（制限の解除まで ${Math.ceil(wait / 1000)} 秒かかるため中止）` };
      }
      log(`  ${path}: ${error}。${Math.ceil(wait / 1000)} 秒待って再試行します（${attempt + 1}/${maxRetries}）`);
      await sleep(wait);
    }
  }

  return {
    get,
    get calls() {
      return calls;
    },
  };
}
