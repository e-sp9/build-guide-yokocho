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
