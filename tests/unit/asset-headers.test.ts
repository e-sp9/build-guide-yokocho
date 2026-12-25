import { describe, expect, it } from "vitest";
import { LONG_CACHE, MAX_HEADER_RULES, buildAssetHeaders } from "../../src/lib/asset-headers";

const css = (n: number) => Array.from({ length: n }, (_, i) => `Page.${String(i).padStart(8, "0")}.css`);

describe("長期キャッシュの _headers", () => {
  it("ハッシュ付きのファイルを 1 件ずつ書き、名前にハッシュのないファイルは含めない", () => {
    const headers = buildAssetHeaders([
      "Layout.x_BxuyRK.css",
      "GuideBrowser.astro_astro_type_script_index_0_lang.B3Acmzgq.js",
      "fig-10-base-closure-screws.Czoz_Wx-_Z1fFQ2h.webp",
      "fonts/geist.DjL33-gN.woff2",
      "logo.svg",
      "fonts",
      "with space.DjL33-gN.css",
    ]);
    expect(headers).toBe(
      [
        "GuideBrowser.astro_astro_type_script_index_0_lang.B3Acmzgq.js",
        "Layout.x_BxuyRK.css",
        "fig-10-base-closure-screws.Czoz_Wx-_Z1fFQ2h.webp",
        "fonts/geist.DjL33-gN.woff2",
      ]
        .map((file) => `/_astro/${file}\n  Cache-Control: ${LONG_CACHE}\n`)
        .join("")
    );
    expect(headers).not.toContain("*");
  });

  it("Cloudflare の上限ちょうどまで受け付け、超えたら件数を示してビルドを止める", () => {
    expect(buildAssetHeaders(css(MAX_HEADER_RULES)).match(/^\//gm)).toHaveLength(100);
    expect(() => buildAssetHeaders(css(MAX_HEADER_RULES + 1))).toThrow(/101 件.*上限（100 件）/);
  });
});
