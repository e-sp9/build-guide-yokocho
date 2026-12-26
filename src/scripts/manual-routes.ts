/** 初回描画前に NativeGuide が登録する。前工程の章と節の対応はビルド時に確定する。 */
type GuideRoot = HTMLElement & { selectRoute?: (url: URL) => { id: string; include: string[] } };

export function manualRoutes(root: GuideRoot, index: HTMLAnchorElement[]) {
  const { selectRoute } = root;
  if (!selectRoute) return () => index;
  const choices = [...root.querySelectorAll<HTMLAnchorElement>(".routes a")];
  const label = root.querySelector<HTMLElement>("[data-route-label]")!;
  const bar = root.querySelector<HTMLElement>(".reader-bar")!;
  const routeURL = (link: HTMLAnchorElement, hash: string) => {
    const url = new URL(location.href);
    if (link === choices[0]) url.searchParams.delete("route");
    else url.searchParams.set("route", link.dataset.route!);
    url.hash = hash;
    return url;
  };

  return () => {
    const url = new URL(location.href);
    const route = selectRoute(url);
    const selected = choices.find((a) => a.dataset.route === route.id)!;
    const canonical = routeURL(selected, url.hash);
    if (canonical.href !== url.href) history.replaceState(history.state, "", canonical);
    label.textContent = selected.querySelector("strong")!.textContent;
    for (const link of choices) {
      link.href = routeURL(link, link.hash).href;
      if (selected === link) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    root.style.setProperty("--bar", `${bar.offsetHeight}px`);
    return index.filter((a) => !a.dataset.prep || route.include.includes(a.dataset.prep));
  };
}
