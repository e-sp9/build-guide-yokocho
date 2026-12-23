import { describe, expect, it } from "vitest";
import { renderOg } from "../../scripts/lib/og";
import { guideOgPath } from "../../src/i18n/utils";
import { wordmarkDots } from "../../src/lib/wordmark";

const guide = { name: "小人キー", designer: "五十川十一" };

describe("OGP", () => {
  it("日本語の既存 URL を維持し、英語用の画像を分ける", () => {
    expect(guideOgPath("ja", "keyball44")).toBe("/og/keyball44.png");
    expect(guideOgPath("en", "keyball44")).toBe("/og/en/keyball44.png");
  });

  it("全て大文字の長い機種名でも左右の余白を保つ", async () => {
    const image = await renderOg({ name: "CROSSARROW60", designer: "ムクネス" });
    const pixels = image.pixels;
    for (let y = 160; y < 460; y++) {
      const right = (y * image.width + 1120) * 4;
      const margin = pixels.subarray(right, right + 80 * 4);
      expect(margin.equals(Buffer.alloc(margin.length, Buffer.from("f7f7f5ff", "hex")))).toBe(true);
    }
  });

  it("共通・日英ガイドとも同じ紙色、スミ黒と赤い句点を使う", async () => {
    expect(wordmarkDots.filter((dot) => "fill" in dot)).toEqual([
      expect.objectContaining({ fill: "#D71921" }),
    ]);
    const site = await renderOg();
    const ja = await renderOg(guide, "ja");
    const en = await renderOg(guide, "en");
    for (const image of [site, ja, en]) {
      expect([image.width, image.height]).toEqual([1200, 630]);
      const pixels = image.pixels;
      expect(pixels.readUInt32BE(0)).toBe(0xf7f7f5ff);
      expect(pixels.includes(Buffer.from("111111ff", "hex"))).toBe(true);
      expect(pixels.includes(Buffer.from("d71921ff", "hex"))).toBe(true);
      expect(pixels.includes(Buffer.from("e85d04ff", "hex"))).toBe(false);
    }
    // 上のロゴ・機種名・設計者名は同じ。下部のサイト名だけ翻訳する。
    const footer = 1200 * 480 * 4;
    expect(ja.pixels.subarray(0, footer).equals(en.pixels.subarray(0, footer))).toBe(true);
    expect(ja.pixels.subarray(footer).equals(en.pixels.subarray(footer))).toBe(false);
  });
});
