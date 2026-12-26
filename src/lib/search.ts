/**
 * 検索・絞り込み・並び替え・ページ分割のロジック（ブラウザとテストで共用）。
 */
import { discover } from "./discovery";
import type { ClientGuide, TagInfo } from "./guides";
import type { FacetGroupId } from "./facets";

export type SortKey = "random" | "relevance" | "new" | "updated" | "name" | "designer";
export const SORT_KEYS: readonly SortKey[] = ["random", "relevance", "new", "updated", "name", "designer"];

export type BrowserState = {
  q: string;
  form: string[];
  size: string[];
  layout: string[];
  switch: string[];
  /** 特徴タグ（タグキー）。すべてを含むガイドに絞る（AND） */
  tags: string[];
  /** 購入リンクがあるガイドだけ */
  shop: boolean;
  /** 横丁で本文を読めるガイドだけ */
  native: boolean;
  /** null のときは自動（キーワードがあれば関連度順、なければランダム） */
  sort: SortKey | null;
  /** URL で指定された並び。省略時は訪問ごとに履歴に記録する。 */
  seed?: number;
  page: number;
};

export const FACET_KEYS: readonly FacetGroupId[] = ["form", "size", "layout", "switch"];

export function emptyState(): BrowserState {
  return { q: "", form: [], size: [], layout: [], switch: [], tags: [], shop: false, native: false, sort: null, page: 1 };
}

// ---------------------------------------------------------------------------
// 正規化
// ---------------------------------------------------------------------------

const HYPHENS = /[‐-―−﹘﹣－]/g;

/**
 * 検索用の正規化: 全角/半角（NFKC）、大文字/小文字、カタカナ/ひらがな、ハイフン類、
 * 寸法のかけ算記号（M2×5 と M2x5、3 × 6 と 3x6）の揺れを吸収する。
 */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(HYPHENS, "-")
    .replace(/(\d) ?[x×✕] ?(?=\d)/g, "$1x")
    .replace(/\s+/g, " ")
    .trim();
}

