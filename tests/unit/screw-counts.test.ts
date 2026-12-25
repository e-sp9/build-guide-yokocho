/** 日英の文章から、ネジの規格と本数を組で読み取って比べる。 */
import { describe, expect, it } from "vitest";
import { conflictingScrewCounts, screwCounts, spelledScrewCounts } from "../../src/lib/native-guide/screw-counts";

const SAME: [what: string, ja: string, en: string][] = [
  ["片手あたりを後ろに書く", "基板は M2×5 が左右4本ずつ、上ケースは M2×6 が左右2本ずつです。", "The boards take M2×5, 4 per hand, and the upper shells take M2×6, 2 per hand."],
  ["片手あたりを文の先頭に書く", "片手につき、基板は M2×5 が4本、上ケースは M2×6 が2本です。", "On each hand, 4 M2×5 screws hold the board and 2 M2×6 screws hold the shell."],
  ["並び順が日英で違う", "M2×5 を4本、M2×6 を2本使います。", "Use 2 M2×6 and 4 M2×5 screws."],
  ["英語の数を単語で書く", "M2×5 を4本、M2×12 を2本使います。", "Use four M2×5 screws and a pair of M2×12 screws."],
  ["品番を挟む", "片手に M2×5（UC-0205）を4本、M2×6（UC-0206）を2本使います。", "Use 4 M2×5 (UC-0205) and 2 M2×6 (UC-0206) screws per hand."],
  ["括弧に規格を書く", "基板用4個ずつ（M2×5）、固定用2個ずつ（M2×6）", "4 for each board (M2×5), 2 for each plate (M2×6)"],
  ["括弧に本数を書く", "M2×5（片手4本）と M2×6（片手2本）を使います。", "Use M2×5 (4 per hand) and M2×6 (2 per hand)."],
  ["使わない規格を挟む", "M2×5 を、M2×6 と混ぜずに4本使います。", "Use 4 M2×5 screws, not M2×6."],
  ["後から規格を言う", "ここの4本は M2×5、残りの2本は M2×6 です。", "The 4 screws here are M2×5 and the other 2 are M2×6."],
  ["規格を並べて同じ本数を使う", "M2×5 と M2×6 を4本ずつ使います。", "Use 4 M2×5 and 4 M2×6 screws."],
  ["規格を品番つきで並べて順に本数を書く", "M2×5（UC-0205）と M2×6（UC-0206）を、4本と2本使います。", "Use M2×5 (UC-0205) and M2×6 (UC-0206), 4 and 2 respectively."],
  ["規格を並べて順に本数を書く", "M2×5 と M2×6 を、それぞれ4本と2本使います。", "Use M2×5 and M2×6, 4 and 2 respectively."],
  ["順に書いた本数を、英語では 1 つずつ書く", "M2×5 と M2×6 を、それぞれ4本と2本使います。", "Use 4 M2×5 and 2 M2×6."],
  ["左右の内訳", "M2×5 は左4本、右3本です。", "M2×5: 4 on the left, 3 on the right."],
  ["総数", "M2×5（UC-0205）が4本です。1 mm長い M2×6 は使いません。", "M2×5 (UC-0205), 4 in total. Do not use M2×6, which is 1 mm longer."],
  ["片方だけが本数を繰り返す", "M2×6 を片手に3本ずつ入れ、3本とも軽く入ってから締めます。", "Insert 3 M2×6 screws per hand and start all of them loosely."],
  ["ネジの本数ではない数", "Phase 4 の図4で、M2×5 のインサートを2種類、10か所で見ます。", "In Phase 4, Figure 4 shows 2 lengths and 10 joints for M2×5."],
  ["1 台あたりは全体の数", "1台につき M2×5 を26本使います。", "Use 26 M2×5 screws per keyboard."],
  ["12 より大きい数も単語で書く", "M2×5 の26本、M2×6 の13本、M2×12 の20本", "twenty-six M2×5, thirteen M2×6 and twenty M2×12"],
  ["本数より先に場所を書く", "基板用の4本は M2×5、ケース用の2本は M2×6 です。", "The four screws for the board are M2×5 and the two for the case are M2×6."],
  ["片手の数と合計を並べる", "片手に M2×5 を4本（左右で8本）、M2×6 を2本（左右で4本）使います。", "Each hand takes 4 M2×5 screws (8 in total) and 2 M2×6 screws (4 in total)."],
  ["ネジではないものの本数を挟む", "M2×5 で基板を留め、線3本をつなぎ、6本の線をよけて M2×6 を2本締めます。", "Fix the board with M2×5, connect the 3 wires, move the 6 wires and tighten 2 M2×6 screws."],
  ["本数と規格の間に修飾語を挟む", "付属の M2×5 を4本、M2×12 を2本使います。", "Use the four supplied M2×5 screws and two of these long black M2×12 screws."],
  ["修飾語を挟んだ数字と単語", "M2×5 を4本、M2×12 を2本使います。", "Use 4 low-profile stainless steel M2×5 and two countersunk M2×12 screws."],
  ["1 本だけの規格は、英語で本数を書かない", "M2×5 を1本、M2×6 を4本使います。", "Use an M2×5 screw and 4 M2×6 screws."],
];

