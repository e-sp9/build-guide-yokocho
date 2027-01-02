import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { parseGuideYaml } from "../../src/lib/native-guide/yaml";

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
  "0c1fb73b", "131cbdcfbe4c", "25:41:44", "453.14", "423.89", "433.32", "02:02:21", "02:16:47", "69.18 g", "01:00:42", "18.83 g",
  "01:02:01", "17.13 g", "07:51:02", "66.87 g", "00:44:21", "2.21 g", "15.50 mm", "15.56", "--voice-journal",
  "75d37c6e", "2a516f177bb4", "26:13:36", "452.97", "433.31", "01:14:44", "19.45 g",
  "69点", "30種類", "31種類になります", "69 parts", "30 STL files", "31 STL files.",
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
  /--left-(?:upper-latch|corner-keys)-45c/u,
  /(?:位置|形|寸法)(?:へ|に)(?:移りました|変わりました|変えました)|斜面を設け|隙間を確保しました|交換はこの\s*\d+\s*点|実際の経路とは違/u,
  /無印の(?:電池)?蓋も|刻印(?:が入りました|(?:を|が)(?:加え|追加|欲し|ほし))/u,
  /\b(?:has|have|was|were) (?:moved|relocated|redesigned) (?:to|from)\b|\bonly these \d+ parts need replac|\bplain (?:battery )?lids? (?:still|can|also)\b|\b(?:add|added|adding) the (?:OMNIS )?engraving\b/iu,
  /0\.36\s*mm\s*(?:短|shorter\b)/iu,
  /肩の穴をふさ|裾を延ば|0\.51\s*mm\s*(?:低|深|lower\b|deeper\b)|平らなつまみ[もで]|(?:表示|刻印)を付ける場合|交換用|干渉するため交換|から変更し/u,
  /爪の間に(?:圧入|押し込)|支持球[^。]{0,20}(?:を圧入|を押し出)|水平に押し込みます|約\s*41\s*°|硬鋼|クリープ|抜け止めを(?:追加|加え)|試作\s*T\d|くぼみを埋め|カップは(?:使わ|不要)|(?:ベゼル|カップ)は再利用/u,
  /\babout 41\s*°|\bhardened(?: steel)? pin\b|\bsupport balls? (?:is|are) pressed\b|\bpress(?:ing)? (?:the |each |a )?support balls?\b|\bpush(?:ing)? (?:the |each |a )?support balls? out\b|\bcreep\b|\breuse the (?:bezel|cup)\b|\bprototype T\d/iu,
  /\bflat (?:knob|slider)s? (?:still|can|also)\b|\breplacement (?:bases?|plates?|sliders?|04a|03[ab])\b|\bto add the (?:ON|power) marks?\b|\bskirts? (?:was|were|has been|have been) extended\b|\bholes? in (?:the|both) shoulders (?:was|were|has been|have been)\b/iu,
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
  "Do not flash earlier circuits", "on the earlier 04a", "the new 04b", "the 40-key version", "the cup version",
  "--left-corner-keys-45c", "--left-upper-latch-45c", "下寄りの3点から次の位置へ移りました", "肩に斜面を設けた", "隙間を確保しました", "交換はこの3点です", "実際の経路とは違う",
  "左電池蓋に刻印が入りました", "無印の蓋も引き続き使えます", "刻印が欲しい場合だけ蓋を交換する", "刻印を加える場合", "The plain lid still fits", "to add the engraving",
  "The 3 support points have moved to these positions", "Only these 3 parts need replacing",
  "裾が0.36 mm短く", "The skirt is 0.36 mm shorter",
  "両肩の穴をふさぎ、裾を延ばした", "皿の中央が約0.51 mm低く", "平らなつまみも使えます", "表示を付ける場合は 03a と 03b を交換", "交換用の04a",
  "支持球を爪の間に圧入します", "支持球3個を圧入する", "外周へ水平に押し込みます", "約41°斜め上に押し込みます", "直径0.60 mmの硬鋼ピン", "支持球を押し出す", "爪がクリープで緩む", "抜け止めを追加した", "ベゼルは再利用", "試作 T3",
  "about 41° upward from horizontal", "a 0.60 mm hardened steel pin", "Press the support balls into the cup", "Push the support ball out", "reuse the bezel",
  "A flat knob also works", "a replacement 04a", "to add the ON mark", "the holes in both shoulders were closed",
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
  "--right-ball-cup-45c", "カップかカバーの印刷に失敗したときや、壊したとき", "支持球3個は圧入済みインサートの隣の袋に入っています", "押し込む必要はありません", "支持球を取り出して拭くか、交換する", "Take the support ball out and wipe it", "No pushing is needed",
  "--left-corner-45c", "--left-corner-keycaps-45c", "片方の肩が0.42 mm低くなっています", "a shoulder that is 0.42 mm lower", "電池の交換は蓋の開け閉めから",
])("組立や保守のふつうの言葉は見逃す: %s", (text) => {
  expect(historyIn(text)).toEqual([]);
});

