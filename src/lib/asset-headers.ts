/** ビルド結果の _headers。内容が変われば名前も変わるファイルだけを、ブラウザに長く保存させる。 */
import { readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

export const LONG_CACHE = "public, max-age=31536000, immutable";
/** Cloudflare が _headers で受け付けるルール数の上限 */
export const MAX_HEADER_RULES = 100;

// 例: Layout.x_BxuyRK.css。画像は fig-01-hero.CjN7mvZ2_1cVyj9.webp のように変換条件のハッシュも付く。
const HASHED = /^[\w./-]+\.[\w-]{8}(?:_[\w-]+)?\.[a-z\d]+$/i;
const IMAGE = /\.(?:webp|avif|png|jpe?g|gif|svg)$/i;

/**
 * /_astro/* とまとめて書くと、存在しないファイルへの 404 まで 1 年保存され、
 * 公開の切り替わり中に CSS を取り損ねた人の表示が崩れたままになる。実在するファイルを 1 件ずつ書く。
 *
 * 全ページの表示に関わる CSS・JavaScript・フォントを先に入れ、画像は残りの枠に入る分だけを書く。
 * 枠に入らない画像も配信はされ、再訪のたびに変更の有無を確かめる通信が増えるだけなので、ビルドは止めない。
 */
export function buildAssetHeaders(files: readonly string[]): { headers: string; skipped: string[] } {
  const hashed = files.filter((file) => HASHED.test(file)).sort();
  const core = hashed.filter((file) => !IMAGE.test(file));
  const images = hashed.filter((file) => IMAGE.test(file));
  if (core.length > MAX_HEADER_RULES) {
    throw new Error(
      `CSS・JavaScript・フォントが ${core.length} 件あり、Cloudflare の _headers の上限（${MAX_HEADER_RULES} 件）を超えています。` +
        "ファイルが細かく分かれすぎていないか確かめ、src/lib/asset-headers.ts で対象を絞ってください。",
    );
  }
  const room = MAX_HEADER_RULES - core.length;
  return {
    headers: [...core, ...images.slice(0, room)].map((file) => `/_astro/${file}\n  Cache-Control: ${LONG_CACHE}\n`).join(""),
    skipped: images.slice(room),
  };
}

export function assetHeaders(): AstroIntegration {
  return {
    name: "asset-headers",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const root = fileURLToPath(new URL("_astro/", dir));
        const files = readdirSync(root, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
        const { headers, skipped } = buildAssetHeaders(files);
        // public/_headers を足したときに黙って上書きしないよう、既にあれば失敗させる。
        writeFileSync(new URL("_headers", dir), headers, { flag: "wx" });
        logger.info(`${headers.match(/^\//gm)?.length ?? 0} 件に長期キャッシュを設定`);
        if (skipped.length) logger.warn(`上限（${MAX_HEADER_RULES} 件）に入らない画像 ${skipped.length} 件は、長期キャッシュの対象外です`);
      },
    },
  };
}
