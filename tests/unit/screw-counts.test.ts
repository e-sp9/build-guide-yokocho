/** 日英の文章から、ネジの規格と本数を組で読み取って比べる。 */
import { describe, expect, it } from "vitest";
import { conflictingScrewCounts, screwCounts } from "../../src/lib/native-guide/screw-counts";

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
];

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
  ["1 本との入れ替え", "M2×5 を4本、M2×6 を1本使います。", "Use 1 M2×5 and 4 M2×6 screws.", ["M2×5 4本"], ["M2×6 4本"]],
];

describe("ネジの規格と本数の組", () => {
  it.each(SAME)("同じ内容なら、言い回しが違っても食い違いにしない: %s", (_, ja, en) => {
    expect(conflictingScrewCounts(ja, en), JSON.stringify([screwCounts(ja, "ja"), screwCounts(en, "en")])).toBeUndefined();
  });

  it.each(DIFFERENT)("数の並びが同じでも、組が違えば知らせる: %s", (_, ja, en, wantJa, wantEn) => {
    expect(conflictingScrewCounts(ja, en)).toEqual({ ja: wantJa, en: wantEn });
  });

  it("規格に含まれる数字と、1 本は数えない", () => {
    expect(screwCounts("M2×5 を1本ずつ、M2×12 の2本と見比べます。", "ja")).toEqual([{ screw: "M2×12", count: 2 }]);
    expect(screwCounts("Turn 1 M2×5 screw. It is 1 mm longer.", "en")).toEqual([]);
  });
});
