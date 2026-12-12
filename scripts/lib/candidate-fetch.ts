/**
 * 候補探索で使う GitHub API 呼び出し（HTTP 200 でも「取得が不完全」な応答を見逃さないためのラッパー）。
 *
 * - Search API: `incomplete_results: true` は検索がタイムアウトして結果が欠けている印。待って取り直し、
 *   それでも解消しなければ失敗にする
 * - Git Trees API（recursive）: `truncated: true` は大きなリポジトリでファイル一覧が途中で切れている印。
 *   ルートと代表的なガイド置き場（docs/ など）を Contents API で取り直して補い、補えなければ失敗にする
 */
import type { GitHubClient } from "./github-client";

export type FetchResult<T> = { ok: true; data: T; note?: string } | { ok: false; error: string };

export type SearchResponse<T> = { total_count?: number; incomplete_results?: boolean; items: T[] };

export type FetchOptions = {
  /** incomplete_results のときに取り直す回数 */
  incompleteRetries?: number;
  /** 取り直す前に待つ時間（2 倍ずつ延ばす） */
  incompleteBaseMs?: number;
};

export async function searchComplete<T>(
  client: Pick<GitHubClient, "get" | "sleep">,
  path: string,
  options: FetchOptions = {}
): Promise<FetchResult<T[]>> {
  const retries = options.incompleteRetries ?? 3;
  const base = options.incompleteBaseMs ?? 5000;
  for (let attempt = 0; ; attempt++) {
    const r = await client.get<SearchResponse<T>>(path);
    if (!r.ok) return { ok: false, error: r.error };
    if (r.data.incomplete_results !== true) return { ok: true, data: r.data.items ?? [] };
    if (attempt >= retries) {
      return { ok: false, error: `検索結果が不完全（incomplete_results: true）なまま ${retries} 回取り直しても解消しませんでした` };
    }
    await client.sleep(base * 2 ** attempt);
  }
}

type TreeEntry = { path: string; type: string };
type TreeResponse = { sha?: string; tree: TreeEntry[]; truncated?: boolean };
type CommitResponse = { sha: string; commit: { tree: { sha: string } } };
type ContentEntry = { name: string; path: string; type: "file" | "dir" | "symlink" | "submodule" };

/** ツリーが切れていたときに中まで見に行く、ルート直下のガイド置き場の名前 */
export const GUIDE_DIRS = [
  "docs",
  "doc",
  "documentation",
  "guide",
  "guides",
  "build_guide",
  "build-guide",
  "buildguide",
  "build_guides",
  "build-guides",
];
const GUIDE_DIR_NAME = /guide|doc|build|組/i;

/** Contents API で 1 回に返るのは 1,000 件まで。それ以上は一覧が切れている */
const CONTENTS_LIMIT = 1000;

export type ListRepoFilesOptions = {
  /** ルートから数えて何階層まで潜るか（docs/ja/rev1/build-guide.md は 3） */
  maxDepth?: number;
  /** Contents API で一覧を取るディレクトリ数の上限（ルートを含む） */
  maxDirs?: number;
  /** 補完で集めるエントリ数の上限 */
  maxEntries?: number;
};

/**
 * リポジトリ内のファイルパス一覧（ビルドガイド探し用）。
 *
 * recursive の Git Trees が切れていた（truncated: true）ときは:
 * 1. ブランチの先頭コミットを取り、Trees と同じリビジョン（コミット SHA）に固定する。
 *    ツリー SHA が一致しない・欠けているときは固定したコミットで取り直し、それでも一致しなければ失敗にする
 * 2. ルートを Contents API で一覧し、実在が確認できたガイド置き場（docs/ など）だけを下層まで再帰的にたどる
 * 3. ルート・確認済みディレクトリの取得失敗（404 / 409 を含む）、1,000 件上限、
 *    深さ・ディレクトリ数・エントリ数の上限でたどり切れないサブディレクトリが残ったときは失敗にする
 */
