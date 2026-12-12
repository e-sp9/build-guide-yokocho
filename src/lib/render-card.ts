/**
 * ガイドカードの HTML を生成する。
 * サーバー（Astro の初期表示）とブラウザ（検索結果の描画）で同じ関数を使い、見た目を完全に揃える。
 */
import { diffInDays, formatDate } from "./dates";
import { keyboardGlyphSvg } from "./glyph";
import type { ClientGuide, TagInfo } from "./guides";
import type { Locale } from "../i18n/ui";

export type CardLabels = {
  by: string;
  openGuide: string;
  newTab: string;
  share: string;
  copied: string;
  copyFailed: string;
  added: string;
  updated: string;
  badgeNew: string;
  badgeUpdated: string;
  tags: string;
  shops: string;
};

export type CardContext = {
  lang: Locale;
  labels: CardLabels;
  tagsByKey: ReadonlyMap<string, TagInfo>;
  /** 鮮度バッジの基準日（YYYY-MM-DD） */
  today: string;
  freshDays: number;
  /** 詳細ページへのパス */
  detailHref: (id: string) => string;
  /** 見出しレベル（一覧は h3） */
  headingLevel?: 2 | 3 | 4;
  /** 先頭のカードは画像を優先読み込みにする */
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

export function isFresh(date: string | undefined, today: string, days: number): boolean {
  if (!date) return false;
  const d = diffInDays(today, date);
  return d >= 0 && d < days;
}

export function tagLabel(tag: TagInfo | undefined, key: string, lang: Locale): string {
  if (!tag) return key;
  return lang === "en" ? tag.en : tag.ja;
}

const SHARE_ICON =
  '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 10.5V2"/><path d="M5 5l3-3 3 3"/><path d="M3 8.5v4.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5V8.5"/></svg>';

export function renderThumb(guide: Pick<ClientGuide, "image" | "imageAlt" | "name">, jaTags: readonly string[], eager = false): string {
  const glyph = keyboardGlyphSvg(jaTags);
  const img = guide.image
    ? `<img class="guide-thumb__img" src="${escapeHtml(guide.image)}" alt="${escapeHtml(guide.imageAlt ?? "")}" width="640" height="320" loading="${eager ? "eager" : "lazy"}" decoding="async" data-thumb-img>`
    : "";
  return `<div class="guide-thumb${guide.image ? " has-image" : ""}">${glyph}${img}</div>`;
}

export function renderGuideCard(guide: ClientGuide, position: number, ctx: CardContext): string {
  const { labels, lang, tagsByKey } = ctx;
  const h = ctx.headingLevel ?? 3;
  const titleId = `guide-${guide.id}-title`;
  const href = ctx.detailHref(guide.id);
  const jaTags = guide.tags.map((k) => tagsByKey.get(k)?.ja ?? k);
  const isNew = isFresh(guide.addedAt, ctx.today, ctx.freshDays);
  const isUpdated =
    !isNew && !!guide.updatedAt && guide.updatedAt > guide.addedAt && isFresh(guide.updatedAt, ctx.today, ctx.freshDays);

  const badge = isNew
    ? `<span class="badge badge--new">${escapeHtml(labels.badgeNew)}</span>`
    : isUpdated
      ? `<span class="badge badge--updated">${escapeHtml(labels.badgeUpdated)}</span>`
      : "";

  const dateText =
    guide.updatedAt && guide.updatedAt > guide.addedAt
      ? `<time datetime="${guide.updatedAt}">${escapeHtml(labels.updated)} ${formatDate(guide.updatedAt)}</time>`
      : `<time datetime="${guide.addedAt}">${escapeHtml(labels.added)} ${formatDate(guide.addedAt)}</time>`;

  const tags = guide.tags
    .map((k) => `<li>${escapeHtml(tagLabel(tagsByKey.get(k), k, lang))}</li>`)
    .join("");

  const shops = guide.shops
    .map(
      (s) =>
        `<li><a class="guide-card__shop" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)}<span class="ext" aria-hidden="true">↗</span><span class="sr-only">${escapeHtml(labels.newTab)}</span></a></li>`
    )
    .join("");

  const num = String(position).padStart(3, "0");

  return `<article class="guide-card" data-guide-id="${escapeHtml(guide.id)}" aria-labelledby="${titleId}">
<a class="guide-card__thumb" href="${escapeHtml(href)}" tabindex="-1" aria-hidden="true">${renderThumb(guide, jaTags, ctx.eager)}</a>
<div class="guide-card__meta"><span class="guide-card__num">N°${num}</span><span class="guide-card__rule" aria-hidden="true"></span>${badge}${dateText}</div>
<h${h} class="guide-card__title" id="${titleId}"><a href="${escapeHtml(href)}">${escapeHtml(guide.name)}</a></h${h}>
<p class="guide-card__designer">${escapeHtml(labels.by)} <span>${escapeHtml(guide.designer)}</span></p>
<p class="guide-card__desc">${escapeHtml(guide.description)}</p>
<ul class="guide-card__tags" aria-label="${escapeHtml(labels.tags)}">${tags}</ul>
<div class="guide-card__actions">
<a class="guide-card__guide" href="${escapeHtml(guide.url)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(labels.openGuide)}</span><span class="ext" aria-hidden="true">↗</span><span class="sr-only">${escapeHtml(labels.newTab)}</span></a>
<button type="button" class="guide-card__share" data-share-path="${escapeHtml(href)}" data-share-title="${escapeHtml(guide.name)}" data-copied-label="${escapeHtml(labels.copied)}" data-copy-failed-label="${escapeHtml(labels.copyFailed)}" aria-label="${escapeHtml(`${labels.share}: ${guide.name}`)}" title="${escapeHtml(labels.share)}">${SHARE_ICON}</button>
</div>
${shops ? `<ul class="guide-card__shops" aria-label="${escapeHtml(labels.shops)}">${shops}</ul>` : ""}
</article>`;
}
