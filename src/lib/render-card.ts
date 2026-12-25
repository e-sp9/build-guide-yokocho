/** サーバーの初期表示、検索結果、関連ガイドで同じセルを使う。 */
import type { ClientGuide, TagInfo } from "./guides";
import type { Locale } from "../i18n/ui";

export type CardLabels = { newTab: string; shops: string };
export type CardContext = {
  lang: Locale;
  labels: CardLabels;
  tagsByKey: ReadonlyMap<string, TagInfo>;
  detailHref: (id: string) => string;
  headingLevel?: 2 | 3;
  eager?: boolean;
};

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

export function renderThumb(guide: Pick<ClientGuide, "image" | "imageAlt">, eager = false): string {
  if (!guide.image) return "";
  return `<div class="guide-thumb"><img class="guide-thumb__img" src="${escapeHtml(guide.image)}" alt="${escapeHtml(guide.imageAlt ?? "")}" width="640" height="320" loading="${eager ? "eager" : "lazy"}" decoding="async" data-thumb-img></div>`;
}

// 形状・サイズ・スイッチを先に、残りは機種の特徴を表す一語だけに絞る。
const featureOrder = [
  "トラックボール", "手配線", "無線", "テンキー", "Alice配列", "OLED",
  "ロータリーエンコーダ", "ホットスワップ", "3Dプリント", "ロープロファイル",
];
const shortNames: Record<string, [string, string]> = {
  "MX互換": ["MX", "MX"],
  "Choc互換": ["Choc", "Choc"],
  "Alps互換": ["Alps", "Alps"],
  "ロープロファイル": ["ロープロ", "low-profile"],
  "ロータリーエンコーダ": ["エンコーダ", "encoder"],
};

/** 仕様を表す短い語を最大 4 つ。一覧のカードと OGP で同じ語を使う。 */
export function specLabels(guide: Pick<ClientGuide, "tags">, { tagsByKey, lang }: Pick<CardContext, "tagsByKey" | "lang">): string[] {
  const tags = guide.tags.map((key) => tagsByKey.get(key)).filter((tag): tag is TagInfo => !!tag);
  const selected = ["form", "size", "switch"].flatMap((group) => tags.filter((tag) => tag.group === group));
  const feature = featureOrder.map((ja) => tags.find((tag) => tag.ja === ja)).find(Boolean);
  if (feature) selected.push(feature);
  return selected.slice(0, 4).map((tag) => shortNames[tag.ja]?.[lang === "ja" ? 0 : 1] ?? tag[lang]);
}

export const nativeLabel = { ja: "横丁で読める", en: "Read on Yokocho" };

function specs(guide: ClientGuide, ctx: CardContext): string {
  const labels = specLabels(guide, ctx).map(escapeHtml);
  const first = labels.slice(0, 2).join(" · ");
  const second = labels.slice(2).join(" · ");
  return second ? `${first} <span>${second}</span>` : first;
}

function shopLink(guide: ClientGuide, href: string, labels: CardLabels): string {
  if (!guide.shops.length) return "";
  // 複数の販売元があるときは詳細のショップ一覧へ。
  const shop = guide.shops.length === 1 ? guide.shops[0] : null;
  const name = shop ? shop.name : labels.shops;
  const url = shop ? shop.url : `${href}#shops`;
  const target = shop ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a class="guide-card__shop" href="${escapeHtml(url)}"${target} title="${escapeHtml(name)}" aria-label="${escapeHtml(guide.name + " · " + name + (shop ? labels.newTab : ""))}"><span aria-hidden="true" class="bag"></span></a>`;
}

export function renderGuideCard(guide: ClientGuide, ctx: CardContext): string {
  const h = ctx.headingLevel ?? 2;
  const id = escapeHtml(guide.id);
  const titleId = `guide-${id}-title`;
  const labelId = `guide-${id}-native`;
  const href = ctx.detailHref(guide.id);
  const thumb = renderThumb(guide, ctx.eager);
  const count = guide.keyCount;
  const unit = ctx.lang === "ja" ? "キー" : count === 1 ? " key" : " keys";
  const keys = Number.isInteger(count)
    ? `<span class="guide-card__keys">${count}<span class="sr-only">${unit}</span></span>`
    : "";
  const shop = shopLink(guide, href, ctx.labels);
  return `<article class="guide-card" data-guide-id="${id}" aria-labelledby="${titleId}">
${thumb ? `<div class="guide-card__thumb">${thumb}</div>` : ""}
<div class="guide-card__head">
<h${h} class="guide-card__title" id="${titleId}"><a href="${escapeHtml(href)}"${guide.native ? ` aria-describedby="${labelId}"` : ""}><span>${escapeHtml(guide.name)}</span></a></h${h}>
${keys || shop ? `<div class="guide-card__meta">${keys}${shop}</div>` : ""}
</div>
<div class="guide-card__byline">
<p class="guide-card__designer">${escapeHtml(guide.designer)}</p>
${guide.native ? `<span class="native-label" id="${labelId}">${nativeLabel[ctx.lang]}</span>` : ""}
</div>
<p class="guide-card__specs">${specs(guide, ctx)}</p>
</article>`;
}
