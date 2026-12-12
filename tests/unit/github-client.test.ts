import { describe, expect, it } from "vitest";
import { createGitHubClient, retryDelayMs } from "../../scripts/lib/github-client";

type Step = { status: number; headers?: Record<string, string>; body?: unknown } | Error;

function fakeFetch(steps: Step[]) {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const step = steps.shift();
    if (!step) throw new Error("no more responses");
    if (step instanceof Error) throw step;
    return new Response(JSON.stringify(step.body ?? {}), { status: step.status, headers: step.headers });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

function client(
  steps: Step[],
  opts: { maxRetries?: number; maxWaitMs?: number; now?: number; secondaryBaseMs?: number; advanceClock?: boolean } = {}
) {
  const { impl, calls } = fakeFetch(steps);
  const waits: number[] = [];
  // sleep した分だけ時計を進める（クールダウンは解除時刻を過ぎるまで待ち続けるため）
  let clock = opts.now ?? 1_700_000_000_000;
  const c = createGitHubClient({
    fetchImpl: impl,
    sleep: async (ms) => {
      waits.push(ms);
      if (opts.advanceClock !== false) clock += ms;
    },
    now: () => clock,
    maxRetries: opts.maxRetries,
    maxWaitMs: opts.maxWaitMs,
    secondaryBaseMs: opts.secondaryBaseMs,
    log: () => undefined,
  });
  return { c, calls, waits, tick: (ms: number) => (clock += ms) };
}

describe("GitHub クライアントの再試行", () => {
  it("429 は Retry-After 秒だけ待って再試行する", async () => {
    const { c, waits } = client([{ status: 429, headers: { "retry-after": "3" } }, { status: 200, body: { items: [1] } }]);
    const r = await c.get<{ items: number[] }>("/search/repositories?q=x");
    expect(r).toEqual({ ok: true, data: { items: [1] } });
    expect(waits).toEqual([3000]);
    expect(c.calls).toBe(2);
  });

  it("レート制限（remaining=0）の 403 は x-ratelimit-reset まで待つ", async () => {
    const now = 1_700_000_000_000;
    const reset = String(now / 1000 + 10);
    const { c, waits } = client(
      [{ status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": reset } }, { status: 200, body: [] }],
      { now }
    );
    expect((await c.get("/users/a/repos")).ok).toBe(true);
    expect(waits).toEqual([11_000]);
  });

  it("待ち時間の指定がない二次レート制限（403）は 60 秒以上待ってから再試行する", async () => {
    const { c, waits } = client([
      { status: 403, body: { message: "You have exceeded a secondary rate limit" } },
      { status: 200, body: [] },
    ]);
    expect((await c.get("/x")).ok).toBe(true);
    expect(waits).toEqual([60_000]);
  });

  it("ヘッダーなしの二次レート制限が続くと、60 秒 → 120 秒 → 240 秒と延ばす", async () => {
    const secondary = { status: 429, body: { message: "secondary rate limit" } };
    const { c, waits } = client([secondary, secondary, secondary, { status: 200, body: [] }], { advanceClock: true });
    expect((await c.get("/x")).ok).toBe(true);
    expect(waits).toEqual([60_000, 120_000, 240_000]);
  });

  it("基準の待ち時間は差し替えられる（テストや運用での調整用）", async () => {
    const { c, waits } = client([{ status: 429 }, { status: 200, body: [] }], { secondaryBaseMs: 90_000 });
    expect((await c.get("/x")).ok).toBe(true);
    expect(waits).toEqual([90_000]);
  });

  it("レート制限を受けたら、後続の別リクエストもクールダウン解除まで待つ", async () => {
    const { c, waits, calls } = client(
      [{ status: 429, body: { message: "secondary rate limit" } }, { status: 200, body: [] }],
      { maxRetries: 0, advanceClock: true }
    );
    // 1 本目: 再試行なしで失敗するが、クライアント全体に 60 秒のクールダウンが残る
    expect(await c.get("/search/a")).toMatchObject({ ok: false, status: 429 });
    expect(waits).toEqual([]);
    // 2 本目: 送る前に解除時刻まで待つ
    expect((await c.get("/search/b")).ok).toBe(true);
    expect(waits).toEqual([60_000]);
    expect(calls).toHaveLength(2);
  });

  it("クールダウンの残りが待ち時間の上限を超えるときは、送らずに失敗する", async () => {
    const { c, calls } = client([{ status: 429, headers: { "retry-after": "3600" } }], { maxWaitMs: 60_000 });
    expect(await c.get("/a")).toMatchObject({ ok: false });
    expect(await c.get("/b")).toMatchObject({ ok: false, status: 0 });
    expect(calls).toHaveLength(1);
  });

  it("5xx と通信エラーは指数バックオフで再試行する", async () => {
    const { c, waits } = client([{ status: 502 }, new Error("ECONNRESET"), { status: 200, body: {} }]);
    expect((await c.get("/x")).ok).toBe(true);
    expect(waits).toEqual([2000, 4000]);
  });

  it("再試行しても失敗したら ok: false（notFound ではない）を返す", async () => {
    const { c } = client(Array.from({ length: 5 }, () => ({ status: 429, headers: { "retry-after": "1" } })), { maxRetries: 4 });
    const r = await c.get("/x");
    expect(r).toMatchObject({ ok: false, status: 429, notFound: false });
    expect(c.calls).toBe(5);
  });

  it("待ち時間が上限を超えるときは待たずに失敗する", async () => {
    const { c, waits } = client([{ status: 429, headers: { "retry-after": "3600" } }], { maxWaitMs: 60_000 });
    const r = await c.get("/x");
    expect(r).toMatchObject({ ok: false, notFound: false });
    expect(waits).toEqual([]);
  });

  it("404・409（空のリポジトリ）は再試行せず notFound として返す", async () => {
    const { c } = client([{ status: 404 }]);
    expect(await c.get("/repos/a/b")).toMatchObject({ ok: false, notFound: true });
    const { c: c2 } = client([{ status: 409 }]);
    expect(await c2.get("/repos/a/b/git/trees/main")).toMatchObject({ ok: false, notFound: true });
  });

  it("レート制限ではない 403・422 は再試行しない", async () => {
    const { c, waits } = client([{ status: 422, body: { message: "Validation Failed" } }]);
    expect(await c.get("/x")).toMatchObject({ ok: false, status: 422, notFound: false });
    expect(waits).toEqual([]);
  });
});

describe("retryDelayMs", () => {
  it("Retry-After の日付形式にも対応する", () => {
    const now = Date.parse("2026-12-12T00:00:00Z");
    expect(retryDelayMs(new Headers({ "retry-after": "Sat, 12 Dec 2026 00:00:05 GMT" }), 0, now)).toBe(5000);
  });

  it("エラー（5xx・通信）は 2 秒から倍々で、60 秒が上限", () => {
    expect([0, 1, 2, 5, 10].map((a) => retryDelayMs(new Headers(), a, 0))).toEqual([2000, 4000, 8000, 60_000, 60_000]);
  });

  it("ヘッダーなしのレート制限は 60 秒から倍々", () => {
    expect([0, 1, 2].map((a) => retryDelayMs(new Headers(), a, 0, "rate-limit"))).toEqual([60_000, 120_000, 240_000]);
    // ヘッダーがあればそちらを優先
    expect(retryDelayMs(new Headers({ "retry-after": "5" }), 3, 0, "rate-limit")).toBe(5000);
  });
});

describe("クールダウン待ちの再判定", () => {
  it("待っている間に別のリクエストが期限を延ばしたら、起きた後も延長分を待ってから送る", async () => {
    const T = 1_700_000_000_000;
    let clock = T;
    const sleeps: { ms: number; at: number; wake: () => void }[] = [];
    const steps: Step[] = [
      { status: 429, headers: { "retry-after": "10" } }, // A の 1 回目 → 10 秒のクールダウン
      { status: 429, headers: { "retry-after": "30" } }, // B の 1 回目 → 30 秒に延長
      { status: 200, body: { who: "first-retry" } },
      { status: 200, body: { who: "second-retry" } },
    ];
    const { impl, calls } = fakeFetch(steps);
    const c = createGitHubClient({
      fetchImpl: impl,
      now: () => clock,
      log: () => undefined,
      sleep: (ms) =>
        new Promise<void>((resolve) => {
          const at = clock + ms;
          sleeps.push({ ms, at, wake: () => ((clock = Math.max(clock, at)), resolve()) });
        }),
    });
    const flush = async () => {
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
    };

    const a = c.get("/a");
    const b = c.get("/b");
    await flush();
    expect(calls).toHaveLength(2);
    expect(sleeps.map((s) => s.ms)).toEqual([10_000, 30_000]);

    // A が 10 秒後に起きても、期限は B によって 30 秒後まで延びているので送らずに待ち直す
    sleeps[0].wake();
    await flush();
    expect(calls).toHaveLength(2);
    expect(sleeps[2]).toMatchObject({ ms: 20_000, at: T + 30_000 });

    // 30 秒が過ぎたら両方とも送る
    sleeps[1].wake();
    sleeps[2].wake();
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra.ok && rb.ok).toBe(true);
    expect(calls).toHaveLength(4);
    expect(clock).toBe(T + 30_000);
  });
});
