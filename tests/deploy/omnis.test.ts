import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// D-025。一覧の登録・原稿・画像の埋め込み文字列・公開 HTML・検索索引に、非公開の型番、回路定数、基板リポジトリ名、内部の決定番号、上流の PR 番号を含めない。
// 図の画素内に印刷された文字は別途目視で確認する。
const source = "src/content/native-guides/omnis";
const files = [
  "src/content/guides/omnis.json",
  ...readdirSync(source, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile()).map((item) => join(item.parentPath, item.name)),
  "dist/data/search-ja.json", "dist/data/search-en.json",
  "dist/guides/omnis/index.html", "dist/en/guides/omnis/index.html",
];
const forbidden = /BMD-|SHR-|PHR-|\bBM0\d|\bSM0\d|omnis-keyboard-\w|TPS\d|TLV\d|CAX_|\bC\d{5,}\b|\bD-\d+\b|\bPR\s*#\d+|(?<!%)\b\d+(?:\.\d+)?\s*(?:[kKMmµμnpPu]?Ω|[munpµμ]?F|[munpµμ]?H|[kKM]?ohms?|オーム|ファラド)(?![a-zA-Z0-9])/u;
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
  "4f52d5ee", "d460e90dc738", "25:12:37", "447.15", "01:00:44", "18.92 g", "00:57:23", "16.42 g", "07:47:56", "67.38", "00:46:52", "2.46 g",
  "424.40", "430.42", "29.25", "34.66", "6.20 mm",
  "bcc8c6a2", "a88fc29c2d70", "25:33:02", "449.58", "01:07:07", "21.59 g",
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
  /--(?:left-(?:upper-latch|corner(?:-keys)?)|right-ball-cup)-45c/u,
  /(?:位置|形|寸法)(?:へ|に)(?:移りました|変わりました|変えました)|斜面を設け|隙間を確保しました|交換はこの\s*\d+\s*点|実際の経路とは違/u,
  /無印の(?:電池)?蓋も|刻印(?:が入りました|(?:を|が)(?:加え|追加|欲し|ほし))/u,
  /\b(?:has|have|was|were) (?:moved|relocated|redesigned) (?:to|from)\b|\bonly these \d+ parts need replac|\bplain (?:battery )?lids? (?:still|can|also)\b|\b(?:add|added|adding) the (?:OMNIS )?engraving\b/iu,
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
  "--left-corner-keys-45c", "--right-ball-cup-45c", "下寄りの3点から次の位置へ移りました", "肩に斜面を設けた", "隙間を確保しました", "交換はこの3点です", "実際の経路とは違う",
  "左電池蓋に刻印が入りました", "無印の蓋も引き続き使えます", "刻印が欲しい場合だけ蓋を交換する", "刻印を加える場合", "The plain lid still fits", "to add the engraving",
  "The 3 support points have moved to these positions", "Only these 3 parts need replacing",
  "裾が0.36 mm短く", "The skirt is 0.36 mm shorter",
])("過去の版の言い回しとして見つける: %s", (text) => {
  expect(historyIn(text)).not.toEqual([]);
});
it.each([
  "組み立てたあとにスイッチを交換するとき", "それ以外は電池を新品に替える", "先に外した部品", "軸の幅を変えて作り直します", "キーの割り当てを変更する",
  "イノアックスリムフレックス（旧ロジャースイノアック）の SlimFlex（旧PORON）", "左右18個ずつの3キー",
  "whenever you replace a switch", "2 new AA alkaline cells", "the previous step", "SlimFlex (formerly PORON)", "The public web version", "a 40-key wireless split keyboard",
  "奥の0.10 mmと手前の0.36 mmを合わせて0.46 mm", "0.10 mm at the rear and 0.36 mm at the front",
  "支持球がすり減ったときや傷付いたときに交換します", "Replace a support ball when it is worn or damaged", "move the cup the last 8 mm square to the window",
  "右の電池蓋 right_battery_cap は無印なので", "OMNIS の文字の初層が乱れたとき、印刷に失敗したとき、爪を壊したとき", "the right lid (right_battery_cap.stl) is plain",
])("組立や保守のふつうの言葉は見逃す: %s", (text) => {
  expect(historyIn(text)).toEqual([]);
});

const JA = "dist/guides/omnis/index.html";
const EN = "dist/en/guides/omnis/index.html";
const plain = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const rowsOf = (file: string) => [...readFileSync(file, "utf8").matchAll(/<tr[ >][\s\S]*?<\/tr>/g)]
  .map(([row]) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => plain(cell)));
/** 見出しの次から、次の見出しまでの本文。 */
function sectionOf(file: string, id: string) {
  const [, body] = readFileSync(file, "utf8").split(new RegExp(`<h[23][^>]* id="${id}"[\\s\\S]*?</h[23]>`));
  return plain(body.split(/<h[23][ >]/)[0]);
}

it.each([[JA, "合計", "1台で33個"], [EN, "Total", "33 per keyboard"]])("公開 HTML に、ネジ左24・右17・計41本とインサート左20・右13・計33個がそろう %s", (file, total, inserts) => {
  const rows = rowsOf(file).filter(([first]) => first === total).map((row) => row.filter(Boolean).slice(1));
  expect(rows).toContainEqual(["24", "17", "41"]);
  expect(rows).toContainEqual(["20", "13", inserts]);
});

