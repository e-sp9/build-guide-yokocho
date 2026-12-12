/**
 * ガイドデータの検証。
 *
 *   pnpm validate                 # エラーがあれば終了コード 1
 *   pnpm validate --strict        # 警告も失敗扱い
 *   pnpm validate --fix           # 書式（キー順・インデント）を自動で整える
 *   pnpm validate --json          # 機械可読な JSON で出力
 *   pnpm validate corne.json ...  # 指定したファイルの問題だけを表示（重複チェックは全体で行う）
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { todayInJst } from "../src/lib/dates";
import { formatGuideJson } from "../src/lib/guide-format";
import { summarize, validateGuides } from "../src/lib/validate";
import type { Issue } from "../src/lib/validate";

const ROOT = join(import.meta.dirname, "..");
const GUIDES_DIR = join(ROOT, "src/content/guides");

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const only = args.filter((a) => !a.startsWith("--")).map((a) => a.split("/").pop() ?? a);

const files = readdirSync(GUIDES_DIR)
  .filter((f) => !f.startsWith("."))
  .sort()
  .map((file) => ({ file, raw: readFileSync(join(GUIDES_DIR, file), "utf8") }));

if (flags.has("--fix")) {
  let fixed = 0;
  for (const f of files) {
    try {
      const out = formatGuideJson(JSON.parse(f.raw));
      if (out !== f.raw) {
        writeFileSync(join(GUIDES_DIR, f.file), out);
        f.raw = out;
        fixed++;
      }
    } catch {
      /* JSON エラーは下の検証で報告する */
    }
  }
  console.log(`書式を整えたファイル: ${fixed} 件`);
}

const { issues, guides } = validateGuides(files, {
  today: todayInJst(),
  publicFileExists: (p) => existsSync(join(ROOT, "public", p)),
  checkFormat: true,
});

const shown = only.length ? issues.filter((i) => only.includes(i.file)) : issues;
const { errors, warnings } = summarize(shown);

if (flags.has("--json")) {
  console.log(JSON.stringify({ guides: guides.length, errors, warnings, issues: shown }, null, 2));
} else {
  const byFile = new Map<string, Issue[]>();
  for (const i of shown) byFile.set(i.file, [...(byFile.get(i.file) ?? []), i]);
  for (const [file, list] of byFile) {
    console.log(`\n${file}`);
    for (const i of list) {
      const mark = i.level === "error" ? "✖ error  " : "⚠ warning";
      console.log(`  ${mark} ${i.field ? `[${i.field}] ` : ""}${i.message}`);
    }
  }
  console.log(
    `\n${guides.length} 件のガイドを検証しました: エラー ${errors} 件 / 警告 ${warnings} 件${only.length ? `（対象: ${only.join(", ")}）` : ""}`
  );
}

const fail = errors > 0 || (flags.has("--strict") && warnings > 0);
process.exit(fail ? 1 : 0);
