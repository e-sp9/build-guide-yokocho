/**
 * 横断検索（⌘K）の索引と検索。全機種に加え、サイト内ガイドの節を本文・品番・ネジ・刻印から探す。
 * 索引はビルド時に作り、ブラウザは検索を開いたときだけ取得する。
 */
import type { Locale } from "../i18n/ui";
import { compactText, normalizeText, tokenize } from "./search";

/** 機種 1 つ。tags と shops は PaletteIndex の一覧の番号で、同じ語を何度も送らない。 */
type GuideRow = [id: string, name: string, designer: string, description: string, otherDescription: string, tags: number[], shops: number[]];
/** サイト内ガイドの節 1 つ。 */
type SectionRow = [guide: string, anchor: string, heading: string, otherHeading: string, step: string, body: string];
export type PaletteIndex = { tags: string[]; shops: string[]; guides: GuideRow[]; sections: SectionRow[] };

export type PaletteGuide = {
  id: string; name: string; designer: string; description: string; descriptionEn?: string;
  tags: readonly string[]; tagsEn: readonly string[]; shopLinks: readonly { name: string }[];
};
export type PaletteSection = { guide: string; anchor: string; heading: Record<Locale, string>; step?: string; body: string };

export function buildPaletteIndex(guides: readonly PaletteGuide[], sections: readonly PaletteSection[], lang: Locale): PaletteIndex {
  const other = lang === "ja" ? "en" : "ja";
  const table = () => {
    const ids = new Map<string, number>();
    return { ids, at: (value: string) => ids.get(value) ?? (ids.set(value, ids.size), ids.size - 1) };
  };
  const tags = table();
  const shops = table();
  return {
    guides: guides.map((g) => {
      const description = { ja: g.description, en: g.descriptionEn ?? g.description };
      return [
        g.id, g.name, g.designer, description[lang], description[other] === description[lang] ? "" : description[other],
        g.tags.map((ja, i) => tags.at(`${ja} ${g.tagsEn[i]}`)),
        g.shopLinks.map((s) => shops.at(s.name)),
      ];
    }),
    sections: sections.map((s) => [s.guide, s.anchor, s.heading[lang], s.heading[other], s.step ?? "", s.body]),
    tags: [...tags.ids.keys()],
    shops: [...shops.ids.keys()],
  };
}

type Field = { text: string; compact: string };
const field = (value: string): Field => {
  const text = normalizeText(value);
  return { text, compact: compactText(text) };
};
const found = (f: Field, token: string, compact: string) => f.text.includes(token) || (compact !== "" && f.compact.includes(compact));

export type PaletteEntry = {
  href: string;
  title: string;
  /** 設計者、または節のある機種名と工程番号。 */
  meta: string;
  text: string;
  section: boolean;
  native: boolean;
  fields: { title: Field; other: Field; meta: Field; keywords: Field; body: Field };
};

/** 取得した索引を、検索できる形に整える。 */
export function openPaletteIndex(index: PaletteIndex, lang: Locale): PaletteEntry[] {
  const base = lang === "en" ? "/en/guides/" : "/guides/";
  // サイト内ガイドには必ず概要の節がある。索引に同じ情報を二重に持たせない。
  const native = new Set(index.sections.map(([id]) => id));
  const names = new Map(index.guides.map(([id, name]) => [id, name]));
  return [
    ...index.guides.map(([id, name, designer, description, other, tags, shops]): PaletteEntry => ({
      href: `${base}${id}/`, title: name, meta: designer, text: description, section: false, native: native.has(id),
      fields: {
        title: field(name), other: field(id), meta: field(designer), body: field(`${description}\n${other}`),
        keywords: field([...tags.map((i) => index.tags[i]), ...shops.map((i) => index.shops[i])].join("\n")),
      },
    })),
    ...index.sections.map(([guide, anchor, heading, other, step, body]): PaletteEntry => ({
      href: `${base}${guide}/#${anchor}`, title: heading, meta: [names.get(guide), step].filter(Boolean).join(" "), text: body, section: true, native: true,
      fields: { title: field(heading), other: field(other), meta: field(names.get(guide) ?? ""), keywords: field(""), body: field(body) },
    })),
  ];
}

const occurrences = (text: string, token: string) => text.split(token, 11).length - 1;

/** すべての語を含むときだけ点を返す。機種名だけが一致した節は、その機種と重なるので出さない。 */
function score({ fields, section }: PaletteEntry, tokens: readonly string[]): number {
  let total = 0;
  let own = !section;
  for (const token of tokens) {
    const compact = compactText(token);
    const { title, other, meta, keywords, body } = fields;
    let points = 0;
    if (found(title, token, compact)) {
      const at = compact || token;
      const from = compact ? title.compact : title.text;
      points += from === at ? 100 : from.startsWith(at) ? 60 : 40;
    }
    if (found(other, token, compact)) points += 30;
    if (found(keywords, token, compact)) points += 15;
    // 本文に何度も出てくる節ほど、その語を主に扱っている。
    if (found(body, token, compact)) points += 4 + occurrences(body.text, token);
    own ||= points > 0;
    if (found(meta, token, compact)) points += 25;
    if (!points) return 0;
    total += points;
  }
  return own ? total : 0;
}

/** 「電池の入れ方」のように続けて書いた語を、助詞で区切って探し直す。 */
function splitWords(query: string, lang: Locale): string[] {
  if (typeof Intl.Segmenter !== "function") return [];
  const words = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(query.normalize("NFKC"))]
    .filter((s) => s.isWordLike && !/^[\u3041-\u3096]$/.test(s.segment)).map((s) => normalizeText(s.segment));
  return [...new Set(words)];
}

export function searchPalette(entries: readonly PaletteEntry[], query: string, lang: Locale, limit = 30): { hits: PaletteEntry[]; tokens: string[] } {
  const run = (tokens: string[]) => tokens.length === 0 ? [] : entries
    .map((entry) => ({ entry, points: score(entry, tokens) }))
    .filter((r) => r.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, limit).map((r) => r.entry);
  let tokens = tokenize(query);
  let hits = run(tokens);
  if (!hits.length && tokens.length) {
    const words = splitWords(query, lang);
    if (words.join() !== tokens.join()) {
      const again = run(words);
      if (again.length) [tokens, hits] = [words, again];
    }
  }
  return { hits, tokens };
}

/** 一致した語の前後だけを、元の表記のまま切り出す。 */
export function excerpt(text: string, tokens: readonly string[], length = 90): string {
  if (text.length <= length) return text;
  // 1 文字ずつ変換して長さを保ち、見つけた位置を元の文字列でもそのまま使えるようにする。
  const folded = Array.from({ length: text.length }, (_, i) => {
    const c = text[i] === "×" ? "x" : normalizeText(text[i]);
    return c.length === 1 ? c : text[i];
  }).join("");
  const at = tokens.map((t) => folded.indexOf(t)).filter((i) => i >= 0);
  const start = at.length ? Math.max(0, Math.min(Math.min(...at) - 16, text.length - length)) : 0;
  return `${start > 0 ? "…" : ""}${text.slice(start, start + length).trim()}${start + length < text.length ? "…" : ""}`;
}
