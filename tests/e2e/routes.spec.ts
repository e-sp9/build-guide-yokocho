import { expect, test, type Page } from "@playwright/test";

const base = "/guides/omnis/";
const prep = { kit: [], case: ["print", "inserts"], scratch: ["sourcing", "print", "inserts", "swd"] };
type Route = keyof typeof prep;

async function checkVisible(page: Page, route: Route, width: number) {
  const visible = prep[route];
  const chapters = page.locator(".manual-body h2:not(#manual-title):visible");
  expect(await chapters.evaluateAll((els) => els.map((h) => h.id))).toEqual([
    ...visible.filter((id) => id !== "swd"), "chapter-1", "chapter-2", "chapter-3", "chapter-4",
    "phase-1", "phase-2", ...(route === "scratch" ? ["swd"] : []), "phase-3", "phase-4", "phase-5", "acoustic-foam", "chapter-10",
  ]);
  await expect(page.locator("#phase-3-6")).toBeVisible({ visible: route === "scratch" });
  await expect(page.locator(".prep-links")).toBeVisible({ visible: width < 961 && route !== "kit" });
  const ids = await page.locator(".manual-body h2[data-prep]:visible").evaluateAll((els) => els.map((h) => h.id));
  expect(ids).toEqual(visible);
  const nav = width < 961 ? ".prep-links > a" : ".rail > a:not(.inserts)";
  expect(await page.locator(`${nav}[data-prep]:visible`).evaluateAll((els) => els.map((a) => a.getAttribute("data-prep")))).toEqual(visible);
  expect(await page.locator(".outline nav a").evaluateAll((els) => els.filter((a) => getComputedStyle(a).display !== "none").slice(1).map((a) => a.getAttribute("href"))))
    .toEqual(await page.locator(".manual-body :is(h2,h3):not(#manual-title):visible").evaluateAll((els) => els.map((h) => "#" + h.id)));
  await expect(page.locator(".rail .inserts b")).toHaveText("33");
  await expect(page.locator(".rail .inserts")).toBeVisible({ visible: width > 960 && route !== "kit" });
  await expect(page.locator(".fasteners b")).toHaveText(["26", "15", "41"]);
  await expect(page.locator(".manual-body table:visible")).toHaveCount({ kit: 19, case: 26, scratch: 31 }[route]);
  await expect(page.locator(".manual-body figure:visible")).toHaveCount({ kit: 51, case: 56, scratch: 58 }[route]);
}

async function checkRoute(page: Page, route: Route, width: number) {
  await expect(page.locator(".routes [aria-current]")).toHaveAttribute("data-route", route);
  expect(new URL(page.url()).searchParams.get("route")).toBe(route === "kit" ? null : route);
  await checkVisible(page, route, width);
  const problems = await page.evaluate(() => {
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth) issues.push("overflow");
    for (const el of document.querySelectorAll(".routes, .reader-tools, .quick, .rail, .fasteners")) {
      const items = [...el.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width);
      for (const [i, b] of items.entries()) {
        if (b.right > innerWidth + 1 || b.left < -1) issues.push(el.className + ": outside");
        for (const a of items.slice(0, i)) {
          if (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1) issues.push(el.className + ": overlap");
        }
      }
    }
    return issues;
  });
  expect(problems).toEqual([]);
}

async function at(page: Page, hash: string) {
  await expect(page.locator(".location")).toHaveAttribute("href", hash);
  await expect(page.locator(hash)).toBeInViewport();
  await expect.poll(() => page.locator(hash).evaluate((h) =>
    h.getBoundingClientRect().top - document.querySelector(".reader-bar")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(0);
}

for (const prefix of ["", "/en"]) for (const colorScheme of ["light", "dark"] as const) for (const width of [390, 1440]) {
  test(`Omnis ${prefix || "/ja"} ${colorScheme} ${width} 手順の選択・検索・言語切替・記録`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    const path = prefix + base;
    const choose = (route: Route) => page.locator(`.routes [data-route="${route}"]`).click();
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await page.emulateMedia({ colorScheme });
    await page.goto(path);
    await checkRoute(page, "kit", width);
    await choose("kit");
    await at(page, "#phase-1");
    const box = page.locator('.done input[value="phase-1-2"]');
    await box.check();
    await choose("case");
    await at(page, "#print");
    await checkRoute(page, "case", width);
    const target = width === 390 ? ".prep-links" : ".rail";
    await page.locator(`${target} a[href="#inserts"]:not(.inserts)`).click();
    await at(page, "#inserts");
    await page.locator(".pin").click();
    await choose("scratch");
    await at(page, "#sourcing");
    await checkRoute(page, "scratch", width);
    await page.goBack();
    await at(page, "#inserts");
    await checkRoute(page, "case", width);
    await choose("kit");
    await page.locator(".saved").click();
    await at(page, "#inserts");
    await checkRoute(page, "case", width);
    await choose("kit");
    await page.keyboard.press("Meta+k");
    await page.locator(".palette input").fill("SWD");
    await page.locator('.palette a[href$="#swd"]').click();
    await at(page, "#swd");
    await checkRoute(page, "scratch", width);
    if (width === 390) await page.locator(".reader-tools [data-index]").click();
    await page.locator(".manual-lang:visible").click();
    await expect(page).toHaveURL((prefix ? "" : "/en") + base + "?route=scratch#swd");
    await at(page, "#swd");
    await checkRoute(page, "scratch", width);
    await expect(box).toBeChecked();
    await page.keyboard.press("k");
    await at(page, "#phase-2-11");
    await page.keyboard.press("j");
    await at(page, "#swd");
    await page.goto(path + "#phase-2-11");
    await page.keyboard.press("j");
    await at(page, "#phase-3");
    await page.keyboard.press("k");
    await at(page, "#phase-2-11");
    await page.goto(path + "#chapter-3-1");
    await at(page, "#chapter-3-1");
    await checkRoute(page, "case", width);
    await page.goto(path + "?route=case#phase-3-6");
    await at(page, "#phase-3-6");
    await checkRoute(page, "scratch", width);
    await page.goto(path + "?route=scratch#chapter-3-4");
    const row = page.locator('.manual-body tr[data-screw="M2x6"]').first();
    await row.click();
    await expect(page.locator('.manual-body tr[data-joint="base"]')).toHaveAttribute("data-hot");
    await page.locator('.manual-body tr[data-joint="base"] .spot').click();
    await expect(page.locator('#viewer [data-zoom="2"]')).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  });
}

test("印刷ではキットの選択を変えずに前工程も読める", async ({ page }) => {
  await page.goto(base);
  await expect(page.locator("#print")).toBeHidden();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".manual-body table:visible")).toHaveCount(31);
  await expect(page.locator(".manual-body h2[data-prep]:visible")).toHaveCount(4);
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("#print")).toBeHidden();
});

