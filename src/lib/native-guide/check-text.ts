/** 手で書いた文章の中の本数・個数・版・品番・刻印を、guide.yaml の値と照らし合わせる。 */
import type { Locale } from "../../i18n/ui";
import { nearest, type Finding } from "./issue";
import { screwLabel, totalOf, type Joint, type NativeGuide } from "./schema";

/** 数字で始まる刻印の「L·R」は、左右それぞれに印刷された文字（03L USB・03R USB）でも書ける。 */
const silkForms = (silk: string) => {
  const pair = silk.match(/^(.*)([A-Z])·([A-Z])(.*)$/);
  return pair ? [silk, `${pair[1]}${pair[2]}${pair[4]}`, `${pair[1]}${pair[3]}${pair[4]}`] : [silk];
};
/** 刻印と同じ並びの文字列（01L MAIN なら「数字 2 つ・英大文字・空白・英大文字 4 つ」）を探す式。 */
const shapeOf = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\d/g, "\\d").replace(/[A-Z]/g, "[A-Z]");

type Part = { names: Record<Locale, string>; qty: number };
export type TextFacts = {
  guide: NativeGuide;
  silks: Set<string>;
  silkShape?: RegExp;
  /** 品番と仕様に出てくる型番。 */
  codes: Set<string>;
  parts: Part[];
};

const CODE = /(?<![\w-])(?=[A-Z0-9.-]*\d)[A-Z][A-Z0-9]*(?:[-.][A-Z0-9]+)+(?![\w-])/g;

