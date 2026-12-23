import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";

const FIGURES: Record<string, number> = { omnis: 12 };
const WIDTHS = [320, 360, 390, 520, 768, 1440];

async function checkTargets(page: Page) {
  const small = await page.locator("#guide :is(a[href],button):visible, .detail-guide-link").evaluateAll((els) =>
    els.flatMap((el) => {
      const { width, height } = el.getBoundingClientRect();
      return width < 44 || height < 44 ? [el.outerHTML.slice(0, 100)] : [];
    }));
  expect(small).toEqual([]);
}

async function checkAxe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const failures = violations.filter((v) => /critical|serious/.test(v.impact ?? "") ||
    v.tags.some((tag) => /^wcag2\d?aa?$/.test(tag)));
  expect(failures.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary])])).toEqual([]);
}

test("サイト内掲載ガイドの一覧と本文の期待値がそろっている", async ({ request }) => {
  const { guides }: ClientPayload = await (await request.get("/data/guides-ja.json")).json();
  expect(guides.filter((g) => g.native).map((g) => g.id).sort()).toEqual(Object.keys(FIGURES).sort());
  expect(guides.find((g) => g.id === "omnis")?.keyCount).toBe(39);
});

for (const [id, figures] of Object.entries(FIGURES)) {
  test(`${id}: 日英の節・表の行列・図・手順の構造が同じ`, async ({ page }) => {
    const shape = async (path: string) => {
      await page.goto(path);
      return page.locator("article.detail + section#guide .manual-body").evaluate((el) =>
        Array.from(el.querySelectorAll("h2,h3,table,figure,figcaption,pre,ol,ul"), (n) => {
          if (n instanceof HTMLTableElement) return Array.from(n.rows, (r) => r.cells.length);
          if (n.tagName === "FIGURE") return n.querySelector("img")?.getAttribute("src");
          return [n.tagName, n.id, n.querySelectorAll("li").length];
        }));
    };
    expect(await shape(`/en/guides/${id}/`)).toEqual(await shape(`/guides/${id}/`));
  });

  for (const base of ["", "/en"]) {
    const path = `${base}/guides/${id}/`;
    test(`${path}: 原稿の図・代替文と目次・表示幅・操作領域`, async ({ page }) => {
      await page.goto(path);
      const guide = page.locator("#guide");
      const md = readFileSync(`src/content/native-guides/${id}/${base ? "en" : "ja"}.md`, "utf8");
      const expected = Array.from(md.matchAll(/^!\[(.+?)\]\(\.\/images\/(.+?)\.webp\)/gm), (m) => [m[1], m[2]]);
      expect(expected).toHaveLength(figures);
      const actual = await guide.locator("figure img").evaluateAll(async (els) =>
        Promise.all((els as HTMLImageElement[]).map(async (img) => {
          img.loading = "eager";
          await img.decode();
          if (!img.alt || img.naturalWidth !== Number(img.getAttribute("width")) ||
              img.naturalHeight !== Number(img.getAttribute("height"))) return img.src;
          return [img.alt, img.src.split("/").pop()!.split(".")[0]];
        })));
      expect(actual).toEqual(expected);
      await expect(guide.locator("figcaption")).toHaveCount(figures);
      if (id === "omnis") {
        const rows = md.split("\n").filter((line) => line.startsWith("|") && !line.includes("---"));
        const cells = rows.map((row) => row.slice(1, -1).split("|").map((cell) => cell.trim()));
        expect(await guide.locator("tr").evaluateAll((trs) =>
          (trs as HTMLTableRowElement[]).map((tr) => [...tr.cells].map((c) => c.textContent?.trim())))).toEqual(cells);
      }
      const dead = await guide.locator("a[href^='#']").evaluateAll((els) =>
        els.filter((a) => !document.getElementById(a.getAttribute("href")!.slice(1))).map((a) => a.outerHTML));
      expect(dead).toEqual([]);
      await expect(guide.locator(".outline nav a")).toHaveCount(await guide.locator(".manual-body :is(h2,h3)").count());
      await expect(guide.locator(".manual-body :is(h2,h3,p,li,figure,table):not(:visible)")).toHaveCount(0);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width);
        await checkTargets(page);
      }
    });

    test(`${path}: スマホの本文と図の拡大表示が WCAG AA に準拠`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      await checkAxe(page);
      const trigger = page.locator("figure button").first();
      await trigger.click();
      const viewer = page.locator("#viewer");
      await expect(viewer.locator(".close")).toBeFocused();
      await viewer.locator("[data-zoom='1']").click();
      await expect.poll(() => viewer.locator("img").evaluate((el: HTMLImageElement) => el.clientWidth === el.naturalWidth)).toBe(true);
      await checkTargets(page);
      await checkAxe(page);
      await page.keyboard.press("Escape");
      await expect(viewer).not.toBeVisible();
      await expect(trigger).toBeFocused();
    });
  }
}

