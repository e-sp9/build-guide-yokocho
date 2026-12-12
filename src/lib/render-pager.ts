/** ページ送りの HTML（サーバー・クライアント共通）。 */
import { escapeHtml } from "./render-card";
import { pageWindow } from "./search";
import type { PageInfo } from "./search";

export type PagerLabels = {
  prev: string;
  next: string;
  page: string;
  status: string;
};

const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

export function renderPager(info: PageInfo, hrefFor: (page: number) => string, labels: PagerLabels): string {
  if (info.totalPages <= 1) return "";
  const items: string[] = [];
  const link = (page: number, cls: string, inner: string, extra = "") =>
    `<a class="pager__link ${cls}" href="${escapeHtml(hrefFor(page))}" data-page="${page}"${extra}>${inner}</a>`;

  const prevDisabled = info.page <= 1;
  items.push(
    `<li>${
      prevDisabled
        ? `<span class="pager__link pager__link--step is-disabled" aria-hidden="true"><span>←</span><span class="pager__step-label">${escapeHtml(labels.prev)}</span></span>`
        : link(info.page - 1, "pager__link--step", `<span aria-hidden="true">←</span><span class="pager__step-label">${escapeHtml(labels.prev)}</span>`, ' rel="prev"')
    }</li>`
  );

  for (const p of pageWindow(info.page, info.totalPages)) {
    if (p === "gap") {
      items.push('<li><span class="pager__gap" aria-hidden="true">…</span></li>');
      continue;
    }
    const minor = p !== 1 && p !== info.totalPages && p !== info.page;
    const current = p === info.page;
    items.push(
      `<li${minor ? ' class="pager__item--minor"' : ""}>${link(
        p,
        "",
        String(p),
        `${current ? ' aria-current="page"' : ""} aria-label="${escapeHtml(fill(labels.page, { page: p }))}"`
      )}</li>`
    );
  }

  const nextDisabled = info.page >= info.totalPages;
  items.push(
    `<li>${
      nextDisabled
        ? `<span class="pager__link pager__link--step is-disabled" aria-hidden="true"><span class="pager__step-label">${escapeHtml(labels.next)}</span><span>→</span></span>`
        : link(info.page + 1, "pager__link--step", `<span class="pager__step-label">${escapeHtml(labels.next)}</span><span aria-hidden="true">→</span>`, ' rel="next"')
    }</li>`
  );

  return `<ul class="pager__list">${items.join("")}</ul><p class="pager__status">${escapeHtml(
    fill(labels.status, { page: info.page, total: info.totalPages })
  )}</p>`;
}
