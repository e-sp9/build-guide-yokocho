import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// D-025。一覧の登録・原稿・画像の埋め込み文字列・公開 HTML・検索索引に、非公開の型番、回路定数、基板リポジトリ名、内部の決定番号を含めない。
// 図の画素内に印刷された文字は別途目視で確認する。
const source = "src/content/native-guides/omnis";
const files = [
  "src/content/guides/omnis.json",
  ...readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile()).map((item) => join(item.parentPath, item.name)),
  "dist/data/search-ja.json", "dist/data/search-en.json",
  "dist/guides/omnis/index.html", "dist/en/guides/omnis/index.html",
];
const forbidden = /BMD-|SHR-|PHR-|\bBM0\d|\bSM0\d|omnis-keyboard-\w|TPS\d|TLV\d|CAX_|\bC\d{5,}\b|\bD-\d{3}\b|(?<!%)\b\d+(?:\.\d+)?\s*(?:[kKMmµμnpPu]?Ω|[munpµμ]?F|[munpµμ]?H|[kKM]?ohms?|オーム|ファラド)(?![a-zA-Z0-9])/u;
it.each(files)("Omnis の公開範囲を守る %s", (file) => {
  const bytes = readFileSync(file);
  // VP8 の圧縮データでは 9F などのバイト列が偶然現れる。画像の文字はメタデータから検査する。
  if (file.endsWith(".webp")) {
    for (let i = 12; i + 8 <= bytes.length;) {
      const length = bytes.readUInt32LE(i + 4);
      if (!["VP8 ", "VP8L", "ALPH"].includes(bytes.toString("ascii", i, i + 4))) {
        expect(forbidden.test(bytes.toString("utf8", i + 8, i + 8 + length))).toBe(false);
      }
      i += 8 + length + (length % 2);
    }
  } else expect(forbidden.test(bytes.toString("utf8"))).toBe(false);
});

// 版を上げたときに、前の版の値と部品名を原稿、公開 HTML、検索索引のどこにも残さない。
const pages = files.filter((file) => !file.endsWith(".webp") && file !== "src/content/guides/omnis.json");
const stale = [
  "07ce7a7", "0837df419892", "left_corner_washer", "筒状", "tubular",
  "インサート32個", "32個の圧入", "32 inserts", "計40本", "ネジ40本", "40 screws", "forty screws",
  "25:01:48", "444.59", "421.88", "430.44",
];
it.each(pages)("前の版の値と部品名を残さない %s", (file) => {
  const text = readFileSync(file, "utf8");
  expect(stale.filter((word) => text.includes(word))).toEqual([]);
});

it.each([
  ["dist/guides/omnis/index.html", "合計", "1台で33個"],
  ["dist/en/guides/omnis/index.html", "Total", "33 per keyboard"],
])("公開 HTML に、ネジ左24・右17・計41本とインサート左20・右13・計33個がそろう %s", (file, total, inserts) => {
  const rows = [...readFileSync(file, "utf8").matchAll(/<tr[ >][\s\S]*?<\/tr>/g)]
    .map(([row]) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => cell.replace(/<[^>]*>/g, "").trim()))
    .filter(([first]) => first === total).map((row) => row.filter(Boolean).slice(1));
  expect(rows).toContainEqual(["24", "17", "41"]);
  expect(rows).toContainEqual(["20", "13", inserts]);
});