export async function listRepoFiles(
  client: Pick<GitHubClient, "get">,
  repo: string,
  branch: string,
  options: ListRepoFilesOptions = {}
): Promise<FetchResult<string[]>> {
  const maxDepth = options.maxDepth ?? 5;
  const maxDirs = options.maxDirs ?? 60;
  const maxEntries = options.maxEntries ?? 5000;
  const fail = (reason: string): FetchResult<string[]> => ({
    ok: false,
    error: `ファイル一覧が切れていて（truncated）、補完も完了できませんでした: ${reason}`,
  });

  let tree = await client.get<TreeResponse>(`/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  if (!tree.ok) {
    // 空のリポジトリ（409）・削除済み（404）はファイルなしとして扱う（リポジトリ単位の状態で、一時的な不整合ではない）
    if (tree.notFound) return { ok: true, data: [] };
    return { ok: false, error: tree.error };
  }
  if (tree.data.truncated !== true) {
    return { ok: true, data: (tree.data.tree ?? []).filter((t) => t.type === "blob").map((t) => t.path) };
  }

  // ---- 1. リビジョンを固定する --------------------------------------------
  const commit = await client.get<CommitResponse>(`/repos/${repo}/commits/${encodeURIComponent(branch)}`);
  if (!commit.ok) return fail(`コミットを取得できません（${commit.error}）`);
  const sha = commit.data?.sha;
  const treeSha = commit.data?.commit?.tree?.sha;
  if (!sha || !treeSha) return fail("コミットの SHA またはツリー SHA が応答にありません");
  if (tree.data.sha !== treeSha) {
    // 取得の間にブランチが進んだ（またはツリー SHA が欠けていて同じリビジョンか確かめられない）:
    // 固定したコミットでツリーを取り直し、取り直した結果もツリー SHA の一致を確かめる
    tree = await client.get<TreeResponse>(`/repos/${repo}/git/trees/${sha}?recursive=1`);
    if (!tree.ok) return fail(`固定したコミットのツリーを取得できません（${tree.error}）`);
    if (tree.data.sha !== treeSha) {
      return fail(
        `固定したコミット ${sha.slice(0, 7)} のツリー SHA（${treeSha.slice(0, 7)}）と取り直したツリーの SHA（${tree.data.sha ? tree.data.sha.slice(0, 7) : "なし"}）が一致しません`
      );
    }
    if (tree.data.truncated !== true) {
      return { ok: true, data: (tree.data.tree ?? []).filter((t) => t.type === "blob").map((t) => t.path) };
    }
  }

  // ---- 2. Contents API で補う（同じコミットに固定） -------------------------
  const files = new Set((tree.data.tree ?? []).filter((t) => t.type === "blob").map((t) => t.path));
  let dirsListed = 0;
  let entries = 0;
  const listDir = async (dir: string): Promise<FetchResult<ContentEntry[]>> => {
    dirsListed++;
    const path = dir ? `/${dir.split("/").map(encodeURIComponent).join("/")}` : "";
    const r = await client.get<ContentEntry[] | ContentEntry>(`/repos/${repo}/contents${path}?ref=${sha}`);
    // 実在を確認した（またはルートの）パスなので、404 / 409 も含めて取得失敗として扱う
    if (!r.ok) return { ok: false, error: `${dir || "/"}: ${r.error}` };
    if (!Array.isArray(r.data)) return { ok: false, error: `${dir || "/"}: ディレクトリの一覧ではありません` };
    if (r.data.length >= CONTENTS_LIMIT) return { ok: false, error: `${dir || "/"}: ${CONTENTS_LIMIT} 件以上あり一覧が切れています` };
    entries += r.data.length;
    // ルートの一覧も含めて、取得するたびにエントリ数の上限を確かめる
    if (entries > maxEntries) return { ok: false, error: `エントリ数の上限（${maxEntries}）を超えました` };
    return { ok: true, data: r.data };
  };

  const root = await listDir("");
  if (!root.ok) return fail(root.error);
  const guideDirs = new Set(GUIDE_DIRS.map((d) => d.toLowerCase()));
  const queue: { path: string; depth: number }[] = [];
  for (const entry of root.data) {
    if (entry.type === "file") files.add(entry.path);
    // ルートの一覧で実在が確認できたディレクトリだけをたどる
    if (entry.type === "dir" && (guideDirs.has(entry.name.toLowerCase()) || GUIDE_DIR_NAME.test(entry.name))) {
      queue.push({ path: entry.path, depth: 1 });
    }
  }

  while (queue.length > 0) {
    const next = queue.shift()!;
    if (next.depth > maxDepth) return fail(`${next.path} が深さの上限（${maxDepth} 階層）を超えていて、たどり切れません`);
    if (dirsListed >= maxDirs) return fail(`ディレクトリ数の上限（${maxDirs}）に達し、${queue.length + 1} 件のディレクトリが未確認です`);
    const r = await listDir(next.path);
    if (!r.ok) return fail(r.error);
    for (const entry of r.data) {
      if (entry.type === "file") files.add(entry.path);
      if (entry.type === "dir") queue.push({ path: entry.path, depth: next.depth + 1 });
    }
  }
  return {
    ok: true,
    data: [...files],
    note: `ファイル一覧が切れていたため、コミット ${sha.slice(0, 7)} のルートとガイド置き場を個別に確認しました`,
  };
}
