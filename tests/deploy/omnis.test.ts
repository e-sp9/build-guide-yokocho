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

// Omnis のガイドは REV.0 だけを案内する。過去の版との比較、旧基板との混用の注意、版の差し替えの案内を残さない。
// 吸音材のメーカーと商品の旧称は、部品を探す手がかりなので対象から外す。
// 図の画素内に印刷された文字は別途目視で確認する。
const history = [
  /旧(?!(?:<[^>]*>)*(?:ロジャースイノアック|PORON))/u,
  /前の版|以前の(?:版|基板|ケース|プレート|設計|回路|04)|従来の|新しい(?:版|基板|ケース|プレート|設計|回路|STL|0\d)/u,
  /3\s*キー(?:版|だった|の(?:版|基板|コーナー))|(?:39|40)\s*キー版|非互換|カップのバージョン/u,
  /\b(?:old|older|earlier|previous|prior|former|legacy|new)\s+(?:[\w-]+\s+)?(?:versions?|revisions?|designs?|circuits?|boards?|cases?|plates?|cups?|0\d[a-z]?)\b/iu,
  /\b(?:3|three)-key\b|\b(?:39|40)-key version\b|\b(?:3|three) keys on the left corner\b|\bcup version\b/iu,
  /\bincompatible with\b|\b(?:upgrad|migrat)(?:e|ing) from\b/iu,
  /--left-(?:upper-latch|corner)-45c/u,
  /0\.36\s*mm\s*(?:短|shorter\b)/iu,
];
const historyIn = (text: string) => history.flatMap((pattern) => text.match(pattern)?.[0] ?? []);
/** alt などの属性も読むために元の文字列を残し、太字やタグで区切られた語句は続けて読む。隣のセルや段落の語とつながると語末を見落とすので、その終わりでは改行する。検索索引は全機種ぶんなので、Omnis の行だけを取り出す。 */
function omnisText(file: string) {
  const text = readFileSync(file, "utf8");
  if (!file.startsWith("dist/data/")) return `${text}\n${text.replace(/<\/(?:h\d|li|p|t[dh])>/g, "\n").replace(/<[^>]*>|[*`]/g, "")}`;
  const { guides, sections } = JSON.parse(text) as Record<"guides" | "sections", [string, ...unknown[]][]>;
  const rows = [guides, sections].map((list) => list.filter(([id]) => id === "omnis"));
  expect(rows.map((list) => list.length > 0)).toEqual([true, true]);
  return JSON.stringify(rows);
}
it.each(["src/content/guides/omnis.json", ...pages])("過去の版との比較や差し替えの案内を残さない %s", (file) => {
  expect(historyIn(omnisText(file))).toEqual([]);
});
it.each([
  "旧版", "旧 3 キー", "旧3キー", "前の版", "旧回路の基板には書き込まないでください", "左コーナーが3キーだった", "丸い基板押さえを使う以前の版",
  "新しい04b、背当て板、かんぬきがそろっているとき", "40キー版のケース", "カップのバージョン",
  "older version", "previous version", "legacy version", "old 3-key", "three-key corner", "the earlier version, which had 3 keys on the left corner",
  "Do not flash earlier circuits", "on the earlier 04a", "the new 04b", "the 40-key version", "the cup version", "--left-corner-45c",
  "裾が0.36 mm短く", "The skirt is 0.36 mm shorter",
])("過去の版の言い回しとして見つける: %s", (text) => {
  expect(historyIn(text)).not.toEqual([]);
});
it.each([
  "組み立てたあとにスイッチを交換するとき", "それ以外は電池を新品に替える", "先に外した部品", "軸の幅を変えて作り直します", "キーの割り当てを変更する",
  "イノアックスリムフレックス（旧ロジャースイノアック）の SlimFlex（旧PORON）", "左右18個ずつの3キー",
  "whenever you replace a switch", "2 new AA alkaline cells", "the previous step", "SlimFlex (formerly PORON)", "The public web version", "a 40-key wireless split keyboard",
  "奥の0.10 mmと手前の0.36 mmを合わせて0.46 mm", "0.10 mm at the rear and 0.36 mm at the front",
])("組立や保守のふつうの言葉は見逃す: %s", (text) => {
  expect(historyIn(text)).toEqual([]);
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