const JA = "dist/guides/omnis/index.html";
const EN = "dist/en/guides/omnis/index.html";
const plain = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const tableRows = (html: string) => [...html.matchAll(/<tr[ >][\s\S]*?<\/tr>/g)]
  .map(([row]) => [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => plain(cell)));
const rowsOf = (file: string) => tableRows(readFileSync(file, "utf8"));
/** 見出しの次から、次の見出しまでの本文。 */
function htmlOf(file: string, id: string) {
  const [, body] = readFileSync(file, "utf8").split(new RegExp(`<h[23][^>]* id="${id}"[\\s\\S]*?</h[23]>`));
  return body.split(/<h[23][ >]/)[0];
}
const sectionOf = (file: string, id: string) => plain(htmlOf(file, id));
/** 図の ID、配信する画像、代替文、寸法、説明。 */
const figuresOf = (file: string) => [...readFileSync(file, "utf8").matchAll(/<figure[^>]* id="figure-([^"]+)"[\s\S]*?<\/figure>/g)].map(([figure, id]) => {
  const attr = (name: string) => figure.match(new RegExp(`<img [^>]*\\b${name}="([^"]*)"`))?.[1] ?? "";
  return { id, src: attr("src"), alt: attr("alt"), width: Number(attr("width")), height: Number(attr("height")), caption: plain(figure.match(/<figcaption[\s\S]*<\/figcaption>/)?.[0] ?? "") };
});
/** 節の最初の番号付きの手順。 */
const stepsOf = (file: string, id: string) => [...htmlOf(file, id).split("</ol>")[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, step]) => plain(step));

it.each([[JA, "合計", "1台で33個"], [EN, "Total", "33 per keyboard"]])("公開 HTML に、ネジ左24・右17・計41本とインサート左20・右13・計33個がそろう %s", (file, total, inserts) => {
  const rows = rowsOf(file).filter(([first]) => first === total).map((row) => row.filter(Boolean).slice(1));
  expect(rows).toContainEqual(["24", "17", "41"]);
  expect(rows).toContainEqual(["20", "13", inserts]);
});

