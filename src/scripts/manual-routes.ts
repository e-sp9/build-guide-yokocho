/** 前工程は章単位。本文と目次の同じ範囲を隠し、印刷では全文を残す。 */
export function manualRoutes(root: HTMLElement, index: HTMLAnchorElement[]) {
  const choices = [...root.querySelectorAll<HTMLAnchorElement>(".routes a")];
  if (!choices.length) return () => index;

  const routes = choices.map((link) => ({
    link, id: link.dataset.route!, include: link.dataset.include!.split(" ").filter(Boolean),
  }));
  const chapters = new Set(routes.flatMap((r) => r.include));
  const label = root.querySelector<HTMLElement>("[data-route-label]")!;
  const owners = new Map<string, string>();
  let chapter = "";
  for (const child of root.querySelectorAll<HTMLElement>(".manual-body > *")) {
    if (child.tagName === "H2") chapter = chapters.has(child.id) ? child.id : "";
    if (!chapter) continue;
    child.dataset.prep = chapter;
    for (const element of [child, ...child.querySelectorAll("[id]")]) {
      if (!element.id) continue;
      owners.set("#" + element.id, chapter);
    }
  }
  for (const link of root.querySelectorAll<HTMLAnchorElement>(".rail a, .reader-bar a, .outline nav a")) {
    const owner = owners.get(link.hash);
    if (owner) (link.closest<HTMLElement>(".fasteners") ?? link).dataset.prep = owner;
  }
  const optional = root.querySelectorAll<HTMLElement>("[data-prep]");
  const bar = root.querySelector<HTMLElement>(".reader-bar")!;
  const routeURL = (route: typeof routes[number], hash: string) => {
    const url = new URL(location.href);
    if (route === routes[0]) url.searchParams.delete("route");
    else url.searchParams.set("route", route.id);
    url.hash = hash;
    return url;
  };

  return () => {
    const url = new URL(location.href);
    const requested = routes.find((r) => r.id === url.searchParams.get("route")) ?? routes[0];
    // 共通の節では選択を保ち、非表示の節への直リンクでは最初に該当する手順を選ぶ。
    const owner = owners.get(url.hash);
    const route = owner && !requested.include.includes(owner)
      ? routes.find((r) => r.include.includes(owner))! : requested;
    const canonical = routeURL(route, url.hash);
    if (canonical.href !== url.href) history.replaceState(history.state, "", canonical);
    label.textContent = route.link.querySelector("strong")!.textContent;
    for (const item of routes) {
      item.link.href = routeURL(item, item.link.hash).href;
      if (route === item) item.link.setAttribute("aria-current", "true");
      else item.link.removeAttribute("aria-current");
    }
    for (const el of optional) el.toggleAttribute("data-omitted", !route.include.includes(el.dataset.prep!));
    root.style.setProperty("--bar", `${bar.offsetHeight}px`);
    return index.filter((a) => !a.hasAttribute("data-omitted"));
  };
}
