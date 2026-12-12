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
  for (const theme of ["light", "dark"]) {
    test(`アクセシビリティ（axe）: ${theme} のヘッダー ${path} はスクロール前後に違反がない`, async ({ page }) => {
      await page.addInitScript((theme) => localStorage.setItem("theme", theme), theme);
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);

      for (const position of ["ページ先頭", "スクロール後"]) {
        await test.step(position, async () => {
          if (position === "スクロール後") {
            await page.evaluate(() => window.scrollTo(0, 1200));
            await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
          }
          const results = await new AxeBuilder({ page }).include(".site-header").analyze();
          expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        });
      }
    });
  }
}

test("ライトテーマの半透明ヘッダーで、ロゴの文字と看板が必要なコントラストを保つ", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // SVG の塗り色を半透明ヘッダーの白・黒それぞれの下地と比較する
  const ratios = await page.locator(".site-header .logo").evaluate((logo) => {
    const rgba = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = ([r, g, b]: number[]) => {
      const lin = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const [hr, hg, hb, ha = 1] = rgba(getComputedStyle(logo.closest(".site-header")!).backgroundColor);
    const over = (under: number) => [hr, hg, hb].map((c) => c * ha + under * (1 - ha));
    const logoStyle = getComputedStyle(logo);
    const sample = document.createElement("span");
    sample.hidden = true;
    logo.append(sample);
    const ratiosFor = (property: string) => {
      // カスタムプロパティの色をブラウザーで rgb() に変換する
      sample.style.color = logoStyle.getPropertyValue(property).trim();
      if (!sample.style.color) throw new Error(`色を取得できません: ${property}`);
      const text = rgba(getComputedStyle(sample).color);
      return { white: contrast(text, over(255)), black: contrast(text, over(0)) };
    };
    const ink = ratiosFor("--logo-ink");
    const accent = ratiosFor("--logo-accent");
    sample.remove();
    return { ink, accent };
  });
  expect(ratios.ink.white, "--logo-ink × 白下地").toBeGreaterThanOrEqual(4.5);
  expect(ratios.ink.black, "--logo-ink × 黒下地").toBeGreaterThanOrEqual(4.5);
  expect(ratios.accent.white, "--logo-accent × 白下地").toBeGreaterThanOrEqual(4.2);
  expect(ratios.accent.black, "--logo-accent × 黒下地").toBeGreaterThanOrEqual(3);
});
