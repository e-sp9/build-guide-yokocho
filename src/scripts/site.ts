/** 全ページ共通: テーマ切り替え・言語切り替え・シェア・サムネイル読み込み失敗時の処理。 */

// ---- テーマ切り替え -------------------------------------------------------
const themeToggle = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
if (themeToggle) {
  const applyTheme = (theme: "light" | "dark") => {
    document.documentElement.setAttribute("data-theme", theme);
    themeToggle.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
  };
  themeToggle.setAttribute(
    "aria-pressed",
    document.documentElement.getAttribute("data-theme") === "dark" ? "true" : "false"
  );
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

// ---- 言語切り替え（アニメーション後に遷移） --------------------------------
const langToggle = document.querySelector<HTMLAnchorElement>("[data-lang-toggle]");
if (langToggle) {
  langToggle.addEventListener("click", (e) => {
    const ev = e as MouseEvent;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    e.preventDefault();
    if (langToggle.classList.contains("is-animating")) return;
    const href = langToggle.getAttribute("href");
    if (!href) return;
    langToggle.classList.add("is-animating");
    langToggle.querySelector(".lang-thumb")?.classList.toggle("is-en");
    langToggle.querySelectorAll(".lang-label").forEach((l) => l.classList.toggle("active"));
    const go = () => {
      window.location.href = href + (location.hash && location.hash !== "#main" ? location.hash : "");
    };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(go, reduce ? 0 : 320);
  });
}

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

// ---- サムネイルが読み込めなかったら、横丁のピクセルアートに戻す ------------
document.addEventListener(
  "error",
  (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.hasAttribute("data-thumb-img")) return;
    img.hidden = true;
    img.closest(".guide-thumb")?.classList.remove("has-image");
  },
  true
);
