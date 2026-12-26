import { manualRoutes } from "./manual-routes";
import { setupProgress } from "./build-progress";
import { setupViewer } from "./figure-viewer";
import { sectionStep } from "./section-keys";
import { setupScrews } from "./screw-links";

const guide = document.querySelector<HTMLElement>("#guide");
if (guide) setupManual(guide);

function setupManual(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const bar = find(".reader-bar");
  const outline = find<HTMLDialogElement>(".outline");
  const index = [...outline.querySelectorAll<HTMLAnchorElement>("nav a")];
  const syncRoute = manualRoutes(root, index);
  let links = index;
  let headings: HTMLElement[] = [];
  const location = find<HTMLAnchorElement>(".location");
  const chapter = find("[data-chapter]");
  const title = chapter.textContent!;
  const section = find("[data-section]");
  const pin = find<HTMLButtonElement>(".pin");
  const saved = find<HTMLAnchorElement>(".saved");
  const key = root.dataset.key!;
  const langs = document.querySelectorAll<HTMLAnchorElement>(".manual-lang, [data-lang-toggle]");
  const shortcuts = [...root.querySelectorAll<HTMLAnchorElement>(".quick a, .rail > a, .parts-link")];
  let current = -1;
  /** 目次・j / k・#… 付きの URL から移る先の節。なければ -1。 */
  let target = -1;
  let settledAt = 0;
  let bookmark: HTMLAnchorElement | undefined;

  function updateBookmark() {
    pin.setAttribute("aria-pressed", String(bookmark === links[current]));
    saved.hidden = !bookmark || bookmark === links[current];
    if (bookmark) {
      saved.href = bookmark.hash;
      saved.title = bookmark.textContent!;
    }
  }

  try {
    const hash = localStorage.getItem(key);
    bookmark = index.find((link) => link.hash === hash);
  } catch { /* ストレージが使えなくてもページ内では使える。 */ }
  pin.addEventListener("click", () => {
    bookmark = links[current] === bookmark ? undefined : links[current];
    updateBookmark();
    try {
      if (bookmark) localStorage.setItem(key, bookmark.hash);
      else localStorage.removeItem(key);
    } catch { /* このページを開いている間だけ保持する。 */ }
  });

  function setTarget(a: HTMLAnchorElement, dest?: HTMLAnchorElement) {
    if (dest) {
      a.href = dest.hash;
      a.title = dest.textContent!;
    } else {
      a.removeAttribute("href");
      a.removeAttribute("title");
    }
  }

  /** 移る先が決まったら、着くまでに通る節や、上端まで届かないページ末尾の節を、現在地と取り違えない。 */
  function moveTo(hash: string) {
    target = links.findIndex((link) => link.hash === hash);
    settledAt = performance.now() + 1000;
  }

  /** スクロール位置から求めた、いま読んでいる節。 */
  function sectionInView() {
    const offset = bar.offsetHeight + 28;
    let i = 0;
    let end = headings.length;
    while (end - i > 1) {
      const mid = Math.floor((i + end) / 2);
      if (headings[mid].getBoundingClientRect().top <= offset) i = mid;
      else end = mid;
    }
    // 最後の見出しがバー直下まで上がらない画面でも、言語切替としおりを最終節に合わせる。
    // 高さの端数は丸められるため、末尾まで来てもスクロール位置が 1px 足りないことがある。
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) i = headings.length - 1;
    return i;
  }

  function updatePosition() {
    const i = target < 0 ? sectionInView() : target;
    if (current === i) return;
    links[current]?.removeAttribute("aria-current");
    current = i;
    const link = links[i];
    link.setAttribute("aria-current", "location");
    let parent = i;
    while (parent > 0 && headings[parent].tagName === "H3") parent--;
    const group = links[parent];
    const active = shortcuts.some((a) => a.hash === link.hash) ? link : group;
    for (const a of shortcuts) {
      if (a.hash === active.hash) {
        a.setAttribute("aria-current", "location");
      } else a.removeAttribute("aria-current");
    }
    const phase = group.hash.match(/^#phase-(\d+)$/)?.[1];
    chapter.textContent = phase ? `Phase ${phase}` : (parent === i ? title : group.textContent);
    section.textContent = phase && parent === i ? link.textContent!.replace(/^Phase \d+:?\s*/, "") : link.textContent;
    location.href = link.hash;
    for (const a of langs) {
      a.search = window.location.search;
      a.hash = i === 0 && a.hasAttribute("data-lang-toggle") ? "" : link.hash;
    }
    setTarget(find(".prev"), links[i - 1]);
    setTarget(find(".next"), links[i + 1]);
    updateBookmark();
  }

  for (const button of root.querySelectorAll("[data-index]")) {
    button.addEventListener("click", () => {
      outline.showModal();
      links[current].focus({ preventScroll: true });
      links[current].scrollIntoView({ block: "center" });
    });
  }
  outline.addEventListener("click", (e) => {
    if (e.target === outline || (e.target as Element).closest("button, a")) outline.close();
  });
  const observer = new ResizeObserver(() => {
    root.style.setProperty("--bar", `${bar.offsetHeight}px`);
    updatePosition();
  });
  observer.observe(bar);
  observer.observe(root);
  // 読者がスクロールを始めたら、移る先ではなく画面の位置に合わせる。
  for (const type of ["wheel", "touchmove", "keydown"]) {
    document.addEventListener(type, () => { target = -1; }, { capture: true, passive: true });
  }
  document.addEventListener("scroll", () => {
    // ページ内検索や読み上げのように、入力が届かないスクロールもある。移動が済んだあとなら追いかける。
    if (performance.now() > settledAt) target = -1;
    updatePosition();
  }, { passive: true });
  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!a?.hash || a.origin + a.pathname !== window.location.origin + window.location.pathname) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    // 同じガイドの検索結果としおりも、選択中の手順を基準にする。
    if (a.dataset.route || index.some((link) => link.hash === a.hash && link.hasAttribute("data-omitted"))) {
      e.preventDefault();
      const url = new URL(window.location.href);
      if (a.dataset.route) url.search = a.search;
      url.hash = a.hash;
      if (url.href !== window.location.href) history.pushState(null, "", url);
      navigate(true);
      return;
    }
    if (a.closest(".palette")) a.search = window.location.search;
    moveTo(a.hash);
    setTimeout(updatePosition); // 「次の節」のリンク先は、このクリックでの移動が始まるまで書き換えない
  });
  // ページ内の「戻る」「進む」では、前に移った先を忘れ、URL の節に合わせる。スクロール位置が戻るより先に届く。
  // URL に節がなければ、ブラウザが戻した位置の節に合わせる。
  function navigate(follow: boolean) {
    links[current]?.removeAttribute("aria-current");
    current = -1;
    links = syncRoute();
    headings = links.map((a) => document.getElementById(a.hash.slice(1))!);
    const hash = window.location.hash;
    moveTo(follow ? hash : "");
    updatePosition();
    if (follow && hash) {
      const dest = document.getElementById(hash.slice(1));
      dest?.focus({ preventScroll: true });
      dest?.scrollIntoView();
    }
  }
  window.addEventListener("popstate", () => {
    const previous = links;
    navigate(true);
    // 履歴の復元でブラウザが戻すのは切替ボタンを押した位置。章が増減したら、復元後に節へ合わせる。
    if (target >= 0 && (previous.length !== links.length || previous.some((a, i) => a !== links[i]))) {
      const heading = headings[target];
      requestAnimationFrame(() => {
        if (heading === headings[target]) heading.scrollIntoView();
      });
    }
  });
  // 再読み込みと、別のページからの「戻る」では、ブラウザが前のスクロール位置に戻すので、URL の節とは限らない。
  const [opened] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  navigate(opened?.type === "navigate");

  // j / k で節を送る。押した回数だけ履歴が増えないよう、いまの履歴を置き換える。
  document.addEventListener("keydown", (e) => {
    const step = sectionStep(e, document);
    const link = step && links[current + step];
    if (!link) return;
    e.preventDefault();
    moveTo(link.hash);
    window.location.replace(link.hash);
    updatePosition();
  });

  setupProgress(root, index);
  setupScrews(root, setupViewer(find<HTMLDialogElement>("#viewer"), [...root.querySelectorAll<HTMLButtonElement>(".manual-body figure button")]));

  const tables = root.querySelectorAll<HTMLElement>(".table-scroll");
  function updateTable(table: HTMLElement) {
    const range = table.scrollWidth - table.clientWidth;
    const sheet = table.parentElement!;
    sheet.classList.toggle("wide", range > 1);
    sheet.classList.toggle("fits", range <= 1);
    sheet.classList.toggle("at-end", table.scrollLeft >= range - 1);
    if (range > 1) table.tabIndex = 0;
    else table.removeAttribute("tabindex");
  }
  const tableObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) updateTable(target as HTMLElement);
  });
  for (const table of tables) {
    updateTable(table);
    tableObserver.observe(table);
    table.addEventListener("scroll", () => updateTable(table), { passive: true });
  }
}
