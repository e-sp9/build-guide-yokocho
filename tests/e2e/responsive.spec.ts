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

for (const [path, name] of [
  ["/", "ビルドガイド横丁"],
  ["/en/", "ビルドガイド横丁 (build guide yokocho)"],
]) {
  test(`ヘッダー: F-1 ロゴと 44px のテーマ切替を含む右ナビが 1 行に収まる: ${path}`, async ({ page, isMobile }) => {
    const sizes = isMobile
      ? [
          { width: 430, logoWidth: 142.5, logoHeight: 24 },
          { width: 390, logoWidth: 142.5, logoHeight: 24 },
          { width: 375, logoWidth: 142.5, logoHeight: 24 },
          { width: 360, logoWidth: 142.5, logoHeight: 24 },
          { width: 320, logoWidth: 118.75, logoHeight: 20 },
        ]
      : [{ width: 1440, logoWidth: 190, logoHeight: 32 }];
    await page.goto(path);
    const logo = page.locator(".site-header .logo");
    const svg = logo.locator(".logo-svg");
    await expect(logo).toHaveAccessibleName(name);
    await expect(logo).toHaveAttribute("href", path);
    for (const { width, logoWidth, logoHeight } of sizes) {
      await page.setViewportSize({ width, height: 800 });
      await expect(svg, `${width}px`).toBeVisible();
      const svgBox = await svg.boundingBox();
      expect(svgBox?.width ?? 0, `${width}px: ロゴの幅`).toBeCloseTo(logoWidth, 1);
      expect(svgBox?.height ?? 0, `${width}px: ロゴの高さ`).toBeCloseTo(logoHeight, 1);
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