test("部品表・停止条件・各工程に直接移動でき、日英で作業位置を復元できる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/guides/omnis/");
  await page.locator(".detail-guide-link").click();
  for (const hash of ["chapter-3", "chapter-3-4", "chapter-1-1", "phase-1", "phase-2", "phase-3", "phase-4", "phase-5"]) {
    const jump = page.locator(`.reader-bar a:not(.location, .prev, .next)[href="#${hash}"]`);
    await expect(jump).toBeInViewport({ ratio: .99 });
    await jump.click();
    await expect(page.locator(".location")).toHaveAttribute("href", `#${hash}`);
    await expect(page.locator(`#${hash}`)).toBeInViewport({ ratio: 1 });
  }
  await page.locator(".reader-bar [data-index]").click();
  await checkTargets(page);
  await page.locator('.outline a[href="#phase-2-2"]').click();
  await expect(page.locator(".location")).toHaveAttribute("href", "#phase-2-2");
  await page.locator(".pin").click();
  await page.goto("/guides/omnis/");
  await page.locator(".saved").click();
  await expect(page.locator(".pin")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".reader-bar [data-index]").click();
  await page.locator(".outline .manual-lang").click();
  await expect(page).toHaveURL(/\/en\/guides\/omnis\/#phase-2-2$/);
  await expect(page.locator("[data-section]")).toHaveText("Where to solder");
  await expect(page.locator(".pin")).toHaveAttribute("aria-pressed", "true");
});

test("ダークモードと手はんだ図の操作、背景・ボタンで閉じる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/guides/omnis/#phase-2-2");
  await expect(page.locator(".manual-body table")).toHaveCount(30);
  await checkAxe(page);
  const trigger = page.locator("figure button").nth(5);
  const viewer = page.locator("#viewer");
  await trigger.click();
  await expect(viewer.locator("img")).toHaveAttribute("src", /handsolder-map/);
  await viewer.locator('[data-zoom="2"]').click();
  await expect.poll(() => viewer.locator("img").evaluate((img) => img.clientWidth)).toBe(3200);
  await page.mouse.click(3, 3);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await viewer.locator(".close").click();
  await expect(trigger).toBeFocused();
});

test.describe("片手での操作", () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 700 } });

  test("タップで図を開いて実寸を確認し、元の手順に戻る", async ({ page }) => {
    await page.goto("/guides/omnis/#phase-2-2");
    const trigger = page.locator("figure button").nth(5);
    const viewer = page.locator("#viewer");
    await trigger.tap();
    await checkTargets(page);
    await viewer.locator("img").tap();
    const viewport = viewer.locator(".viewport");
    expect(await viewport.evaluate((el) => el.scrollWidth > el.clientWidth && el.scrollLeft > 0)).toBe(true);
    await viewer.locator(".close").tap();
    await expect(viewer).not.toBeVisible();
    await expect(page.locator(".location")).toHaveAttribute("href", "#phase-2-2");
    await page.locator(".reader-bar [data-index]").tap();
    await checkAxe(page);
    await page.locator('.outline a[href="#chapter-2"]').tap();
    await expect(page.locator(".safety")).toBeInViewport({ ratio: 1 });
  });
});