/** 同じ本数の書き方。{4} と {2} に本数を入れる。 */
const FORMS: Record<"ja" | "en", string[]> = {
  ja: [
    "M2×5 を{4}本、M2×6 を{2}本使います。", "M2×5\nを{4}\n本、M2×6 を{2}本\n使います。", "{4}本の\nM2×5 と{2}本の\nM2×6 を使います。",
    "{4}x M2×5 と {2}x M2×6 を使います。", "M2×5 ×{4} と M2×6 ×{2} を使います。", "M2×5（UC-0205）x{4}、M2×6（UC-0206）x{2}",
  ],
  en: [
    "Use {4} M2×5 and {2} M2×6 screws.", "Use M2×5, {4} in total, and M2×6, {2} in total.", "Use M2×5,\n{4} in total, and M2×6,\n{2} in total.", "Use {4}\nM2×5 and {2}\nM2×6 screws.",
    "Use {4}x M2×5 and {2}x M2×6.", "Use {4} x M2×5 and {2} x M2×6.", "Use {4}× M2×5 and {2}× M2×6.", "Use {4} × M2×5 and {2} × M2×6.", "Use {4}X M2×5 and {2}X M2×6.", "Use {4}x\nM2×5 and {2}\nx M2×6.",
    "Use M2×5 x{4} and M2×6 x{2}.", "Use M2×5 (×{4}) and M2×6 (×{2}).", "Use M2×5 ({4}x) and M2×6 ({2}x).", "Use {4} pcs M2×5 and {2} pieces of M2×6.", "Use {4} black M2×5 screws and {2} of the long M2×6 screws.",
  ],
};
const WORDS: Record<string, string> = { 2: "two", 4: "four" };
const fill = (form: string, four: string, two: string) => form.replace("{4}", four).replace("{2}", two);
/** 同じ書き方で、本数の正しい文と、入れ替えた文。英語は単語で書いた文も作る。 */
const written = (lang: "ja" | "en") => FORMS[lang].flatMap((form) => [
  { right: fill(form, "4", "2"), wrong: fill(form, "2", "4") },
  ...(lang === "en" && !/[xX×]\{|\}[xX×]/.test(form) ? [{ right: fill(form, WORDS[4], WORDS[2]), wrong: fill(form, WORDS[2], WORDS[4]) }] : []),
]);

