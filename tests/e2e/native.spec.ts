import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";
import { totalOf } from "../../src/lib/native-guide/schema";
import { expected, NATIVE_IDS } from "./native-guides";

const WIDTHS = [320, 360, 390, 430, 520, 626, 768, 1440];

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

test("一覧に「横丁掲載」と出る機種と、本文のあるガイドが一致する", async ({ request }) => {
  const { guides }: ClientPayload = await (await request.get("/data/guides-ja.json")).json();
  const native = guides.filter((g) => g.native);
  expect(native.map((g) => g.id).sort()).toEqual([...NATIVE_IDS].sort());
  for (const { id, keyCount } of native) expect([null, totalOf(expected(id, "ja").guide.keys)]).toContain(keyCount ?? null);
});

for (const id of NATIVE_IDS) {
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
    const want = expected(id, base ? "en" : "ja");

    test(`${path}: 図・表・早見表が原稿どおりで、目次・表示幅・操作領域に問題がない`, async ({ page }) => {
      await page.goto(path);
      const guide = page.locator("#guide");
      const figures = await guide.locator("figure img").evaluateAll(async (els) =>
        Promise.all((els as HTMLImageElement[]).map(async (img) => {
          img.loading = "eager";
          await img.decode();
          return [img.alt, `${img.src.split("/").pop()!.split(".")[0]}.webp`, img.naturalWidth, img.naturalHeight];
        })));
      expect(figures).toEqual(want.figures.map((f) => [f.alt, f.file, f.width, f.height]));
      await expect(guide.locator("figcaption")).toHaveCount(want.figures.length);
      expect(await guide.locator("table").evaluateAll((tables) => (tables as HTMLTableElement[]).map((t) =>
        [...t.rows].map((r) => [...r.cells].map((c) => c.textContent!.replace(/\s+/g, " ").trim()))))).toEqual(want.tables);
      const { fasteners } = want.contents;
      if (fasteners) {
        await expect(guide.locator(".fasteners b")).toHaveText([...fasteners.rows.map((s) => s.total), fasteners.total].map(String));
        for (const link of await guide.locator(".fasteners a").all()) await expect(link).toHaveAttribute("href", `#${fasteners.slug}`);
      } else await expect(guide.locator(".fasteners")).toHaveCount(0);
      const dead = await guide.locator("a[href^='#']").evaluateAll((els) =>
        els.filter((a) => !document.getElementById(a.getAttribute("href")!.slice(1))).map((a) => a.outerHTML));
      expect(dead).toEqual([]);
      const sections = await guide.locator(".outline nav a").evaluateAll((links) =>
        links.slice(1).map((a) => [a.getAttribute("href"), a.textContent]));
      expect(sections).toEqual(await guide.locator(".manual-body :is(h2,h3):not(#manual-title)").evaluateAll((headings) =>
        headings.map((h) => ["#" + h.id, h.textContent])));
      await expect(guide.locator(".manual-body :is(h2,h3,p,li,figure,table):not(:visible)")).toHaveCount(0);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: `${width}px` }).toBeLessThanOrEqual(width);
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

test("Omnis: 31表・13図・53の工程と、左23・右17・計40本のネジを保つ", async ({ page }) => {
  for (const path of ["/guides/omnis/", "/en/guides/omnis/"]) {
    await page.goto(path);
    await expect(page.locator("#guide table")).toHaveCount(31);
    await expect(page.locator("#guide figure")).toHaveCount(13);
    await expect(page.locator("#guide h3[data-step]")).toHaveCount(53);
    await expect(page.locator(".fasteners b")).toHaveText(["26", "12", "2", "40"]);
    await expect(page.locator(".fasteners a").first()).toHaveAttribute("href", "#chapter-3-4");
    await expect(page.locator("#guide tr").filter({ hasText: /^\s*(合計|Total)\s*23\s*17\s*40\s*$/ })).toHaveCount(1);
  }
});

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
  await page.locator(".outline").getByRole("link", { name: "圧入済みインサートの確認" }).click();
  await expect(page.locator(".location")).toHaveAttribute("href", "#phase-1-2");
  await page.locator(".pin").click();
  await page.goto("/guides/omnis/");
  await page.locator(".saved").click();
  await expect(page.locator(".pin")).toHaveAttribute("aria-pressed", "true");
  await page.locator(".reader-bar [data-index]").click();
  await page.locator(".outline .manual-lang").click();
  await expect(page).toHaveURL(/\/en\/guides\/omnis\/#phase-1-2$/);
  await expect(page.locator("[data-section]")).toHaveText("Checking the installed inserts");
  await expect(page.locator(".pin")).toHaveAttribute("aria-pressed", "true");
});