test("JavaScript がなくても各手順へのリンクと前工程の表が使える", async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(base);
  await page.locator('[data-route="case"]').click();
  await expect(page.locator("#print")).toBeInViewport();
  await expect(page.locator(".manual-body table:visible")).toHaveCount(31);
  await expect(page.locator("#swd")).toBeVisible();
  await page.close();
});

for (const [prefix, width] of [["", 1440], ["", 390], ["/en", 1440], ["/en", 390]] as const) {
  test(`Omnis ${prefix || "/ja"} ${width} 組み立ての途中から任意の吸音フォームへ進み、元の手順に戻れる`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    for (const route of ["kit", "case", "scratch"] as const) {
      await page.goto(prefix + base + (route === "kit" ? "" : `?route=${route}`));
      for (const [link, target] of [
        ["#phase-4-1 + p + figure + ol a", "#foam-plate"], ["#phase-4-12 + p a", "#foam-base"], ["#phase-4-12 + p a", "#foam-drop-check"],
      ]) {
        await page.locator(`${link}[href="${target}"]`).click();
        await at(page, target);
        await checkRoute(page, route, width);
        if (target === "#foam-plate") {
          await page.locator('#figure-acoustic-foam + p:has(+ #foam-base) a[href="#phase-4-1"]').click();
          await at(page, "#phase-4-1");
          await checkRoute(page, route, width);
        }
      }
      await page.locator('#foam-drop-check ~ p a[href="#phase-4-12"]').click();
      await at(page, "#phase-4-12");
    }
    const templates = await page.locator('.manual-body a[href$=".svg"]').evaluateAll((els) => (els as HTMLAnchorElement[]).map((a) => a.href));
    expect(templates).toEqual(["left_plate", "right_plate", "left_floor", "right_floor"].map((name) =>
      `https://github.com/e-sp9/omnis-keyboard/blob/75d37c6ebaef37c5f28dcf9c63c18c4624a507ef/case/foam/${name}.svg`));
    await page.locator("#figure-acoustic-foam button").click();
    await page.locator('#viewer [data-zoom="2"]').click();
    await expect(page.locator('#viewer [data-zoom="2"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.locator("#viewer img").evaluate((img) => img.getBoundingClientRect().width)).toBe(3200);
  });
}

const openings = [
  ["", "kit"], ["#phase-3", "kit"], ["?route=case", "case"],
  ["?route=scratch", "scratch"], ["#phase-3-6", "scratch"],
] as const;
for (const width of [1440, 390]) {
  for (const [suffix, route] of openings) {
    test(`Omnis ${width} 外部JSの読み込み前から手順を表示 ${suffix || "/"}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      let resume!: () => void;
      const paused = new Promise<void>((resolve) => { resume = resolve; });
      await page.route("**/_astro/*.js", async (request) => {
        await paused;
        await request.continue();
      });
      try {
        await page.goto(base + suffix, { waitUntil: "commit" });
        await page.locator("#chapter-10").waitFor();
        await expect(page.locator(".routes [aria-current]")).toHaveCount(0);
        await checkVisible(page, route, width);
      } finally {
        resume();
      }
      await checkRoute(page, route, width);
    });
  }

  test(`Omnis ${width} #phase-3 外部JSが800ms遅れても本文がずれない`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.addInitScript(() => {
      let first = 0;
      let last = 0;
      let score = 0;
      const metrics = Object.assign(window, { cls: 0 });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (shift.hadRecentInput) continue;
          if (!score || shift.startTime - last >= 1000 || shift.startTime - first >= 5000) {
            first = shift.startTime;
            score = 0;
          }
          last = shift.startTime;
          score += shift.value;
          metrics.cls = Math.max(metrics.cls, score);
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.route("**/_astro/*.js", async (request) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await request.continue();
    });
    await page.goto(base + "#phase-3");
    await at(page, "#phase-3");
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const cls = await page.evaluate(() => (window as typeof window & { cls: number }).cls);
    console.log(`#phase-3 ${width}px 800ms CLS ${cls}`);
    expect(cls).toBeLessThan(0.05);
  });
}
