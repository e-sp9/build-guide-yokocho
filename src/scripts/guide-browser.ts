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
import { loadGuideData, resetGuideData } from "./data-loader";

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
    loadError: q<HTMLElement>(root, "[data-load-error]"),
    retry: q<HTMLButtonElement>(root, "[data-retry]"),
  };

  const vocab: StateVocabulary = {
    facets: Object.fromEntries(
      config.facets.map((g) => [g.id, g.options.map((o) => o.value)])
    ) as unknown as StateVocabulary["facets"],
    tags: config.featureTags.map((t) => t.key),
  };
  const facetLabel = new Map(config.facets.map((g) => [g.id, new Map(g.options.map((o) => [o.value, o.label]))]));
  const tagLabel = new Map(config.featureTags.map((t) => [t.key, t.label]));

  // サーバー描画の初期表示（条件なし・新着順・1 ページ目）。データが無い間に条件なしへ戻したら、これを復元する
  const initialView = {
    summary: els.summary.textContent ?? "",
    pagerHidden: els.pager.hidden,
  };

  let state: BrowserState = parseState(location.search, vocab);
  let index: IndexedGuide[] | null = null;
  let loadStatus: "loading" | "ready" | "error" = "loading";
  let tagsByKey = new Map<string, TagInfo>();
  let liveTimer: number | undefined;

  // ---- 入力中の検索語（デバウンス・IME） ----------------------------------
  // typingTimer: 入力が落ち着いたら検索を反映するタイマー
  // composing:   IME で変換中（未確定の文字列は検索にも URL にも反映しない）
  // typingSession: 一続きの入力。最初の反映だけ履歴に積み（push）、以降は置き換える（replace）
  let typingTimer: number | undefined;
  let composing = false;
  let lastCompositionEnd = -Infinity;
  let typingSession: "idle" | "typing" | "pushed" = "idle";

  /** 保留中の検索反映を破棄する（状態を直接決める操作・履歴移動の前に必ず呼ぶ） */
  function cancelPendingSearch() {
    window.clearTimeout(typingTimer);
    typingTimer = undefined;
  }

  /** 入力欄の確定済みの文字列（変換中なら現在の状態の検索語） */
  function typedQuery(): string {
    return composing ? state.q : els.input.value;
  }

  function endTypingSession() {
    typingSession = "idle";
  }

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
      renderUnavailable();
      updateLangToggle();
      return;
    }
    els.loadError.hidden = true;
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

  /** 検索用データがまだ無い（読み込み中・失敗）ときの表示 */
  /**
   * 検索用データがまだ無い（読み込み中・失敗）ときの表示。
   * 一覧・ページ送りはサーバー描画のまま（条件なし・新着順・1 ページ目の内容）なので:
   * - 条件なしの 1 ページ目: そのまま正しいので、初期の件数表示・一覧・ページ送りを見せる
   * - 条件付き: 絞り込まれていない一覧・ページ送りは隠し、読み込み中か失敗かを件数表示に出す
   * 失敗中は、条件の有無にかかわらず再試行の案内を出す（検索・絞り込みが使えないため）。
   */
  function renderUnavailable() {
    const isDefault = !isFiltered(state) && state.page === 1 && state.sort === null;
    els.empty.hidden = true;
    els.loadError.hidden = loadStatus !== "error";
    if (isDefault) {
      els.grid.hidden = false;
      els.grid.setAttribute("aria-busy", "false");
      els.pager.hidden = initialView.pagerHidden;
      els.summary.textContent = initialView.summary;
      return;
    }
    els.grid.hidden = true;
    els.pager.hidden = true;
    els.grid.setAttribute("aria-busy", String(loadStatus === "loading"));
    els.summary.textContent = loadStatus === "loading" ? config.text.loadingData : config.text.loadErrorSummary;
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
    if (sameState(next, state)) {
      if (opts.scroll) scrollToResults();
      return;
    }
    state = next;
    const url = hrefFor(state) + (location.hash === "#guides" ? "" : location.hash);
    if (how === "push") history.pushState({ browser: true }, "", url);
    else history.replaceState({ browser: true }, "", url);
    syncControls();
    render({ announce: true });
    if (opts.scroll) scrollToResults();
  }

  /**
   * 検索語以外の操作（絞り込み・並び替え・ページなど）。
   * 入力途中の検索語があれば一緒に確定し、保留中のタイマーは破棄する。
   */
  function patch(p: Partial<BrowserState>, how: "push" | "replace" = "push", opts: { scroll?: boolean } = {}) {
    const pending = typingTimer !== undefined;
    cancelPendingSearch();
    endTypingSession();
    const withQuery = pending && !("q" in p) && typedQuery() !== state.q ? { ...p, q: typedQuery() } : p;
    commit(updateState(state, withQuery), how, opts);
  }

  /** 入力が落ち着いた（またはIME確定した）検索語を反映する */
  function scheduleSearch(delay = 150) {
    cancelPendingSearch();
    if (composing) return;
    typingTimer = window.setTimeout(() => {
      typingTimer = undefined;
      if (composing) return;
      const next = updateState(state, { q: els.input.value });
      if (sameState(next, state)) return;
      // 一続きの入力の最初の反映だけ履歴に積む（戻るで入力前の状態に戻れる）
      const how = typingSession === "pushed" ? "replace" : "push";
      typingSession = "pushed";
      commit(next, how);
    }, delay);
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
  els.input.addEventListener("compositionstart", () => {
    composing = true;
    cancelPendingSearch();
  });

  els.input.addEventListener("compositionend", () => {
    composing = false;
    lastCompositionEnd = performance.now();
    if (typingSession === "idle") typingSession = "typing";
    scheduleSearch();
  });

  els.input.addEventListener("input", (e) => {
    els.clear.hidden = els.input.value.length === 0;
    els.form.classList.toggle("has-value", els.input.value.length > 0);
    // IME で変換中の文字列（例: 「むせ」）は検索にも URL にも反映しない
    if ((e as InputEvent).isComposing || composing) {
      cancelPendingSearch();
      return;
    }
    if (typingSession === "idle") typingSession = "typing";
    scheduleSearch();
  });

  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (composing) return;
    // Safari などは変換確定の Enter でも submit が届く。確定直後の Enter は検索の確定として扱わない
    if (performance.now() - lastCompositionEnd < 100) return;
    cancelPendingSearch();
    const next = updateState(state, { q: els.input.value });
    // まだ履歴に積んでいない入力なら push、積んである入力の続きなら replace
    const how = typingSession === "pushed" ? "replace" : "push";
    endTypingSession();
    // 同じ状態でも一覧の先頭へ移動する
    commit(next, how, { scroll: true });
    if (matchMedia("(max-width: 760px)").matches) els.input.blur();
  });

  els.clear.addEventListener("click", () => {
    cancelPendingSearch();
    endTypingSession();
    composing = false;
    els.input.value = "";
    commit(updateState(state, { q: "" }));
    syncControls();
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
        cancelPendingSearch();
        endTypingSession();
        els.input.value = "";
        commit(updateState(state, { q: "" }));
        syncControls();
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
      cancelPendingSearch();
      endTypingSession();
      composing = false;
      els.input.value = "";
      commit({ ...emptyState(), sort: state.sort === "relevance" ? null : state.sort });
      syncControls();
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
    cancelPendingSearch();
    endTypingSession();
    commit(parseState(url.search, vocab));
    root.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  });

  window.addEventListener("popstate", () => {
    // 履歴から復元するときは、入力途中の検索を反映させない（進む履歴を消さないため）
    cancelPendingSearch();
    endTypingSession();
    composing = false;
    state = parseState(location.search, vocab);
    els.input.value = state.q;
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
  // 不正な値を含む URL（例: ?page=2junk）は、解釈した状態の正しい URL に置き換える
  const canonical = hrefFor(state);
  if (location.search && `${location.pathname}${location.search}` !== canonical) {
    history.replaceState(history.state, "", canonical + location.hash);
  }

  syncControls();

  function load(): Promise<void> {
    loadStatus = "loading";
    render();
    return loadGuideData(config.dataSrc)
      .then((payload) => {
        tagsByKey = new Map(payload.tags.map((t) => [t.key, t]));
        index = buildIndex(payload.guides, payload.tags);
        loadStatus = "ready";
        render();
      })
      .catch((err) => {
        console.error(err);
        loadStatus = "error";
        render();
      });
  }

  els.retry.addEventListener("click", () => {
    els.retry.disabled = true;
    resetGuideData(config.dataSrc);
    load().finally(() => {
      els.retry.disabled = false;
      if (loadStatus === "ready") els.summary.focus({ preventScroll: true });
      else els.retry.focus();
    });
  });

  const loading = load();
  // 初期表示の切り替え（読み込み中は件数表示に「読み込み中」、条件付きなら一覧を隠す）はここで済んでいるので、
  // 読み込みの完了を待たずに表示する（読み込みが遅いときも「読み込み中」を出し続けるため）
  document.documentElement.dataset.browserInit = "1";
  document.documentElement.classList.add("browser-ready");
  loading.finally(() => {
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
