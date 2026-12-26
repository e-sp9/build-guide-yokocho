import { expect, test, type Page } from "@playwright/test";
import { buildIndex, emptyState, runQuery } from "../../src/lib/search";
import type { ClientPayload } from "../../src/lib/guides";
import { PAGE_SIZE } from "../../src/lib/site";

const ready = (page: Page) => expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
const ids = (page: Page) => page.locator("[data-grid] article").evaluateAll((cards) => cards.map((card) => card.dataset.guideId));

for (const [lang, path] of [["ja", "/"], ["en", "/en/"]]) {
  test(`${lang} 訪問、入れ替え、戻る、進む、言語切り替えと並びの共有`, async ({ page, context }) => {
    await page.goto(path);
    await ready(page);
    await expect(page).toHaveURL(path);
    const first = await ids(page);
    await page.goto(path);
    await ready(page);
    const before = await ids(page);
    expect(before).not.toEqual(first);
    const button = page.locator("[data-shuffle]");
    await button.press("Space");
    await expect(button).toBeFocused();
    const after = await ids(page);
    expect(after[0]).not.toBe(before[0]);
    await expect(page.locator("[data-live]")).toContainText(await page.locator(".guide-card__title").first().innerText());
    const shared = page.url();
    expect(new URL(shared).searchParams.get("seed")).toMatch(/^\d+$/);
    await page.goBack();
    await expect(page).toHaveURL(path);
    expect(await ids(page)).toEqual(before);
    await page.goForward();
    expect(await ids(page)).toEqual(after);
    const tab = await context.newPage();
    await tab.goto(shared);
    await ready(tab);
    expect(await ids(tab)).toEqual(after);
    await tab.close();
    await page.locator("[data-lang-toggle]").click();
    await ready(page);
    expect(new URL(page.url()).search).toEqual(new URL(shared).search);
    expect(await ids(page)).toEqual(after);
    for (const sort of ["updated", "name"]) {
      await page.locator("[data-sort]").selectOption(sort);
      await expect(button).toBeHidden();
      await page.locator("[data-sort]").selectOption("random");
      expect(await ids(page)).toEqual(after);
    }
  });

  test(`${lang} 入れ替え前はページを別タブで開いても言語を変えても並びを保ち、URL にシードを残さない`, async ({ page, context }) => {
    await page.goto(path);
    await ready(page);
    const next = page.locator('a[rel="next"]');
    const tab = await context.newPage();
    await tab.goto((await next.getAttribute("href"))!);
    await ready(tab);
    await next.click();
    const second = await ids(page);
    await expect(tab).toHaveURL(path + "?page=2");
    expect(await ids(tab)).toEqual(second);
    await tab.close();
    await page.locator("[data-lang-toggle]").click();
    await ready(page);
    await expect(page).toHaveURL((lang === "ja" ? "/en/" : "/") + "?page=2");
    expect(await ids(page)).toEqual(second);
    await page.reload();
    await ready(page);
    expect(await ids(page)).toEqual(second);
  });

  for (const route of ["ブラウザの戻る", "一覧へ戻る", "形状タグ", "ロゴ"]) {
    test(`${lang} 詳細から一覧へ移動したときの並び、位置、絞り込み（${route}）`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      // 履歴ならストレージなしでも再取得して元の位置に戻れる。
      if (route === "ブラウザの戻る" && lang === "en") await page.addInitScript(() => {
        Object.defineProperty(window, "sessionStorage", { get() { throw new DOMException("Blocked", "SecurityError"); } });
      });
      await page.goto(path);
      await ready(page);
      const toggle = page.locator("[data-filters-toggle]");
      const group = page.locator("[data-group=form]");
      const split = page.locator("[data-facet=form][data-value=split]");
      await toggle.click();
      await group.click();
      // ロゴだけは元の一覧と遷移先の URL を同じにする。
      if (route !== "ロゴ") {
        await split.click();
        await page.locator('a[rel="next"]').click();
      }
      const url = page.url();
      const before = await ids(page);
      const card = page.locator(".guide-card__title a:not([aria-describedby])").nth(15);
      await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const position = await page.evaluate(() => scrollY);
      expect(position).toBeGreaterThan(0);
      await card.click();
      await expect(page.locator("#detail-title")).toBeVisible();

      if (route === "ブラウザの戻る" || route === "一覧へ戻る") {
        if (route === "ブラウザの戻る") await page.goBack();
        else await page.locator("[data-back]").click();
        await ready(page);
        await expect(page).toHaveURL(url);
        expect(await ids(page)).toEqual(before);
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
        await expect(group).toHaveAttribute("aria-expanded", "true");
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(position);
      } else {
        const destination = route === "ロゴ" ? path : path + "?form=split";
        await page.locator(route === "ロゴ" ? ".site-header .logo" : `dd a[href="${destination}"]`).first().click();
        await ready(page);
        await expect(page).toHaveURL(destination);
        await expect(split).toHaveAttribute("aria-pressed", String(route === "形状タグ"));
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(group).toHaveAttribute("aria-expanded", "false");
        expect(await page.evaluate(() => scrollY)).toBe(0);
      }
    });
  }

  for (const action of ["リロード", "詳細から戻る"]) {
    test(`${lang} スキップリンクを使った後も並びを保つ（${action}）`, async ({ page }) => {
      await page.goto(path);
      await ready(page);
      const before = await ids(page);
      await page.keyboard.press("Tab");
      await expect(page.locator(".skip-link")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(path + "#main");
      if (action === "リロード") await page.reload();
      else {
        await page.locator("[data-group=form]").click();
        const card = page.locator(".guide-card__title a").nth(15);
        await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const position = await page.evaluate(() => scrollY);
        expect(position).toBeGreaterThan(0);
        await card.click();
        await expect(page.locator("#detail-title")).toBeVisible();
        await page.goBack();
        await ready(page);
        await expect(page.locator("[data-group=form]")).toHaveAttribute("aria-expanded", "true");
        await expect.poll(() => page.evaluate(() => scrollY)).toBe(position);
      }
      await ready(page);
      await expect(page).toHaveURL(path + "#main");
      expect(await ids(page)).toEqual(before);
    });
  }

  test(`${lang} 候補が 1 件か 0 件なら入れ替えられない`, async ({ page }) => {
    await page.goto(path);
    await ready(page);
    const button = page.locator("[data-shuffle]");
    await expect(button).toBeEnabled();
    await page.locator("[data-search-input]").fill("corne-classic");
    await expect(page.locator("[data-grid] article")).toHaveCount(1);
    await page.locator("[data-sort]").selectOption("random");
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
    await page.locator("[data-search-input]").fill("no-matching-guide-12345");
    await expect(page.locator("[data-grid] article")).toHaveCount(0);
    await expect(button).toBeVisible();
    await expect(button).toBeDisabled();
  });

  test(`${lang} JavaScript 無効時は静的な更新日順と全機種の索引が読める`, async ({ browser, baseURL, request }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
    const { guides, tags }: ClientPayload = await (await request.get(`/data/guides-${lang}.json`)).json();
    const updated = runQuery(buildIndex(guides, tags), { ...emptyState(), sort: "updated" }, PAGE_SIZE);
    await page.goto(path);
    await expect(page.locator("[data-grid]")).toBeVisible();
    await expect(page.locator("[data-shuffle]")).toBeHidden();
    expect(await ids(page)).toEqual(updated.pageItems.map((x) => x.guide.id));
    await page.locator(".noscript a").click();
    await expect(page.locator(".index-list li")).toHaveCount(guides.length);
    await page.close();
  });

  test(`${lang} 起動に4秒以上かかったときは静的な一覧を後から入れ替えない`, async ({ page }) => {
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_astro/*.js", async (route) => {
      await scripts.promise;
      await route.continue();
    });
    await page.goto(path, { waitUntil: "commit" });
    const grid = page.locator("[data-grid]");
    await expect(page.locator("[data-browser-config]")).toBeAttached();
    const original = await ids(page);
    try {
      await expect(grid).toBeHidden();
      await expect(grid).toBeVisible({ timeout: 8000 });
    } finally {
      scripts.resolve();
    }
    await page.waitForLoadState("load");
    await expect(page.locator("[data-shuffle]")).toBeHidden();
    expect(await ids(page)).toEqual(original);
  });

  for (const delay of [0, 800]) {
    test(`${lang} JS 遅延 ${delay}ms で初回から同じ並びを描き、レイアウトがずれない`, async ({ page }) => {
      await page.addInitScript(() => {
        let cls = 0;
        const frames = new Set<string>();
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { hadRecentInput: boolean; value: number })[]) {
            if (!entry.hadRecentInput) cls += entry.value;
          }
        }).observe({ type: "layout-shift", buffered: true });
        const record = () => {
          const grid = document.querySelector("[data-grid]");
          if (grid?.checkVisibility({ visibilityProperty: true })) {
            frames.add(Array.from(grid.children, (card) => card.getAttribute("data-guide-id")).join());
          }
          requestAnimationFrame(record);
        };
        requestAnimationFrame(record);
        Object.assign(window, { report: () => ({ cls, frames: [...frames] }) });
      });
      if (delay) await page.route("**/_astro/*.js", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, delay));
        await route.continue();
      });
      await page.goto(path);
      await ready(page);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      const result = await page.evaluate(() =>
        (window as unknown as { report(): { cls: number; frames: string[] } }).report());
      expect(result.frames).toEqual([(await ids(page)).join()]);
      expect(result.cls).toBeLessThan(0.01);
    });
  }
}
