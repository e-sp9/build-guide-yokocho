import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("ガイド詳細ページ: 見出し・外部リンク・構造化データ・関連ガイド", async ({ page }) => {
  await page.goto("/guides/corne-classic/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Corne Classic");
  await expect(page.getByRole("link", { name: /ビルドガイドを開く/ }).first()).toHaveAttribute("target", "_blank");
  const ld = await page.locator('script[type="application/ld+json"]').textContent();
  const json = JSON.parse(ld ?? "[]");
  expect(json.some((x: { "@type": string }) => x["@type"] === "BreadcrumbList")).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://yokocho.build/guides/corne-classic/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://yokocho.build/og/corne-classic.png");
  await expect(page.getByRole("heading", { name: /似ているガイド/ })).toBeVisible();
});

test("旧シェア URL はガイド詳細ページへ転送する", async ({ page }) => {
  await page.goto("/share/corne-classic/");
  await expect(page).toHaveURL(/\/guides\/corne-classic\/$/);
});

test("ガイド一覧（A–Z）にすべてのガイドが載っている", async ({ page, request }) => {
  const data = await (await request.get("/data/guides-ja.json")).json();
  await page.goto("/guides/");
  await expect(page.locator(".index-list li")).toHaveCount(data.guides.length);
});

test("サイトマップ・フィードを配信する", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("https://yokocho.build/guides/corne-classic/");
  const feed = await (await request.get("/feed.xml")).text();
  expect(feed).toContain("<rss");
});

for (const path of ["/", "/guides/corne-classic/", "/guides/", "/en/"]) {
  test(`アクセシビリティ（axe）: ${path} に重大な違反がない`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveClass(/js/);
    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}

for (const path of ["/", "/en/"]) {
  test(`アクセシビリティ（axe）: ダークテーマのヘッダー ${path} に違反がない`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const results = await new AxeBuilder({ page }).include(".site-header").analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("ライトテーマでスクロールしても、半透明ヘッダーのロゴ文字が 4.5:1 以上を保つ", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.evaluate(() => window.scrollTo(0, 1200));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

  const results = await new AxeBuilder({ page }).include(".site-header").withRules(["color-contrast"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  // 半透明の背景は axe では判定しきれない（incomplete になる）ため、
  // ヘッダー背景の下に白・黒のどちらが重なっても 4.5:1 以上かを計算で確かめる
  const ratios = await page.evaluate(() => {
    const rgba = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = ([r, g, b]: number[]) => {
      const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const [hr, hg, hb, ha = 1] = rgba(getComputedStyle(document.querySelector(".site-header")!).backgroundColor);
    const over = (under: number) => [hr, hg, hb].map((c) => c * ha + under * (1 - ha));
    return Object.fromEntries(
      [".logo-word", ".logo-word-accent"].map((sel) => {
        const text = rgba(getComputedStyle(document.querySelector(`.site-header ${sel}`)!).color);
        return [sel, Math.min(contrast(text, over(0)), contrast(text, over(255)))];
      }),
    );
  });
  for (const [sel, ratio] of Object.entries(ratios)) expect(ratio, sel).toBeGreaterThanOrEqual(4.5);
});