const DIFFERENT: [what: string, ja: string, en: string, wantJa: string[], wantEn: string[]][] = [
  ["本数の入れ替え", "基板は M2×5 が左右4本ずつ、上ケースは M2×6 が左右2本ずつです。", "The boards take M2×5, 2 per hand, and the upper shells take M2×6, 4 per hand.",
    ["M2×5 4本（片手・1か所あたり）", "M2×6 2本（片手・1か所あたり）"], ["M2×5 2本（片手・1か所あたり）", "M2×6 4本（片手・1か所あたり）"]],
  ["3 種類のうち 2 種類の入れ替え", "M2×5 の26本、M2×6 の12本、M2×12 の2本", "26 M2×5, 2 M2×6 and 12 M2×12", ["M2×6 12本", "M2×12 2本"], ["M2×6 2本", "M2×12 12本"]],
  ["括弧に書いた規格の入れ替え", "基板用4個ずつ（M2×5）、固定用2個ずつ（M2×6）", "4 for each board (M2×6), 2 for each plate (M2×5)",
    ["M2×5 4本（片手・1か所あたり）", "M2×6 2本（片手・1か所あたり）"], ["M2×6 4本（片手・1か所あたり）", "M2×5 2本（片手・1か所あたり）"]],
  ["順に書いた本数の入れ替え", "M2×5 と M2×6 を、それぞれ4本と2本使います。", "Use M2×5 and M2×6, 2 and 4 respectively.", ["M2×5 4本", "M2×6 2本"], ["M2×5 2本", "M2×6 4本"]],
  ["片手の数を全体の数にする", "底面は M2×6 で、左右3本ずつです。", "The base takes M2×6, 3 in total.", ["M2×6 3本（片手・1か所あたり）"], ["M2×6 3本"]],
  ["片手の数の書き漏れ", "底面は M2×6 を片手に3本です。", "The base takes 3 M2×6 screws.", ["M2×6 3本（片手・1か所あたり）"], ["M2×6 3本"]],
  ["使わない規格との取り違え", "M2×5 を4本使います。M2×6 は使いません。", "Use 4 M2×6 screws. Do not use M2×5.", ["M2×5 4本"], ["M2×6 4本"]],
  ["片手の数と全体の数の混在", "M2×5 は左右4本ずつ、M2×6 は左右2本ずつです。", "Use M2×5, 4 per hand, and M2×6, 2 in total.", ["M2×6 2本（片手・1か所あたり）"], ["M2×6 2本"]],
  ["修飾語を挟んだ本数の入れ替え", "M2×5 を4本、M2×12 を2本使います。", "Use the two supplied M2×5 screws and the four supplied M2×12 screws.", ["M2×5 4本", "M2×12 2本"], ["M2×5 2本", "M2×12 4本"]],
  ["知らない修飾語を挟んだ本数の違い", "M2×12 を2本使います。", "Use four zinc-plated countersunk M2×12 screws.", ["M2×12 2本"], ["M2×12 4本"]],
  ["1 本との入れ替え", "M2×5 を4本、M2×6 を1本使います。", "Use 1 M2×5 and 4 M2×6 screws.", ["M2×5 4本"], ["M2×6 4本"]],
];

