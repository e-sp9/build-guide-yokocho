import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { GuideIssue } from "../../src/lib/native-guide/issue";
import type { GuideFile } from "../../src/lib/validate";

/**
 * 一覧データ（src/content/guides）の通常のファイルだけを読む。--fix もここで読んだファイルにだけ書く。
 * シンボリックリンクをたどると、リポジトリの外のファイルを書き換えるおそれがあるため、読まずに指摘する。
 */
export function readListingFiles(dir: string): { files: GuideFile[]; issues: GuideIssue[] } {
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((f) => !f.name.startsWith("."))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  return {
    files: entries.filter((f) => f.isFile()).map(({ name }) => ({ file: name, raw: readFileSync(join(dir, name), "utf8") })),
    issues: entries.filter((f) => !f.isFile()).map((f) => ({
      code: "listing/file", level: "error", file: `src/content/guides/${f.name}`, line: 1,
      message: f.isSymbolicLink() ? "シンボリックリンクは一覧データに使えません" : "一覧データの場所には <ID>.json だけを置けます",
      expected: "通常のファイル",
      fix: f.isSymbolicLink() ? "リンクを消し、<ID>.json の実体を置きます。" : "中のファイルを src/content/guides/ の直下に移すか、消します。",
    })),
  };
}
