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

function client(steps: Step[], opts: { maxRetries?: number; maxWaitMs?: number; now?: number } = {}) {
  const { impl, calls } = fakeFetch(steps);
  const waits: number[] = [];
  const c = createGitHubClient({
    fetchImpl: impl,
    sleep: async (ms) => {
      waits.push(ms);
    },
    now: () => opts.now ?? 1_700_000_000_000,
    maxRetries: opts.maxRetries,
    maxWaitMs: opts.maxWaitMs,
    log: () => undefined,
  });
  return { c, calls, waits };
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

  it("二次レート制限（本文にメッセージ）の 403 も再試行する", async () => {
    const { c, waits } = client([
      { status: 403, body: { message: "You have exceeded a secondary rate limit" } },
      { status: 200, body: [] },
    ]);
    expect((await c.get("/x")).ok).toBe(true);
    expect(waits).toEqual([2000]);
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

  it("ヘッダーがなければ 2 秒から倍々で、60 秒が上限", () => {
    expect([0, 1, 2, 5, 10].map((a) => retryDelayMs(new Headers(), a, 0))).toEqual([2000, 4000, 8000, 60_000, 60_000]);
  });
});
