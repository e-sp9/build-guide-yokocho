/**
 * ガイドの検査。一覧データ（src/content/guides）と、サイト内ガイドの本文・構造データ・図を調べる。
 *
 *   pnpm guide:validate             # エラーがあれば終了コード 1
 *   pnpm guide:validate omnis       # 指定したガイドの指摘だけを表示（ID でもファイルのパスでもよい）
 *   pnpm guide:validate --json      # エージェント向けの JSON（code・file・line・expected・actual・fix）
 *   pnpm guide:validate --github    # GitHub Actions の注釈（Actions の中では指定しなくても付く）
 *   pnpm guide:validate --strict    # 警告も失敗扱い
 *   pnpm guide:validate --fix       # 一覧データの書式（キー順・インデント）を整える（JSON・スキーマが正しいファイルだけ）
 *
 * pnpm validate は同じコマンドの短い名前。CI とデプロイはこちらを使う。
 */
import { readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { todayInJst } from "../src/lib/dates";
import { checkNativeGuide } from "../src/lib/native-guide/check";
import { readGuideFiles } from "../src/lib/native-guide/files";
import { planFormatFixes, summarize, validateGuides } from "../src/lib/validate";
import { fromListing, toGithub, toText } from "./lib/issue-format";
import { readListingFiles } from "./lib/listing-files";
import { publicFileExists } from "./lib/public-file";

const ROOT = join(import.meta.dirname, "..");
const GUIDES_DIR = join(ROOT, "src/content/guides");
const NATIVE_DIR = join(ROOT, "src/content/native-guides");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const unknown = [...flags].filter((f) => !["--strict", "--fix", "--json", "--github"].includes(f));
if (unknown.length) {
  console.error(`✖ ${unknown.join(" ")} という指定はありません。使えるのは --strict --fix --json --github です`);
  process.exit(2);
}
const idOf = (path: string) => path.match(/native-guides\/([^/]+)/)?.[1] ?? basename(path, ".json");
const only = args.filter((a) => !a.startsWith("--")).map(idOf);

const { files, issues: unreadable } = readListingFiles(GUIDES_DIR);
const nativeIds = readdirSync(NATIVE_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

const known = new Set([...nativeIds, ...files.map((f) => idOf(f.file)), ...unreadable.map((i) => idOf(i.file))]);
const missing = only.filter((id) => !known.has(id));
if (missing.length) {
  console.error(`✖ ガイド ${missing.join(", ")} はありません。src/content/guides/ のファイル名から .json を除いた ID を指定してください`);
  process.exit(2);
}

if (flags.has("--fix")) {
  const plan = planFormatFixes(files, only.map((id) => `${id}.json`));
  for (const fix of plan.fixes) {
    writeFileSync(join(GUIDES_DIR, fix.file), fix.output);
    files.find((f) => f.file === fix.file)!.raw = fix.output;
  }
  for (const skip of plan.skipped) console.error(`⚠ ${skip.file}: ${skip.reason}`);
  console.error(`書式を整えたファイル: ${plan.fixes.length} 件`);
}

const listing = validateGuides(files, {
  today: todayInJst(),
  publicFileExists: (p) => publicFileExists(join(ROOT, "public"), p),
  nativeIds: new Set(nativeIds),
  checkFormat: true,
});
const raws = new Map(files.map((f) => [f.file, f.raw]));
const issues = [
  ...unreadable,
  ...listing.issues.map((i) => fromListing(i, raws.get(i.file))),
  ...nativeIds.flatMap((id) => checkNativeGuide(readGuideFiles(ROOT, id))),
].filter((i) => !only.length || only.includes(idOf(i.file)));
const { errors, warnings } = summarize(issues);

if (flags.has("--json")) {
  console.log(JSON.stringify({ guides: listing.guides.length, nativeGuides: nativeIds.length, errors, warnings, issues }, null, 2));
} else {
  // 一覧データの警告は「確認済みなら問題ない」ものが常にあるので、注釈にはせず記録にだけ残す。
  const annotated = flags.has("--github") || process.env.GITHUB_ACTIONS === "true" ? issues.filter((i) => i.level === "error" || !i.code.startsWith("listing/")) : [];
  const listed = issues.filter((i) => !annotated.includes(i));
  for (const part of [toText(listed), toGithub(annotated)]) if (part) console.log(`${part}\n`);
  console.log(
    `${listing.guides.length} 件のガイド（うちサイト内 ${nativeIds.length} 件）を検証しました: エラー ${errors} 件 / 警告 ${warnings} 件${only.length ? `（対象: ${only.join(", ")}）` : ""}`,
  );
}

process.exitCode = errors > 0 || (flags.has("--strict") && warnings > 0) ? 1 : 0;
