/** 変異テスト。正しいガイドを 1 か所だけ壊し、検査がその場所を、直し方つきで指すことを確かめる。 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkNativeGuide, type GuideFiles } from "../../src/lib/native-guide/check";
import { expandGuide, parseGuideMdx } from "../../src/lib/native-guide/expand";
import { readGuideFiles } from "../../src/lib/native-guide/files";
import type { GuideIssue } from "../../src/lib/native-guide/issue";
import { screwCounts } from "../../src/lib/native-guide/screw-counts";
import { toGithub, toText } from "../../scripts/lib/issue-format";

const omnis = readGuideFiles(join(import.meta.dirname, "../.."), "omnis");
type Draft = GuideFiles & { images: Map<string, Uint8Array>; others: string[] };
const copy = (): Draft => ({ ...omnis, texts: { ...omnis.texts }, images: new Map(omnis.images), others: [] });

type TextFile = keyof GuideFiles["texts"];
/** 最初に見つかった from を to に替え、変わった行の番号を返す。 */
function edit(guide: Draft, file: TextFile, from: string, to: string): number {
  const source = guide.texts[file]!;
  const at = source.indexOf(from);
  if (at < 0) throw new Error(`${file} に「${from}」がありません`);
  guide.texts[file] = source.slice(0, at) + to + source.slice(at + from.length);
  return source.slice(0, at).split("\n").length + (to.match(/^\n+/)?.[0].length ?? 0);
}

/** 期待するコードと、壊し方。line は指摘されるべき行（省くと行は問わない）。 */
type Mutation = [code: string, what: string, file: string, change: (g: Draft) => number | void];
const swap = (file: TextFile, from: string, to: string) => (g: Draft) => edit(g, file, from, to);
const Y = "guide.yaml";
const JA = "ja.mdx";
const EN = "en.mdx";