test("最終節までスクロールすると、画面の下端でも同じ節に言語を切り替えられる", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/guides/omnis/#guide");
  await page.locator(".rail").getByRole("link", { name: "参考リンク" }).click();
  await expect(page.locator("[data-section]")).toHaveText("参考リンク");
  await page.locator(".reader-bar .manual-lang").click();
  await expect(page).toHaveURL(/\/en\/guides\/omnis\/#chapter-10$/);
  await expect(page.locator("[data-section]")).toHaveText("Links");
});

test("図を先頭から末尾まで送り、表示番号と画像・代替文・説明を確認する", async ({ page }) => {
  await page.goto("/guides/omnis/#guide");
  const figures = page.locator(".manual-body figure");
  const viewer = page.locator("#viewer");
  await figures.first().locator("button").click();
  const next = viewer.getByRole("button", { name: "次の図" });
  const prev = viewer.getByRole("button", { name: "前の図" });
  await expect(prev).toBeDisabled();
  for (let i = 0; i < 13; i++) {
    if (i) await next.click();
    const source = figures.nth(i).locator("img");
    await expect(viewer.locator(".counter span")).toHaveText(`${String(i + 1).padStart(2, "0")} / ${13}`);
    await expect(viewer.locator("img")).toHaveAttribute("src", await source.evaluate((img: HTMLImageElement) => img.src));
    await expect(viewer.locator("img")).toHaveAttribute("alt", (await source.getAttribute("alt"))!);
    await expect(viewer.locator("#view-caption")).toHaveText((await figures.nth(i).locator("figcaption").textContent())!);
  }
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(viewer.locator(".counter span")).toHaveText("12 / 13");
});

test.describe("組み立て中の操作", () => {
  const hot = (page: Page) => page.locator("#guide [data-hot]");

  test("早見表・締結箇所の表・工程のネジが、同じ種類どうしで光る", async ({ page }) => {
    await page.goto("/guides/omnis/#chapter-3-4");
    await page.locator('.fasteners a[data-screw="M2x12"]').hover();
    await expect(hot(page)).toHaveCount(await page.locator('#guide [data-screw="M2x12"]').count());
    await expect(page.locator('.manual-body tr[data-joint="enc-retainer"]')).toHaveAttribute("data-hot");
    await expect(page.locator('.manual-body .screws[data-joint="enc-retainer"]')).toHaveAttribute("data-hot");
    await page.locator("#manual-title").hover();
    await expect(hot(page)).toHaveCount(0);

    // 押すと、別の節へ移っても残る。もう一度押すと消える
    const row = page.locator('.fasteners a[data-screw="M2x6"]');
    await row.click();
    await page.locator("#manual-title").hover();
    await expect(page.locator('.manual-body tr[data-joint="base"]')).toHaveAttribute("data-hot");
    await expect(page.locator('.manual-body tr[data-joint="cradles"]')).not.toHaveAttribute("data-hot");
    await row.click();
    await page.locator("#manual-title").hover();
    await expect(hot(page)).toHaveCount(0);
  });

  test("締結箇所から、図の同じ場所を 200% で画面の中央に開き、閉じると元の行に戻る", async ({ page }) => {
    const { guide } = expected("omnis", "ja");
    const map = guide.figures["screw-map"];
    await page.goto("/guides/omnis/#chapter-3-4");
    const viewer = page.locator("#viewer");
    for (const joint of ["cradles", "optical-board", "window-clamps"]) {
      const link = page.locator(`.manual-body tr[data-joint="${joint}"] .spot`);
      await link.click();
      await expect(viewer.locator('[data-zoom="2"]')).toHaveAttribute("aria-pressed", "true");
      await expect(viewer.locator(".counter span")).toHaveText("04 / 13");
      const centre = () => viewer.locator(".viewport").evaluate((box) => {
        const [v, i] = [box.getBoundingClientRect(), box.querySelector("img")!.getBoundingClientRect()];
        return { zoom: i.width, x: ((v.x + v.width / 2 - i.x) / i.width), y: ((v.y + v.height / 2 - i.y) / i.height) };
      });
      const [x, y] = map.spots![joint];
      await expect.poll(async () => (await centre()).zoom).toBe(map.width * 2);
      // 図の端に近い場所は、端まで送ったところで止まる
      const at = await centre();
      const half = await viewer.locator(".viewport").evaluate((v) => [v.clientWidth / 2, v.clientHeight / 2]);
      const clamp = (value: number, size: number, margin: number) => Math.min(Math.max(value, margin / (size * 2)), 1 - margin / (size * 2));
      expect(at.x).toBeCloseTo(clamp(x / map.width, map.width, half[0]), 1);
      expect(at.y).toBeCloseTo(clamp(y / map.height, map.height, half[1]), 1);
      await page.keyboard.press("Escape");
      await expect(viewer).not.toBeVisible();
      await expect(link).toBeFocused();
    }
    await expect(page.locator('.manual-body tr[data-joint="cradles"] td').first()).toHaveText("電池受け");
    await expect(page.getByRole("link", { name: "電池受け（図4で位置を見る）" }).first()).toBeVisible();
  });

  test("組立済みの節は、読み込み直しても、日英を切り替えても残る", async ({ page }) => {
    await page.goto("/guides/omnis/#phase-1-2");
    const box = (id: string) => page.locator(`.done input[value="${id}"]`);
    await expect(page.locator(".done input")).toHaveCount(53);
    await box("phase-1-1").check();
    await box("phase-1-2").check();
    await box("phase-1-1").uncheck();
    expect(await page.evaluate(() => localStorage.getItem("guide:omnis:A-5.12.0-35deg:done"))).toBe('["phase-1-2"]');
    await page.reload();
    await expect(box("phase-1-2")).toBeChecked();
    await expect(page.locator('.rail .phase-link[href="#phase-1"]')).toHaveAttribute("title", "組立済み 1/9");
    await page.goto("/en/guides/omnis/#phase-1-2");
    await expect(box("phase-1-2")).toBeChecked();
    await expect(box("phase-1-1")).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Done: Checking the installed inserts" })).toBeChecked();
    await checkAxe(page);
  });

  test("保存した記録が壊れていても、保存できない設定でも、本文は使える", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("guide:omnis:A-5.12.0-35deg:done", "{broken"));
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/guides/omnis/#phase-1-2");
    await expect(page.locator(".done input:checked")).toHaveCount(0);
    await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); }; });
    for (const id of ["phase-1-2", "phase-1-3"]) await page.locator(`.done input[value="${id}"]`).check();
    await expect(page.locator(".done input:checked")).toHaveCount(2);
    expect(errors).toEqual([]);
  });

  test("j と k で前後の節へ移り、文字の入力中や図を開いている間は何もしない", async ({ page }) => {
    await page.goto("/guides/omnis/#phase-1-2");
    const here = page.locator(".location");
    await expect(here).toHaveAttribute("href", "#phase-1-2");
    const entries = await page.evaluate(() => history.length);
    await page.keyboard.press("j");
    await expect(here).toHaveAttribute("href", "#phase-1-3");
    await page.keyboard.press("k");
    await page.keyboard.press("k");
    await expect(here).toHaveAttribute("href", "#phase-1-1");
    expect(await page.evaluate(() => history.length)).toBe(entries);
    for (const key of ["Control+j", "Meta+j", "Alt+j", "Shift+j"]) await page.keyboard.press(key);
    await expect(here).toHaveAttribute("href", "#phase-1-1");

    await page.evaluate(() => document.querySelector(".manual-body")!.insertAdjacentHTML("afterbegin", '<input id="memo">'));
    await page.locator("#memo").focus();
    await page.keyboard.type("jk");
    await expect(page.locator("#memo")).toHaveValue("jk");
    await page.locator("#memo").evaluate((el: HTMLElement) => el.blur());
    await page.locator("body").dispatchEvent("keydown", { key: "j", isComposing: true, bubbles: true });
    await page.locator("#phase-1-1 ~ figure button").first().click();
    await page.keyboard.press("j");
    await expect(page.locator("#viewer")).toBeVisible();
    expect(new URL(page.url()).hash).toBe("#phase-1-1");
  });
});

