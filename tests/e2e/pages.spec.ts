import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";

test("ガイド詳細ページ: 見出し・外部リンク・構造化データ・関連ガイド", async ({ page }) => {
  await page.goto("/guides/corne-classic/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Corne Classic");
  await expect(page.getByRole("link", { name: /ビルドガイドを開く/ }).first()).toHaveAttribute("target", "_blank");
  const ld = await page.locator('script[type="application/ld+json"]').textContent();
  const json = JSON.parse(ld ?? "[]");
  expect(json.some((x: { "@type": string }) => x["@type"] === "BreadcrumbList")).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://yokocho.build/guides/corne-classic/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /^https:\/\/yokocho\.build\/og\/corne-classic\.png\?v=[0-9a-f]{10}$/);
  await expect(page.getByRole("heading", { name: /似ているガイド/ })).toBeVisible();
});

for (const path of [
  "/",
  "/en/",
  "/?q=A%27sKey",
  "/en/?q=A%27sKey",
  "/?form=split&page=2",
  ...["moon83s-v2", "earth-horizon", "sylvatwin", "geacon-equinox"].flatMap((id) => [`/guides/${id}/`, `/en/guides/${id}/`]),
]) {
  test(`実物と異なるキー配列図を出さない: ${path}`, async ({ page }) => {
    await page.goto(path);
    if (!path.includes("/guides/")) await expect(page.locator("html")).toHaveClass(/browser-ready/);
    await expect(page.locator(".guide-card").first()).toBeVisible();
    const figures = await page
      .locator(":is(.guide-card, .detail) :is(svg, img, canvas, picture)")
      .evaluateAll((els) => els.map((el) => el.outerHTML.slice(0, 120)));
    expect(figures).toEqual([]);
    await expect(page.locator(".guide-card__thumb, .detail-thumb")).toHaveCount(0);
  });
}

test("登録された画像は表示し、読み込めなければ枠ごと取り除く", async ({ page }) => {
  await page.route("**/data/guides-ja.json", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    for (const g of data.guides) {
      if (g.id === "moon83s-v2") Object.assign(g, { image: "/og.png", imageAlt: "写真" });
      if (g.id === "sylvatwin") Object.assign(g, { image: "/missing.png", imageAlt: "写真" });
    }
    await route.fulfill({ response, json: data });
  });
  await page.goto("/?q=A%27sKey");
  const card = (id: string) => page.locator(`[data-grid] [data-guide-id="${id}"]`);
  await expect(card("moon83s-v2").locator(".guide-card__thumb img")).toBeVisible();
  await expect(card("sylvatwin")).toBeVisible();
  await expect(card("sylvatwin").locator(".guide-card__thumb")).toHaveCount(0);
  await expect(card("earth-horizon").locator(".guide-card__thumb")).toHaveCount(0);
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

for (const theme of ["light", "dark"]) {
  test(`${theme} のロゴと一覧の主要文字が WCAG AA のコントラストを保つ`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), theme);
    await page.goto("/?seed=7");
    await expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
    const ratios = await page.evaluate(() => {
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map(Number).map((c) =>
          c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const bg = luminance(getComputedStyle(document.body).backgroundColor);
      return [".logo-svg circle", ".guide-card__title", ".guide-card__designer", ".guide-card__specs", ".guide-card__keys",
        ".facet-label", ".results-summary", "[data-sort]", "[data-shuffle]", "[data-search-input]"].map((selector) => {
        const el = document.querySelector(selector)!;
        const style = getComputedStyle(el, selector === "[data-search-input]" ? "::placeholder" : null);
        const text = luminance(el instanceof SVGElement ? style.fill : style.color);
        return { selector, ratio: (Math.max(text, bg) + 0.05) / (Math.min(text, bg) + 0.05) };
      });
    });
    for (const { selector, ratio } of ratios) expect(ratio, selector).toBeGreaterThanOrEqual(4.5);
  });
}

for (const lang of ["ja", "en"]) {
  test(`全詳細のガイド・ショップリンクが登録先と一致し、疑似配列図を含まない（${lang}）`, async ({ page }) => {
    const base = lang === "ja" ? "/" : "/en/";
    await page.goto(base);
    const issues = await page.evaluate(async ({ base, lang }) => {
      const data: ClientPayload = await (await fetch(`/data/guides-${lang}.json`)).json();
      const issues: string[] = [];
      const counts = new Map(data.guides.map((g) => [g.id, g.keyCount]));
      const parser = new DOMParser();
      for (let i = 0; i < data.guides.length; i += 8) {
        await Promise.all(data.guides.slice(i, i + 8).map(async (guide) => {
          const response = await fetch(`${base}guides/${guide.id}/`);
          const doc = parser.parseFromString(await response.text(), "text/html");
          if (!response.ok || doc.querySelector("h1")?.textContent !== guide.name) issues.push(guide.id + " page");
          const row = Array.from(doc.querySelectorAll("dt")).find((dt) =>
            dt.textContent === (lang === "ja" ? "キー数" : "Keys")
          );
          if (row?.nextElementSibling?.textContent !== guide.keyCount?.toString()) issues.push(guide.id + " keys");
          for (const card of doc.querySelectorAll<HTMLElement>(".guide-card")) {
            const digits = card.querySelector(".guide-card__keys")?.firstChild?.textContent;
            if (digits !== counts.get(card.dataset.guideId!)?.toString()) issues.push(guide.id + " related keys");
          }
          const image = doc.querySelector('meta[property="og:image"]')?.getAttribute("content");
          const folder = lang === "ja" ? "/og/" : "/og/en/";
          const [url, version] = image?.split("?v=") ?? [];
          if (url !== `https://yokocho.build${folder}${guide.id}.png` || !/^[0-9a-f]{10}$/.test(version)) issues.push(guide.id + " og");
          const links = Array.from(doc.querySelectorAll(".detail-guide-link, #shops a"));
          const urls = [guide.native ? "#guide" : guide.url, ...guide.shops.map((s) => s.url)];
          if (links.length !== urls.length || links.some((link, j) => {
            if (link.getAttribute("href") !== urls[j]) return true;
            // サイト内ガイドは同じページの本文へ移るので、新しいタブで開かない。
            if (guide.native && j === 0) return link.hasAttribute("target") || !doc.getElementById("guide");
            return link.getAttribute("target") !== "_blank" || !link.matches('[rel~="noopener"][rel~="noreferrer"]');
          })) issues.push(guide.id + " links");
          if (doc.querySelector(".detail :is(canvas, svg, picture, img:not([data-thumb-img]))")) issues.push(guide.id + " figure");
        }));
      }
      return issues;
    }, { base, lang });
    expect(issues).toEqual([]);
  });
}
