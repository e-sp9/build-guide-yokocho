/**
 * 検索状態 ⇔ URL クエリの変換。
 * 例: /?q=corne&form=split&size=40&tag=wireless,hotswap&shop=1&native=1&sort=name&page=2
 * 新しい訪問では「/」のままにし、共有する並びだけ seed を付ける。
 */
import { FACET_KEYS, SORT_KEYS, effectiveSort, emptyState } from "./search";
import type { BrowserState, SortKey } from "./search";
import type { FacetGroupId } from "./facets";

export type StateVocabulary = {
  facets: Record<FacetGroupId, readonly string[]>;
  tags: readonly string[];
};

const MAX_QUERY_LENGTH = 100;

/** 1 以上の整数だけを受け付ける（"2junk" や "1e3"、"02" は無効） */
export function parsePage(raw: string | null): number {
  if (raw === null || !/^[1-9]\d*$/.test(raw)) return 1;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : 1;
}

export function parseSeed(raw: string | null): number | undefined {
  if (raw && /^(0|[1-9]\d{0,9})$/.test(raw) && Number(raw) < 2 ** 32) return Number(raw);
}

function readList(params: URLSearchParams, key: string, allowed: readonly string[]): string[] {
  const raw = params.getAll(key).flatMap((v) => v.split(","));
  const picked = new Set(raw.map((v) => v.trim()).filter((v) => allowed.includes(v)));
  // 並び順は定義順に揃える（同じ条件なら同じ URL になるように）
  return allowed.filter((v) => picked.has(v));
}

export function parseState(input: string | URLSearchParams, vocab: StateVocabulary): BrowserState {
  const params = typeof input === "string" ? new URLSearchParams(input) : input;
  const state = emptyState();
  state.q = (params.get("q") ?? "").slice(0, MAX_QUERY_LENGTH);
  for (const key of FACET_KEYS) state[key] = readList(params, key, vocab.facets[key]);
  state.tags = readList(params, "tag", vocab.tags);
  state.shop = params.get("shop") === "1";
  state.native = params.get("native") === "1";
  const sort = params.get("sort");
  state.sort = sort && (SORT_KEYS as readonly string[]).includes(sort) ? (sort as SortKey) : null;
  const seed = parseSeed(params.get("seed"));
  if (seed !== undefined) state.seed = seed;
  state.page = parsePage(params.get("page"));
  return state;
}

export function serializeState(state: BrowserState): URLSearchParams {
  const params = new URLSearchParams();
  const q = state.q.trim();
  if (q) params.set("q", q);
  for (const key of FACET_KEYS) if (state[key].length) params.set(key, state[key].join(","));
  if (state.tags.length) params.set("tag", state.tags.join(","));
  if (state.shop) params.set("shop", "1");
  if (state.native) params.set("native", "1");
  if (state.sort) params.set("sort", state.sort);
  if (state.seed !== undefined) params.set("seed", String(state.seed));
  if (state.page > 1) params.set("page", String(state.page));
  return params;
}

/** "?q=..." 形式（条件なしなら空文字）。カンマはエスケープしない。 */
export function toQueryString(state: BrowserState): string {
  const s = serializeState(state).toString().replaceAll("%2C", ",");
  return s ? `?${s}` : "";
}

export function isFiltered(state: BrowserState): boolean {
  return (
    state.q.trim() !== "" ||
    FACET_KEYS.some((k) => state[k].length > 0) ||
    state.tags.length > 0 ||
    state.shop ||
    state.native
  );
}

/**
 * サーバーが描画する初期一覧（条件なし・更新日順・1 ページ目）と同じ内容になる状態か。
 * ?sort=updated のように並び順を明示していても、実際の並びが更新日順なら同じ一覧になる。
 */
export function isInitialListing(state: BrowserState): boolean {
  return !isFiltered(state) && state.page === 1 && effectiveSort(state) === "updated";
}

/** 絞り込みパネル内の選択数。検索欄と「横丁で読める」は常にパネル外にある。 */
export function activeFilterCount(state: BrowserState): number {
  return FACET_KEYS.reduce((n, k) => n + state[k].length, 0) + state.tags.length + (state.shop ? 1 : 0);
}

/**
 * 状態を更新する。検索語・絞り込み・並び替えを変えたら 1 ページ目に戻す。
 * page だけを変えるときはそのまま。
 */
export function updateState(state: BrowserState, patch: Partial<BrowserState>): BrowserState {
  const next: BrowserState = { ...state, ...patch };
  const onlyPage = Object.keys(patch).every((k) => k === "page");
  if (!onlyPage) next.page = 1;
  return next;
}

export function toggleValue(list: readonly string[], value: string, order: readonly string[]): string[] {
  const set = new Set(list);
  if (set.has(value)) set.delete(value);
  else set.add(value);
  return order.filter((v) => set.has(v));
}

export function sameState(a: BrowserState, b: BrowserState): boolean {
  return toQueryString(a) === toQueryString(b);
}
