import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractKeyCount } from "../../src/lib/key-count";
import { payloadEn, payloadJa } from "./fixtures";

describe("説明文に明記された本体のキー数", () => {
  it.each([
    ["44キーの分割キーボード。Keyball39/61系から変更。", "A 44-key split keyboard. Revised from Keyball39/61.", 44],
    ["１２キーのマクロパッド。", "A 12-key macropad.", 12],
    ["1キーのマクロパッド。", "A macropad with 1 key.", 1],
    ["104キーのキーボード。", "A 104-key keyboard.", 104],
    ["42キーの分割キーボード。", undefined, null],
    ["42キーの分割キーボード。", "A 44-key split keyboard.", null],
    ["Keyball39/61を参考にしたモデル。", "Based on Keyball39/61.", null],
    ["44キーの機種を参考にしたモデル。", "Based on a 44-key keyboard.", null],
    ["44キーのキーボードを参考にしたマクロパッド。", "A 44-key board inspired this macropad.", null],
    ["6キーのマクロパッド。", "A 6-key thumb cluster on a keyboard.", null],
    ["US配列63キーとJIS配列64キー。", "A 63-key US or 64-key JIS keyboard.", null],
    ["63キーのキーボード。JISは64キー。", "A 63-key keyboard.", null],
    ["63キーのキーボード。", "A 63-key keyboard. The JIS version has 64 keys.", null],
    ["42〜44キーのキーボード。", "A 44-key keyboard.", null],
    ["44キーのキーボード。", "A 42–44-key keyboard.", null],
    ["36/42キーの分割キーボード。", "A 36/42-key split.", null],
    ["最大50キーの分割キーボード。", "A 50-key split.", null],
    ["片側21キーの分割キーボード。", "A split keyboard with 21 keys per half.", null],
    ["3x6+3キーの分割キーボード。", "A 3-key thumb cluster on each half.", null],
    ["0キーのマクロパッド。", "A 0-key macropad.", null],
  ] as const)("%s / %s", (description, descriptionEn, count) => {
    expect(extractKeyCount({ description, descriptionEn })).toBe(count);
  });

  it.each([
    ["keyball44", 44], ["7skb", 63], ["armors", 17], ["kobito-key", 40],
    ["0xcb-1337", null], ["brutal60", null], ["quick17", null], ["mode-eighty-2022", null],
    ["corne-classic", null], ["geacon-equinox", null], ["geacon-solstice", null],
    ["unicorne", null], ["quick7", null], ["apiaster-choc", null],
  ] as const)("掲載データの型番に依存しない (%s)", (id, count) => {
    const path = new URL(`../../src/content/guides/${id}.json`, import.meta.url);
    expect(extractKeyCount(JSON.parse(readFileSync(path, "utf8")))).toBe(count);
  });

  it("両言語の検索データに同じ値を渡す", () => {
    for (const { guides } of [payloadJa, payloadEn]) {
      expect(guides.find((g) => g.id === "bdn9")?.keyCount).toBe(9);
      expect(guides.find((g) => g.id === "keyball44")?.keyCount).toBeNull();
    }
  });
});
