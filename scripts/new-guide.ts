/**
 * 新しいガイドのエントリ（src/content/guides/<id>.json）を作る。
 * 作成前に重複（ID・名前・URL）をチェックする。英語のタグは自動で付くので、日本語のタグだけを渡す。
 *
 *   pnpm guide:new --id corne-v4 --name "Corne V4" --designer foostan \
 *     --url https://github.com/foostan/crkbd/... \
 *     --tags 分割,40%,カラムスタッガード,MX互換 \
 *     --description "日本語の説明" --description-en "English description" \
 *     [--shop "遊舎工房=https://shop.yushakobo.jp/..."] [--date 2026-12-12] [--dry-run]
 *
 * 本文をこのサイトに載せるときは --native を付ける（--url は不要）。--hardware には対象の版を書く。
 * src/content/native-guides/<id>/ に guide.yaml・ja.mdx・en.mdx・images/ のひな形も作る。
 *
 *   pnpm guide:new --native --id slate60 --name Slate60 --designer foostan --hardware rev1.2 --tags 一体型,60%,MX互換
 *
 * 説明文を省略すると TODO が入り、`pnpm guide:validate` がエラーにする（書き忘れ防止）。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { todayInJst } from "../src/lib/dates";
import { formatGuideJson } from "../src/lib/guide-format";
import { GUIDE_ID_PATTERN, guideIdFrom, guideSchema } from "../src/lib/guide-schema";
import { SITE_URL } from "../src/lib/site";
import { TAG_EN } from "../src/lib/tags";
import { findDuplicates } from "../src/lib/validate";
import { nativeTemplate } from "./lib/native-template";

const ROOT = join(import.meta.dirname, "..");
const GUIDES_DIR = join(ROOT, "src/content/guides");

const args = process.argv.slice(2);
function getAll(name: string): string[] {
  const out: string[] = [];
  args.forEach((a, i) => {
    if (a === `--${name}` && args[i + 1] !== undefined) out.push(args[i + 1]);
    else if (a.startsWith(`--${name}=`)) out.push(a.slice(name.length + 3));
  });
  return out;
}
const get = (name: string) => getAll(name).at(-1);
const dryRun = args.includes("--dry-run");
const native = args.includes("--native");

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

const name = get("name") ?? fail("--name（キーボード名）を指定してください");
const designer = get("designer") ?? fail("--designer（設計者）を指定してください");
const id = get("id") ?? guideIdFrom(name);
if (!GUIDE_ID_PATTERN.test(id)) fail(`ID「${id}」は小文字英数字とハイフンだけにしてください（--id で指定できます）`);
const ownUrl = `${SITE_URL}/guides/${id}/`;
const url = get("url") ?? (native ? ownUrl : fail("--url（ビルドガイドの URL）を指定してください"));
if (native && url !== ownUrl) fail(`--native のガイドの URL は ${ownUrl} に決まっています。--url を外してください`);
const hardware = get("hardware") ?? (native ? fail("--hardware（ガイドの対象にするハードウェアの版。例: rev1.2）を指定してください") : undefined);

const tags = (get("tags") ?? "")
  .split(",")
  .map((t) => t.trim())
  .filter(Boolean);
if (tags.length === 0) fail("--tags（カンマ区切りの日本語タグ）を指定してください。例: 分割,40%,カラムスタッガード,MX互換");

// ---- 既存データ ----------------------------------------------------------
type Existing = { file: string; name: string; url: string };
const existing: Existing[] = readdirSync(GUIDES_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((file) => ({ file, ...JSON.parse(readFileSync(join(GUIDES_DIR, file), "utf8")) }));

if (existsSync(join(GUIDES_DIR, `${id}.json`))) fail(`${id}.json は既にあります`);
const nativeDir = join(ROOT, "src/content/native-guides", id);
if (existsSync(nativeDir)) fail(`src/content/native-guides/${id}/ は既にあります。上書きしません`);
// 既存ガイド 1 件ずつについて判定する（別々のガイドの名前一致と URL 一致を混ぜない）
const duplicates = findDuplicates({ id, name, url }, existing);
const sameId = duplicates.filter((d) => d.reasons.includes("id"));
if (sameId.length) fail(`ID「${id}」が既存のガイドと重複しています: ${sameId.map((d) => d.file).join(", ")}`);
const sameBoth = duplicates.filter((d) => d.reasons.includes("name") && d.reasons.includes("url"));
if (sameBoth.length) fail(`同じ名前・同じ URL のガイドが既にあります: ${sameBoth.map((d) => d.file).join(", ")}`);
for (const d of duplicates) {
  if (d.reasons.includes("url")) console.warn(`⚠ ${d.file} と同じ URL です（バリエーション違いなら問題ありません）`);
  if (d.reasons.includes("name")) console.warn(`⚠ ${d.file} と同じ名前です（別のキーボードなら問題ありません）`);
}

// 英語のタグは対応表（src/lib/tags.ts）から付くので、対応表にないタグがあるときだけ tagsEn を書く
const tagsEnArg = (get("tags-en") ?? "").split(",").map((t) => t.trim());
const tagsEn = tags.map((tag, i) => {
  const en = TAG_EN.get(tag);
  if (en === undefined) {
    console.warn(`⚠ タグ「${tag}」は対応表（src/lib/tags.ts）にありません。既存のタグで表せなければ、対応表に日英の 1 行を足してください${tagsEnArg[i] ? "" : "（仮に、英語にも同じ文字列を入れます）"}`);
  } else if (tagsEnArg[i] && tagsEnArg[i] !== en) {
    console.warn(`⚠ タグ「${tag}」の英語表記は、対応表の「${en}」を使います（--tags-en の「${tagsEnArg[i]}」は使いません）`);
  }
  return en ?? (tagsEnArg[i] || tag);
});

const shopLinks = getAll("shop").map((s) => {
  const i = s.indexOf("=");
  if (i <= 0) fail(`--shop は「ショップ名=URL」の形式で指定してください: ${s}`);
  return { name: s.slice(0, i).trim(), url: s.slice(i + 1).trim() };
});

const entry: Record<string, unknown> = {
  name,
  designer,
  description: get("description") ?? "TODO: 日本語の説明（280 文字以内）",
  descriptionEn: get("description-en") ?? "TODO: English description (max 280 characters)",
  url,
  ...(native && { native: true }),
  tags,
  ...(!tags.every((tag) => TAG_EN.has(tag)) && { tagsEn }),
  shopLinks,
  addedAt: get("date") ?? todayInJst(),
};

const parsed = guideSchema.safeParse(entry);
if (!parsed.success) {
  for (const issue of parsed.error.issues) console.error(`✖ [${issue.path.join(".")}] ${issue.message}`);
  process.exit(1);
}

const outputs = new Map([[`src/content/guides/${id}.json`, formatGuideJson(entry)]]);
if (native) {
  const texts = nativeTemplate({ name, hardware: hardware!, split: tags.includes("分割") });
  for (const [file, text] of Object.entries(texts)) outputs.set(`src/content/native-guides/${id}/${file}`, text);
}

if (dryRun) {
  for (const [path, text] of outputs) console.log(outputs.size > 1 ? `--- ${path}\n${text}` : text);
} else {
  if (native) mkdirSync(join(nativeDir, "images"), { recursive: true });
  for (const [path, text] of outputs) {
    writeFileSync(join(ROOT, path), text, { flag: "wx" }); // 既にあるファイルは上書きしない
    console.log(`✔ ${path} を作成しました`);
  }
  if (native) console.log(`  次に guide.yaml へ確かめた値を書き、\`pnpm guide:validate ${id}\` の指摘がなくなるまで直してください。`);
  else if (String(entry.description).startsWith("TODO")) console.log("  説明文（description / descriptionEn）を書いてから `pnpm guide:validate` を実行してください。");
}
