import { describe, expect, it } from "vitest";
import { LONG_CACHE, MAX_HEADER_RULES, buildAssetHeaders } from "../../src/lib/asset-headers";

const many = (n: number, name: string, extension: string) => Array.from({ length: n }, (_, i) => `${name}.${String(i).padStart(8, "0")}.${extension}`);
const pathsIn = (headers: string) => headers.match(/^\S.*$/gm) ?? [];

describe("長期キャッシュの _headers", () => {
  it("ハッシュ付きのファイルを 1 件ずつ、CSS・JavaScript・フォント・画像の順に入る形で書く", () => {
    const { headers, skipped } = buildAssetHeaders([
      "fig-10-base-closure-screws.Czoz_Wx-_Z1fFQ2h.webp",
      "Layout.x_BxuyRK.css",
      "GuideBrowser.astro_astro_type_script_index_0_lang.B3Acmzgq.js",
      "fonts/geist.DjL33-gN.woff2",
      "logo.svg",
      "with space.DjL33-gN.css",
    ]);
    expect(headers).toBe(
      [
        "GuideBrowser.astro_astro_type_script_index_0_lang.B3Acmzgq.js",
        "Layout.x_BxuyRK.css",
        "fonts/geist.DjL33-gN.woff2",
        "fig-10-base-closure-screws.Czoz_Wx-_Z1fFQ2h.webp",
      ]
        .map((file) => `/_astro/${file}\n  Cache-Control: ${LONG_CACHE}\n`)
        .join("")
    );
    expect(headers).not.toContain("*");
    expect(skipped).toEqual([]);
  });

  it("画像が増えて上限を超えても止まらず、CSS・JavaScript・フォントをすべて残す", () => {
    const core = [...many(8, "Page", "css"), ...many(3, "app", "js"), ...many(4, "zz-font", "woff2")];
    const images = many(130, "a-figure", "webp");
    const { headers, skipped } = buildAssetHeaders([...images, ...core]);
    const paths = pathsIn(headers);
    expect(paths).toHaveLength(MAX_HEADER_RULES);
    expect(paths.slice(0, core.length).sort()).toEqual(core.map((f) => `/_astro/${f}`).sort());
    expect(skipped).toEqual(images.slice(MAX_HEADER_RULES - core.length));
    expect(headers).not.toContain("*");
  });

  it("画像を除いても上限を超えるときだけ、件数を示してビルドを止める", () => {
    expect(pathsIn(buildAssetHeaders([...many(MAX_HEADER_RULES, "Page", "css"), ...many(1, "a", "webp")]).headers)).toHaveLength(100);
    expect(() => buildAssetHeaders(many(MAX_HEADER_RULES + 1, "Page", "css"))).toThrow(/101 件.*上限（100 件）/);
  });
});
