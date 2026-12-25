/** 文章からネジの規格と本数の組を読み取り、日英で比べる。規格と本数を別々に比べると、本数の入れ替わりを見逃すため。 */
import type { Locale } from "../../i18n/ui";
import { lineOf, readProse, rewrite, wordsIn, type NumberAt, type Prose } from "./numbers";

/**
 * screw は、規格を決められない本数では undefined。each は「左右4本ずつ」「4 per hand」のように
 * 片手や 1 か所あたりで数えた本数かどうかで、どちらとも読めるときは undefined。at は元の文章で本数を書いた位置。
 */
export type ScrewCount = { screw?: string; count: number; each?: boolean; at: number };

const LABEL = /M\d+(?:\.\d+)?×\d+(?:\.\d+)?/g;
/** 規格の代わりに置く 1 文字。規格に含まれる数字を、本数と読み違えないようにする。 */
const S = "\uE000";
/** 品番や規格を書いた括弧。片手あたりを示す語が括弧の後ろにあっても、つなげて読む。 */
const NOTE = new RegExp(`[（(][^）)]*[\\d${S}][^）)]*[）)]`, "g");
const NOTE_WITHOUT_LABEL = new RegExp(`[（(][^（）()${S}]*[）)]`, "g");
/** 「底面用3個ずつ（M2×6）」「3 for each base (M2×6)」のように、規格を後ろの括弧に書いた数。 */
const IN_PARENS = new RegExp(`^[^、。,;:.\\d${S}]*[（(]${S}`);
/** 「M2×5 と M2×6」のように並べた規格の間。 */
const COORDINATED = /^\s*(?:と|や|、|,|and|or|\/)+\s*$/;
/** 英語で、本数とネジの間にあれば、その本数がネジの数ではないと分かる語。前置詞、動詞、単位など。 */
const NOT_MODIFIER = [
  "an?|and|or|but|not|than|then|each|every|per|this|that|which|where|when|while|if|only|feet|teeth",
  "in|on|at|to|by|with|without|within|for|from|into|onto|through|via|using|near|under|over|above|below|between|behind|beside|around|inside|outside|before|after|against|along|across",
  "are|is|be|use|take|need|require|accept|receive|get|have|hold|fit|go|share|secure|fasten",
  "[mck]?m|k?g|m?V|m?A|mAh|k?Ω|N|Nm|[kMG]?Hz|[KMG]B",
].join("|");
/**
 * 英語で、本数と規格や screws の間に入る修飾語（four supplied M2×12、2 of the long M2×6）。
 * 2 以上の数がほかの物を数えていれば、その名詞は「two ears take M2×5」のように複数形の s で終わるので、そこで切る。
 */
export const MODIFIERS = `(?:(?!(?:${NOT_MODIFIER})\\s)(?:M\\d+|[A-Za-z‑-]*(?:[A-RT-Za-rt-z]|ss))\\s+){0,5}`;

