import { describe, expect, it } from "vitest";
import { listRepoFiles, searchComplete } from "../../scripts/lib/candidate-fetch";
import type { GhResult } from "../../scripts/lib/github-client";

/** パスごとの応答（配列なら呼ばれるたびに先頭から使う）を返す偽クライアント */
function fakeClient(routes: Record<string, GhResult<unknown> | GhResult<unknown>[]>) {
  const calls: string[] = [];
  const waits: number[] = [];
  const get = async <T>(path: string): Promise<GhResult<T>> => {
    calls.push(path);
    const r = routes[path];
    if (!r) return { ok: false, status: 404, notFound: true, error: "HTTP 404" };
    const next = Array.isArray(r) ? (r.length > 1 ? r.shift()! : r[0]) : r;
    return next as GhResult<T>;
  };
  const sleep = async (ms: number) => {
    waits.push(ms);
  };
  return { client: { get, sleep }, calls, waits };
}

const ok = <T>(data: T): GhResult<T> => ({ ok: true, data });

describe("searchComplete（Search API の incomplete_results）", () => {
  it("incomplete_results: true なら待って取り直し、解消したら結果を返す", async () => {
    const { client, waits, calls } = fakeClient({
      "/search?q=a": [ok({ incomplete_results: true, items: [1] }), ok({ incomplete_results: false, items: [1, 2] })],
    });
    const r = await searchComplete<number>(client, "/search?q=a", { incompleteBaseMs: 1000 });
    expect(r).toEqual({ ok: true, data: [1, 2] });
    expect(waits).toEqual([1000]);
    expect(calls).toHaveLength(2);
  });

  it("取り直しても incomplete_results: true のままなら失敗にする（不完全な結果を正常扱いしない）", async () => {
    const { client, waits } = fakeClient({ "/search?q=a": ok({ incomplete_results: true, items: [] }) });
    const r = await searchComplete(client, "/search?q=a", { incompleteRetries: 2, incompleteBaseMs: 1000 });
    expect(r.ok).toBe(false);
    expect(waits).toEqual([1000, 2000]);
  });

  it("HTTP エラーは失敗として返す", async () => {
    const { client } = fakeClient({ "/search?q=a": { ok: false, status: 503, notFound: false, error: "HTTP 503" } });
    expect(await searchComplete(client, "/search?q=a")).toEqual({ ok: false, error: "HTTP 503" });
  });
});

describe("listRepoFiles（Git Trees API の truncated）", () => {
  const tree = "/repos/o/r/git/trees/main?recursive=1";

  it("切れていなければ Trees API の一覧をそのまま使う", async () => {
    const { client, calls } = fakeClient({
      [tree]: ok({ truncated: false, tree: [{ path: "docs/build_guide.md", type: "blob" }, { path: "docs", type: "tree" }] }),
    });
    expect(await listRepoFiles(client, "o/r", "main")).toEqual({ ok: true, data: ["docs/build_guide.md"] });
    expect(calls).toEqual([tree]);
  });

  it("truncated: true なら、ルートと代表的なガイド置き場を Contents API で補う", async () => {
    const { client, calls } = fakeClient({
      [tree]: ok({ truncated: true, tree: [{ path: "README.md", type: "blob" }] }),
      "/repos/o/r/contents?ref=main": ok([
        { name: "README.md", path: "README.md", type: "file" },
        { name: "BuildGuide", path: "BuildGuide", type: "dir" },
        { name: "pcb", path: "pcb", type: "dir" },
      ]),
      "/repos/o/r/contents/docs?ref=main": ok([{ name: "build_guide_jp.md", path: "docs/build_guide_jp.md", type: "file" }]),
      "/repos/o/r/contents/BuildGuide?ref=main": ok([{ name: "index.md", path: "BuildGuide/index.md", type: "file" }]),
    });
    const r = await listRepoFiles(client, "o/r", "main");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.sort()).toEqual(["BuildGuide/index.md", "README.md", "docs/build_guide_jp.md"]);
    expect(r.note).toContain("切れていた");
    expect(calls).toContain("/repos/o/r/contents/docs?ref=main");
    expect(calls).not.toContain("/repos/o/r/contents/pcb?ref=main");
  });

  it("truncated で補完の取得に失敗したら、不完全なまま正常扱いせず失敗にする", async () => {
    const { client } = fakeClient({
      [tree]: ok({ truncated: true, tree: [] }),
      "/repos/o/r/contents?ref=main": ok([]),
      "/repos/o/r/contents/docs?ref=main": { ok: false, status: 502, notFound: false, error: "HTTP 502" },
    });
    const r = await listRepoFiles(client, "o/r", "main");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain("truncated");
  });

  it("補完した一覧も上限（1,000 件）に達していたら失敗にする", async () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ name: `f${i}.md`, path: `f${i}.md`, type: "file" }));
    const { client } = fakeClient({
      [tree]: ok({ truncated: true, tree: [] }),
      "/repos/o/r/contents?ref=main": ok(many),
    });
    expect((await listRepoFiles(client, "o/r", "main")).ok).toBe(false);
  });

  it("空のリポジトリ・削除済み（404 / 409）はファイルなしとして扱う", async () => {
    const { client } = fakeClient({ [tree]: { ok: false, status: 409, notFound: true, error: "HTTP 409" } });
    expect(await listRepoFiles(client, "o/r", "main")).toEqual({ ok: true, data: [] });
  });

  it("Trees API 自体の失敗は失敗として返す", async () => {
    const { client } = fakeClient({ [tree]: { ok: false, status: 500, notFound: false, error: "HTTP 500" } });
    expect((await listRepoFiles(client, "o/r", "main")).ok).toBe(false);
  });
});
