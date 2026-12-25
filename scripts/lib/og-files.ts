/** OGP 画像のファイルを、掲載データに合わせて public/ に揃える。 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { guideOgPath, siteOgPath } from "../../src/i18n/utils";
import { buildClientPayload, type GuideRecord } from "../../src/lib/guides";
import { guideCard, homeCard, renderOg, type GuideCard, type HomeCard } from "./og";

/** テンプレートかフォントを変えたら上げる。手元に残った画像も、次の build:og で全件を作り直す。 */
const TEMPLATE_VERSION = "sheet-2";

/** 全機種と日英トップの画像を作り、掲載していないガイドの画像を消す。載せる内容が前回と同じ画像は作り直さない。 */
export async function syncOgFiles(publicDir: string, guides: readonly GuideRecord[], { force = false } = {}) {
  const manifestPath = join(publicDir, "og", "manifest.json");
  const previous: Record<string, string> = !force && existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
  // 途中で止まったときに、書きかけの画像を次回「変更なし」とみなさないよう、記録は先に消して最後に書く。
  rmSync(manifestPath, { force: true });

  const next: Record<string, string> = {};
  let generated = 0;
  const generate = async (path: string, card: GuideCard | HomeCard) => {
    next[path] = createHash("sha256").update(JSON.stringify([TEMPLATE_VERSION, card])).digest("hex").slice(0, 16);
    const out = join(publicDir, path);
    if (previous[path] === next[path] && existsSync(out)) return;
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, (await renderOg(card)).asPng());
    generated++;
  };
  for (const lang of ["ja", "en"] as const) {
    const payload = buildClientPayload(guides, lang);
    await generate(siteOgPath(lang), await homeCard(payload));
    for (const guide of payload.guides) await generate(guideOgPath(lang, guide.id), guideCard(guide, payload));
  }

  let removed = 0;
  for (const dir of ["/og", "/og/en"]) {
    for (const file of readdirSync(join(publicDir, dir))) {
      if (!file.endsWith(".png") || next[`${dir}/${file}`]) continue;
      rmSync(join(publicDir, dir, file));
      removed++;
    }
  }

  const paths = Object.keys(next).sort();
  writeFileSync(manifestPath, `${JSON.stringify(Object.fromEntries(paths.map((path) => [path, next[path]])), null, 2)}\n`);
  return { paths, generated, removed };
}