it.each([JA, EN])("公開資料へのリンクは、出典と同じコミットだけを指す %s", (file) => {
  const commits = (path: string, pattern: RegExp) => [...new Set([...readFileSync(path, "utf8").matchAll(pattern)].map(([, commit]) => commit))];
  expect(commits(file, /e-sp9\/omnis-keyboard\/(?:blob|tree|raw|commit)\/([^/"#?]+)/g)).toEqual(["0c1fb73b25fc3082d6ca336c737d2646f32796ab"]);
  expect(commits(`${source}/guide.yaml`, /omnis-keyboard@(\w+)/g)).toEqual(["0c1fb73b"]);
  expect(readFileSync(`${source}/guide.yaml`, "utf8")).toContain("一式の指紋 131cbdcfbe4c");
});

it.each([
  [JA, "合計", ["ブラック", "コットンホワイト"], ["左423.89 g", "右433.32 g"]],
  [EN, "Total", ["black", "cotton white"], ["423.89 g", "433.32 g"]],
])("本体の2色、印刷の見積もり、左コーナーのキーの寸法がそろう %s", (file, total, colors, masses) => {
  const text = plain(readFileSync(file, "utf8"));
  for (const word of [...colors, ...masses]) expect(text).toContain(word);
  const rows = rowsOf(file);
  expect(rows).toContainEqual([total, "25:41:44", "453.14 g"]);
  const estimate = (plate: string) => rows.find(([name, time]) => name.startsWith(plate) && /^\d\d:\d\d:\d\d$/.test(time))?.slice(1);
  expect(["03c", "04a", "05", "06"].map(estimate)).toEqual([["01:15:49", "25.15 g"], ["01:00:42", "18.83 g"], ["01:14:44", "19.45 g"], ["07:51:02", "66.87 g"]]);
  const size = (stl: string) => rows.find(([name]) => name === stl)?.at(-1);
  expect(size("keycap_voice.stl")).toContain("28.25 × 15.50 mm");
  expect(size("keycap_macro.stl")).toMatch(/33\.72 × 15\.56 mm.*5\.92 mm/);
});

it.each([
  [JA, ["外周へ水平に押し込みます", "約41°斜め上に押し込みます"], ["直径0.60 mm", "中心へ水平に", "約41°斜め下に押します"]],
  [EN, ["horizontally outward along the floor", "about 41° upward from horizontal"], ["0.60 mm", "horizontally toward the center", "about 41° downward"]],
])("右カップの支持球は、下中央を水平に、奥の左右を約41°で圧入し、交換では逆へ押し出す %s", (file, press, push) => {
  const [fit, replace] = [sectionOf(file, "phase-1-3"), sectionOf(file, "phase-5-9")];
  for (const word of ["(0, −28.88, 15.10) mm", "(±18.87, −1.01, 34.50) mm", ...press]) expect(fit).toContain(word);
  for (const word of push) expect(replace).toContain(word);
});

it.each([
  [JA, "左の電池蓋", ["外面を下に", "3.70 mm", "0.20 mm", "右の電池蓋 right_battery_cap は無印"], ["OMNIS の刻印があり", "は無印です", "底のネジ3本とゴム足は外しません", "負極から斜めに", "くぼみ側の爪2本を斜めに掛け"]],
  [EN, "1 left battery lid", ["outer face down", "3.70 mm", "0.20 mm", "right_battery_cap, is plain"], ["is engraved with OMNIS", "is plain", "Leave the 3 base screws and the rubber feet in place", "negative end first", "Hook the 2 clips on the dimple side"]],
])("左の電池蓋の刻印、1個だけの印刷、電池の交換手順がそろう %s", (file, lid, print, change) => {
  for (const word of print) expect(sectionOf(file, "print")).toContain(word);
  for (const word of change) expect(sectionOf(file, "phase-5-4")).toContain(word);
  expect(rowsOf(file).find(([name]) => name.startsWith(lid))?.slice(2)).toEqual(["00:14:01", "3.38 g"]);
  expect(sectionOf(file, "reprints")).toMatch(/--plate-keys .*--left-battery-cap-45c .*--voice-journal /);
});

it.each([JA, EN])("ウエイトは7区画の個数・高さ・上限と、4段階の累計がそろう %s", (file) => {
  const rows = rowsOf(file);
  const pockets = rows.filter(([id]) => /^[LR]\d$/.test(id));
  expect(pockets.map(([id, , , weights, height, limit]) => [id, ...weights.match(/\d+/g)!.map(Number), parseFloat(height), parseFloat(limit)])).toEqual([
    ["L1", 9, 45, 34.2, 39.3], ["L2", 9, 45, 34.2, 56.6], ["L3", 9, 45, 34.2, 36.8], ["L4", 8, 40, 30.4, 55.2],
    ["R1", 8, 40, 30.4, 33.1], ["R2", 8, 40, 30.4, 36.8], ["R3", 4, 20, 15.2, 17.9],
  ]);
  const sum = (side: string) => pockets.filter(([id]) => id.startsWith(side)).reduce((total, row) => total + parseInt(row[3]), 0);
  expect([sum("L"), sum("R")]).toEqual([35, 20]);
  expect(rows.filter(([layer]) => /^(?:Layers? \d|\d(?:〜\d)?段目)/.test(layer)).map((row) => row.slice(1, 5).map((cell) => parseInt(cell))))
    .toEqual([[4, 4, 3, 3], [12, 16, 9, 12], [16, 32, 8, 20], [3, 35, 0, 20]]);
  for (const figure of ["weight-map", "weight-steps"]) expect(readFileSync(file, "utf8")).toContain(`id="figure-${figure}"`);
});
