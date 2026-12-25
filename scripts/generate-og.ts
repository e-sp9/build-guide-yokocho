/**
 * OGP 画像（日英トップと全機種）と public/og/manifest.json を作る。どれも Git には入れない。
 *
 *   pnpm build:og           # 載せる内容が変わった画像だけを作る（何もない状態からは全件）
 *   pnpm build:og --force   # 全件を作り直す
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { guideSchema } from "../src/lib/guide-schema";
import { syncOgFiles } from "./lib/og-files";

const root = join(import.meta.dirname, "..");
const publicDir = join(root, "public");
const guidesDir = join(root, "src/content/guides");
const guides = readdirSync(guidesDir).filter((file) => file.endsWith(".json")).sort().map((file) => ({
  id: file.slice(0, -5),
  ...guideSchema.parse(JSON.parse(readFileSync(join(guidesDir, file), "utf8"))),
}));

const { paths, generated, removed } = await syncOgFiles(publicDir, guides, { force: process.argv.includes("--force") });
const all = createHash("sha256");
for (const path of paths) all.update(readFileSync(join(publicDir, path)));
console.log(`OGP 画像 ${paths.length} 件: ${generated} 件を生成 / ${paths.length - generated} 件は変更なし / 掲載を終えた ${removed} 件を削除`);
// 画像は Git に残らないので、手元と CI、本番のビルドで同じ画像ができたかを、この値で見比べる。
console.log(`全画像の SHA-256（先頭 10 桁）: ${all.digest("hex").slice(0, 10)}`);
