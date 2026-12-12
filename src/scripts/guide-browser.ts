/**
 * トップページの検索・絞り込み・並び替え・ページ送り。
 * 状態は URL クエリと同期し、リロード・戻る/進む・URL 共有に対応する。
 */
import { todayInJst } from "../lib/dates";
import type { BrowserConfig } from "../lib/browser-config";
import type { TagInfo } from "../lib/guides";
import { renderGuideCard } from "../lib/render-card";
import { renderPager } from "../lib/render-pager";
import { FACET_KEYS, buildIndex, emptyState, facetCounts, runQuery } from "../lib/search";
import type { BrowserState, IndexedGuide, SortKey } from "../lib/search";
import {
  activeFilterCount,
  isFiltered,
  parseState,
  sameState,
  toQueryString,
  toggleValue,
  updateState,
} from "../lib/url-state";
import type { StateVocabulary } from "../lib/url-state";
import { loadGuideData } from "./data-loader";

const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

function q<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

function init(root: HTMLElement) {
  const config = JSON.parse(q<HTMLScriptElement>(root, "[data-browser-config]").textContent || "{}") as BrowserConfig;

  const els = {
    form: q<HTMLFormElement>(root, "[data-search-form]"),
    input: q<HTMLInputElement>(root, "[data-search-input]"),
    clear: q<HTMLButtonElement>(root, "[data-search-clear]"),
    sort: q<HTMLSelectElement>(root, "[data-sort]"),
    panel: q<HTMLElement>(root, "[data-filter-panel]"),
    panelToggle: q<HTMLButtonElement>(root, "[data-filters-toggle]"),
    filterCount: q<HTMLElement>(root, "[data-filter-count]"),
    tagOptions: q<HTMLElement>(root, "[data-tag-options]"),
    moreTags: root.querySelector<HTMLButtonElement>("[data-more-tags]"),
    active: q<HTMLElement>(root, "[data-active-filters]"),
    activeList: q<HTMLElement>(root, "[data-active-list]"),
    summary: q<HTMLElement>(root, "[data-summary]"),
    live: q<HTMLElement>(root, "[data-live]"),
    grid: q<HTMLElement>(root, "[data-grid]"),
    empty: q<HTMLElement>(root, "[data-empty]"),
    pager: q<HTMLElement>(root, "[data-pager]"),
  };

  const vocab: StateVocabulary = {
    facets: Object.fromEntries(
      config.facets.map((g) => [g.id, g.options.map((o) => o.value)])
    ) as unknown as StateVocabulary["facets"],
    tags: config.featureTags.map((t) => t.key),
  };
  const facetLabel = new Map(config.facets.map((g) => [g.id, new Map(g.options.map((o) => [o.value, o.label]))]));
  const tagLabel = new Map(config.featureTags.map((t) => [t.key, t.label]));

  let state: BrowserState = parseState(location.search, vocab);
  let index: IndexedGuide[] | null = null;
  let tagsByKey = new Map<string, TagInfo>();
  let liveTimer: number | undefined;
  let typingTimer: number | undefined;

  const hrefFor = (s: BrowserState) => `${config.basePath}${toQueryString(s)}`;

  // ---------------------------------------------------------------------
  // コントロールの表示を状態に合わせる
  // ---------------------------------------------------------------------
  function syncControls() {
    if (document.activeElement !== els.input || els.input.value.trim() !== state.q.trim()) {
      if (els.input.value !== state.q) els.input.value = state.q;
    }
    const hasValue = els.input.value.length > 0;
    els.clear.hidden = !hasValue;
    els.form.classList.toggle("has-value", hasValue);

    const hasQuery = state.q.trim().length > 0;
    const relevance = els.sort.querySelector<HTMLOptionElement>('option[value="relevance"]');
    if (relevance) {
      relevance.hidden = !hasQuery;
      relevance.disabled = !hasQuery;
    }
    els.sort.value = effectiveSortValue();

    root.querySelectorAll<HTMLButtonElement>("[data-facet]").forEach((btn) => {
      const key = btn.dataset.facet as (typeof FACET_KEYS)[number];
      btn.setAttribute("aria-pressed", String(state[key].includes(btn.dataset.value ?? "")));
    });
    root.querySelectorAll<HTMLButtonElement>("[data-tag]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(state.tags.includes(btn.dataset.tag ?? "")));
    });
    root.querySelectorAll<HTMLButtonElement>("[data-shop]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(state.shop));
    });

    const n = activeFilterCount(state);
    els.filterCount.textContent = n > 0 ? String(n) : "";
    renderActiveFilters();
  }

  function effectiveSortValue(): SortKey {
    const hasQuery = state.q.trim().length > 0;
    if (state.sort === null) return hasQuery ? "relevance" : "new";
    if (state.sort === "relevance" && !hasQuery) return "new";
    return state.sort;
  }

  function renderActiveFilters() {
    const items: string[] = [];
    const chip = (label: string, attrs: string) =>
      `<li><button type="button" class="active-chip" ${attrs} aria-label="${escape(`${config.text.remove}: ${label}`)}">${escape(label)}<span class="active-chip__x" aria-hidden="true">✕</span></button></li>`;
    if (state.q.trim()) items.push(chip(`“${state.q.trim()}”`, 'data-remove="q"'));
    for (const key of FACET_KEYS) {
      for (const v of state[key]) {
        items.push(chip(facetLabel.get(key)?.get(v) ?? v, `data-remove="${key}" data-value="${escape(v)}"`));
      }
    }
    for (const tag of state.tags) items.push(chip(tagLabel.get(tag) ?? tag, `data-remove="tag" data-value="${escape(tag)}"`));
    if (state.shop) items.push(chip(config.text.shop, 'data-remove="shop"'));
    els.activeList.innerHTML = items.join("");
    els.active.hidden = items.length === 0;
  }

  // ---------------------------------------------------------------------
  // 結果の描画
  // ---------------------------------------------------------------------
  function render(opts: { announce?: boolean } = {}) {
    if (!index) {
      els.grid.setAttribute("aria-busy", "true");
      return;
    }
    const result = runQuery(index, state, config.pageSize);
    const info = result.pageInfo;

    // 範囲外のページ番号は丸めて URL も直す
    if (info.page !== state.page) {
      state = { ...state, page: info.page };
      history.replaceState(history.state, "", hrefFor(state) + location.hash);
    }

    const today = todayInJst();
    els.grid.innerHTML = result.pageItems
      .map((ix, i) =>
        renderGuideCard(ix.guide, info.start + i + 1, {
          lang: config.lang,
          labels: config.cardLabels,
          tagsByKey,
          today,
          freshDays: config.freshDays,
          detailHref: (id) => `${config.guideBase}${id}/`,
          eager: i < 3,
        })
      )
      .join("");
    els.grid.setAttribute("aria-busy", "false");
    els.grid.hidden = info.total === 0;
    els.empty.hidden = info.total !== 0;

    const pagerHtml = renderPager(info, (page) => hrefFor({ ...state, page }), config.pagerLabels);
    els.pager.innerHTML = pagerHtml;
    els.pager.hidden = pagerHtml === "";

    const summary =
      info.total === 0
        ? config.text.summaryEmpty
        : isFiltered(state)
          ? fill(config.text.summaryFiltered, { total: info.total, all: index.length, from: info.from, to: info.to })
          : fill(config.text.summary, { total: info.total, from: info.from, to: info.to });
    els.summary.textContent = summary;

    updateCounts();
    updateLangToggle();

    if (opts.announce) {
      window.clearTimeout(liveTimer);
      liveTimer = window.setTimeout(() => {
        els.live.textContent = summary;
      }, 400);
    }
  }

  function updateCounts() {
    if (!index) return;
    const counts = facetCounts(index, state);
    root.querySelectorAll<HTMLButtonElement>("[data-facet]").forEach((btn) => {
      const key = btn.dataset.facet as (typeof FACET_KEYS)[number];
      const n = counts[key][btn.dataset.value ?? ""] ?? 0;
      setCount(btn, n);
    });
    root.querySelectorAll<HTMLButtonElement>("[data-tag]").forEach((btn) => {
      setCount(btn, counts.tags[btn.dataset.tag ?? ""] ?? 0);
    });
    root.querySelectorAll<HTMLButtonElement>("[data-shop]").forEach((btn) => setCount(btn, counts.shop));
  }

  function setCount(btn: HTMLButtonElement, n: number) {
    const el = btn.querySelector("[data-count]");
    if (el) el.textContent = String(n);
    const pressed = btn.getAttribute("aria-pressed") === "true";
    btn.disabled = n === 0 && !pressed;
  }

  function updateLangToggle() {
    const toggle = document.querySelector<HTMLAnchorElement>("[data-lang-toggle]");
    if (!toggle) return;
    const base = toggle.dataset.basePath ?? toggle.getAttribute("href") ?? "/";
    toggle.dataset.basePath = base;
    toggle.setAttribute("href", `${base}${toQueryString(state)}`);
  }

  // ---------------------------------------------------------------------
  // 状態の更新
  // ---------------------------------------------------------------------
  function commit(next: BrowserState, how: "push" | "replace" = "push", opts: { scroll?: boolean } = {}) {
    if (sameState(next, state)) return;
    state = next;
    const url = hrefFor(state) + (location.hash === "#guides" ? "" : location.hash);
    if (how === "push") history.pushState({ browser: true }, "", url);
    else history.replaceState({ browser: true }, "", url);
    syncControls();
    render({ announce: true });
    if (opts.scroll) scrollToResults();
  }

  function patch(p: Partial<BrowserState>, how: "push" | "replace" = "push", opts: { scroll?: boolean } = {}) {
    commit(updateState(state, p), how, opts);
  }

  function scrollToResults() {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top = els.summary.getBoundingClientRect().top;
    const headerH = document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
    if (top < headerH + 8 || top > window.innerHeight * 0.6) {
      window.scrollTo({ top: window.scrollY + top - headerH - 24, behavior: reduce ? "auto" : "smooth" });
    }
    els.summary.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------------
  // イベント
  // ---------------------------------------------------------------------
  els.input.addEventListener("input", () => {
    els.clear.hidden = els.input.value.length === 0;
    els.form.classList.toggle("has-value", els.input.value.length > 0);
    window.clearTimeout(typingTimer);
    const value = els.input.value;
    typingTimer = window.setTimeout(() => {
      // 入力中は履歴を積まない（replace）。確定（Enter）時に push。
      const next = updateState(state, { q: value });
      const how = state.q.trim() === "" && value.trim() !== "" ? "push" : "replace";
      commit(next, how);
    }, 150);
  });

  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    window.clearTimeout(typingTimer);
    patch({ q: els.input.value }, "replace", { scroll: true });
    if (matchMedia("(max-width: 760px)").matches) els.input.blur();
  });

  els.clear.addEventListener("click", () => {
    els.input.value = "";
    patch({ q: "" });
    els.input.focus();
  });

  els.sort.addEventListener("change", () => {
    const value = els.sort.value as SortKey;
    const auto = state.q.trim() ? "relevance" : "new";
    patch({ sort: value === auto ? null : value });
  });

  els.panel.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!btn || btn.disabled) return;
    if (btn.dataset.facet) {
      const key = btn.dataset.facet as (typeof FACET_KEYS)[number];
      patch({ [key]: toggleValue(state[key], btn.dataset.value ?? "", vocab.facets[key]) });
    } else if (btn.dataset.tag) {
      patch({ tags: toggleValue(state.tags, btn.dataset.tag, vocab.tags) });
    } else if (btn.hasAttribute("data-shop")) {
      patch({ shop: !state.shop });
    }
  });

  els.moreTags?.addEventListener("click", () => {
    const collapsed = els.tagOptions.classList.toggle("is-collapsed");
    els.moreTags?.setAttribute("aria-expanded", String(!collapsed));
    if (els.moreTags) {
      els.moreTags.textContent = (collapsed ? els.moreTags.dataset.labelMore : els.moreTags.dataset.labelLess) ?? "";
    }
  });

  els.panelToggle.addEventListener("click", () => {
    const open = els.panel.classList.toggle("is-open");
    els.panelToggle.setAttribute("aria-expanded", String(open));
  });

  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const remove = target.closest<HTMLButtonElement>("[data-remove]");
    if (remove) {
      const kind = remove.dataset.remove;
      const value = remove.dataset.value ?? "";
      if (kind === "q") {
        els.input.value = "";
        patch({ q: "" });
      } else if (kind === "shop") patch({ shop: false });
      else if (kind === "tag") patch({ tags: state.tags.filter((t) => t !== value) });
      else if (kind && (FACET_KEYS as readonly string[]).includes(kind)) {
        const key = kind as (typeof FACET_KEYS)[number];
        patch({ [key]: state[key].filter((v) => v !== value) });
      }
      els.summary.focus({ preventScroll: true });
      return;
    }
    if (target.closest("[data-clear-all]")) {
      els.input.value = "";
      commit({ ...emptyState(), sort: state.sort === "relevance" ? null : state.sort });
      els.input.focus({ preventScroll: true });
      return;
    }
    const pageLink = target.closest<HTMLAnchorElement>("a[data-page]");
    if (pageLink) {
      const ev = e as MouseEvent;
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
      e.preventDefault();
      patch({ page: Number(pageLink.dataset.page) }, "push", { scroll: true });
    }
  });

  // 「新着順ですべて見る」など、ページ内の検索リンク
  document.addEventListener("click", (e) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[data-browser-link]");
    if (!link) return;
    const ev = e as MouseEvent;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    e.preventDefault();
    const url = new URL(link.href, location.href);
    commit(parseState(url.search, vocab));
    root.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  window.addEventListener("popstate", () => {
    state = parseState(location.search, vocab);
    syncControls();
    render({ announce: true });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = document.activeElement as HTMLElement | null;
    if (el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName))) return;
    e.preventDefault();
    els.input.focus();
    els.input.select();
  });

  // ---------------------------------------------------------------------
  // 起動
  // ---------------------------------------------------------------------
  syncControls();
  if (isFiltered(state) || state.page > 1 || state.sort) els.grid.setAttribute("aria-busy", "true");

  loadGuideData(config.dataSrc)
    .then((payload) => {
      tagsByKey = new Map(payload.tags.map((t) => [t.key, t]));
      index = buildIndex(payload.guides, payload.tags);
      render();
    })
    .catch((err) => {
      console.error(err);
      els.grid.setAttribute("aria-busy", "false");
    })
    .finally(() => {
      document.documentElement.classList.add("browser-ready");
      // 条件付き URL で開いた場合は、一覧の位置までスクロールしておく
      if (location.search && !location.hash && (isFiltered(state) || state.page > 1)) {
        els.summary.scrollIntoView({ block: "start" });
      }
    });
}

function escape(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch);
}

const root = document.querySelector<HTMLElement>("[data-guide-browser]");
if (root) init(root);