export function textFacts(guide: NativeGuide): TextFacts {
  const silks = new Set(guide.boards.flatMap((b) => silkForms(b.silk)));
  const shapes = [...new Set([...silks].filter((s) => s.length >= 4).map(shapeOf))];
  const plain = (name: string) => name.replace(/\s*[（(].*$/, "").replaceAll("`", "");
  const strings = [
    ...Object.values(guide.screws).map((s) => s.part ?? ""),
    ...guide.handsolder.map((p) => p.part),
    ...guide.parts.flatMap((p) => [p.spec.ja, p.spec.en]),
    guide.hardware, ...guide.versions.map((v) => v.value),
  ];
  return {
    guide,
    silks,
    silkShape: shapes.length ? new RegExp(`(?<![\\w·])(?:${shapes.join("|")})(?![\\w])`, "g") : undefined,
    codes: new Set(strings.flatMap((s) => s.match(CODE) ?? [])),
    parts: [...guide.parts, ...guide.handsolder].map(({ name, qty }) => ({ names: { ja: plain(name.ja), en: plain(name.en) }, qty })),
  };
}

const ENGLISH = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const ENGLISH_NUMBER = new RegExp(`\\b(?:${ENGLISH.join("|")})\\b`, "gi");
export const englishNumber = (word: string) => String(ENGLISH.indexOf(word.toLowerCase()));

const NOUN = "(?:M\\d|screws?|keys?|switch(?:es)?|sockets?|boards?|magnets?|inserts?|nuts?|feet|cells?|batter(?:y|ies)|LEDs?|diodes?|pieces?|wires?)";
const VAGUE: Record<Locale, RegExp> = {
  ja: /(?:約|およそ|だいたい|ざっと)\s*\d+\s*(?:本|個|枚|組|か所|キー)|\d+\s*(?:本|個|枚|組|か所|キー)\s*(?:くらい|ぐらい|程度|前後|ほど|以上|以下)|\d+\s*[〜～~–-]\s*\d+\s*(?:本|個|枚|組|か所|キー)|(?<![個本枚員点総回])数(?:本|個|枚)(?!数)/,
  en: new RegExp(`\\b(?:about|around|approximately|roughly|nearly|almost|at least|up to)\\s+\\d+\\s+${NOUN}\\b|\\b\\d+\\s*[–-]\\s*\\d+\\s+${NOUN}\\b|\\b(?:several|a few|some|a couple of)\\s+${NOUN}\\b`, "i"),
};
/** ハードウェアやソフトウェアの版。A-5.12.0-35deg・REV.0・v1.2・0.9.0 など。「Choc V2」のような製品名の一部は数えない。 */
const VERSION = /(?<![\w.-])(?:(?:[A-Z]-)?\d+\.\d+\.\d+(?:-[A-Za-z0-9]+)*|(?:REV|Rev)\.?\s?\d+(?:\.\d+)*|[vV]\d+(?:\.\d+)+)(?!\w|\.\d)/g;
const SCREW = "M\\d+(?:\\.\\d+)?×\\d+(?:\\.\\d+)?";
const SCREW_LABEL = new RegExp(`(?<!\\w)${SCREW}(?![\\d.])`, "g");
/** ネジの種類と本数が同じ句にある書き方。 */
const SCREW_COUNT: Record<Locale, { pattern: RegExp; screw?: number; count: number }[]> = {
  ja: [
    { pattern: new RegExp(`(${SCREW})(?:（[^）]*）)?[^。、M\\d]{0,12}(\\d+)\\s*本`, "g"), screw: 1, count: 2 },
    { pattern: /(\d+)\s*本のネジ|ネジ[をはがの]?\s*(\d+)\s*本/g, count: 1 },
  ],
  en: [
    { pattern: new RegExp(`(?<![\\w.-])(\\d+)\\s+(${SCREW})`, "g"), screw: 2, count: 1 },
    { pattern: new RegExp(`(${SCREW})(?: \\([^)]*\\))?,\\s*(\\d+)\\s+(?:per|in|each|on)\\b`, "g"), screw: 1, count: 2 },
    { pattern: /(?<![\w.×-])(\d+) screws\b/g, count: 1 },
  ],
};
const COUNT_HEADER = /^(?:本数|個数|Count|Quantity|Qty)$/i;

export type TextContext = {
  lang: Locale;
  facts?: TextFacts;
  /** 同じ節の <Screws> が指す締結箇所。あれば、その節で締める本数だけを正しい数とみなす。 */
  joints?: readonly string[];
  figures?: number;
  /** 等幅で書いた語。刻印の書き間違いを、字数が違うときも見つける。 */
  codes?: readonly string[];
  row?: { header: string[]; cells: string[] };
};

/** 本文に書いてよい本数。左右それぞれと合計、長さごとの総数のどれか。 */
function screwCounts(guide: NativeGuide, screw: string | undefined, here: readonly string[]): Set<number> {
  const own = guide.joints.filter((j) => !screw || screwLabel(j.screw) === screw);
  const local = own.filter((j) => here.includes(j.id));
  const sides = (list: Joint[]) => [(j: Joint) => j.left ?? 0, (j: Joint) => j.right ?? 0, totalOf].map((pick) => list.reduce((n, j) => n + pick(j), 0));
  // 1 は「1 本ずつ」のように、合計とは別に使う。
  return new Set([1, ...sides(own), ...sides(local), ...(local.length ? local : own).flatMap((j) => sides([j]))].filter((n) => n > 0));
}

export function checkText(raw: string, { lang, facts, joints = [], figures, codes = [], row }: TextContext): Omit<Finding, "line">[] {
  const found: Omit<Finding, "line">[] = [];
  const text = lang === "en" ? raw.replace(ENGLISH_NUMBER, englishNumber) : raw;

  const placeholder = text.match(/\b(?:TODO|TBD|FIXME|XXX)\b/);
  if (placeholder) found.push({ code: "text/placeholder", message: "書きかけの印が残っています", actual: placeholder[0], fix: "内容を書いて印を消します。" });
  const vague = text.match(VAGUE[lang]);
  if (vague) {
    found.push({ code: "fact/approximate", message: "部品の数を曖昧に書いています", expected: "整数", actual: vague[0], fix: "一次資料で数えた整数を書きます。ネジなら <Screws joint=\"…\" /> に置き換えます。" });
  }
  if (figures !== undefined) {
    for (const [mention, number] of text.matchAll(lang === "ja" ? /図\s?(\d+)/g : /\bFigure\s(\d+)/g)) {
      if (Number(number) < 1 || Number(number) > figures) {
        found.push({ code: "figure/ref", message: `${mention} はありません`, expected: `1〜${figures}`, actual: Number(number), fix: "図の番号は本文に置いた順に付きます。番号を数え直します。" });
      }
    }
  }
  if (!facts) return found;
  const { guide } = facts;

  const versions = [guide.hardware, ...guide.versions.map((v) => v.value)];
  for (const [version] of text.matchAll(VERSION)) {
    if (versions.some((v) => v === version || v.startsWith(`${version}-`))) continue;
    found.push({
      code: "version/mismatch", message: `版 ${version} が guide.yaml にありません`, expected: versions, actual: version,
      fix: "このガイドの対象なら hardware と同じ表記に直します。別の部品やソフトウェアの版なら、出典を付けて versions に足します。",
    });
  }

  const labels = Object.keys(guide.screws).map(screwLabel);
  for (const [label] of text.matchAll(SCREW_LABEL)) {
    if (!labels.includes(label)) {
      found.push({ code: "screw/unknown", message: `ネジ ${label} が guide.yaml にありません`, expected: labels, actual: label, fix: `${nearest(label, labels)?.value ?? "…"} の書き間違いを直すか、BOM を確かめて screws に足します。` });
    }
  }
  const countScrews = (count: number, screw?: string) => {
    if (!guide.joints.length || (screw && !labels.includes(screw))) return;
    const allowed = screwCounts(guide, screw, joints);
    if (allowed.has(count)) return;
    found.push({
      code: "fact/unsupported-number", message: `${screw ? `${screw} が` : "ネジが"}${count}本になる締結箇所は、guide.yaml にありません`,
      expected: [...allowed].sort((a, b) => a - b), actual: count, fix: "数を直すか、<Screws joint=\"…\" /> に置き換えて joints の本数を表示します。",
    });
  };
  for (const { pattern, screw, count } of SCREW_COUNT[lang]) {
    for (const match of text.matchAll(pattern)) countScrews(Number(match[count] ?? match[count + 1]), screw ? match[screw] : undefined);
  }
  if (row) {
    const inRow = [...new Set(row.cells.join(" ").match(SCREW_LABEL) ?? [])];
    const column = row.header.findIndex((h) => COUNT_HEADER.test(h.trim()));
    const value = row.cells[column]?.trim() ?? "";
    if (inRow.length === 1 && /^\d+$/.test(value)) countScrews(Number(value), inRow[0]);
  }

  const { left, right } = guide.keys;
  const keys = new Set([left, right, totalOf(guide.keys), ...guide.boards.map((b) => b.keys)].filter((n) => n !== undefined));
  const total = totalOf(guide.keys);
  for (const [mention, count] of text.matchAll(lang === "ja" ? /(\d+)\s*キー/g : /(?<![\w.-])(\d+)[- ]keys?\b/gi)) {
    // 「3 キーを同時に押す」のような少ない数は、機種のキー数とは限らない。
    if (Number(count) >= Math.min(10, total) && !keys.has(Number(count))) {
      found.push({ code: "fact/unsupported-number", message: `キー数 ${mention} が guide.yaml と合いません`, expected: [...keys], actual: Number(count), fix: "keys と基板ごとの keys を確かめ、間違っている方を直します。" });
    }
  }
  const halves = /キー|\bkeys?\b/i.test(text) && text.match(lang === "ja" ? /左(\d+)[、,]\s*右(\d+)/ : /(\d+) left, (\d+) right/);
  if (halves && left !== undefined && (Number(halves[1]) !== left || Number(halves[2]) !== right)) {
    found.push({ code: "fact/unsupported-number", message: "左右のキー数が guide.yaml と合いません", expected: [left, right], actual: [Number(halves[1]), Number(halves[2])], fix: "keys の left と right を確かめ、間違っている方を直します。" });
  }
  for (const { names, qty } of facts.parts) {
    const name = names[lang].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = text.match(lang === "ja" ? new RegExp(`(?<![一-龠ァ-ヶーA-Za-z])${name}[をはがの]?\\s*(\\d+)\\s*(?:個|枚|本|組)`) : new RegExp(`(?<![\\w.-])(\\d+) ${name}\\b`, "i"));
    if (match && Number(match[1]) > qty) {
      found.push({ code: "fact/unsupported-number", message: `${names[lang]} は 1 台に ${qty} です`, expected: `${qty} 以下`, actual: Number(match[1]), fix: "guide.yaml の qty を一次資料で確かめ、間違っている方を直します。" });
    }
  }

  for (const [code] of text.matchAll(CODE)) {
    if (facts.codes.has(code)) continue;
    const close = nearest(code, [...facts.codes].filter((c) => c.length === code.length));
    if (close && close.distance <= 2) {
      found.push({ code: "part/mismatch", message: `型番 ${code} が guide.yaml にありません`, expected: close.value, actual: code, fix: `${close.value} の書き間違いを直すか、BOM を確かめて guide.yaml に足します。` });
    }
  }
  const alike = codes.filter((c) => c.length >= 5 && (nearest(c, facts.silks)?.distance ?? 9) <= 2);
  for (const silk of new Set([...alike, ...(facts.silkShape ? text.match(facts.silkShape) ?? [] : [])])) {
    if (facts.silks.has(silk)) continue;
    found.push({
      code: "silk/mismatch", message: `刻印 ${silk} の基板が guide.yaml にありません`, expected: [...facts.silks], actual: silk,
      fix: `基板の写真か図で文字を確かめ、${nearest(silk, facts.silks)!.value} などの正しい刻印に直します。`,
    });
  }
  return found;
}