/** 区切り文字を取り除いた形（"corne v4" と "cornev4"、"3x6" と "3 x 6" を同一視する） */
export function compactText(normalized: string): string {
  return normalized.replace(/[\s\-_.・·/#()（）[\]]+/g, "");
}

/** スペース（全角含む）区切りのキーワード。重複は除く。 */
export function tokenize(query: string): string[] {
  const n = normalizeText(query);
  if (!n) return [];
  return [...new Set(n.split(" ").filter(Boolean))];
}

// ---------------------------------------------------------------------------
// インデックス
// ---------------------------------------------------------------------------

export type IndexedGuide = {
  guide: ClientGuide;
  name: string;
  nameCompact: string;
  designer: string;
  tagText: string;
  description: string;
  shops: string;
  hay: string;
  hayCompact: string;
  sortName: string;
  updatedKey: string;
  tieBreak: number;
};

// 一括更新された機種がシリーズごとに続かないよう、同日のみ ID 由来の固定順にする。
// FNV-1a を使い、言語切替・再読み込み・ページ送りでも順序を保つ。
function updateOrder(id: string): number {
  let hash = 0x811c9dc5;
  for (const c of `self-made:${id}`) hash = Math.imul(hash ^ c.charCodeAt(0), 0x01000193);
  return hash >>> 0;
}

export function buildIndex(guides: readonly ClientGuide[], tags: readonly TagInfo[]): IndexedGuide[] {
  const byKey = new Map(tags.map((t) => [t.key, t]));
  return guides.map((guide) => {
    const name = normalizeText(guide.name);
    const designer = normalizeText(guide.designer);
    const tagText = normalizeText(
      guide.tags
        .map((k) => {
          const t = byKey.get(k);
          return t ? `${t.ja} ${t.en} ${t.key}` : k;
        })
        .join(" ")
    );
    const description = normalizeText(guide.description);
    const shops = normalizeText(guide.shops.map((s) => s.name).join(" "));
    const hay = [name, designer, tagText, description, shops, guide.id].join("\n");
    return {
      guide,
      name,
      nameCompact: compactText(name),
      designer,
      tagText,
      description,
      shops,
      hay,
      hayCompact: compactText(hay),
      sortName: guide.name.normalize("NFKC").toLowerCase(),
      tieBreak: updateOrder(guide.id),
      updatedKey: guide.updatedAt && guide.updatedAt > guide.addedAt ? guide.updatedAt : guide.addedAt,
    };
  });
}

// ---------------------------------------------------------------------------
// 絞り込み
// ---------------------------------------------------------------------------

export function matchesQuery(ix: IndexedGuide, tokens: readonly string[]): boolean {
  return tokens.every((t) => {
    if (ix.hay.includes(t)) return true;
    const c = compactText(t);
    return c.length > 0 && ix.hayCompact.includes(c);
  });
}

type FilterOptions = {
  /** 指定したファセットの条件を無視する（件数集計用） */
  ignore?: FacetGroupId | "tags" | "shop" | "native";
};

export function matchesFilters(ix: IndexedGuide, state: BrowserState, opts: FilterOptions = {}): boolean {
  for (const key of FACET_KEYS) {
    if (opts.ignore === key) continue;
    const selected = state[key];
    if (selected.length === 0) continue;
    const values = ix.guide.facets[key];
    if (!selected.some((v) => values.includes(v))) return false;
  }
  if (opts.ignore !== "tags" && state.tags.length > 0) {
    if (!state.tags.every((t) => ix.guide.tags.includes(t))) return false;
  }
  if (opts.ignore !== "native" && state.native && !ix.guide.native) return false;
  if (opts.ignore !== "shop" && state.shop && ix.guide.shops.length === 0) return false;
  return true;
}

export function filterGuides(index: readonly IndexedGuide[], state: BrowserState): IndexedGuide[] {
  const tokens = tokenize(state.q);
  return index.filter((ix) => matchesQuery(ix, tokens) && matchesFilters(ix, state));
}

export type FacetCounts = {
  form: Record<string, number>;
  size: Record<string, number>;
  layout: Record<string, number>;
  switch: Record<string, number>;
  tags: Record<string, number>;
  shop: number;
  native: number;
};

/**
 * 各選択肢を選んだ（追加した）ときに何件になるか。
 * 同じグループ内は OR なので、そのグループの条件を外した集合で数える。
 */
export function facetCounts(index: readonly IndexedGuide[], state: BrowserState): FacetCounts {
  const tokens = tokenize(state.q);
  const base = index.filter((ix) => matchesQuery(ix, tokens));
  const counts: FacetCounts = { form: {}, size: {}, layout: {}, switch: {}, tags: {}, shop: 0, native: 0 };
  for (const key of FACET_KEYS) {
    for (const ix of base) {
      if (!matchesFilters(ix, state, { ignore: key })) continue;
      for (const v of ix.guide.facets[key]) counts[key][v] = (counts[key][v] ?? 0) + 1;
    }
  }
  for (const ix of base) {
    if (!matchesFilters(ix, state)) continue;
    for (const t of ix.guide.tags) counts.tags[t] = (counts.tags[t] ?? 0) + 1;
  }
  for (const ix of base) {
    if (ix.guide.shops.length > 0 && matchesFilters(ix, state, { ignore: "shop" })) counts.shop += 1;
    if (ix.guide.native && matchesFilters(ix, state, { ignore: "native" })) counts.native += 1;
  }
  return counts;
}

// ---------------------------------------------------------------------------
// 並び替え
// ---------------------------------------------------------------------------

export function effectiveSort(state: Pick<BrowserState, "q" | "sort">): SortKey {
  const hasQuery = tokenize(state.q).length > 0;
  if (state.sort === null) return hasQuery ? "relevance" : "random";
  if (state.sort === "relevance" && !hasQuery) return "random";
  return state.sort;
}

export function relevanceScore(ix: IndexedGuide, tokens: readonly string[]): number {
  let score = 0;
  for (const t of tokens) {
    const c = compactText(t);
    if (ix.name === t || (c && ix.nameCompact === c)) score += 100;
    else if (ix.name.startsWith(t) || (c && ix.nameCompact.startsWith(c))) score += 60;
    else if (ix.name.includes(t) || (c && ix.nameCompact.includes(c))) score += 40;
    if (ix.designer.includes(t)) score += 25;
    if (ix.tagText.includes(t)) score += 15;
    if (ix.shops.includes(t)) score += 8;
    if (ix.description.includes(t)) score += 5;
  }
  return score;
}

const collator = new Intl.Collator(["ja", "en"], { numeric: true, sensitivity: "base" });

function byNewest(a: IndexedGuide, b: IndexedGuide): number {
  if (a.guide.addedAt !== b.guide.addedAt) return a.guide.addedAt < b.guide.addedAt ? 1 : -1;
  return a.guide.id.localeCompare(b.guide.id);
}

export function sortGuides(list: readonly IndexedGuide[], state: Pick<BrowserState, "q" | "sort" | "seed">): IndexedGuide[] {
  const sort = effectiveSort(state);
  if (sort === "random") return discover(list, state.seed ?? 0);
  const out = [...list];
  switch (sort) {
    case "relevance": {
      const tokens = tokenize(state.q);
      const scores = new Map(out.map((ix) => [ix, relevanceScore(ix, tokens)]));
      return out.sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || byNewest(a, b));
    }
    case "updated":
      return out.sort((a, b) =>
        a.updatedKey === b.updatedKey
          ? a.tieBreak - b.tieBreak || byNewest(a, b)
          : a.updatedKey < b.updatedKey ? 1 : -1
      );
    case "name":
      return out.sort((a, b) => collator.compare(a.sortName, b.sortName) || byNewest(a, b));
    case "designer":
      return out.sort(
        (a, b) =>
          collator.compare(a.guide.designer, b.guide.designer) ||
          collator.compare(a.sortName, b.sortName)
      );
    case "new":
    default:
      return out.sort(byNewest);
  }
}

// ---------------------------------------------------------------------------
// ページ分割
// ---------------------------------------------------------------------------

export type PageInfo = {
  page: number;
  totalPages: number;
  total: number;
  /** 0 始まり、end は含まない */
  start: number;
  end: number;
  /** 表示用（1 始まり）。0 件のときは 0 */
  from: number;
  to: number;
};

export function paginate(total: number, requestedPage: number, pageSize: number): PageInfo {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  return { page, totalPages, total, start, end, from: total === 0 ? 0 : start + 1, to: end };
}

/** ページ番号の並び（例: 1 … 5 [6] 7 … 12）。siblings=1 なら要素数は常に 7 以下。 */
export function pageWindow(page: number, totalPages: number, siblings = 1): Array<number | "gap"> {
  const totalSlots = siblings * 2 + 5;
  if (totalPages <= totalSlots) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const left = Math.max(page - siblings, 1);
  const right = Math.min(page + siblings, totalPages);
  const showLeftGap = left > 3;
  const showRightGap = right < totalPages - 2;
  if (!showLeftGap && showRightGap) {
    const count = 3 + siblings * 2;
    return [...Array.from({ length: count }, (_, i) => i + 1), "gap", totalPages];
  }
  if (showLeftGap && !showRightGap) {
    const count = 3 + siblings * 2;
    return [1, "gap", ...Array.from({ length: count }, (_, i) => totalPages - count + 1 + i)];
  }
  const middle = Array.from({ length: right - left + 1 }, (_, i) => left + i);
  return [1, "gap", ...middle, "gap", totalPages];
}

// ---------------------------------------------------------------------------
// まとめて実行
// ---------------------------------------------------------------------------

export type QueryResult = {
  items: IndexedGuide[];
  pageItems: IndexedGuide[];
  pageInfo: PageInfo;
  sort: SortKey;
};

export function runQuery(index: readonly IndexedGuide[], state: BrowserState, pageSize: number): QueryResult {
  const sorted = sortGuides(filterGuides(index, state), state);
  const pageInfo = paginate(sorted.length, state.page, pageSize);
  return {
    items: sorted,
    pageItems: sorted.slice(pageInfo.start, pageInfo.end),
    pageInfo,
    sort: effectiveSort(state),
  };
}
