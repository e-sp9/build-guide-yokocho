/**
 * ビルド時にガイドデータを整形するための純粋関数群。
 * astro:content には依存しないので、テストや CLI からも使える。
 */
import { diffInDays, maxDate } from "./dates";
import { FACET_GROUPS, FACET_TAGS, FEATURE_TAG_PRIORITY, facetValuesFor, tagKeyFrom } from "./facets";
import type { FacetGroupId } from "./facets";
import { extractKeyCount } from "./key-count";
import type { GuideData } from "./guide-schema";
import type { Locale } from "../i18n/ui";

export type GuideRecord = GuideData & { id: string };

export type TagInfo = {
  key: string;
  ja: string;
  en: string;
  count: number;
  /** ファセットに属するタグならそのグループ */
  group?: FacetGroupId;
};

/** クライアントに渡す 1 ガイド分のデータ（表示言語ごと） */
export type ClientGuide = {
  id: string;
  name: string;
  designer: string;
  description: string;
  keyCount: number | null;
  url: string;
  native?: true;
  /** タグキー（データの tags と同じ順） */
  tags: string[];
  shops: { name: string; url: string }[];
  addedAt: string;
  updatedAt?: string;
  image?: string;
  imageAlt?: string;
  facets: Record<FacetGroupId, string[]>;
};

export type ClientPayload = {
  lang: Locale;
  lastUpdated: string;
  tags: TagInfo[];
  guides: ClientGuide[];
};

/** 新着順（掲載日の新しい順 → ID 順）。データの格納順とフィードに使用。 */
export function sortByNewest<T extends { id: string; addedAt: string }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    a.addedAt === b.addedAt ? a.id.localeCompare(b.id) : a.addedAt < b.addedAt ? 1 : -1
  );
}

/** 日本語タグ → 英語タグ・URL キーの対応表をデータから作る。 */
export function buildTagDictionary(guides: readonly GuideRecord[]): TagInfo[] {
  const enVotes = new Map<string, Map<string, number>>();
  const counts = new Map<string, number>();
  for (const g of guides) {
    g.tags.forEach((tag, i) => {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
      const en = g.tagsEn?.[i];
      if (!en) return;
      const votes = enVotes.get(tag) ?? new Map<string, number>();
      votes.set(en, (votes.get(en) ?? 0) + 1);
      enVotes.set(tag, votes);
    });
  }

  const groupOf = new Map<string, FacetGroupId>();
  for (const group of FACET_GROUPS) {
    for (const option of group.options) for (const t of option.tags) groupOf.set(t, group.id);
  }

  const used = new Set<string>();
  const infos: TagInfo[] = [];
  for (const [ja, count] of counts) {
    const votes = enVotes.get(ja);
    const en = votes ? [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0] : ja;
    let key = tagKeyFrom(en);
    if (used.has(key)) key = `${key}-${tagKeyFrom(ja)}`;
    used.add(key);
    infos.push({ key, ja, en, count, group: groupOf.get(ja) });
  }
  return orderFeatureTags(infos);
}

/** 特徴タグの表示順: 優先リスト → 件数の多い順 → 名前順 */
export function orderFeatureTags(tags: TagInfo[]): TagInfo[] {
  const rank = (t: TagInfo) => {
    const i = FEATURE_TAG_PRIORITY.indexOf(t.ja);
    return i === -1 ? FEATURE_TAG_PRIORITY.length : i;
  };
  return [...tags].sort(
    (a, b) => rank(a) - rank(b) || b.count - a.count || a.ja.localeCompare(b.ja, "ja")
  );
}

export function featureTags(tags: readonly TagInfo[]): TagInfo[] {
  return tags.filter((t) => !FACET_TAGS.has(t.ja));
}

export function lastUpdatedOf(guides: readonly GuideRecord[]): string {
  return maxDate(guides.flatMap((g) => [g.addedAt, g.updatedAt])) ?? "";
}