describe("ネジの規格と本数の組", () => {
  it.each(SAME)("同じ内容なら、言い回しが違っても食い違いにしない: %s", (_, ja, en) => {
    expect(conflictingScrewCounts(ja, en), JSON.stringify([screwCounts(ja, "ja"), screwCounts(en, "en")])).toBeUndefined();
  });

  it.each(DIFFERENT)("数の並びが同じでも、組が違えば知らせる: %s", (_, ja, en, wantJa, wantEn) => {
    expect(conflictingScrewCounts(ja, en)).toMatchObject({ ja: wantJa, en: wantEn, unread: false });
  });

  it.each(written("en"))("英語の改行・掛け算の印・数詞に関係なく、入れ替えだけを知らせる: $right", ({ right, wrong }) => {
    for (const ja of written("ja")) {
      expect(conflictingScrewCounts(ja.right, right), ja.right).toBeUndefined();
      expect(conflictingScrewCounts(ja.wrong, wrong), ja.wrong).toBeUndefined();
      expect(conflictingScrewCounts(ja.right, wrong), ja.right).toMatchObject({ ja: ["M2×5 4本", "M2×6 2本"], unread: false });
      expect(conflictingScrewCounts(ja.wrong, right), ja.wrong).toMatchObject({ ja: ["M2×5 2本", "M2×6 4本"], unread: false });
    }
  });

  it.each([
    ["英語を 2 文に分ける", "M2×5 を4本、M2×6 を2本使います。", "The board takes M2×5. Use 2. The case takes M2×6. Use 4."],
    ["英語ではネジではなく、留める相手を数える", "M2×5 を4本、M2×6 を2本使います。", "Two boards take M2×5 screws and four plates take M2×6 screws."],
    ["日本語を漢数字で書く", "M2×5 を四本、M2×6 を二本使います。", "Use 2 M2×5 and 4 M2×6 screws."],
  ])("本数の違う規格を並べた文章で、片方を読み取れなければ、見逃さずに知らせる: %s", (_, ja, en) => {
    expect(conflictingScrewCounts(ja, en)).toMatchObject({ unread: true });
  });

  it("段落の中で折り返していても、食い違う本数がある行を返す", () => {
    const ja = "ネジを確かめます。\nM2×5 を4本、\nM2×6 を2本使います。";
    expect(conflictingScrewCounts(ja, "Check the screws.\nUse M2×5,\n4 in total, and M2×6,\n3 in total.")).toMatchObject({ ja: ["M2×6 2本"], en: ["M2×6 3本"], line: { ja: 3, en: 4 } });
    expect(conflictingScrewCounts(ja, "Check the screws.\nM2×5 and M2×6 are in the bag.")).toMatchObject({ en: [], line: { ja: 2, en: 2 }, unread: true });
  });

  it("規格に含まれる数字は、本数と数えない", () => {
    expect(screwCounts("M2×5 を1本ずつ、M2×12 の2本と見比べます。", "ja")).toMatchObject([{ screw: "M2×5", count: 1 }, { screw: "M2×12", count: 2 }]);
    expect(screwCounts("Turn 1 M2×5 screw. It is 1 mm longer.", "en")).toMatchObject([{ screw: "M2×5", count: 1 }]);
    expect(conflictingScrewCounts("M2×5 を1本ずつ締めます。", "Turn each M2×5 screw.")).toBeUndefined();
  });

  it("英語の単語で書いた数のうち、ネジの本数だけを返す", () => {
    const numbers = (en: string) => spelledScrewCounts(en).map(({ n }) => n);
    expect(numbers("Use four M2×5 screws.")).toEqual(["4"]);
    expect(numbers("The base takes M2×6,\nthree per hand.")).toEqual(["3"]);
    expect(numbers("Tighten the twenty-six short screws and forty screws.")).toEqual(["26", "40"]);
    expect(numbers("On the two boards, turn one M2×5 screw through both of the three holes.")).toEqual([]);
  });

  it("修飾語を挟んでも、数字で書いたときと同じ本数を読む", () => {
    for (const words of ["supplied", "included black", "remaining", "small brass", "of the supplied", "encoder", "2 mm hex"]) {
      const inDigits = screwCounts(`Fix it with the 4 ${words} M2×12 screws.`, "en");
      expect(screwCounts(`Fix it with the four ${words} M2×12 screws.`, "en"), words).toMatchObject(inDigits.map(({ screw, count }) => ({ screw, count })));
      if (!/\d/.test(words)) {
        expect(inDigits, words).toMatchObject([{ screw: "M2×12", count: 4 }]);
        for (const noun of ["M2×12 screws", "screws"]) expect(spelledScrewCounts(`The four ${words} ${noun} fix it.`), `${words} ${noun}`).toMatchObject([{ n: "4", at: 4 }]);
      }
    }
  });

  it.each([
    "On the two boards M2×5 screws hold the plate.", "The two ears take M2×5.", "Fix the two using M2×5 screws.", "Close the two with M2×5 screws.",
    "Rest it on the two feet M2×5 screws hold.", "Drill the two before M2×5 goes in.",
  ])("ネジではない物の数を、後ろの規格の本数と読み違えない: %s", (en) => {
    expect(spelledScrewCounts(en)).toEqual([]);
    expect(screwCounts(en.replace(/\btwo\b/, "2"), "en")).toEqual([]);
  });
});
