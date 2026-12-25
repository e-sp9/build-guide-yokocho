/** OGP 画像の URL（ビルド時のみ）。 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SITE_URL } from "./site";

/**
 * SNS は画像を URL ごとに保存するため、画像の中身から作った値を ?v= に付け、絵が変わったときだけ URL も変える。
 * 静的配信はクエリを無視するので、?v= のない従来の URL でも同じ画像を返す。
 *
 * 画像は Git に入れず、pnpm build:og で作る。ビルドでは 1 枚でも欠けたら止め、
 * 開発サーバーでは、画像を作る前や機種を足した直後でもページを開けるように ?v= を省く。
 */
export function ogImageUrl(path: string, publicDir = join(process.cwd(), "public")): string {
  const file = join(publicDir, path);
  if (!existsSync(file)) {
    if (import.meta.env.DEV) return `${SITE_URL}${path}`;
    throw new Error(`OGP 画像 public${path} がありません。pnpm build:og で作るか、pnpm build でビルドしてください`);
  }
  return `${SITE_URL}${path}?v=${createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 10)}`;
}
