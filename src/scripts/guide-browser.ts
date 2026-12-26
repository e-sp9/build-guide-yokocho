/**
 * トップページの検索・絞り込み・並び替え・ページ送り。
 * 状態は URL クエリと同期し、リロード・戻る/進む・URL 共有に対応する。
 */
import type { BrowserConfig } from "../lib/browser-config";
import type { ClientPayload, TagInfo } from "../lib/guides";
import { escapeHtml as escape, nativeLabel, renderGuideCard } from "../lib/render-card";
import { renderPager } from "../lib/render-pager";
import { FACET_KEYS, buildIndex, effectiveSort, emptyState, facetCounts, runQuery } from "../lib/search";
import type { BrowserState, IndexedGuide, SortKey } from "../lib/search";
import {
  activeFilterCount,
  isFiltered,
  isInitialListing,
  parseSeed,
  parseState,
  sameState,
  toQueryString,
  toggleValue,
  updateState,
} from "../lib/url-state";
import type { StateVocabulary } from "../lib/url-state";
import { loadGuideData, resetGuideData } from "./data-loader";
import { typingHistory, type HistoryWrite } from "./typing-history";

/** 入力が止まってから検索を反映するまでの時間（ミリ秒） */
const SEARCH_DELAY = 50;
const SEED_FRAGMENT = "#seed=";

const fill = (tpl: string, vars: Record<string, string | number>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

function q<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

type ListPosition = {
  url: string;
  seed: number;
  y: number;
  panel: boolean;
  group?: string;
};

type Snapshot = { revision: string; payload: ClientPayload; position: ListPosition };

function readSnapshot(revision: string): Snapshot | undefined {
  if (!document.documentElement.dataset.restoreList) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem("last-list") ?? "null") as Snapshot | null;
    if (saved?.revision === revision) return saved;
  } catch { /* ストレージが使えないときは再取得 */ }
}

