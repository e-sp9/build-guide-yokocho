/**
 * 横断検索（⌘K / Ctrl+K）の画面。初めて開いたときに、このファイル（CSS を含む）と索引を読み込む。
 * 索引を取得できないときと、候補を選ばずに Enter を押したときは、一覧の検索（/?q=…）へ送る。
 */
import type { Locale } from "../i18n/ui";
import { excerpt, openPaletteIndex, searchPalette, type PaletteEntry, type PaletteIndex } from "../lib/palette";
import { escapeHtml, nativeLabel } from "../lib/render-card";
import css from "../styles/palette.css?inline";

const TEXT = {
  ja: {
    title: "機種と本文を検索", placeholder: "機種、設計者、部品、ネジ、刻印", close: "閉じる",
    hint: "機種名のほか、サイト内ガイドの本文、M2×5 や UC-0205 のような品番からも探せます。",
    loading: "検索データを読み込んでいます…",
    failed: "検索データを読み込めませんでした。Enter を押すと、一覧から検索します。",
    empty: "見つかりませんでした。Enter を押すと、一覧から検索します。",
    count: (n: number, more: boolean) => `${n} 件${more ? "以上" : ""}`,
  },
  en: {
    title: "Search keyboards and guides", placeholder: "Keyboard, designer, part, screw or marking", close: "Close",
    hint: "Search keyboard names, the text of guides on this site, and part numbers such as M2×5 or UC-0205.",
    loading: "Loading the search data…",
    failed: "The search data could not be loaded. Press Enter to search the list instead.",
    empty: "No matches. Press Enter to search the list instead.",
    count: (n: number, more: boolean) => `${n}${more ? "+" : ""} ${n === 1 ? "result" : "results"}`,
  },
};
const LIMIT = 30;

const lang: Locale = document.documentElement.lang === "en" ? "en" : "ja";
const t = TEXT[lang];
document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
const dialog = document.createElement("dialog");
dialog.className = "palette";
dialog.setAttribute("aria-label", t.title);
dialog.innerHTML = `
  <form action="${lang === "en" ? "/en/" : "/"}" role="search">
    <input name="q" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false"
      role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="palette-list" aria-label="${t.title}" placeholder="${t.placeholder}">
    <button type="button" aria-label="${t.close}">×</button>
  </form>
  <div id="palette-list" role="listbox" aria-label="${t.title}"></div>
  <p role="status"></p>`;
document.body.append(dialog);
const input = dialog.querySelector("input")!;
const list = dialog.querySelector<HTMLElement>("[role=listbox]")!;
const status = dialog.querySelector("[role=status]")!;

let entries: PaletteEntry[] | undefined;
let loading: Promise<void> | undefined;
let failed = false;
let active = -1;

function load() {
  if (entries || loading) return;
  failed = false;
  loading = fetch(`/data/search-${lang}.json`)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<PaletteIndex>;
    })
    .then((index) => { entries = openPaletteIndex(index, lang); })
    .catch(() => { failed = true; })
    .finally(() => {
      loading = undefined;
      render();
    });
}

function select(i: number) {
  const options = list.children;
  options[active]?.setAttribute("aria-selected", "false");
  active = i;
  const option = options[i];
  if (option) {
    option.setAttribute("aria-selected", "true");
    option.scrollIntoView({ block: "nearest" });
    input.setAttribute("aria-activedescendant", option.id);
  } else input.removeAttribute("aria-activedescendant");
}

function render() {
  const query = input.value.trim();
  const { hits, tokens } = entries && query ? searchPalette(entries, query, lang, LIMIT) : { hits: [], tokens: [] };
  list.innerHTML = hits.map((hit, i) => `
    <a id="palette-${i}" role="option" aria-selected="false" tabindex="-1" href="${escapeHtml(hit.href)}">
      <span class="palette-title">${escapeHtml(hit.title)}${hit.native && !hit.section ? `<span class="native-label">${nativeLabel[lang]}</span>` : ""}</span>
      <small${hit.section ? ' class="palette-section"' : ""}>${escapeHtml(hit.meta)}</small>
      <span>${escapeHtml(excerpt(hit.text, tokens))}</span>
    </a>`).join("");
  input.setAttribute("aria-expanded", String(hits.length > 0));
  status.textContent = failed ? t.failed
    : !query ? t.hint
      : !entries ? t.loading
        : hits.length ? t.count(hits.length, hits.length === LIMIT) : t.empty;
  list.scrollTop = 0;
  select(hits.length ? 0 : -1);
}

input.addEventListener("input", (e) => { if (!(e as InputEvent).isComposing) render(); });
input.addEventListener("compositionend", render);
input.addEventListener("keydown", (e) => {
  // 変換の確定に使う Enter と矢印は、候補の操作に使わない。
  if (e.isComposing || e.keyCode === 229) return;
  const count = list.children.length;
  if (count && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    e.preventDefault();
    select((active + (e.key === "ArrowDown" ? 1 : -1) + count) % count);
  } else if (e.key === "Enter" && active >= 0) {
    e.preventDefault();
    (list.children[active] as HTMLElement).click();
  }
});
list.addEventListener("click", (e) => {
  if (!(e.target as Element).closest("a") || e.metaKey || e.ctrlKey || e.shiftKey) return;
  // 同じページの節へ移るときも、開いている画面をすべて閉じてから移動する。
  for (const open of document.querySelectorAll<HTMLDialogElement>("dialog[open]")) open.close();
});
dialog.querySelector("button")!.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });

/** 2 回目からは、開閉の合図だけを site.ts から受け取る。 */
function toggle() {
  if (dialog.open) {
    dialog.close();
    return;
  }
  dialog.showModal();
  input.select();
  load();
  render();
}
document.addEventListener("palette", toggle);
toggle();
