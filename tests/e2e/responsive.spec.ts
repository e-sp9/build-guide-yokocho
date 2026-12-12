import { expect, test } from "@playwright/test";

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

test("スマホでは絞り込みパネルを開閉できる", async ({ page, isMobile }) => {
  test.skip(!isMobile, "モバイルのみ");
  await page.goto("/");
  const toggle = page.locator("[data-filters-toggle]");
  const panel = page.locator("[data-filter-panel]");
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toBeVisible();
  await page.locator('[data-facet="form"][data-value="split"]').click();
  await expect(page).toHaveURL(/form=split/);
  await expect(page.locator("[data-filter-count]")).toHaveText("1");
});

test("タップ領域が 44px 以上（主要な操作）", async ({ page, isMobile }) => {
  test.skip(!isMobile, "モバイルのみ");
  await page.goto("/");
  for (const sel of [".theme-toggle", ".guide-card__guide", ".guide-card__share", "[data-filters-toggle]", "[data-sort]"]) {
    const box = await page.locator(sel).first().boundingBox();
    expect(box?.height ?? 0, sel).toBeGreaterThanOrEqual(44);
  }
});

for (const path of ["/", "/en/"]) {
  test(`ヘッダー: 配列マークと「ビルドガイド横丁」が見え、44px のテーマ切替を含む右ナビと 1 行に収まる: ${path}`, async ({ page, isMobile }) => {
    // モバイルは一般的なスマホ幅（430〜360px）と極小幅（320px）も確かめる
    const widths = isMobile ? [390, 430, 375, 360, 320] : [1440];
    await page.goto(path);
    const logo = page.locator(".site-header .logo");
    await expect(logo).toHaveAccessibleName(/^ビルドガイド横丁/);
    await expect(logo).toHaveAttribute("href", path);
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await expect(logo.locator(".logo-mark"), `${width}px`).toBeVisible();
      await expect(logo.getByText("ビルドガイド", { exact: true }), `${width}px`).toBeVisible();
      await expect(logo.getByText("横丁", { exact: true }), `${width}px`).toBeVisible();
      const layout = await page.evaluate(() => {
        const header = document.querySelector(".header-inner")!.getBoundingClientRect();
        const logoBox = document.querySelector(".site-header .logo")!.getBoundingClientRect();
        const nav = document.querySelector(".site-header .nav")!.getBoundingClientRect();
        return {
          gap: nav.left - logoBox.right,
          navFits: nav.top >= header.top && nav.bottom <= header.bottom,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });
      const toggle = await page.locator(".site-header .theme-toggle").boundingBox();
      expect(toggle?.width ?? 0, `${width}px: テーマ切替の幅`).toBeGreaterThanOrEqual(44);
      expect(toggle?.height ?? 0, `${width}px: テーマ切替の高さ`).toBeGreaterThanOrEqual(44);
      expect(layout.gap, `${width}px: ロゴと右ナビが重ならない`).toBeGreaterThan(0);
      expect(layout.navFits, `${width}px: 右ナビが折り返さない`).toBe(true);
      expect(layout.scrollWidth, `${width}px`).toBeLessThanOrEqual(layout.innerWidth);
    }
  });
}