function init(root: HTMLElement) {
  const config = JSON.parse(q<HTMLScriptElement>(root, "[data-browser-config]").textContent || "{}") as BrowserConfig;

  const els = {
    form: q<HTMLFormElement>(root, "[data-search-form]"),
    input: q<HTMLInputElement>(root, "[data-search-input]"),
    clear: q<HTMLButtonElement>(root, "[data-search-clear]"),
    shuffle: q<HTMLButtonElement>(root, "[data-shuffle]"),
    sort: q<HTMLSelectElement>(root, "[data-sort]"),
    panel: q<HTMLElement>(root, "[data-filter-panel]"),
    native: q<HTMLButtonElement>(root, "[data-native-filter]"),
    panelToggle: q<HTMLButtonElement>(root, "[data-filters-toggle]"),
    filterCount: q<HTMLElement>(root, "[data-filter-count]"),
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

  const groups = root.querySelectorAll<HTMLButtonElement>("[data-group]");
  function expandGroup(selected?: HTMLButtonElement) {
    for (const button of groups) {
      button.setAttribute("aria-expanded", String(button === selected));
      q<HTMLElement>(root, `#options-${button.dataset.group}`).hidden = button !== selected;
    }
  }

  const vocab: StateVocabulary = {
    facets: Object.fromEntries(
      config.facets.map((g) => [g.id, g.options.map((o) => o.value)])
    ) as unknown as StateVocabulary["facets"],
    tags: config.featureTags.map((t) => t.key),
  };
  const facetLabel = new Map(config.facets.map((g) => [g.id, new Map(g.options.map((o) => [o.value, o.label]))]));
  const tagLabel = new Map(config.featureTags.map((t) => [t.key, t.label]));

  // サーバー描画の初期表示（条件なし・更新日順・1 ページ目）。データが無い間に条件なしへ戻したら、これを復元する
  const initialView = {
    summary: els.summary.textContent ?? "",
    pagerHidden: els.pager.hidden,
  };

  let state: BrowserState = parseState(location.search, vocab);
  const hrefFor = (s: BrowserState) => `${config.basePath}${toQueryString(s)}`;
  // 詳細から戻る際は、同じ版のデータなら最初の描画までに機種名も復元できる。
  const snapshot = readSnapshot(root.dataset.revision!);
  // 言語切り替えや別タブへのページ送りでは、一時的なフラグメントで並びを渡す。
  // 受け取ったら履歴に移し、手動で入れ替えたときだけ ?seed= を残す。
  const incoming = location.hash.startsWith(SEED_FRAGMENT) ? parseSeed(location.hash.slice(SEED_FRAGMENT.length)) : undefined;
  const previous = document.documentElement.dataset.restoreList ? history.state : null;
  const savedPosition: ListPosition | undefined = previous?.position ?? snapshot?.position;
  const position = savedPosition?.url === hrefFor(state) ? savedPosition : undefined;
  let seed: number = state.seed ?? incoming ?? previous?.seed ?? position?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  let index: IndexedGuide[] | null = null;
  let loadStatus: "loading" | "ready" | "error" = "loading";
  let tagsByKey = new Map<string, TagInfo>();
  let liveTimer: number | undefined;

  // ---- 入力中の検索語（デバウンス・IME） ----------------------------------
  // typingTimer: 入力が落ち着いたら検索を反映するタイマー
  // composing:   IME で変換中（未確定の文字列は検索にも URL にも反映しない）
  // typing:      一続きの入力を、履歴 1 件にまとめる
  let typingTimer: number | undefined;
  let composing = false;
  let lastCompositionEnd = -Infinity;
  const typing = typingHistory();

  /** 保留中の検索反映を破棄する（状態を直接決める操作・履歴移動の前に必ず呼ぶ） */
  function cancelPendingSearch() {
    window.clearTimeout(typingTimer);
    typingTimer = undefined;
  }

  /** 入力欄の確定済みの文字列（変換中なら現在の状態の検索語） */
  function typedQuery(): string {
    return composing ? state.q : els.input.value;
  }

  const carrySeed = () => state.seed === undefined && effectiveSort(state) === "random" ? SEED_FRAGMENT + seed : "";

  // ---------------------------------------------------------------------
  // コントロールの表示を状態に合わせる
  // ---------------------------------------------------------------------
  function syncControls() {
    if (document.activeElement !== els.input || els.input.value.trim() !== state.q.trim()) {
      if (els.input.value !== state.q) els.input.value = state.q;
    }
    const hasValue = els.input.value.length > 0;
    els.clear.hidden = !hasValue;

    const hasQuery = state.q.trim().length > 0;
    const relevance = els.sort.querySelector<HTMLOptionElement>('option[value="relevance"]');
    if (relevance) {
      relevance.hidden = !hasQuery;
      relevance.disabled = !hasQuery;
    }
    els.sort.value = effectiveSort(state);
    els.shuffle.hidden = els.sort.value !== "random";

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

    els.native.setAttribute("aria-pressed", String(state.native));

    for (const button of groups) {
      const key = button.dataset.group as (typeof FACET_KEYS)[number] | "tags";
      button.classList.toggle("selected", state[key].length > 0);
    }
    const n = activeFilterCount(state);
    els.filterCount.textContent = n > 0 ? String(n) : "";
    renderActiveFilters();
  }

  function renderActiveFilters() {
    const items: string[] = [];
    const chip = (label: string, attrs: string) =>
      `<li><button type="button" ${attrs} aria-label="${escape(`${config.text.remove}: ${label}`)}">${escape(label)}<span aria-hidden="true">×</span></button></li>`;
    for (const key of FACET_KEYS) {
      for (const v of state[key]) {
        items.push(chip(facetLabel.get(key)?.get(v) ?? v, `data-remove="${key}" data-value="${escape(v)}"`));
      }
    }
    for (const tag of state.tags) items.push(chip(tagLabel.get(tag) ?? tag, `data-remove="tag" data-value="${escape(tag)}"`));
    if (state.shop) items.push(chip(config.text.shop, 'data-remove="shop"'));
    // 単独のときは常に見えているボタンから解除できる。ほかの条件と併用したときだけ選択一覧にも出す。
    if (state.native && (items.length || state.q.trim())) items.push(chip(nativeLabel[config.lang], 'data-remove="native"'));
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
    const result = runQuery(index, { ...state, seed }, config.pageSize);
    els.shuffle.disabled = result.items.length < 2;
    const info = result.pageInfo;

    // 範囲外のページ番号は丸めて URL も直す
    if (info.page !== state.page) {
      state = { ...state, page: info.page };
      history.replaceState(history.state, "", hrefFor(state) + location.hash);
    }

    els.grid.innerHTML = result.pageItems
      .map((ix, i) =>
        renderGuideCard(ix.guide, {
          lang: config.lang,
          labels: config.cardLabels,
          tagsByKey,
          detailHref: (id) => `${config.guideBase}${id}/`,
          eager: i < 4,
        })
      )
      .join("");
    els.grid.setAttribute("aria-busy", "false");
    els.grid.hidden = info.total === 0;
    els.empty.hidden = info.total !== 0;

    const pagerHtml = renderPager(info, (page) => hrefFor({ ...state, page }) + carrySeed(), config.pagerLabels);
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
        els.live.textContent = info.totalPages > 1
          ? summary + " · " + fill(config.pagerLabels.status, { page: info.page, total: info.totalPages })
          : summary;
      }, 400);
    }
  }

  /**
   * 検索用データがまだ無い（読み込み中・失敗）ときの表示。
   * 静的な更新日順は、その指定があるときと、条件なしの先頭ページで読み込みに失敗したときだけ見せる。
   */
  function renderUnavailable() {
    const isDefault = isInitialListing(state) ||
      (!isFiltered(state) && state.page === 1 && effectiveSort(state) === "random" && loadStatus === "error");
    els.empty.hidden = true;
    els.loadError.hidden = loadStatus !== "error";
    if (isDefault) {
      els.sort.value = "updated";
      els.shuffle.hidden = true;
      els.grid.hidden = false;
      els.grid.setAttribute("aria-busy", "false");
      els.pager.hidden = initialView.pagerHidden;
      els.summary.textContent = initialView.summary;
      return;
    }
    els.grid.hidden = true;
    els.pager.hidden = true;
    els.grid.setAttribute("aria-busy", String(loadStatus === "loading"));
    els.summary.textContent = loadStatus === "error" ? config.text.loadErrorSummary
      : isFiltered(state) ? config.text.loadingData : initialView.summary;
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
    setCount(els.native, counts.native);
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
    toggle.setAttribute("href", base + toQueryString(state) + carrySeed());
  }

  // ---------------------------------------------------------------------
  // 状態の更新
  // ---------------------------------------------------------------------
  /** 状態を反映し、履歴に書けたかを返す。 */
  function commit(next: BrowserState, how: HistoryWrite = "push", opts: { scroll?: boolean } = {}): boolean {
    if (sameState(next, state)) {
      if (opts.scroll) scrollToResults();
      return false;
    }
    state = next;
    seed = state.seed ?? seed;
    let saved = true;
    const url = hrefFor(state) + (location.hash === "#guides" ? "" : location.hash);
    try {
      if (how === "push") history.pushState({ browser: true, seed }, "", url);
      else history.replaceState({ browser: true, seed }, "", url);
    } catch {
      // キーを長押しすると続けて反映され、Safari は 10 秒に 100 回を超えた履歴の更新を例外にする。結果の表示は続ける。
      saved = false;
    }
    syncControls();
    render({ announce: true });
    if (opts.scroll) scrollToResults();
    return saved;
  }

  /**
   * 検索語以外の操作（絞り込み・並び替え・ページなど）。
   * 入力途中の検索語があれば一緒に確定し、保留中のタイマーは破棄する。
   */
  function patch(p: Partial<BrowserState>, how: HistoryWrite = "push", opts: { scroll?: boolean } = {}) {
    const pending = typingTimer !== undefined;
    cancelPendingSearch();
    typing.end();
    const withQuery = pending && !("q" in p) && typedQuery() !== state.q ? { ...p, q: typedQuery() } : p;
    commit(updateState(state, withQuery), how, opts);
  }

  /** 入力が落ち着いた（またはIME確定した）検索語を反映する */
  function scheduleSearch() {
    cancelPendingSearch();
    if (composing) return;
    typingTimer = window.setTimeout(() => {
      typingTimer = undefined;
      if (composing) return;
      const next = updateState(state, { q: els.input.value });
      if (sameState(next, state)) return;
      typing.save((how) => commit(next, how));
    }, SEARCH_DELAY);
  }

  function scrollToResults() {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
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
    scheduleSearch();
  });

  els.input.addEventListener("input", (e) => {
    els.clear.hidden = els.input.value.length === 0;
    // IME で変換中の文字列（例: 「むせ」）は検索にも URL にも反映しない
    if ((e as InputEvent).isComposing || composing) {
      cancelPendingSearch();
      return;
    }
    scheduleSearch();
  });

  els.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (composing) return;
    // Safari などは変換確定の Enter でも submit が届く。確定直後の Enter は検索の確定として扱わない
    if (performance.now() - lastCompositionEnd < 100) return;
    cancelPendingSearch();
    const next = updateState(state, { q: els.input.value });
    // 同じ状態でも一覧の先頭へ移動する
    typing.save((how) => commit(next, how, { scroll: true }));
    typing.end();
    if (matchMedia("(max-width: 760px)").matches) els.input.blur();
  });

  els.clear.addEventListener("click", () => {
    cancelPendingSearch();
    typing.end();
    composing = false;
    els.input.value = "";
    commit(updateState(state, { q: "" }));
    syncControls();
    els.input.focus();
  });

  els.sort.addEventListener("change", () => {
    const value = els.sort.value as SortKey;
    const auto = effectiveSort({ q: typedQuery(), sort: null });
    patch({ sort: value === auto ? null : value });
  });

  els.shuffle.addEventListener("click", () => {
    if (!index) return;
    const current = els.grid.firstElementChild?.getAttribute("data-guide-id");
    let next = crypto.getRandomValues(new Uint32Array(1))[0];
    // 絞り込みで候補が少ない場合も先頭を変える。1 件以下ではボタン自体を無効にする。
    for (let i = 0; i < 16; i++) {
      const first = runQuery(index, { ...state, seed: next, page: 1 }, config.pageSize).pageItems[0];
      if (next !== seed && first?.guide.id !== current) break;
      next = (next + 1) >>> 0;
    }
    patch({ seed: next });
    window.clearTimeout(liveTimer);
    const name = els.grid.querySelector(".guide-card__title")?.textContent ?? "";
    els.live.textContent = fill(config.text.shuffled, { name });
  });

  els.native.addEventListener("click", () => patch({ native: !state.native }));

  els.panel.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!btn || btn.disabled) return;
    if (btn.dataset.group) {
      expandGroup(btn.getAttribute("aria-expanded") === "true" ? undefined : btn);
    } else if (btn.dataset.facet) {
      const key = btn.dataset.facet as (typeof FACET_KEYS)[number];
      patch({ [key]: toggleValue(state[key], btn.dataset.value ?? "", vocab.facets[key]) });
    } else if (btn.dataset.tag) {
      patch({ tags: toggleValue(state.tags, btn.dataset.tag, vocab.tags) });
    } else if (btn.hasAttribute("data-shop")) {
      patch({ shop: !state.shop });
    }
  });

  els.panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = els.panel.querySelector<HTMLButtonElement>('[data-group][aria-expanded="true"]');
    if (open) {
      expandGroup();
      open.focus();
    } else if (els.panel.classList.contains("is-open")) {
      els.panelToggle.click();
      els.panelToggle.focus();
    }
  });

  els.panelToggle.addEventListener("click", () => {
    const open = els.panel.classList.toggle("is-open");
    els.panelToggle.setAttribute("aria-expanded", String(open));
    if (!open) expandGroup();
  });

  root.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const remove = target.closest<HTMLButtonElement>("[data-remove]");
    if (remove) {
      const kind = remove.dataset.remove;
      const value = remove.dataset.value ?? "";
      if (kind === "shop") patch({ shop: false });
      else if (kind === "native") patch({ native: false });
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
      typing.end();
      composing = false;
      els.input.value = "";
      commit({ ...emptyState(), seed: state.seed, sort: state.sort === "relevance" ? null : state.sort });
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

  window.addEventListener("popstate", () => {
    // 履歴から復元するときは、入力途中の検索を反映させない（進む履歴を消さないため）
    cancelPendingSearch();
    typing.end();
    composing = false;
    state = parseState(location.search, vocab);
    seed = state.seed ?? history.state?.seed ?? seed;
    // スキップリンクなどのページ内移動で作られた履歴にも、今の並びを残す。
    if (history.state?.seed === undefined) {
      try {
        history.replaceState({ ...history.state, browser: true, seed }, "");
      } catch { /* 履歴の書き込み制限 */ }
    }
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
  try {
    history.replaceState({ ...history.state, browser: true, seed }, "", canonical + (incoming === undefined ? location.hash : ""));
  } catch { /* 履歴を保存できなくても一覧は表示する */ }

  function saveList(payload: ClientPayload) {
    const position: ListPosition = {
      url: hrefFor(state),
      seed,
      y: scrollY,
      panel: els.panel.classList.contains("is-open"),
      group: [...groups].find((button) => button.getAttribute("aria-expanded") === "true")?.dataset.group,
    };
    // ストレージが無効でも、再取得後にスクロール位置と絞り込みパネルを復元する。
    try {
      history.replaceState({ ...history.state, position }, "");
    } catch { /* 履歴の書き込み制限 */ }
    try {
      const saved: Snapshot = { revision: root.dataset.revision!, payload, position };
      sessionStorage.setItem("last-list", JSON.stringify(saved));
    } catch { /* 復帰時に再取得 */ }
  }

  async function load(cached?: ClientPayload) {
    loadStatus = "loading";
    syncControls();
    render();
    try {
      // キー数用の小さな埋め込みフォントも、最初のカードを出すまでに読み終える。
      const payload = cached ?? (await Promise.all([
        loadGuideData(config.dataSrc),
        document.fonts.load('16px "Yokocho Digits"', "0").catch(() => []),
      ]))[0];
      tagsByKey = new Map(payload.tags.map((t) => [t.key, t]));
      index = buildIndex(payload.guides, payload.tags);
      loadStatus = "ready";
      window.addEventListener("pagehide", () => saveList(payload));
    } catch (err) {
      console.error(err);
      loadStatus = "error";
    }
    render();
    if (index && position?.seed === seed && position.url === hrefFor(state) && (!location.hash || location.hash === "#main")) {
      if (position.panel) els.panelToggle.click();
      if (position.group) expandGroup([...groups].find((button) => button.dataset.group === position.group));
      window.scrollTo(0, position.y);
    }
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

  void load(snapshot?.payload);
  // ここから先は render が一覧の表示を制御する。データの取得中でも絞り込み操作はできる。
  document.documentElement.dataset.browserInit = "1";
  document.documentElement.classList.add("browser-ready");
}

const root = document.querySelector<HTMLElement>("[data-guide-browser]");
if (root && !document.documentElement.classList.contains("browser-static")) init(root);
