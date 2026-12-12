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
  const commit = "/repos/o/r/commits/main";
  const SHA = "abc1234def";
  const contents = (dir: string) => `/repos/o/r/contents${dir ? `/${dir}` : ""}?ref=${SHA}`;
  const notFound = { ok: false as const, status: 404, notFound: true, error: "HTTP 404" };
  const conflict = { ok: false as const, status: 409, notFound: true, error: "HTTP 409" };
  const dir = (path: string) => ({ name: path.split("/").pop()!, path, type: "dir" });
  const fileEntry = (path: string) => ({ name: path.split("/").pop()!, path, type: "file" });
  /** 切れたツリー + ブランチ先頭コミット（ツリー SHA 一致）の共通部分 */
  const truncatedBase = {
    [tree]: ok({ sha: "tree1", truncated: true, tree: [{ path: "README.md", type: "blob" }] }),
    [commit]: ok({ sha: SHA, commit: { tree: { sha: "tree1" } } }),
  };

  it("切れていなければ Trees API の一覧をそのまま使う", async () => {
    const { client, calls } = fakeClient({
      [tree]: ok({ truncated: false, tree: [{ path: "docs/build_guide.md", type: "blob" }, { path: "docs", type: "tree" }] }),
    });
    expect(await listRepoFiles(client, "o/r", "main")).toEqual({ ok: true, data: ["docs/build_guide.md"] });
    expect(calls).toEqual([tree]);
  });

  it("truncated なら同じコミットに固定し、実在するガイド置き場を下層までたどって docs/ja/build-guide.md を見つける", async () => {
    const { client, calls } = fakeClient({
      ...truncatedBase,
      [contents("")]: ok([fileEntry("README.md"), dir("docs"), dir("BuildGuide"), dir("pcb")]),
      [contents("docs")]: ok([fileEntry("docs/index.md"), dir("docs/ja")]),
      [contents("docs/ja")]: ok([fileEntry("docs/ja/build-guide.md"), dir("docs/ja/images")]),
      [contents("docs/ja/images")]: ok([fileEntry("docs/ja/images/a.png")]),
      [contents("BuildGuide")]: ok([fileEntry("BuildGuide/index.md")]),
    });
    const r = await listRepoFiles(client, "o/r", "main");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toContain("docs/ja/build-guide.md");
    expect(r.data).toContain("BuildGuide/index.md");
    expect(r.note).toContain(SHA.slice(0, 7));
    // Contents API はすべて同じコミット SHA で呼ぶ
    const contentCalls = calls.filter((c) => c.includes("/contents"));
    expect(contentCalls.every((c) => c.endsWith(`?ref=${SHA}`))).toBe(true);
    // ルートに実在しないガイド置き場（doc/ guide/ など）や、ガイド置き場でない pcb/ は見に行かない
    expect(contentCalls).not.toContain(contents("doc"));
    expect(contentCalls).not.toContain(contents("pcb"));
  });

  it("取得の間にブランチが進んでいたら、固定したコミットでツリーを取り直す", async () => {
    const { client, calls } = fakeClient({
      [tree]: ok({ sha: "old-tree", truncated: true, tree: [] }),
      [commit]: ok({ sha: SHA, commit: { tree: { sha: "new-tree" } } }),
      [`/repos/o/r/git/trees/${SHA}?recursive=1`]: ok({ sha: "new-tree", truncated: false, tree: [{ path: "docs/guide.md", type: "blob" }] }),
    });
    expect(await listRepoFiles(client, "o/r", "main")).toEqual({ ok: true, data: ["docs/guide.md"] });
    expect(calls).toContain(`/repos/o/r/git/trees/${SHA}?recursive=1`);
  });

  for (const [label, refetchedSha] of [
    ["固定したコミットのツリー SHA と一致しない", "other-tree"],
    ["欠けている", undefined],
  ] as const) {
    it(`取り直したツリーの SHA が${label}なら、別ツリーを混ぜずに失敗にする`, async () => {
      const refetch = `/repos/o/r/git/trees/${SHA}?recursive=1`;
      for (const truncated of [false, true]) {
        const { client, calls } = fakeClient({
          [tree]: ok({ sha: "old-tree", truncated: true, tree: [] }),
          [commit]: ok({ sha: SHA, commit: { tree: { sha: "new-tree" } } }),
          [refetch]: ok({ sha: refetchedSha, truncated, tree: [{ path: "docs/guide.md", type: "blob" }] }),
          [contents("")]: ok([fileEntry("README.md")]),
        });
        const r = await listRepoFiles(client, "o/r", "main");
        expect(r.ok).toBe(false);
        if (r.ok) return;
        expect(r.error).toContain("一致しません");
        expect(calls).toContain(refetch);
        expect(calls.some((c) => c.includes("/contents"))).toBe(false);
      }
    });
  }

  it("最初のツリー応答に SHA がなければ、固定したコミットで取り直して一致を確かめる", async () => {
    const refetch = `/repos/o/r/git/trees/${SHA}?recursive=1`;
    const okCase = fakeClient({
      [tree]: ok({ truncated: true, tree: [] }),
      [commit]: ok({ sha: SHA, commit: { tree: { sha: "new-tree" } } }),
      [refetch]: ok({ sha: "new-tree", truncated: false, tree: [{ path: "docs/guide.md", type: "blob" }] }),
    });
    expect(await listRepoFiles(okCase.client, "o/r", "main")).toEqual({ ok: true, data: ["docs/guide.md"] });
    expect(okCase.calls).toContain(refetch);

    const missing = fakeClient({
      [tree]: ok({ truncated: true, tree: [] }),
      [commit]: ok({ sha: SHA, commit: { tree: { sha: "new-tree" } } }),
      [refetch]: ok({ truncated: false, tree: [{ path: "docs/guide.md", type: "blob" }] }),
    });
    expect((await listRepoFiles(missing.client, "o/r", "main")).ok).toBe(false);
  });

  for (const [label, response] of [
    ["404", notFound],
    ["409", conflict],
  ] as const) {
    it(`ルートの一覧が ${label} なら、空の成功ではなく失敗にする`, async () => {
      const r = await listRepoFiles(fakeClient({ ...truncatedBase, [contents("")]: response }).client, "o/r", "main");
      expect(r.ok).toBe(false);
    });

    it(`実在を確認したディレクトリが ${label} なら、空の成功ではなく失敗にする`, async () => {
      const r = await listRepoFiles(
        fakeClient({ ...truncatedBase, [contents("")]: ok([dir("docs")]), [contents("docs")]: response }).client,
        "o/r",
        "main"
      );
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.error).toContain("docs");
    });
  }

  it("コミットを取得できなければ失敗にする", async () => {
    const r = await listRepoFiles(fakeClient({ [tree]: truncatedBase[tree], [commit]: notFound }).client, "o/r", "main");
    expect(r.ok).toBe(false);
  });

  it("深さの上限でたどり切れないサブディレクトリが残ったら失敗にする", async () => {
    const r = await listRepoFiles(
      fakeClient({
        ...truncatedBase,
        [contents("")]: ok([dir("docs")]),
        [contents("docs")]: ok([dir("docs/ja")]),
        [contents("docs/ja")]: ok([fileEntry("docs/ja/build-guide.md")]),
      }).client,
      "o/r",
      "main",
      { maxDepth: 1 }
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain("深さ");
  });

  it("ディレクトリ数の上限に達して未確認のディレクトリが残ったら失敗にする", async () => {
    const r = await listRepoFiles(
      fakeClient({
        ...truncatedBase,
        [contents("")]: ok([dir("docs"), dir("guide")]),
        [contents("docs")]: ok([fileEntry("docs/a.md")]),
        [contents("guide")]: ok([fileEntry("guide/b.md")]),
      }).client,
      "o/r",
      "main",
      { maxDirs: 2 }
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain("未確認");
  });

  it("エントリ数の上限を超えたら失敗にする", async () => {
    const many = Array.from({ length: 30 }, (_, i) => fileEntry(`docs/f${i}.md`));
    const r = await listRepoFiles(
      fakeClient({ ...truncatedBase, [contents("")]: ok([dir("docs")]), [contents("docs")]: ok(many) }).client,
      "o/r",
      "main",
      { maxEntries: 10 }
    );
    expect(r.ok).toBe(false);
  });

  it("ルートの一覧だけでエントリ数の上限を超えても失敗にする（maxEntries: 1・ルートにファイル 2 件）", async () => {
    const { client, calls } = fakeClient({ ...truncatedBase, [contents("")]: ok([fileEntry("a.md"), fileEntry("b.md")]) });
    const r = await listRepoFiles(client, "o/r", "main", { maxEntries: 1 });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toContain("エントリ数の上限（1）");
    expect(calls).toContain(contents(""));
  });

  it("一覧が 1,000 件上限に達していたら失敗にする", async () => {
    const many = Array.from({ length: 1000 }, (_, i) => fileEntry(`f${i}.md`));
    expect((await listRepoFiles(fakeClient({ ...truncatedBase, [contents("")]: ok(many) }).client, "o/r", "main")).ok).toBe(false);
  });

  it("空のリポジトリ・削除済み（Trees API の 404 / 409）はファイルなしとして扱う", async () => {
    expect(await listRepoFiles(fakeClient({ [tree]: conflict }).client, "o/r", "main")).toEqual({ ok: true, data: [] });
    expect(await listRepoFiles(fakeClient({ [tree]: notFound }).client, "o/r", "main")).toEqual({ ok: true, data: [] });
  });

  it("Trees API 自体の失敗は失敗として返す", async () => {
    const { client } = fakeClient({ [tree]: { ok: false, status: 500, notFound: false, error: "HTTP 500" } });
    expect((await listRepoFiles(client, "o/r", "main")).ok).toBe(false);
  });
});
