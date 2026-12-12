/**
 * GitHub REST API の小さなクライアント（候補探索スクリプト用）。
 *
 * 再試行の方針（GitHub の REST API ガイドラインに従う）:
 * - Retry-After があればその秒数、x-ratelimit-remaining が 0 なら x-ratelimit-reset の時刻まで待つ
 * - 待ち時間の指定がない二次レート制限（429 / レート制限の 403）は 60 秒から始めて 2 倍ずつ延ばす
 * - 5xx・通信エラーは 2 秒から始める指数バックオフ
 * - レート制限を受けたら「クールダウン解除時刻」を記録し、このクライアントの後続リクエストもそれまで待たせる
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
  /** 待ち時間の指定がない二次レート制限で最初に待つ時間（GitHub の推奨は 1 分以上） */
  secondaryBaseMs?: number;
  log?: (message: string) => void;
};

export type RetryKind = "rate-limit" | "error";

/**
 * 待ち時間（ミリ秒）を決める。
 * Retry-After → x-ratelimit-reset → （レート制限なら）60 秒からの倍増 → （それ以外）2 秒からの倍増（上限 60 秒）
 * attempt はその種類の再試行が何回目か（0 始まり）。
 */
export function retryDelayMs(
  headers: Headers,
  attempt: number,
  nowMs: number,
  kind: RetryKind = "error",
  secondaryBaseMs = 60_000
): number {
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
  if (kind === "rate-limit") return secondaryBaseMs * 2 ** attempt;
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
  const maxWaitMs = options.maxWaitMs ?? 300_000;
  const secondaryBaseMs = options.secondaryBaseMs ?? 60_000;
  const log = options.log ?? ((m: string) => console.warn(m));
  let calls = 0;
  /** この時刻（ms）まではリクエストを送らない（レート制限を受けたクライアント全体のクールダウン） */
  let cooldownUntil = 0;

  function extendCooldown(waitMs: number) {
    cooldownUntil = Math.max(cooldownUntil, now() + waitMs);
  }

  /**
   * クールダウン中なら解除まで待つ。上限を超える待ちが必要なら false。
   * 待っている間に別のリクエストが期限を延ばすことがあるので、起きるたびに残り時間を確かめ直す。
   */
  async function waitForCooldown(): Promise<boolean> {
    for (;;) {
      const wait = cooldownUntil - now();
      if (wait <= 0) return true;
      if (wait > maxWaitMs) return false;
      await sleep(wait);
    }
  }

  async function get<T>(path: string): Promise<GhResult<T>> {
    let rateLimitRetries = 0;
    let errorRetries = 0;
    for (let attempt = 0; ; attempt++) {
      if (!(await waitForCooldown())) {
        const seconds = Math.ceil((cooldownUntil - now()) / 1000);
        return { ok: false, status: 0, notFound: false, error: `レート制限の解除まで ${seconds} 秒かかるため中止` };
      }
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

      const rateLimited = res ? await isRateLimited(res) : false;
      const retryable = !res || res.status >= 500 || rateLimited;
      const error = res ? `HTTP ${res.status}` : `通信エラー: ${networkError}`;

      let wait = 0;
      if (rateLimited && res) {
        wait = retryDelayMs(res.headers, rateLimitRetries++, now(), "rate-limit", secondaryBaseMs);
        // 後続のリクエスト（別の呼び出しを含む）も解除まで待たせる
        extendCooldown(wait);
      } else if (retryable) {
        wait = res ? retryDelayMs(res.headers, errorRetries, now(), "error") : Math.min(60_000, 2000 * 2 ** errorRetries);
        errorRetries++;
      }

      if (!retryable || attempt >= maxRetries) {
        return { ok: false, status: res?.status ?? 0, notFound: false, error };
      }
      if (wait > maxWaitMs) {
        return { ok: false, status: res?.status ?? 0, notFound: false, error: `${error}（制限の解除まで ${Math.ceil(wait / 1000)} 秒かかるため中止）` };
      }
      log(`  ${path}: ${error}。${Math.ceil(wait / 1000)} 秒待って再試行します（${attempt + 1}/${maxRetries}）`);
      // レート制限はクールダウンとして次のリクエストの前に待つ。それ以外はここで待つ
      if (!rateLimited) await sleep(wait);
    }
  }

  return {
    get,
    /** 待ち時間付きで再試行するための sleep（呼び出し側の再試行でも同じものを使う） */
    sleep,
    get calls() {
      return calls;
    },
    get cooldownUntil() {
      return cooldownUntil;
    },
  };
}

export type GitHubClient = ReturnType<typeof createGitHubClient>;
