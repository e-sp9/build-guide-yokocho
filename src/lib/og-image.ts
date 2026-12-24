/** OGP 画像の URL（ビルド時のみ）。 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SITE_URL } from "./site";

/**
 * SNS は画像を URL ごとに保存するため、画像の中身から作った値を ?v= に付け、絵が変わったときだけ URL も変える。
 * 静的配信はクエリを無視するので、?v= のない従来の URL でも同じ画像を返す。
 */
export function ogImageUrl(path: string): string {
  const png = readFileSync(join(process.cwd(), "public", path));
  return `${SITE_URL}${path}?v=${createHash("sha256").update(png).digest("hex").slice(0, 10)}`;
}