export function toClientGuide(g: GuideRecord, lang: Locale, dict: Map<string, TagInfo>): ClientGuide {
  return {
    id: g.id,
    name: g.name,
    designer: g.designer,
    description: lang === "en" && g.descriptionEn ? g.descriptionEn : g.description,
    keyCount: extractKeyCount(g),
    url: g.url,
    ...(g.native ? { native: g.native } : {}),
    tags: g.tags.map((t) => dict.get(t)?.key ?? tagKeyFrom(t)),
    shops: g.shopLinks.map((s) => ({ name: s.name, url: s.url })),
    addedAt: g.addedAt,
    ...(g.updatedAt && g.updatedAt !== g.addedAt ? { updatedAt: g.updatedAt } : {}),
    ...(g.image ? { image: g.image } : {}),
    ...(g.imageAlt ? { imageAlt: g.imageAlt } : {}),
    facets: facetValuesFor(g.tags),
  };
}

export function buildClientPayload(guides: readonly GuideRecord[], lang: Locale): ClientPayload {
  const tags = buildTagDictionary(guides);
  const dict = new Map(tags.map((t) => [t.ja, t]));
  return {
    lang,
    lastUpdated: lastUpdatedOf(guides),
    tags,
    guides: sortByNewest([...guides]).map((g) => toClientGuide(g, lang, dict)),
  };
}

export type UpdateLogEntry = {
  date: string;
  kind: "added" | "updated";
  guides: { id: string; name: string; designer: string }[];
};

/** 「更新履歴」用: 日付ごとに追加・更新されたガイドをまとめる（新しい順） */
export function buildUpdateLog(guides: readonly GuideRecord[], limit = 5): UpdateLogEntry[] {
  const map = new Map<string, UpdateLogEntry>();
  const push = (date: string, kind: UpdateLogEntry["kind"], g: GuideRecord) => {
    const key = `${date}:${kind}`;
    const entry = map.get(key) ?? { date, kind, guides: [] };
    entry.guides.push({ id: g.id, name: g.name, designer: g.designer });
    map.set(key, entry);
  };
  for (const g of guides) {
    push(g.addedAt, "added", g);
    if (g.updatedAt && g.updatedAt > g.addedAt) push(g.updatedAt, "updated", g);
  }
  return [...map.values()]
    .sort((a, b) =>
      a.date === b.date ? (a.kind === "added" ? -1 : 1) : a.date < b.date ? 1 : -1
    )
    .slice(0, limit)
    .map((e) => ({ ...e, guides: [...e.guides].sort((a, b) => a.name.localeCompare(b.name)) }));
}

/** 直近 days 日以内（基準日 today を含む）に掲載されたガイド数 */
export function countAddedWithin(guides: readonly GuideRecord[], today: string, days: number): number {
  return guides.filter((g) => {
    const d = diffInDays(today, g.addedAt);
    return d >= 0 && d < days;
  }).length;
}

/** 詳細ページの「似ているガイド」: タグ・設計者の共通点でスコアリング */
export function relatedGuides(target: GuideRecord, guides: readonly GuideRecord[], limit = 6): GuideRecord[] {
  const tf = facetValuesFor(target.tags);
  const targetFeatures = new Set(target.tags.filter((t) => !FACET_TAGS.has(t)));
  return guides
    .filter((g) => g.id !== target.id)
    .map((g) => {
      const f = facetValuesFor(g.tags);
      let score = 0;
      if (g.designer === target.designer) score += 3;
      const overlap = (k: FacetGroupId, w: number) => {
        if (f[k].some((v) => tf[k].includes(v))) score += w;
      };
      overlap("form", 3);
      overlap("layout", 2);
      overlap("size", 2);
      overlap("switch", 1);
      for (const t of g.tags) if (targetFeatures.has(t)) score += 1;
      return { g, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.g.addedAt < b.g.addedAt ? 1 : -1) || a.g.id.localeCompare(b.g.id))
    .slice(0, limit)
    .map((x) => x.g);
}