type Grammar = {
  /** 文の切れ目。文字は取り除かない。 */
  sentence: RegExp;
  /** 「2x M2×5」「M2×5 ×2」「2 pcs」「a pair of」のような数え方を、grammar のほかの式で読める書き方に替える。 */
  rewrites: [pattern: RegExp, to: (match: string) => string][];
  count: RegExp;
  /** 句の切れ目。片手あたりを示す語が、どの本数に掛かるかを決める。 */
  clause: RegExp;
  /** 「M2×6 ではなく」「not M2×6」のように、数える対象ではない規格の前後。 */
  aside: { before: RegExp; after: RegExp };
  /** 「4本の M2×5」「4 M2×5」のように、直後の規格を数えた書き方。 */
  adjacent: RegExp;
  /** 「残りの4本は M2×5」「4 screws, M2×5」のように、前に規格がないときだけ直後の規格と組にする書き方。 */
  stated: RegExp;
  /** 前の規格の本数とみなす数。「2 lengths」や「3本の線」は数えない。 */
  counted: RegExp;
  /** 文の先頭にあり、文の中の本数すべてに掛かる句。 */
  lead: RegExp;
  eachBefore: RegExp;
  eachAfter: RegExp;
  /** 「計8本」「8 in total」のように、全体の数だと示す語。 */
  whole: { before: RegExp; after: RegExp };
};
const NEVER = /(?!)/;
const GRAMMAR: Record<Locale, Grammar> = {
  ja: {
    sentence: /(?<=。)/,
    rewrites: [
      [new RegExp(`(?<=\\d\\s*)[xX×](?=\\s*${S})`, "g"), () => "本の"],
      [new RegExp(`(?<=${S}\\s*(?:[（(][^（）()]*[）)]\\s*)?[（(]?)[xX×]\\s*\\d+(?![\\d.]|\\s*[本個])`, "g"), (match) => `${match.slice(1)}本`],
    ],
    count: /(?<![\d.]|(?:線|爪|脚|端子|ピン|ケーブル|柱|筒)\s*)(\d+)\s*([本個])/g,
    clause: /、/,
    aside: { before: NEVER, after: /^\s*(?:では?な|と違|と混|より|以外|用)/ },
    adjacent: new RegExp(`^(?:ずつ)?の\\s*(?:ネジ\\s*)?${S}`),
    stated: new RegExp(`^(?:ずつ)?(?:のネジ)?[はがに]?\\s*${S}`),
    counted: /^(?!の(?!\s*(?:ネジ|ボルト)))/,
    lead: /^[^、]*(?:片手|片側|左右とも|両手とも|それぞれ|(?<!1\s*台)(?:ごと|につき|あたり))[^、]{0,4}、/,
    eachBefore: /片手|片側|それぞれ|左右とも|両手とも|各|どちらの.*にも|1\s*(?:枚|個|か所|組)に|(?<!1\s*台)(?:ごと|につき|あたり)/,
    eachAfter: /^(?:ずつ|[（(](?:片手|片側|それぞれ|左右それぞれ))/,
    whole: { before: /(?:計|全部で|合わせて)\s*$/, after: NEVER },
  },
  en: {
    sentence: /(?<=[.;!?])(?=\s)/,
    rewrites: [
      [/(?<=\d\s*)(?:[xX×]|pcs?\b|pieces?\b)(?!\w|\s*\d)|(?<!\w)[xX×](?=\s?\d+(?![\w-]|\.\d))/g, () => " "],
      [/\b(?:a\s+)?pair(?=\s+of\b)/gi, () => "2"],
    ],
    count: /(?<![\w.-])(\d+)(?![\w-]|\.\d)/g,
    clause: /[,;:]|\band\b/,
    aside: { before: /\b(?:not|than|unlike|instead of|never use|do not use|from)\s+(?:the\s+|an?\s+)?$/i, after: NEVER },
    adjacent: new RegExp(`^\\s*${MODIFIERS}${S}`),
    stated: new RegExp(`^\\s*(?:screws?,?\\s*)?(?:(?:here\\s+|(?:for|in|on|at)\\s+(?:(?!(?:and|or)\\b)[a-z-]+\\s+){1,4})?(?:are|use|take)\\s+)?(?:the\\s+)?${S}`),
    counted: /^\s*(?:$|[.,;)]|\((?:per|each|on|in|for)\b|(?:and|per|each|in total|altogether|respectively|on|in|for|left|right|(?:\w+\s+)?screws?)\b)/i,
    lead: /^\s*(?:on|in|for) (?:each|every|either|both)\b[^,]*,/i,
    eachBefore: /(?:^\s*|\b(?:on|in|into|to|for)\s+)(?:each|every|either)\b(?! keyboard)|\b(?:on|in|into|to|for) both\b/i,
    eachAfter: /\b(?:each|every|either|per)\b(?! keyboard)|\b(?:on|in|into|to|for) both\b/i,
    whole: { before: /\b(?:all|total of)\s*$/i, after: /\b(?:in total|altogether)\b/i },
  },
};

export function screwCounts(source: string, lang: Locale): ScrewCount[] {
  const grammar = GRAMMAR[lang];
  const { text, at } = readProse(source, lang);
  let end = 0;
  return text.split(grammar.sentence).flatMap((sentence) => countsIn({ text: sentence, at: at.slice(end, end += sentence.length) }, grammar));
}

const SPELLED_SCREWS = new RegExp(`^[A-Za-z‑-]+\\s+${MODIFIERS}screws?\\b`);
/** 英語の単語で書いたネジの本数。ほかの two や four と違い、数字で書いたときと同じく、日本語にも同じ数が要る。 */
export function spelledScrewCounts(en: string): NumberAt[] {
  const counted = new Set(screwCounts(en, "en").map((c) => c.at));
  return wordsIn(en).filter(({ n, at }) => n !== "1" && (counted.has(at) || SPELLED_SCREWS.test(en.slice(at))));
}

function countsIn(sentence: Prose, { rewrites, count, clause, aside, adjacent, stated, counted, lead, eachBefore, eachAfter, whole }: Grammar): ScrewCount[] {
  const labels: string[] = [];
  const labelled = rewrite(sentence, LABEL, (label, i) => {
    if (aside.after.test(sentence.text.slice(i + label.length)) || aside.before.test(sentence.text.slice(0, i))) return "";
    labels.push(label);
    return S;
  });
  if (!labels.length) return [];
  const { text, at } = rewrites.reduce((prose, [pattern, to]) => rewrite(prose, pattern, to), labelled);

  const forAll = lead.test(text);
  let mixed = eachBefore.test(text);
  let end = 0;
  const numbers = [...text.matchAll(count)].flatMap((match) => {
    const [before, after] = [text.slice(0, match.index), text.slice(match.index + match[0].length)];
    const inParens = IN_PARENS.test(after);
    if (!inParens && (match[2] === "個" || /\b(?:Phase|Figure|Step|Section)\s*$/i.test(before) ||
        ![counted, adjacent, stated].some((form) => form.test(after)))) return [];
    const near = [text.slice(end, match.index).replace(NOTE, "").split(clause).at(-1)!, after.replace(NOTE, "").split(clause)[0].split(/\d/)[0]];
    end = match.index + match[0].length;
    const total = whole.before.test(near[0]) || whole.after.test(near[1]);
    const each = !total && (forAll || eachBefore.test(near[0]) || eachAfter.test(near[1]));
    mixed ||= each;
    return [{
      count: Number(match[1]), at: at[match.index], after, each, total,
      /** この数より前にある規格の数。 */
      passed: before.split(S).length - 1,
      next: inParens || adjacent.test(after),
    }];
  });

  /** 「片手に M2×5 を4本、M2×6 を2本」のように、同じ文のほかの本数に付いた語が掛かるかもしれない数は、決めつけない。 */
  const eachOf = (n: (typeof numbers)[number]) => n.each || (mixed && !n.total ? undefined : false);
  /** 並べた規格に掛かる「それぞれ」「ずつ」は、規格ごとの意味にもなる。 */
  const eachOfRun = (n: (typeof numbers)[number]) => eachOf(n) && undefined;
  const between = text.replace(NOTE_WITHOUT_LABEL, "").split(S).slice(1, -1);
  const found: ScrewCount[] = [];
  /** 本数と組にした最後の規格。 */
  let used = -1;
  for (let i = 0; i < numbers.length; i++) {
    const { count, at, passed, after } = numbers[i];
    const each = eachOf(numbers[i]);
    if (numbers[i].next || (passed - 1 === used && stated.test(after))) {
      used = passed;
      found.push({ screw: labels[used], count, each, at });
      continue;
    }
    const run = labels.slice(used + 1, passed);
    if (run.length > 1 && between.slice(used + 1, passed - 1).every((words) => COORDINATED.test(words))) {
      const group = numbers.slice(i, i + run.length).filter((n) => !n.next && n.passed === passed);
      used = passed - 1;
      if (group.length === run.length) {
        // 「M2×5 と M2×6 を、それぞれ4本と2本」は、並べた順に組にする
        found.push(...group.map((n, k) => ({ screw: run[k], count: n.count, each: eachOfRun(n), at: n.at })));
        i += run.length - 1;
        continue;
      }
      if (group.length === 1) {
        found.push(...run.map((screw) => ({ screw, count, each: eachOfRun(numbers[i]), at })));
        continue;
      }
    }
    used = passed - 1;
    found.push({ screw: labels[used], count, each, at });
  }
  return found;
}

const show = ({ screw = "（規格を読み取れない）", count, each }: ScrewCount) => `${screw} ${count}本${each ? "（片手・1か所あたり）" : ""}`;

/** 組を読み取れないときの直し方。 */
export const COUNT_FIX = "本数を、規格と同じ文の中で、規格のすぐ前か後に書きます（例: 「M2×5 を4本」「4 M2×5 screws」）。";
export type ScrewConflict = {
  ja: string[]; en: string[];
  /** それぞれの文章で、最初に食い違う本数がある行。本数を読み取れなければ、最初の規格がある行。 */
  line: Record<Locale, number>;
  /** 食い違いを見つけたのではなく、片方の書き方から規格と本数の組を読み取れなかった。 */
  unread: boolean;
};

/**
 * 同じ規格の本数か数え方が違う組と、同じ本数が別の規格に付いた組を返す。食い違いがなければ undefined。
 * 片方の文章でしか読み取れない本数は、言い回しの違いとみなす（数の有無は別に比べる）。ただし、本数の違う規格を
 * 並べた文章では、読み取れないと入れ替わりを見逃すので返す。
 */
export function conflictingScrewCounts(ja: string, en: string): ScrewConflict | undefined {
  const all = [screwCounts(ja, "ja"), screwCounts(en, "en")];
  // 1 は「an M2×5 screw」のように、片方の言語にだけ現れる。
  const [allJa, allEn] = all.map((counts) => counts.filter((c) => c.count !== 1));
  let [left, right] = [allJa, allEn];
  const pairOff = (same: (a: ScrewCount, b: ScrewCount) => boolean) => {
    left = left.filter((a) => {
      const at = right.findIndex((b) => a.count === b.count && same(a, b));
      if (at >= 0) right = right.toSpliced(at, 1);
      return at < 0;
    });
  };
  pairOff((a, b) => a.screw === b.screw && a.each === b.each);
  pairOff((a, b) => a.screw === b.screw && (a.each === undefined || b.each === undefined));
  pairOff((a, b) => !a.screw || !b.screw);
  const conflicts = (a: ScrewCount, b: ScrewCount) => !!a.screw && !!b.screw && (a.screw === b.screw || a.count === b.count);
  const result = (inJa: ScrewCount[], inEn: ScrewCount[], unread: boolean): ScrewConflict => ({
    ja: inJa.map(show), en: inEn.map(show), unread,
    line: { ja: lineOf(ja, inJa[0]?.at ?? ja.search(LABEL)), en: lineOf(en, inEn[0]?.at ?? en.search(LABEL)) },
  });
  const [onlyJa, onlyEn] = [left.filter((a) => right.some((b) => conflicts(a, b))), right.filter((b) => left.some((a) => conflicts(a, b)))];
  if (onlyJa.length) return result(onlyJa, onlyEn, false);

  const several = all.some((counts) => counts.some((a) => counts.some((b) => a.screw && b.screw && a.screw !== b.screw && a.count !== b.count)));
  const unread = (from: ScrewCount[], other: ScrewCount[]) => from.some((a) => a.screw && !other.some((b) => b.screw === a.screw && b.count === a.count));
  return several && (unread(allJa, allEn) || unread(allEn, allJa)) ? result(allJa, allEn, true) : undefined;
}
