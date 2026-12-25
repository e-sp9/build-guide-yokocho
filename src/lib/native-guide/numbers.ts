/** 文章の中の数を、元の位置と一緒に読み取る。 */
import type { Locale } from "../../i18n/ui";

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** 0〜99 の数詞。twenty-six は 1 つの数として読む。 */
const ENGLISH_NUMBER = new RegExp(`\\b(?:(?:${TENS.join("|")})(?:[-‑](?:${ONES.slice(1, 10).join("|")}))?|${ONES.join("|")})\\b`, "gi");
const englishNumber = (word: string) => {
  const [first, ones = "zero"] = word.toLowerCase().split(/[-‑]/);
  const tens = TENS.indexOf(first);
  return String(tens < 0 ? ONES.indexOf(first) : (tens + 2) * 10 + ONES.indexOf(ones));
};

export type NumberAt = { n: string; at: number };

/**
 * 数字で書いた数。「単3電池」の 3 は電池の種類なので数えない。
 * 1 は「1枚5 g」と「5 g each」のように片方の言語だけに現れるので比べない。
 */
export const digitsIn = (text: string): NumberAt[] =>
  [...text.matchAll(/(?<!単\s*)\d+(?:\.\d+)*/g)].map(({ 0: n, index }) => ({ n, at: index })).filter(({ n }) => n !== "1");
/** 英語の単語で書いた数。 */
export const wordsIn = (text: string): NumberAt[] =>
  [...text.matchAll(ENGLISH_NUMBER)].map(({ 0: word, index }) => ({ n: englishNumber(word), at: index }));

/** at 文字目が何行目にあるか。先頭の行を 1 とする。 */
export const lineOf = (text: string, at: number) => text.slice(0, at).split("\n").length;

/** 書き換えた文章と、その 1 文字ごとの元の位置。 */
export type Prose = { text: string; at: number[] };

export function rewrite({ text, at }: Prose, pattern: RegExp, to: (match: string, index: number) => string): Prose {
  let result = "";
  const from: number[] = [];
  let end = 0;
  for (const { 0: match, index } of text.matchAll(pattern)) {
    const word = to(match, index);
    result += text.slice(end, index) + word;
    from.push(...at.slice(end, index), ...Array<number>(word.length).fill(at[index]));
    end = index + match.length;
  }
  return { text: result + text.slice(end), at: [...from, ...at.slice(end)] };
}

const ASCII = /[!-~]/;
/**
 * 段落内の改行をつなぎ、英語の数詞を数字にする。行をどこで折り返しても、数詞で書いても、同じ文として読むため。
 * 日本語の改行は、前後がどちらも英数字のときだけ空白にする。
 */
export function readProse(source: string, lang: Locale): Prose {
  const joined = rewrite({ text: source, at: Array.from({ length: source.length }, (_, i) => i) }, /\s*\n\s*/g, (gap, i) =>
    lang === "en" || (ASCII.test(source.charAt(i - 1)) && ASCII.test(source.charAt(i + gap.length))) ? " " : "");
  return lang === "en" ? rewrite(joined, ENGLISH_NUMBER, englishNumber) : joined;
}
