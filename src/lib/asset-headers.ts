/** ビルド結果の _headers。内容が変われば名前も変わるファイルだけを、ブラウザに長く保存させる。 */
import { readdirSync, writeFileSync } from "node:fs";
import type { AstroIntegration } from "astro";

export const LONG_CACHE = "public, max-age=31536000, immutable";
/** Cloudflare が _headers で受け付けるルール数の上限 */
export const MAX_HEADER_RULES = 100;

// 例: Layout.x_BxuyRK.css。画像は fig-01-hero.CjN7mvZ2_1cVyj9.webp のように変換条件のハッシュも付く。
const HASHED = /^[\w./-]+\.[\w-]{8}(?:_[\w-]+)?\.[a-z\d]+$/i;

/**
 * /_astro/* とまとめて書くと、存在しないファイルへの 404 まで 1 年保存され、
 * 公開の切り替わり中に CSS を取り損ねた人の表示が崩れたままになる。実在するファイルを 1 件ずつ書く。
 */
export function buildAssetHeaders(files: readonly string[]): string {
  const hashed = files.filter((file) => HASHED.test(file)).sort();
  if (hashed.length > MAX_HEADER_RULES) {
    throw new Error(
      `長期キャッシュの対象が ${hashed.length} 件あり、Cloudflare の _headers の上限（${MAX_HEADER_RULES} 件）を超えています。` +
        "src/lib/asset-headers.ts で対象を絞ってください（図の WebP を外すなど）。"
    );
  }
  return hashed.map((file) => `/_astro/${file}\n  Cache-Control: ${LONG_CACHE}\n`).join("");
}

export function assetHeaders(): AstroIntegration {
  return {
    name: "asset-headers",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const files = readdirSync(new URL("_astro/", dir), { recursive: true, encoding: "utf8" });
        const headers = buildAssetHeaders(files.map((file) => file.replaceAll("\\", "/")));
        // public/_headers を足したときに黙って上書きしないよう、既にあれば失敗させる。
        writeFileSync(new URL("_headers", dir), headers, { flag: "wx" });
        logger.info(`${headers.match(/^\//gm)?.length ?? 0} 件に長期キャッシュを設定`);
      },
    },
  };
}