it.each([JA, EN])("公開資料へのリンクは、出典と同じコミットだけを指す %s", (file) => {
  const commits = (path: string, pattern: RegExp) => [...new Set([...readFileSync(path, "utf8").matchAll(pattern)].map(([, commit]) => commit))];
  expect(commits(file, /e-sp9\/omnis-keyboard\/(?:blob|tree|raw|commit)\/([^/"#?]+)/g)).toEqual(["ff8668bec450e2fe16cc01de947d12e0d21c1fc0"]);
  expect(commits(`${source}/guide.yaml`, /omnis-keyboard@(\w+)/g)).toEqual(["ff8668be"]);
  expect(readFileSync(`${source}/guide.yaml`, "utf8")).toContain("本体31種類、一式の指紋 4c046b25a50c");
});

it.each([
  [JA, "合計", ["ブラック", "コットンホワイト"], ["左423.71 g", "右432.97 g", "STLは31種類", "左手用の40点と右手用の32点を合わせて72点", "3MFは13枚、STLは32種類"]],
  [EN, "Total", ["black", "cotton white"], ["423.71 g", "432.97 g", "31 STL files across 12 plates", "72 parts, 40 for the left hand and 32 for the right", "13 3MF files and 32 STL files"]],
])("本体の2色、印刷の見積もり、左コーナーのキーの寸法がそろう %s", (file, total, colors, masses) => {
  const text = plain(readFileSync(file, "utf8"));
  for (const word of [...colors, ...masses]) expect(text).toContain(word);
  const rows = rowsOf(file);
  expect(rows).toContainEqual([total, "26:35:49", "455.26 g"]);
  const plates = rows.filter(([name, time]) => /^0\d[a-c]? /.test(name) && /^\d\d:\d\d:\d\d$/.test(time)).map(([name, ...rest]) => [name.split(" ")[0], ...rest]);
  expect(plates).toEqual([
    ["01a", "03:21:29", "63.78 g"], ["01b", "03:03:47", "60.69 g"], ["02a", "01:03:26", "22.36 g"], ["02b", "01:03:32", "22.36 g"],
    ["03a", "02:02:49", "63.76 g"], ["03b", "02:17:00", "69.17 g"], ["03c", "01:15:49", "25.15 g"],
    ["04a", "01:01:04", "18.60 g"], ["04b", "00:26:04", "3.58 g"], ["04c", "01:02:03", "17.12 g"],
    ["05", "01:36:57", "21.74 g"], ["06", "08:21:49", "66.95 g"],
  ]);
  const tray = sectionOf(file, "keycap-tray");
  for (const word of ["02:18:02", "51.59 g"]) expect(tray).toContain(word);
  const size = (stl: string) => rows.find(([name]) => name === stl)?.at(-1);
  expect(size("keycap_voice.stl")).toContain("28.25 × 15.627 mm");
  expect(size("keycap_macro.stl")).toMatch(/33\.72 × (?:横)?15\.521 mm.*5\.92 mm/);
});

it.each([
  [JA, ["下中央", "奥の右", "奥の左"], ["反時計回りに53°", "時計回りに53°"],
    [["ブリムと糸", "削らないでください"], ["支持球を1個置きます", "押し込む必要はありません"], ["4つの耳", "庇の間"], ["U字の切り欠きにピンセット", "舌だけ"], ["53°回します", "庇の下", "作業を中止します"], ["突起が溝に入ってロック"], ["両側のレールが庇の下", "裏返しても球が落ちなければ"]],
    [["大球とベゼルを外して", "ケースに付けたままカバーを外さないで"], ["トレーの上", "U字の切り欠きにピンセット", "舌だけ"], ["取り付けと逆の向き", "53°回します"], ["真上に外し", "支持球を取り出します"], ["拭きます", "新しい球"], ["カバーを53°回して", "ロックします", "裏返しても球が落ちない"], ["大球とベゼルを外します", "下中央の支持球を下にしてカップを底から入れ", "最後の8 mmは窓に垂直"]],
    ["先の細いピンセット", "平らな面を、直径55 mmの球"]],
  [EN, ["Lower center", "Rear right", "Rear left"], ["53° counterclockwise", "53° clockwise"],
    [["brim", "Do not file"], ["set 1 support ball in it", "No pushing is needed"], ["its 4 tabs", "between the hooks"], ["tweezers in the U-shaped notch", "only the center tongue"], ["turn the keeper 53°", "under the ledges", "Stop if you feel strong resistance"], ["drops into the slot and locks"], ["both rails are under the ledges", "no ball falls out"]],
    [["Remove the big ball and bezel", "Do not remove a keeper while the cup is in the case"], ["Over the tray", "U-shaped notch", "only the center tongue"], ["direction opposite to fitting", "53°"], ["lift the keeper straight off", "take out the support ball"], ["Wipe the ball", "use a new one"], ["53° to lock it", "no ball falls out"], ["remove the big ball and bezel", "lower center support ball at the bottom", "last 8 mm square to the window"]],
    ["fine-tip tweezers", "Turn the flat face toward the 55 mm ball"]],
])("右カップの支持球は、カバー3個を53°回してロックし、外すときは3か所とも逆へ53°回す %s", (file, places, [ccw, cw], fit, remove, [tweezers, face]) => {
  const section = sectionOf(file, "phase-1-3");
  for (const word of ["right_ball_cup", "right_ball_keeper", "3.00 mm", "1.04 mm", tweezers, face]) expect(section).toContain(word);
  expect(tableRows(htmlOf(file, "phase-1-3")).slice(1)).toEqual([[places[0], ccw, cw], [places[1], ccw, cw], [places[2], cw, ccw]]);
  for (const [id, steps] of [["phase-1-3", fit], ["phase-5-9", remove]] as const) {
    const found = stepsOf(file, id);
    expect(found).toHaveLength(steps.length);
    steps.forEach((words, i) => words.forEach((word) => expect(found[i], `${id} ${i + 1}`).toContain(word)));
  }
  for (const id of ["chapter-4", "phase-5-9"]) expect(sectionOf(file, id), id).toContain(tweezers);
  for (const id of ["support-balls", "ball-replace"]) expect(figuresOf(file).find((figure) => figure.id === id)?.alt).toContain("53°");
});

it.each([
  [JA, "左の電池蓋", ["外面を下に", "3.70 mm", "0.20 mm", "右の電池蓋 right_battery_cap は無印"], ["OMNIS の刻印があり", "は無印です", "底のネジ3本とゴム足は外しません", "負極から斜めに", "くぼみ側の爪2本を斜めに掛け"]],
  [EN, "1 left battery lid", ["outer face down", "3.70 mm", "0.20 mm", "right_battery_cap, is plain"], ["is engraved with OMNIS", "is plain", "Leave the 3 base screws and the rubber feet in place", "negative end first", "Hook the 2 clips on the dimple side"]],
])("左の電池蓋の刻印、1個だけの印刷、電池の交換手順がそろう %s", (file, lid, print, change) => {
  for (const word of print) expect(sectionOf(file, "print")).toContain(word);
  for (const word of change) expect(sectionOf(file, "phase-5-4")).toContain(word);
  expect(rowsOf(file).find(([name]) => name.startsWith(lid))?.slice(2)).toEqual(["00:14:01", "3.38 g"]);
});

it.each([JA, EN])("単体で印刷する3MFは、見積もりの表とコマンドが同じ順に並び、全層45 °Cの設定がそろう %s", (file) => {
  const reprints = sectionOf(file, "reprints");
  const estimates = rowsOf(file).filter((row) => row.length === 4 && /^\d\d:\d\d:\d\d$/.test(row[2])).map((row) => row.slice(2));
  expect(estimates).toEqual([
    ["00:08:38", "0.20 g"], ["00:14:01", "3.38 g"], ["01:11:22", "4.52 g"], ["01:09:20", "20.41 g"],
    ["01:29:56", "18.22 g"], ["02:15:55", "69.20 g"], ["02:33:48", "74.83 g"], ["00:09:15", "0.36 g"], ["00:21:02", "3.43 g"],
  ]);
  expect(reprints.match(/--[a-z0-9-]+/g)).toEqual([
    "--plate-keys", "--left-battery-cap-45c", "--left-corner-keycaps-45c", "--left-corner-45c", "--right-ball-cup-45c", "--rear-power-45c", "--rear-power-test-45c",
  ]);
  for (const word of ["Smooth PEI Plate / High Temp Plate", "PolyTerra PLA", "45 °C", "220 °C", "0.08 mm", "0.12 mm", "30 mm/s", "03L·R USB"]) expect(reprints).toContain(word);
});

it.each([
  [JA, "初層だけを同心パターン", ["電源スライダーを4個", "2個は予備"],
    [["0.42 mm低く", "高い肩を I（ON）側", "低い肩を O（OFF）側"], ["二股の腕を上にして", "内側から"], ["裏面を下に", "水平に", "位置決めピン2本"], ["M2×5 を2本ずつ", "USB-Cと電池を外したまま", "O（OFF）側に戻します"]],
    ["USB-Cから離して I 側へ動かすとON", "USB-Cに寄せて O 側へ動かすとOFF"],
    [["右", "左"], ["左。窓の下に I の刻印", "右。窓の下に O の刻印"], ["正しく読める ON ▶ の矢印の先", "矢印と反対の側"]]],
  [EN, "concentric pattern on the first layer only", ["4 power sliders", "2 of each are spares"],
    [["0.42 mm lower", "tall shoulder toward I (ON)", "low shoulder toward O (OFF)"], ["fork up", "from inside"], ["facing down", "horizontally", "2 locating pins"], ["2 M2×5 screws per board", "USB-C and cells disconnected", "return it to O (OFF)"]],
    ["away from USB-C to the I side for ON", "next to USB-C on the O side for OFF"],
    [["Right", "Left"], ["Left, with I engraved below the slot", "Right, with O engraved below the slot"], ["Where the arrow points, with ON ▶ reading upright", "The opposite side from the arrow"]]],
])("背面の電源は I 側がON、O 側がOFFで、段付きつまみの付け方と見る位置ごとの向きがそろう %s", (file, print, count, fit, use, views) => {
  for (const word of ["ON ▶", print]) expect(sectionOf(file, "print")).toContain(word);
  for (const word of count) expect(sectionOf(file, "chapter-3-1")).toContain(word);
  const steps = stepsOf(file, "phase-4-7");
  expect(steps[0]).toContain("rear_switch_slider.stl");
  fit.forEach((words, i) => words.forEach((word) => expect(steps[i]).toContain(word)));
  for (const word of use) expect(sectionOf(file, "power-switch")).toContain(word);
  const html = htmlOf(file, "power-switch");
  expect(tableRows(html).map((row) => row.slice(1))).toEqual([["ON", "OFF"], ...views]);
  expect(html).toContain('id="figure-rear-power"');
  for (const id of ["chapter-2", "phase-5-4", "phase-5-7"]) expect(htmlOf(file, id), id).toContain('href="#power-switch"');
});

it.each([
  [JA, ["斜めの両肩を上、低い側をドラムに向けて", "斜めに落とした上下の角が八角枠の奥側", "幅2.96 mm", "最大3.00 mm", "最大3.80 mm", "両端を交互に押し切り"], ["裏の爪4本", "かんぬきのつまみを指で上げ", "keycap_1u.stl", "ドラムが一周回る"]],
  [EN, ["low side toward the drum", "toward the rear side of the octagonal frame", "2.96 mm wide", "3.00 mm deep", "3.80 mm deep", "fully at one end and then the other"], ["all 4 rear clips", "raise the tab of the sliding latch", "keycap_1u.stl", "the drum turns a full revolution"]],
])("左コーナーは、大きいキー2個の両端を確かめ、八角枠とかんぬきを固定してから、クリックキーを付ける %s", (file, large, rest) => {
  const steps = stepsOf(file, "phase-4-3");
  for (const word of ["SK3", "keycap_voice.stl", "SK4", "keycap_macro.stl", ...large]) expect(steps[3]).toContain(word);
  rest.forEach((word, i) => expect(steps[4 + i]).toContain(word));
  expect(steps[5]).toContain("M2×6");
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

it("登録した図・画像ファイル・日英の公開 HTML が過不足なく対応する", () => {
  const registered = Object.entries(parseGuideYaml(readFileSync(`${source}/guide.yaml`, "utf8")).data!.figures)
    .map(([id, { file, width, height }]) => ({ id, file, width, height }));
  const [ja, en] = [JA, EN].map(figuresOf);
  expect(ja.length).toBeGreaterThanOrEqual(40);
  expect(en.map(({ id, src }) => [id, src])).toEqual(ja.map(({ id, src }) => [id, src]));
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  expect(ja.map(({ id, src, width, height }) => ({ id, file: src.replace(/^\/_astro\/([^.]+)\..+\.webp$/, "$1.webp"), width, height })).sort(byId)).toEqual(registered.sort(byId));
  expect(readdirSync(`${source}/images`).sort()).toEqual(registered.map(({ file }) => file).sort());
  for (const { src } of ja) expect(existsSync(`dist${src}`), src).toBe(true);
});

it.each([JA, EN])("どの図にも代替文と説明があり、ほかの図と重ならない %s", (file) => {
  const figures = figuresOf(file);
  for (const { id, alt, caption } of figures) expect([alt.trim(), caption], id).not.toContain("");
  for (const key of ["alt", "caption"] as const) expect(new Set(figures.map((figure) => figure[key])).size, key).toBe(figures.length);
});
