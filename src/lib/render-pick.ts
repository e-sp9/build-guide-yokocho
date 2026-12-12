/** Today's Pick のカード HTML（サーバー・クライアント共通）。 */
import { escapeHtml, tagLabel } from "./render-card";
import type { ClientGuide, TagInfo } from "./guides";
import type { Locale } from "../i18n/ui";

export type PickContext = {
  lang: Locale;
  tagsByKey: ReadonlyMap<string, TagInfo>;
  detailHref: (id: string) => string;
  labels: { by: string; openGuide: string; newTab: string; tags: string };
};

export function renderPickCard(guide: ClientGuide, slot: number, ctx: PickContext): string {
  const num = String(slot + 1).padStart(2, "0");
  const href = ctx.detailHref(guide.id);
  const tags = guide.tags
    .slice(0, 6)
    .map((k) => `<li>${escapeHtml(tagLabel(ctx.tagsByKey.get(k), k, ctx.lang))}</li>`)
    .join("");
  return `<article class="pick-card" data-pick-id="${escapeHtml(guide.id)}" aria-labelledby="pick-${slot}-title">
<p class="pick-card__head"><span class="pick-card__num">${num} / TODAY</span><span class="pick-card__dot" aria-hidden="true">●</span></p>
<h3 class="pick-card__title" id="pick-${slot}-title"><a href="${escapeHtml(href)}">${escapeHtml(guide.name)}</a></h3>
<p class="pick-card__designer">${escapeHtml(ctx.labels.by)} <span>${escapeHtml(guide.designer)}</span></p>
<p class="pick-card__desc">${escapeHtml(guide.description)}</p>
<ul class="pick-card__tags" aria-label="${escapeHtml(ctx.labels.tags)}">${tags}</ul>
<a class="pick-card__link" href="${escapeHtml(guide.url)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(ctx.labels.openGuide)}</span><span class="ext" aria-hidden="true">↗</span><span class="sr-only">${escapeHtml(ctx.labels.newTab)}</span></a>
</article>`;
}
