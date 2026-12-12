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