test.describe("JavaScript が使えないとき", () => {
  test.use({ javaScriptEnabled: false });

  test("ネジの早見表・すべての表・図への案内を読め、動かない操作は出さない", async ({ page }) => {
    await page.goto("/guides/omnis/");
    await expect(page.locator(".fasteners b")).toHaveText(["26", "12", "2", "40"]);
    await expect(page.locator(".fasteners")).toBeVisible();
    await expect(page.locator("#guide table:visible")).toHaveCount(31);
    await expect(page.locator(".done:visible, .reader-bar:visible, .nav-search:visible")).toHaveCount(0);
    await page.locator('.manual-body tr[data-joint="cradles"] .spot').click();
    await expect(page.locator("#figure-screw-map")).toBeInViewport();
  });
});

test("外部ガイドの詳細は、サイト内ガイド専用の CSS とスクリプトを読み込まない", async ({ page }) => {
  const files = async (path: string) => {
    const seen: string[] = [];
    const watch = (r: { url(): string }) => seen.push(new URL(r.url()).pathname);
    page.on("request", watch);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    page.off("request", watch);
    return seen.filter((f) => /\.(css|js|json)$/.test(f));
  };
  const outside = await files("/guides/corne-classic/");
  const inside = await files("/guides/omnis/");
  expect(outside).toEqual([expect.stringMatching(/^\/_astro\/Layout\.[\w-]+\.css$/)]);
  expect(inside).toEqual(expect.arrayContaining(outside));
  expect(inside.length).toBeGreaterThan(outside.length);
});

test("ダークモードと手はんだ図の操作、背景・ボタンで閉じる", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/guides/omnis/#phase-2-2");
  await checkAxe(page);
  const trigger = page.getByRole("button", { name: "図7を拡大" });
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
    const trigger = page.getByRole("button", { name: "図7を拡大" });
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
