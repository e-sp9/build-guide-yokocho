import { createHash } from "node:crypto";
import { existsSync, writeFileSync, readFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { guideOgPath, siteOgPath } from "../src/i18n/utils";
import { guideSchema } from "../src/lib/guide-schema";
import { buildClientPayload } from "../src/lib/guides";
import { guideCard, homeCard, renderOg, type GuideCard, type HomeCard } from "./lib/og";

// テンプレート・フォントを変えたら上げる。全件を作り直す。
const TEMPLATE_VERSION = "sheet-1";

/** pnpm build:og（差分のみ） / pnpm build:og --force（全件） */
async function main() {
  const force = process.argv.includes("--force");
  const root = join(import.meta.dirname, "..");
  const publicDir = join(root, "public");
  const manifestPath = join(publicDir, "og", "manifest.json");
  const manifest: Record<string, string> = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, "utf-8"))
    : {};
  const next: Record<string, string> = {};
  let generated = 0;
  let removed = 0;

  async function generate(path: string, card: GuideCard | HomeCard) {
    const digest = createHash("sha256").update(JSON.stringify([TEMPLATE_VERSION, card])).digest("hex").slice(0, 16);
    next[path] = digest;
    const out = join(publicDir, path);
    if (!force && manifest[path] === digest && existsSync(out)) return;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, (await renderOg(card)).asPng());
    generated++;
  }

  const guidesDir = join(root, "src", "content", "guides");
  const guides = readdirSync(guidesDir).filter((file) => file.endsWith(".json")).sort().map((file) => ({
    id: file.slice(0, -5),
    ...guideSchema.parse(JSON.parse(readFileSync(join(guidesDir, file), "utf-8"))),
  }));
  for (const lang of ["ja", "en"] as const) {
    const payload = buildClientPayload(guides, lang);
    await generate(siteOgPath(lang), await homeCard(payload));
    for (const guide of payload.guides) {
      await generate(guideOgPath(lang, guide.id), guideCard(guide, payload));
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

  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(manifestPath, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`OG 画像: ${generated} 件を生成 / ${Object.keys(next).length - generated} 件は変更なし / ${removed} 件を削除`);
}

await main();
