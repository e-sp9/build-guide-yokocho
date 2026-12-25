/** 全ページ共通: テーマ切り替え・横断検索の呼び出し・シェア・サムネイル読み込み失敗時の処理。 */

// ---- テーマ切り替え -------------------------------------------------------
const themeToggle = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
if (themeToggle) {
  const applyTheme = (theme: "light" | "dark") => {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    const background = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.content = background;
    }
  };
  applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  themeToggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* noop */
    }
    applyTheme(next);
  });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", (e) => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem("theme");
    } catch {
      /* noop */
    }
    if (stored !== "light" && stored !== "dark") applyTheme(e.matches ? "dark" : "light");
  });
}

// ---- 横断検索（⌘K / Ctrl+K） ------------------------------------------------
const paletteButton = document.querySelector<HTMLButtonElement>("[data-palette]");
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
let paletteRequested = false;
function openPalette() {
  if (paletteRequested) {
    document.dispatchEvent(new Event("palette"));
    return;
  }
  paletteRequested = true;
  const script = document.createElement("script");
  script.type = "module";
  script.src = paletteButton!.dataset.palette!;
  // 公開の切り替わりで古いファイルがなくなっていたら、一覧の検索へ送る。
  script.addEventListener("error", () => { location.href = document.documentElement.lang === "en" ? "/en/" : "/"; });
  document.body.append(script);
}
if (paletteButton) {
  if (!mac) paletteButton.querySelector("kbd")!.textContent = "Ctrl K";
  paletteButton.addEventListener("click", openPalette);
}
document.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing) return;
  // Mac の入力欄では、Ctrl+K は行末までの削除に使われる。
  if (mac && !e.metaKey && (e.target as Element).closest?.("input, textarea, [contenteditable]")) return;
  e.preventDefault();
  if (!e.repeat) openPalette();
});

// ---- シェア --------------------------------------------------------------
let liveTimer: number | undefined;
function announce(message: string) {
  let region = document.getElementById("site-live");
  if (!region) {
    region = document.createElement("p");
    region.id = "site-live";
    region.className = "sr-only";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.append(region);
  }
  region.textContent = message;
  window.clearTimeout(liveTimer);
  liveTimer = window.setTimeout(() => {
    if (region) region.textContent = "";
  }, 2500);
}

document.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-share-path]");
  if (!btn) return;
  e.preventDefault();
  const url = new URL(btn.dataset.sharePath ?? "/", location.origin).href;
  const title = btn.dataset.shareTitle ?? document.title;
  const shareData: ShareData = { title, url };
  const canNativeShare =
    typeof navigator.share === "function" &&
    (typeof navigator.canShare !== "function" || navigator.canShare(shareData)) &&
    matchMedia("(pointer: coarse)").matches;

  if (canNativeShare) {
    try {
      await navigator.share(shareData);
      return;
    } catch (err) {
      if ((err as DOMException)?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    announce(btn.dataset.copyFailedLabel ?? "");
    return;
  }
  btn.dataset.copied = "true";
  announce(btn.dataset.copiedLabel ?? "");
  window.setTimeout(() => {
    delete btn.dataset.copied;
  }, 1600);
});

// ---- サムネイルが読み込めなかったら、枠ごと取り除く --------------------------
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute("data-thumb-img")) return;
    img.closest(".guide-card__thumb, .detail-thumb")?.remove();
  },
  true
);
