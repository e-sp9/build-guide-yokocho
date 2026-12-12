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
type TreeResponse = { tree: TreeEntry[]; truncated?: boolean };
type ContentEntry = { name: string; path: string; type: "file" | "dir" | "symlink" | "submodule" };

/** ツリーが切れていたときに見に行くガイドの置き場所（ルート直下に加えて） */
export const GUIDE_DIRS = [
  "docs",
  "doc",
  "documentation",
  "guide",
  "guides",
  "build_guide",
  "build-guide",
  "buildguide",
  "BuildGuide",
  "build_guides",
  "build-guides",
];

/** Contents API で 1 回に返るのは 1,000 件まで。それ以上は一覧が切れている */
const CONTENTS_LIMIT = 1000;

/**
 * リポジトリ内のファイルパス一覧（ビルドガイド探し用）。
 * recursive の Git Trees が切れていたら、ルートと GUIDE_DIRS（＋ルート直下で名前が guide / doc / build を含むディレクトリ）
 * を Contents API で取り直して補う。どれかが失敗・上限超えなら失敗を返す。
 */
export async function listRepoFiles(
  client: Pick<GitHubClient, "get">,
  repo: string,
  branch: string
): Promise<FetchResult<string[]>> {
  const ref = encodeURIComponent(branch);
  const tree = await client.get<TreeResponse>(`/repos/${repo}/git/trees/${ref}?recursive=1`);
  if (!tree.ok) {
    // 空のリポジトリ・削除済みなどはファイルなしとして扱う
    if (tree.notFound) return { ok: true, data: [] };
    return { ok: false, error: tree.error };
  }
  const blobs = (tree.data.tree ?? []).filter((t) => t.type === "blob").map((t) => t.path);
  if (tree.data.truncated !== true) return { ok: true, data: blobs };

  // ---- 切れていた: Contents API で補う ----
  const files = new Set(blobs);
  const listDir = async (dir: string): Promise<FetchResult<ContentEntry[]>> => {
    const path = dir ? `/${dir.split("/").map(encodeURIComponent).join("/")}` : "";
    const r = await client.get<ContentEntry[] | ContentEntry>(`/repos/${repo}/contents${path}?ref=${ref}`);
    if (!r.ok) return r.notFound ? { ok: true, data: [] } : { ok: false, error: `${dir || "/"}: ${r.error}` };
    if (!Array.isArray(r.data)) return { ok: true, data: [] };
    if (r.data.length >= CONTENTS_LIMIT) {
      return { ok: false, error: `${dir || "/"} のファイルが ${CONTENTS_LIMIT} 件以上あり、一覧を補えません` };
    }
    return { ok: true, data: r.data };
  };

  const root = await listDir("");
  if (!root.ok) return { ok: false, error: `ファイル一覧が切れていて（truncated）、補完にも失敗しました: ${root.error}` };
  const dirs = new Set(GUIDE_DIRS);
  for (const entry of root.data) {
    if (entry.type === "file") files.add(entry.path);
    if (entry.type === "dir" && /guide|doc|build|組/i.test(entry.name)) dirs.add(entry.path);
  }
  for (const dir of dirs) {
    const r = await listDir(dir);
    if (!r.ok) return { ok: false, error: `ファイル一覧が切れていて（truncated）、補完にも失敗しました: ${r.error}` };
    for (const entry of r.data) if (entry.type === "file") files.add(entry.path);
  }
  return { ok: true, data: [...files], note: "ファイル一覧が切れていたため、ルートと代表的なガイド置き場を個別に確認しました" };
}