const MUTATIONS: Mutation[] = [
  // ---- 構造データ ----
  ["data/duplicate", "手順 ID の重複", Y, swap(Y, "  - id: case", "  - id: kit")],
  ["route/chapter", "開始する章を省略している", Y, (g) => { edit(g, Y, "start: phase-1", "start: swd"); }],
  ["route/chapter", "前工程に章以外を指定", Y, (g) => { edit(g, Y, "include: [ print, inserts ]", "include: [ print, keycaps ]"); }],
  ["yaml/syntax", "引用符の閉じ忘れ", Y, swap(Y, 'fit: { ja: SK1〜SK18、D23、電池線J1, en: "SK1–SK18, D23, battery J1" }', 'fit: { ja: SK1〜SK18、D23、電池線J1, en: "SK1–SK18, D23, battery J1 }')],
  ["yaml/alias", "エイリアスの書き間違い", Y, swap(Y, "    part: UC-0206\n    recount: [ base, plates, window-clamps, enc-retainer ]\n    source: *parts", "    part: UC-0206\n    recount: [ base, plates, window-clamps, enc-retainer ]\n    source: *part")],
  ["yaml/alias", "自分自身を含むエイリアス", Y, swap(Y, "status: prototype", "status: &loop [ *loop ]")],
  ["data/unknown-key", "項目名の書き間違い", Y, swap(Y, "screwMaker: WILCO", "screwMakr: WILCO")],
  ["data/no-source", "根拠の欠落", Y, swap(Y, "    part: UC-0206\n    recount: [ base, plates, window-clamps, enc-retainer ]\n    source: *parts", "    part: UC-0206")],
  ["data/source", "出典の種類がない", Y, swap(Y, "  right: 18\n  source: *readme", "  right: 18\n  source: README")],
  ["fact/approximate", "構造データの「約4」", Y, swap(Y, "    left: 4\n    right: 4", "    left: 約4\n    right: 4")],
  ["data/schema", "負の本数", Y, swap(Y, "    left: 4\n    right: 4", "    left: -4\n    right: 4")],
  ["data/duplicate", "締結箇所の ID の重複", Y, swap(Y, "  - id: usb-boards\n    screw", "  - id: plates\n    screw")],
  ["joint/unknown-screw", "登録していない長さのネジ", Y, swap(Y, "    screw: M2x6", "    screw: M2x10")],
  ["data/mixed-count", "左右に分かれた機種での total", Y, swap(Y, "    left: 3\n    right: 3", "    total: 6")],
  ["screw/unused", "使う場所のないネジ", Y, swap(Y, "  M2x6:\n    part: UC-0206\n    recount: [ base, plates, window-clamps, enc-retainer ]\n    source: *parts", "  M2x6:\n    part: UC-0206\n    recount: [ base, plates, window-clamps, enc-retainer ]\n    source: *parts\n  M2x8: { source: *parts }")],
  ["screw/recount", "再確認表の書き漏れ", Y, swap(Y, "recount: [ base, plates, window-clamps, enc-retainer ]", "recount: [ base, plates ]")],
  ["keys/boards", "基板ごとのキー数との食い違い", Y, swap(Y, "  right: 18\n  source", "  right: 17\n  source")],
  ["figure/focus", "拡大位置が画像の外", Y, swap(Y, "focus: [ 790, 680 ]", "focus: [ 790, 1001 ]")],
  ["figure/spot", "座標が画像の外", Y, swap(Y, "main-boards: [ 173, 326 ]", "main-boards: [ 1730, 326 ]")],
  ["figure/spot", "座標の締結箇所の書き間違い", Y, swap(Y, "      main-boards: [ 173, 326 ]", "      main-board: [ 173, 326 ]")],
  ["data/parity", "表の説明の日英で数が違う", Y, swap(Y, "19.0 × 11.6 × 3.8 mm, 5 g each", "19.0 × 11.6 × 3.3 mm, 5 g each")],
  ["data/unverified", "公開中のガイドに残った unverified", Y, swap(Y, "  right: 18\n  source: *readme", "  right: 18\n  source: unverified")],
  ["data/unverified", "公開中のガイドに残った未確認の一覧", Y, (g) => void (g.texts[Y] += "unverified:\n  - ダイヤルの重さ\n")],
  ["status/draft", "執筆中のままの公開", Y, swap(Y, "status: prototype", "status: draft")],
  ["data/parity", "表の説明の英語だけに、単語で書いたネジの本数がある", Y, swap(Y, "spec: { ja: Kailh Choc V2, en: Kailh Choc V2 }", 'spec: { ja: "M2×5 で固定", en: "Fixed with four M2×5 screws" }')],
  ["data/parity", "表の説明の日英でネジの本数が入れ替わる", Y, swap(Y, "spec: { ja: Kailh Choc V2, en: Kailh Choc V2 }", 'spec: { ja: "M2×5 が4本、M2×6 が2本", en: "2 M2×5 and 4 M2×6" }')],
  ["listing/keys", "一覧の説明とのキー数の違い", Y, (g) => void (g.listing = { description: "42キーの分割無線キーボード。", descriptionEn: "A 42-key wireless split keyboard." })],
  ["section/unknown", "目次の近道の行き先がない", Y, swap(Y, "troubleshooting: phase-5-7", "troubleshooting: phase-5-8")],
  ["silk/mismatch", "表の説明の刻印の書き間違い", Y, swap(Y, "place: { ja: \"`06R OPT`\"", "place: { ja: \"`06L OPT`\"")],

  // ---- 図と画像 ----
  ["image/missing", "リンク切れの画像", Y, (g) => void g.images.delete("fig-01-hero.webp")],
  ["image/changed", "座標を確かめたあとの画像の差し替え", Y, (g) => void g.images.set("fig-03a-screw-map.webp", omnis.images.get("fig-01-hero.webp")!)],
  ["figure/unused", "使っていない図の登録", Y, (g) => { edit(g, JA, '<Figure id="hero"', '<Figure id="boards"'); edit(g, EN, '<Figure id="hero"', '<Figure id="boards"'); }],
  ["image/format", "PNG の混入", "images/fig-01-hero.png", (g) => void g.images.set("fig-01-hero.png", new Uint8Array([0x89, 0x50, 0x4e, 0x47]))],
  ["image/format", "拡張子だけ WebP の画像", "images/fig-01-hero.webp", (g) => void g.images.set("fig-01-hero.webp", new Uint8Array(64))],
  ["image/heavy", "200 KB を超える画像", "images/fig-01-hero.webp", (g) => void g.images.set("fig-01-hero.webp", Buffer.concat([g.images.get("fig-01-hero.webp")!, Buffer.alloc(200 * 1024)]))],
  ["image/wide", "幅 2000 px を超える画像", "images/fig-01-hero.webp", (g) => {
    const wide = Buffer.alloc(30);
    wide.write("RIFF", 0); wide.write("WEBPVP8X", 8); wide.writeUIntLE(2399, 24, 3); wide.writeUIntLE(1499, 27, 3);
    g.images.set("fig-01-hero.webp", wide);
  }],
  ["image/unused", "使っていない画像の放置", "images/old.webp", (g) => void g.images.set("old.webp", omnis.images.get("fig-01-hero.webp")!)],
  ["figure/alt", "alt の欠落", JA, (g) => { g.texts[JA] = g.texts[JA]!.replace(/(<Figure id="hero") alt="[^"]*"/, "$1"); return 5; }],
  ["figure/alt", "空の alt", EN, (g) => { g.texts[EN] = g.texts[EN]!.replace(/(<Figure id="hero") alt="[^"]*"/, '$1 alt=""'); return 5; }],
  ["figure/unknown", "図の ID の書き間違い", JA, swap(JA, '<Figure id="screw-map"', '<Figure id="screw-mpa"')],
  ["figure/duplicate", "同じ図の 2 回掲載", JA, swap(JA, '<Figure id="screw-map"', '<Figure id="boards"')],
  ["figure/markdown", "Markdown で貼った画像", JA, swap(JA, "\n\n## 作業の流れ", "\n\n![完成図](./images/fig-01-hero.webp)\n\n## 作業の流れ")],
  ["figure/ref", "ない図への参照", JA, swap(JA, "閉じる前に図4と見比べて", "閉じる前に図15と見比べて")],

  // ---- 部品と組版 ----
  ["component/unknown", "許可していない部品", JA, swap(JA, "\n\n## 作業の流れ", "\n\n<Callout>注意</Callout>\n\n## 作業の流れ")],
  ["component/unknown", "部品名の書き間違い", EN, swap(EN, "<FactsTable of=\"screws\"", "<FactTable of=\"screws\"")],
  ["component/props", "定義していない属性", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joint="main-boards" count="4" />')],
  ["component/props", "属性名の書き間違い", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joints="main-boards" />')],
  ["component/props", "表の名前の書き間違い", JA, swap(JA, '<FactsTable of="screws"', '<FactsTable of="screw"')],
  ["component/place", "文中に置いた表", JA, swap(JA, "底面を閉じるネジは", '底面を閉じる <FactsTable of="screws" /> ネジは')],
  ["joint/unknown", "締結箇所の書き間違い", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joint="main-board" />')],
  ["joint/duplicate", "同じ締結箇所を 2 回数える <Screws>", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joint="main-boards main-boards" />')],
  ["screw/mixed", "長さの違うネジの混在", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joint="main-boards plates" />')],
  ["ui/raw-html", "装飾の HTML", JA, swap(JA, "\n\n## 作業の流れ", "\n\n<div>囲み</div>\n\n## 作業の流れ")],
  ["ui/style", "インラインの style", JA, swap(JA, "底面を閉じるネジは", '底面を<span style="color:red">閉じる</span>ネジは')],
  ["ui/import", "本文の import", JA, swap(JA, "\n\n## 作業の流れ", '\n\nimport Card from "./Card.astro"\n\n## 作業の流れ')],
  ["ui/expression", "本文の式", JA, swap(JA, "底面を閉じるネジは", "底面を{1 + 1}閉じるネジは")],
  ["mdx/syntax", "閉じていない部品", JA, swap(JA, '<Screws joint="main-boards" />', '<Screws joint="main-boards">')],
  ["mdx/frontmatter", "本文に書いた frontmatter", JA, (g) => { g.texts[JA] = `---\ntitle: Omnis\n---\n\n${g.texts[JA]}`; return 1; }],

  // ---- 見出しとリンク ----
  ["section/no-id", "見出しの ID の欠落", JA, swap(JA, "### 底面のネジ {/* #phase-4-13 */}", "### 底面のネジ")],
  ["section/duplicate-id", "見出しの ID の重複", JA, swap(JA, "{/* #phase-4-13 */}", "{/* #phase-4-12 */}")],
  ["section/depth", "深すぎる見出し", JA, swap(JA, "### 底面のネジ {", "#### 底面のネジ {")],
  ["section/phase", "見出しの Phase 番号の誤り", JA, swap(JA, "## Phase 4", "## Phase 5")],
  ["link/anchor", "ない節へのリンク", JA, swap(JA, "\n\n## 作業の流れ", "\n\n[底面](#phase-4-31)\n\n## 作業の流れ")],
  ["link/anchor", "読み取れない % を含むリンク", JA, swap(JA, "\n\n## 作業の流れ", "\n\n[底面](#100%)\n\n## 作業の流れ")],
  ["link/url", "https ではないリンク", JA, swap(JA, "https://e-sp9.dev/omnis", "http://e-sp9.dev/omnis")],

  // ---- 本文の数値と表記 ----
  ["fact/approximate", "「約4本」", JA, swap(JA, "内側から M2×5 を4本、対角に", "内側から M2×5 を約4本、対角に")],
  ["fact/approximate", "about 4 screws", EN, swap(EN, "tighten 4 M2×5 screws a little", "tighten about 4 M2×5 screws a little")],
  ["fact/unsupported-number", "根拠のないネジの本数", JA, swap(JA, "M2×5 の26本、M2×6 の14本", "M2×5 の26本、M2×6 の13本")],
  ["fact/unsupported-number", "その節で締める本数との違い", JA, swap(JA, "底から M2×6 を片手に3本ずつ入れ", "底から M2×6 を片手に2本ずつ入れ")],
  ["fact/unsupported-number", "表に書いた本数の誤り", JA, swap(JA, "`04L CORNER` の筒状の押さえ | M2×5（UC-0205） | 2 |", "`04L CORNER` の筒状の押さえ | M2×5（UC-0205） | 5 |")],
  ["fact/unsupported-number", "英語の本数の誤り", EN, swap(EN, "used all 26 M2×5, 14 M2×6", "used all 26 M2×5, 13 M2×6")],
  ["fact/unsupported-number", "英語の本数の誤り（単語）", EN, swap(EN, "used all 26 M2×5, 14 M2×6", "used all twenty-six M2×5, thirteen M2×6")],
  ["fact/unsupported-number", "修飾語を挟んだ英語の本数の誤り", EN, swap(EN, "The M2×6 screws fix this retainer to the control module", "The seven supplied M2×6 screws fix this retainer to the control module")],
  ["fact/unsupported-number", "英語の本数の誤り（13x）", EN, swap(EN, "used all 26 M2×5, 14 M2×6", "used all 26x M2×5, 13x M2×6")],
  ["fact/unsupported-number", "行を折り返した本数の誤り", EN, swap(EN, "and 40 screws per keyboard", "and 41\nscrews per keyboard")],
  ["fact/unsupported-number", "キー数の誤り", JA, swap(JA, "左右に分かれた39キーの", "左右に分かれた38キーの")],
  ["fact/unsupported-number", "左右のキー数の誤り", JA, swap(JA, "39キー（左21、右18）", "39キー（左20、右19）")],
  ["fact/unsupported-number", "部品の個数の誤り", JA, swap(JA, "セラミックの支持球3個", "セラミックの支持球4個")],
  ["version/mismatch", "対象と違う版", JA, swap(JA, "RMK 0.9.0", "RMK 0.8.0")],
  ["version/mismatch", "基板の版の違い", EN, swap(EN, "REV.0", "REV.1")],
  ["screw/unknown", "使っていないネジの長さ", JA, swap(JA, "M2×6 は先端が穴の底に近づくので", "M2×8 は先端が穴の底に近づくので")],
  ["part/mismatch", "品番の書き間違い", JA, swap(JA, "M2×5（UC-0205）", "M2×5（UC-0202）")],
  ["silk/mismatch", "刻印の書き間違い", JA, swap(JA, "`05L ENC` を水平に保ちます", "`05R ENC` を水平に保ちます")],
  ["silk/mismatch", "刻印の字抜け", EN, swap(EN, "keep `05L ENC` level", "keep `05L EN` level")],
  ["text/placeholder", "書きかけの印", JA, swap(JA, "底面を閉じるネジは", "TODO 底面を閉じるネジは")],

  // ---- 手順との対応 ----
  ["joint/not-in-steps", "締める手順の書き漏れ", Y, (g) => {
    g.texts[JA] = g.texts[JA]!.replace('使うネジは <Screws joint="base" />です。', "");
    g.texts[EN] = g.texts[EN]!.replace('Screws: <Screws joint="base" />.', "");
  }],
  ["joint/ambiguous", "2 つの節での本締め", Y, (g) => {
    for (const name of [JA, EN] as const) g.texts[name] = g.texts[name]!.replace('joint="base" trial', 'joint="base"');
  }],

  // ---- 日英の一致 ----
  ["parity/sections", "英語の節の抜け", EN, (g) => { const text = g.texts[EN]!; g.texts[EN] = text.slice(0, text.indexOf("### ", text.indexOf("#phase-4-12 "))) + text.slice(text.indexOf("### ", text.indexOf("#phase-4-13 "))); }],
  ["parity/steps", "英語の手順の抜け", EN, (g) => { g.texts[EN] = g.texts[EN]!.replace(/\n\d+\. From the back of the board, tighten[^\n]*/, ""); }],
  ["parity/tables", "英語の表の行の抜け", EN, (g) => {
    const row = g.texts[EN]!.split("\n").find((line) => line.startsWith("| Upper shell |"))!;
    return edit(g, EN, row + "\n", "") - 2;
  }],
  ["parity/components", "片方だけの <Screws>", EN, (g) => { return edit(g, EN, 'Screws: <Screws joint="main-boards" />.', "Use the screws from the bag.") - 2; }],
  ["parity/blocks", "片方だけの段落", EN, swap(EN, "\n\n## Phase 1", "\n\nAn extra paragraph.\n\n## Phase 1")],
  ["parity/screws", "ネジの種類の取り違え", EN, swap(EN, "Never use M2×6 here, because its tip comes close to the bottom", "Never use M2×12 here, because its tip comes close to the bottom")],
  ["parity/screw-count", "ネジの規格ごとの本数の入れ替え", EN, swap(EN, "by M2×5, 4 per hand, and the plates are fixed to the upper shells by M2×6, 2 per hand", "by M2×5, 2 per hand, and the plates are fixed to the upper shells by M2×6, 4 per hand")],
  ["parity/screw-count", "行を折り返した本数の入れ替え", EN, (g) => edit(g, EN, "by M2×5, 4 per hand, and the plates are fixed to the upper shells by M2×6, 2 per hand", "by M2×5,\n2 per hand, and the plates are fixed to the upper shells by M2×6,\n4 per hand") + 1],
  ["parity/screw-count", "改行の指定を挟んだ本数の入れ替え", EN, (g) => edit(g, EN, "by M2×5, 4 per hand, and the plates are fixed to the upper shells by M2×6, 2 per hand", "by M2×5\\\n2 per hand, and the plates are fixed to the upper shells by M2×6\\\n4 per hand") + 1],
  ["parity/screw-count", "規格の前に 2x と書いた本数の入れ替え", EN, swap(EN, "On each hand, 4 M2×5 screws hold the main board to the plate and 2 M2×6 screws", "On each hand, 2x M2×5 screws hold the main board to the plate and 4x M2×6 screws")],
  ["parity/screw-count", "規格の前に 2 × と書いた本数の入れ替え", EN, swap(EN, "On each hand, 4 M2×5 screws hold the main board to the plate and 2 M2×6 screws", "On each hand, 2 × M2×5 screws hold the main board to the plate and 4 × M2×6 screws")],
  ["parity/screw-count", "単語で書いた本数の入れ替え", EN, swap(EN, "On each hand, 4 M2×5 screws hold the main board to the plate and 2 M2×6 screws", "On each hand, two M2×5 screws hold the main board to the plate and four M2×6 screws")],
  ["parity/screw-count", "行を折り返した代替文での本数の入れ替え", EN, (g) => edit(g, EN, "shows four M2×5 screws for the main board, two M2×6 screws", "shows\ntwo M2×5 screws for the main board, four M2×6 screws") + 1],
  ["parity/screw-count", "表のセルの中での本数の入れ替え", EN, swap(EN, "4 for each main board (M2×5), 2 for fixing each plate to the upper shell (M2×6)", "2 for each main board (M2×5), 4 for fixing each plate to the upper shell (M2×6)")],
  ["parity/screw-count", "片手の本数を全体の本数にする", EN, swap(EN, "The base is closed with M2×6, 3 per hand.", "The base is closed with M2×6, 3 in total.")],
  ["parity/number", "表の左右の数の入れ替え", EN, swap(EN, "| Upper shell | 5 | 3 |", "| Upper shell | 3 | 5 |")],
  ["parity/codes", "刻印の訳し漏れ", EN, swap(EN, "keep `05L ENC` level", "keep the encoder board level")],
  ["parity/units", "単位の取り違え", EN, swap(EN, "a 0.4 mm nozzle", "a 0.4 cm nozzle")],
  ["parity/number", "数の写し間違い", EN, swap(EN, "in 24 directions", "in 42 directions")],
  ["parity/number", "英語だけに数字で書いたネジの本数", EN, swap(EN, "Never use M2×6 here, because its tip comes close to the bottom of the hole.\n- The base", "Never use the 4 M2×6 screws here, because the tip comes close to the bottom of the hole.\n- The base")],
  ["parity/number", "英語だけに単語で書いたネジの本数", EN, swap(EN, "Never use M2×6 here, because its tip comes close to the bottom of the hole.\n- The base", "Never use the four M2×6 screws here, because the tip comes close to the bottom of the hole.\n- The base")],
  ["parity/number", "英語だけに、修飾語を挟んで単語で書いたネジの本数", EN, swap(EN, "The M2×6 screws fix this retainer to the control module", "The seven supplied M2×6 screws fix this retainer to the control module")],
  ["parity/number", "英語だけに、修飾語を挟んで数字で書いたネジの本数", EN, swap(EN, "The M2×6 screws fix this retainer to the control module", "The 4 supplied M2×6 screws fix this retainer to the control module")],
  ["parity/number", "折り返した行にある、英語だけのネジの本数", EN, (g) => edit(g, EN, "Never use M2×6 here, because its tip comes close to the bottom of the hole.\n- The base", "Never use the\n  four long screws or M2×6 here, because the tip comes close to the bottom of the hole.\n- The base") + 1],
  ["parity/code-block", "コマンドの違い", EN, (g) => edit(g, EN, "cd omnis-keyboard/firmware", "cd omnis/firmware") - 1],

  // ---- ファイル ----
  ["file/missing", "英語の本文がない", EN, (g) => void delete g.texts[EN]],
  ["file/unexpected", "置けないファイル", "notes.txt", (g) => void g.others.push("notes.txt")],
];

describe("変異テスト", () => {
  it("現行の Omnis は指摘 0 件", () => {
    expect(checkNativeGuide(omnis)).toEqual([]);
  });

  it.each(MUTATIONS)("%s: %s", (code, _what, file, change) => {
    const guide = copy();
    const line = change(guide);
    const issues = checkNativeGuide(guide);
    const path = `src/content/native-guides/omnis/${file}`;
    const found = issues.filter((i) => i.code === code && i.file === path && i.level === "error");
    expect(found, toText(issues.slice(0, 5))).not.toEqual([]);
    if (typeof line === "number" && file.endsWith(".mdx")) {
      expect(found.map((i) => i.line)).toContain(line);
    }
    for (const issue of issues) {
      expect(issue.message).not.toBe("");
      expect(issue.fix.length, issue.code).toBeGreaterThan(5);
      expect(issue.line).toBeGreaterThan(0);
    }
  });

  it("2 種類以上のネジの本数を書いた行は、どこで規格を入れ替えても、その行を知らせる", () => {
    const lines = omnis.texts[EN]!.split("\n");
    const targets = lines.flatMap((text, i) => {
      if (text.startsWith("<")) return [];
      const [a, b] = screwCounts(text, "en").filter((c, k, all) => c.screw && all.findIndex((d) => d.screw === c.screw) === k);
      return b && a.count !== b.count ? [{ at: i, a: a.screw!, b: b.screw! }] : [];
    });
    expect(targets.length).toBeGreaterThanOrEqual(5);
    // 段落ごとに比べるので、すべての行をまとめて入れ替えても、行ごとの結果は変わらない
    const guide = copy();
    for (const { at, a, b } of targets) lines[at] = lines[at].replace(/M\d+×\d+/g, (s) => (s === a ? b : s === b ? a : s));
    guide.texts[EN] = lines.join("\n");
    const found = checkNativeGuide(guide).filter((i) => i.code === "parity/screw-count");
    expect(found.map((i) => i.line)).toEqual(targets.map(({ at }) => at + 1));
  });

  it("本文のどこで行を折り返しても、本数を単語や 2x で書いても、読み取る組と検査の結果は変わらない", () => {
    const words: Record<string, string> = { 2: "two", 3: "three", 4: "four", 6: "six", 12: "twelve", 26: "twenty-six", 40: "forty" };
    const inWords = (text: string) => text.replace(/(?<![\w.×-])\d+(?= (?:M2×|screws|per hand|in total))/g, (n) => words[n] ?? n);
    const times = (text: string) => text.replace(/(?<![\w.×-])(\d+) (?=M2×)/g, "$1x ");
    const read = (text: string, lang: "ja" | "en") => screwCounts(text, lang).map(({ screw, count, each }) => [screw, count, each]);
    let wrapped = 0;
    for (const [file, lang] of [[JA, "ja"], [EN, "en"]] as const) {
      for (const text of omnis.texts[file]!.split("\n").filter((t) => /M2×/.test(t))) {
        const want = read(text, lang);
        // 文章量によらず英語の数詞や 2x 表記でも折り返しを検査する。
        for (const variant of new Set(file === EN ? [text, inWords(text), times(text)] : [text])) {
          for (const { index } of variant.matchAll(/ |(?<=[、。をはがの本])(?=[^\s、。])/g)) {
            expect(read(`${variant.slice(0, index)}\n${variant.slice(index).trimStart()}`, lang), variant).toEqual(want);
            wrapped++;
          }
        }
        if (lang === "en") for (const rewritten of [inWords(text), times(text)]) expect(read(rewritten, lang), rewritten).toEqual(want);
      }
    }
    expect(wrapped).toBeGreaterThan(2000);

    for (const change of [inWords, times, (text: string) => text.replace(/(?<=\d) (?=per hand|M2×|screws)|(?<=M2×\d+,?) (?=\(|\d)/g, "\n")]) {
      const guide = copy();
      guide.texts[EN] = guide.texts[EN]!.split("\n").map((t) => (/^\||^#|\d\. /.test(t) ? t : change(t))).join("\n");
      expect(guide.texts[EN]).not.toBe(omnis.texts[EN]);
      expect(checkNativeGuide(guide)).toEqual([]);
    }
  });

  it("重複した締結箇所は、消す ID と直したあとの書き方を示し、本数を表示する前に止める", () => {
    const guide = copy();
    const line = edit(guide, EN, '<Screws joint="cradles" />', '<Screws joint="cradles main-boards cradles" />');
    const found = checkNativeGuide(guide).filter((i) => i.file.endsWith(EN) && i.code === "joint/duplicate");
    expect(found).toMatchObject([{
      level: "error", line, expected: ["cradles", "main-boards"], actual: ["cradles", "main-boards", "cradles"],
      fix: expect.stringContaining('余分な cradles を消し、joint="cradles main-boards" にします'),
    }]);
    const { outline, findings } = expandGuide(parseGuideMdx('<Screws joint="base base" />'), null, "ja");
    expect(findings.map((f) => f.code)).toEqual(["joint/duplicate"]);
    expect(outline.screws).toMatchObject([{ joints: ["base"] }]);
  });

  it("参照先のないエイリアスは、すべての行と近い名前を示す", () => {
    const guide = copy();
    const source = guide.texts[Y]!;
    guide.texts[Y] = source.replaceAll("source: *parts", "source: *part");
    const wrong = source.split("\n").flatMap((text, i) => (text.includes("source: *parts") ? [i + 1] : []));
    const found = checkNativeGuide(guide).filter((i) => i.code === "yaml/alias");
    expect(found.map((i) => i.line)).toEqual(wrong);
    expect(found[0]).toMatchObject({ actual: "*part", expected: expect.arrayContaining(["*parts"]), fix: expect.stringContaining("*parts の書き間違い") });
  });

  it.each([
    ["日本語の説明がない", { descriptionEn: "A 39-key wireless split keyboard." }],
    ["説明が文字列ではない", { description: 39, descriptionEn: ["39 keys"] }],
    ["オブジェクトではない", "39キー"], ["null", null], ["配列", []],
  ])("一覧データの形が崩れていても、本文の検査は最後まで終わる: %s", (_, listing) => {
    expect(checkNativeGuide({ ...copy(), listing })).toEqual([]);
  });

  it("20 種類以上の誤りを、それぞれ別のコードで知らせる", () => {
    expect(new Set(MUTATIONS.map(([code]) => code)).size).toBeGreaterThanOrEqual(50);
  });

  it("執筆中の未確認の項目は警告に留め、公開できない理由を 1 件だけ示す", () => {
    const guide = copy();
    edit(guide, Y, "status: prototype", "status: draft");
    edit(guide, Y, "  right: 18\n  source: *readme", "  right: 18\n  source: unverified");
    const issues = checkNativeGuide(guide);
    expect(issues.map((i) => [i.code, i.level])).toEqual([["status/draft", "error"], ["data/unverified", "warning"]]);

    // 執筆スキルの手順: 未確認を解消すると status/draft だけが残り、公開状態に変えると 0 件になる
    edit(guide, Y, "  right: 18\n  source: unverified", "  right: 18\n  source: *readme");
    expect(checkNativeGuide(guide).map((i) => i.code)).toEqual(["status/draft"]);
    edit(guide, Y, "status: draft", "status: released");
    expect(checkNativeGuide(guide)).toEqual([]);
  });
});

describe("検査結果の書式", () => {
  const issue: GuideIssue = {
    code: "parity/number", level: "error", file: "src/a,b:c/en.mdx", line: 7, message: "日英で数が違います\n::set-output name=x::y", expected: ["4"], actual: "100%", fix: "数を直します。",
  };

  it("画面用は、場所・コード・期待する値・いまの値・直し方を並べる", () => {
    expect(toText([issue])).toBe([
      "✖ src/a,b:c/en.mdx:7  parity/number", "  日英で数が違います\n::set-output name=x::y", '  期待する値: ["4"]', "  いまの値: 100%", "  直し方: 数を直します。",
    ].join("\n"));
  });

  it("GitHub の注釈は 1 行に収め、値の中の改行と記号を命令として読ませない", () => {
    expect(toGithub([issue])).toBe(
      "::error file=src/a%2Cb%3Ac/en.mdx,line=7,title=parity/number::日英で数が違います%0A::set-output name=x::y%0A期待する値: [\"4\"]%0Aいまの値: 100%25%0A直し方: 数を直します。",
    );
  });
});
