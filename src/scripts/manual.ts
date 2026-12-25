const guide = document.querySelector<HTMLElement>("#guide");
if (guide) setupManual(guide);

function setupManual(root: HTMLElement) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const bar = find(".reader-bar");
  const outline = find<HTMLDialogElement>(".outline");
  const links = [...outline.querySelectorAll<HTMLAnchorElement>("nav a")];
  const headings = links.map((a) => document.getElementById(a.hash.slice(1))!);
  const fasteners = root.querySelector<HTMLAnchorElement>(".fasteners");
  if (fasteners) {
    // 早見表には部品表の合計列から、長さ別の本数と総計を表示する。
    const tables = root.querySelectorAll<HTMLTableElement>(".manual-body table");
    const table = [...tables].find(({ rows }) =>
      /^(ネジ|Screw)$/.test(rows[0]?.cells[0]?.textContent ?? "") &&
      /^(合計|Total)$/.test(rows[0]?.cells[4]?.textContent ?? ""));
    const rows = table?.tBodies[0]?.rows;
    if (rows?.length && rows.length <= 4) {
      for (const row of rows) {
        const pair = document.createElement("span");
        const count = document.createElement("b");
        count.textContent = row.cells[4].textContent;
        pair.append(row.cells[0].textContent!, count);
        fasteners.append(pair);
      }
      fasteners.hidden = false;
    }
  }
  const location = find<HTMLAnchorElement>(".location");
  const chapter = find("[data-chapter]");
  const title = chapter.textContent!;
  const section = find("[data-section]");
  const pin = find<HTMLButtonElement>(".pin");
  const saved = find<HTMLAnchorElement>(".saved");
  const key = root.dataset.key!;
  const langs = document.querySelectorAll<HTMLAnchorElement>(".manual-lang, [data-lang-toggle]");
  const shortcuts = [...root.querySelectorAll<HTMLAnchorElement>(".quick a, .rail a:not(.fasteners), .parts-link")];
  let current = -1;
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
    bookmark = links.find((link) => link.hash === hash);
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

  function updatePosition() {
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
    const phase = group.textContent!.match(/^Phase \d+/)?.[0];
    chapter.textContent = phase ?? (parent === i ? title : group.textContent);
    section.textContent = phase && parent === i ? link.textContent!.replace(/^Phase \d+:?\s*/, "") : link.textContent;
    location.href = link.hash;
    for (const a of langs) a.hash = i === 0 && a.hasAttribute("data-lang-toggle") ? "" : link.hash;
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
  document.addEventListener("scroll", updatePosition, { passive: true });
  updatePosition();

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
