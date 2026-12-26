import { expect, test } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";

for (const path of ["/", "/guides/", "/guides/corne-classic/", "/en/"]) {
  test(`横スクロールが発生しない: ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
  });
}

for (const lang of ["ja", "en"]) {
  test(`一覧の操作欄で入れ替えボタンが単独で折り返さない（${lang}）`, async ({ page, isMobile }) => {
    await page.goto(lang === "ja" ? "/" : "/en/");
    await expect(page.locator("[data-shuffle]")).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    const widths = isMobile ? [320, 390, 640] : [768, 960, 1024, 1140, 1159, 1160, 1200, 1240, 1280, 1360, 1440, 1494, 1600];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const rows = await page.locator(".browser-controls").evaluate((bar) => {
        const controls = bar.querySelectorAll(".search, .filters-toggle, .facet-label, [data-shop], [data-native-filter], [data-summary], [data-sort], [data-shuffle]");
        const centers = [...controls].map((el) => el.getBoundingClientRect())
          .filter((rect) => rect.width).map((rect) => Math.round(rect.y + rect.height / 2));
        return [...new Set(centers)].map((y) => centers.filter((c) => c === y).length);
      });
      expect(rows.length, `${width}px`).toBe(width >= 1160 ? 1 : 2);
      expect(Math.min(...rows), `${width}px`).toBeGreaterThan(1);
    }
  });

  for (const theme of ["light", "dark"] as const) {
    test(`全ページの行内位置、リンク、表示幅を確認する（${lang} / ${theme}）`, async ({ page, request, isMobile }) => {
      await page.emulateMedia({ colorScheme: theme });
      const base = lang === "ja" ? "/" : "/en/";
      const { guides }: ClientPayload = await (await request.get(`/data/guides-${lang}.json`)).json();
      // ラベルの折り返しと 1 画面の行数は並びによるため、比較する並びを揃える。
      await page.goto(base + "?seed=7");
      await expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await page.evaluate(() => document.fonts.ready);
      for (const width of isMobile ? [320, 360, 375, 390, 430, 520] : [768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const result = await page.evaluate(({ base, guides }) => {
          const records = new Map(guides.map((g) => [g.id, g]));
          const seen: string[] = [];
          const issues: string[] = [];
          let visible = 0;
          for (;;) {
            const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-grid] .guide-card"));
            const rows = new Map<number, number[]>();
            for (const card of cards) {
              const probe = document.createElement("i");
              probe.style.display = "inline-block";
              card.querySelector(".guide-card__title span")!.prepend(probe);
            }
            for (const card of cards) {
              const id = card.dataset.guideId!;
              const { top, bottom } = card.getBoundingClientRect();
              if (bottom <= innerHeight && top >= 0 && !new URLSearchParams(location.search).has("page")) visible++;
              seen.push(id);
              const url = `${base}guides/${id}/`;
              const link = card.querySelector(".guide-card__title a")!;
              if (link.getAttribute("href") !== url) issues.push(id + " detail");
              // REVIUNG39 が REVIUNG3 と 9 に分かれるような、型番内の改行を検出する。
              const name = link.querySelector("span")!.lastChild!;
              const range = document.createRange();
              for (const token of name.textContent!.matchAll(/[A-Za-z0-9]{2,}/g)) {
                range.setStart(name, token.index);
                range.setEnd(name, token.index + token[0].length);
                const rects = range.getClientRects();
                if (rects[0].top !== rects[rects.length - 1].top) issues.push(id + " split " + token[0]);
              }
              const { shops, keyCount } = records.get(id)!;
              const count = card.querySelector(".guide-card__keys");
              if (count?.firstChild?.textContent !== keyCount?.toString()) {
                issues.push(id + " keys");
              }
              const title = card.querySelector(".guide-card__title")!.getBoundingClientRect();
              const meta = card.querySelector(".guide-card__meta")?.getBoundingClientRect();
              if (meta && (meta.left <= title.right || meta.right > card.getBoundingClientRect().right)) {
                issues.push(id + " overlap");
              }
              const bag = card.querySelector(".bag")?.getBoundingClientRect();
              if (bag && count) {
                const digits = count.getBoundingClientRect();
                if (digits.right >= bag.left || digits.top < top || digits.bottom > bottom) issues.push(id + " bag");
              }
              const shop = shops.length > 1 ? url + "#shops" : shops[0]?.url;
              if (card.querySelector(".guide-card__shop")?.getAttribute("href") !== shop) issues.push(id + " shop");
              const ys = [".guide-card__title", ".guide-card__designer", ".guide-card__specs"].map((sel) => {
                const el = card.querySelector(sel)!;
                if (sel === ".guide-card__specs" && el.clientHeight > parseFloat(getComputedStyle(el).lineHeight) * 2 + 1) {
                  issues.push(id + " specs > 2 lines");
                }
                if (el.scrollWidth > el.clientWidth) issues.push(id + sel + " overflow");
                return el.getBoundingClientRect().top;
              });
              ys.push(card.querySelector(".guide-card__title i")!.getBoundingClientRect().top, bottom);
              if (rows.has(top) && !ys.every((y, i) => y === rows.get(top)![i])) issues.push(id + " alignment");
              rows.set(top, ys);
              if (card.querySelector("img:not([data-thumb-img]), picture, svg, canvas")) issues.push(id + " figure");
            }
            if (document.documentElement.scrollWidth > innerWidth) issues.push(location.search + " overflow");
            const next = document.querySelector<HTMLAnchorElement>('[data-pager] a[rel="next"]');
            if (!next || issues.length || seen.length >= guides.length) break;
            next.click();
          }
          document.querySelector<HTMLAnchorElement>('[data-pager] a[data-page="1"]')?.click();
          return { seen, issues, visible };
        }, { base, guides });
        expect(result.issues, `${width}px`).toEqual([]);
        expect(result.seen.sort()).toEqual(guides.map((g) => g.id).sort());
        if (width === 1440) expect(result.visible).toBeGreaterThanOrEqual(16);
      }
    });
  }
}

test("スマホでは絞り込みパネルを開閉できる", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  const toggle = page.locator("[data-filters-toggle]");
  const panel = page.locator("[data-filter-panel]");
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await page.locator('[data-group="form"]').click();
  await page.locator('[data-facet="form"][data-value="split"]').click();
  await expect(page).toHaveURL(/form=split/);
  await expect(page.locator("[data-filter-count]")).toHaveText("1");
  await toggle.click();
  await expect(panel).toBeHidden();
  await expect(page.locator("[data-active-filters]")).toBeVisible();
});

test("タップ領域が 44px 以上（主要な操作）", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/?seed=7");
  await expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
  for (const sel of [".theme-toggle", ".nav-search", ".guide-card", ".guide-card__shop", "[data-filters-toggle]", "[data-native-filter]", "[data-sort]", "[data-shuffle]"]) {
    const box = await page.locator(sel).first().boundingBox();
    expect(box?.height ?? 0, sel).toBeGreaterThanOrEqual(44);
  }
});

for (const [path, name] of [
  ["/", "ビルドガイド横丁"],
  ["/en/", "Build Guide Yokocho"],
]) {
  test(`ヘッダー: ドットロゴと 44px のテーマ切替を含む右ナビが 1 行に収まる: ${path}`, async ({ page, isMobile }) => {
    const sizes = isMobile ? [430, 390, 375, 360, 320] : [1440, 768];
    await page.goto(path);
    const logo = page.locator(".site-header .logo");
    const svg = logo.locator(".logo-svg");
    await expect(logo).toHaveAccessibleName(name);
    await expect(logo).toHaveAttribute("href", path);
    // ビルド中にページごとのスコープ用クラスが共有の点データに累積しないこと。
    await expect(svg.locator("circle[class]")).toHaveCount(0);
    for (const width of sizes) {
      await page.setViewportSize({ width, height: 800 });
      await expect(svg, `${width}px`).toBeVisible();
      const svgBox = await svg.boundingBox();
      expect(svgBox!.width / svgBox!.height).toBeCloseTo(260 / 36, 1);
      await expect(svg.locator('circle[fill="#D71921"]')).toHaveCount(1);
      const layout = await page.evaluate(() => {
        const header = document.querySelector(".header-inner")!.getBoundingClientRect();
        const logoBox = document.querySelector(".site-header .logo")!.getBoundingClientRect();
        const nav = document.querySelector(".site-header .nav")!.getBoundingClientRect();
        return {
          gap: nav.left - logoBox.right,
          rowFits: [logoBox, nav].every((box) => box.top >= header.top && box.bottom <= header.bottom),
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });
      const toggle = await page.locator(".site-header .theme-toggle").boundingBox();
      expect(toggle?.width ?? 0, `${width}px: テーマ切替の幅`).toBeGreaterThanOrEqual(44);
      expect(toggle?.height ?? 0, `${width}px: テーマ切替の高さ`).toBeGreaterThanOrEqual(44);
      expect(layout.gap, `${width}px: ロゴと右ナビが重ならない`).toBeGreaterThan(0);
      expect(layout.rowFits, `${width}px: ロゴと右ナビが同じ行に収まる`).toBe(true);
      expect(layout.scrollWidth, `${width}px`).toBeLessThanOrEqual(layout.innerWidth);
    }
  });
}

test("横丁で読める機種にショップがあっても、ラベルを押してショップに移動しない", async ({ page, isMobile }) => {
  await page.route("**/data/guides-en.json", async (route) => {
    const response = await route.fetch();
    const data: ClientPayload = await response.json();
    data.guides.find((g) => g.id === "omnis")!.shops = [{ name: "Shop", url: "https://example.com/" }];
    await route.fulfill({ response, json: data });
  });
  await page.goto("/en/?native=1&shop=1");
  const card = page.locator('[data-guide-id="omnis"]');
  await expect(card.locator(".guide-card__shop")).toBeVisible();
  for (const width of isMobile ? [320, 390, 520] : [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const shop = (await card.locator(".guide-card__shop").boundingBox())!;
    const label = (await card.locator(".native-label").boundingBox())!;
    expect(shop.width).toBeGreaterThanOrEqual(44);
    expect(shop.height).toBeGreaterThanOrEqual(44);
    expect(shop.y + shop.height).toBeLessThanOrEqual(label.y);
  }
});
