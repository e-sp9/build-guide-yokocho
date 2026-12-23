import { createHash } from "node:crypto";
import { existsSync, writeFileSync, readFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { guideOgPath } from "../src/i18n/utils";
import { renderOg } from "./lib/og";

// テンプレート・フォント変更時は共通画像も含めて更新する。
const TEMPLATE_VERSION = "hairline-1";
const hash = (...fields: string[]) => createHash("sha256")
  .update(JSON.stringify([TEMPLATE_VERSION, ...fields]))
  .digest("hex")
  .slice(0, 16);

/** pnpm build:og（差分のみ） / pnpm build:og --force（全件） */
async function main() {
  const force = process.argv.includes("--force");
  const publicDir = join(import.meta.dirname, "..", "public");
  const ogDir = join(publicDir, "og");
  mkdirSync(join(ogDir, "en"), { recursive: true });

  const manifestPath = join(ogDir, "manifest.json");
  const manifest: Record<string, string> = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf-8"))
    : {};
  const next: Record<string, string> = {};
  let generated = 0;
  let removed = 0;

  async function generate(path: string, digest: string, ...args: Parameters<typeof renderOg>) {
    next[path] = digest;
    const out = join(publicDir, path);
    if (!force && manifest[path] === digest && existsSync(out)) return;
    writeFileSync(out, (await renderOg(...args)).asPng());
    generated++;
  }

  await generate("/og.png", hash());
  const guidesDir = join(import.meta.dirname, "..", "src", "content", "guides");
  for (const file of readdirSync(guidesDir).sort()) {
    if (!file.endsWith(".json")) continue;
    const id = file.slice(0, -5);
    const { name, designer } = JSON.parse(readFileSync(join(guidesDir, file), "utf-8"));
    for (const lang of ["ja", "en"] as const) {
      await generate(guideOgPath(lang, id), hash(lang, name, designer), { name, designer }, lang);
    }
  }

  // 掲載を終了したガイドの両言語の画像を片付ける。
  for (const dir of ["/og", "/og/en"]) {
    for (const file of readdirSync(join(publicDir, dir))) {
      if (file.endsWith(".png") && !next[`${dir}/${file}`]) {
        unlinkSync(join(publicDir, dir, file));
        removed++;
      }
    }
  }

  writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`OG 画像: ${generated} 件を生成 / ${Object.keys(next).length - generated} 件は変更なし / ${removed} 件を削除`);
}

await main();
