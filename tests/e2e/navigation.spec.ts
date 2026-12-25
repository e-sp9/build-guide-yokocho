import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

type Reveal = { transition: boolean; pseudos: string[]; done: boolean };
type RevealEvent = Event & { viewTransition: ViewTransition | null };

const NAME = "guide-name";
const [NEW, OLD] = ["new", "old"].map((side) => `::view-transition-${side}(${NAME})`);
const PAIR = [NEW, OLD];

/** ページが表示されるたびに、遷移の有無と、機種名をつないだ疑似要素を記録する */
async function recordReveals(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.addInitScript((name) => {
    addEventListener("pagereveal", (event) => {
      const { viewTransition } = event as RevealEvent;
      const reveal: Reveal = { transition: !!viewTransition, pseudos: [], done: !viewTransition };
      Object.assign(window, { reveal });
      void viewTransition?.ready.then(() => {
        const effects = document.getAnimations().map((a) => (a.effect as KeyframeEffect).pseudoElement ?? "");
        reveal.pseudos = [...new Set(effects)].filter((p) => p.includes(name) && !p.includes("group")).sort();
      });
      void viewTransition?.finished.then(() => (reveal.done = true));
    });
  }, NAME);
  return errors;
}

async function revealed(page: Page): Promise<Reveal> {
  await page.waitForFunction(() => (window as unknown as { reveal?: Reveal }).reveal?.done);
  // 遷移が終わったら、機種名に付けた名前を残さない
  await expect(page.locator('[style*="view-transition-name:"]')).toHaveCount(0);
  return page.evaluate(() => (window as unknown as { reveal: Reveal }).reveal);
}

const titleLink = (page: Page, nth: number) => page.locator(".guide-card__title a").nth(nth);

/** 移動して、機種名が新旧の両方でつながったことを確かめる */
async function expectCarried(page: Page, move: () => Promise<unknown>, arrived: () => Promise<void>) {
  await move();
  await arrived();
  expect(await revealed(page)).toMatchObject({ transition: true, pseudos: PAIR });
}

test.describe("ページの遷移", () => {
  for (const base of ["/", "/en/"]) {
    test(`${base}: 一覧と詳細の間で機種名をつなぎ、リンクでも履歴でも戻れる`, async ({ page }) => {
      const errors = await recordReveals(page);
      await page.goto(base);
      expect(await revealed(page)).toMatchObject({ transition: false });
      const name = await titleLink(page, 1).innerText();
      const onDetail = () => expect(page.locator("#detail-title")).toHaveText(name);
      const onList = () => expect(page).toHaveURL(base);
      await expectCarried(page, () => titleLink(page, 1).click(), onDetail);
      await expectCarried(page, () => page.goBack(), onList);
      await expectCarried(page, () => page.goForward(), onDetail);
      // 遷移の宣言が CSS の読み込みより遅れると、この向きの移動だけがときどき省かれる
      for (let i = 0; i < 5; i++) {
        await expectCarried(page, () => page.locator("[data-back]").click(), onList);
        await expectCarried(page, () => titleLink(page, 1).click(), onDetail);
      }
      expect(errors).toEqual([]);
    });
  }

  test("似ているガイドへの移動は選んだ機種名を、言語の切り替えは同じ見出しをつなぐ", async ({ page }) => {
    const errors = await recordReveals(page);
    await page.goto("/guides/corne-classic/");
    const name = await titleLink(page, 0).innerText();
    const onDetail = () => expect(page.locator("#detail-title")).toHaveText(name);
    await expectCarried(page, () => titleLink(page, 0).click(), onDetail);
    await expectCarried(page, () => page.locator("[data-lang-toggle]").click(), () => expect(page).toHaveURL(/\/en\/guides\//));
    expect(errors).toEqual([]);
  });

  test("機種名が画面の外にあるカードや、一覧にカードがない機種は、つながずに移動する", async ({ page }) => {
    const errors = await recordReveals(page);
    await page.goto("/");
    const card = page.locator(".guide-card").nth(5);
    await card.evaluate((el) => {
      const title = el.querySelector(".guide-card__title")!;
      window.scrollTo(0, title.getBoundingClientRect().bottom + window.scrollY + 1);
    });
    const { x, y, height } = (await card.boundingBox())!;
    await page.mouse.click(x + 40, y + height - 8);
    await expect(page.locator("#detail-title")).toBeVisible();
    expect((await revealed(page)).pseudos).not.toContain(OLD);

    // 2 ページ目以降の機種は、条件なしの一覧に戻ってもカードがない
    await page.goto("/guides/corne-classic/");
    await page.locator("[data-back]").click();
    await expect(page).toHaveURL("/");
    await expect(page.locator('[data-guide-id="corne-classic"]')).toHaveCount(0);
    expect((await revealed(page)).pseudos).not.toContain(NEW);
    expect(errors).toEqual([]);
  });

  test("前の遷移の終了が後から届いても、付け直した機種名を消さない", async ({ page }) => {
    await page.goto("/");
    const names = await page.evaluate(async () => {
      const title = document.querySelector<HTMLElement>(".guide-card__title")!;
      const url = title.querySelector("a")!.href;
      const start = () => {
        const finished = Promise.withResolvers<void>();
        const event = Object.assign(new Event("pageswap"), { viewTransition: { finished: finished.promise }, activation: { entry: { url } } });
        dispatchEvent(event);
        return finished;
      };
      const settled = () => new Promise((done) => setTimeout(done));
      const [opened, returned] = [start(), start()]; // 詳細を開き、終わる前に戻る
      const seen = [title.style.viewTransitionName];
      opened.reject(new DOMException("skipped", "AbortError"));
      await settled();
      seen.push(title.style.viewTransitionName);
      returned.resolve();
      await settled();
      return [...seen, title.style.viewTransitionName];
    });
    expect(names).toEqual([NAME, NAME, ""]);
  });

  test("詳細を開いてすぐ戻っても、機種名をつないだまま一覧に戻る", async ({ page }) => {
    const errors = await recordReveals(page);
    await page.goto("/");
    const name = await titleLink(page, 1).innerText();
    for (let i = 0; i < 4; i++) {
      await titleLink(page, 1).click({ noWaitAfter: true });
      await expect(page.locator("#detail-title")).toHaveText(name);
      await expectCarried(page, () => page.goBack(), () => expect(page).toHaveURL("/"));
    }
    expect(errors).toEqual([]);
  });

  test("動きを減らす設定では、演出なしで移動する", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors = await recordReveals(page);
    await page.goto("/");
    await titleLink(page, 1).click();
    await expect(page.locator("#detail-title")).toBeVisible();
    expect(await revealed(page)).toEqual({ transition: false, pseudos: [], done: true });
    await page.goBack();
    await expect(page).toHaveURL("/");
    expect(await revealed(page)).toEqual({ transition: false, pseudos: [], done: true });
    expect(errors).toEqual([]);
  });
});

test.describe("詳細ページの先読み", () => {
  /** ブラウザが先読みの候補にした URL（ポインタを重ねる前の時点）と、実際に始めた先読み */
  async function watchPreloads(page: Page, baseURL: string) {
    const cdp = await page.context().newCDPSession(page);
    const watched = { candidates: [] as string[], started: new Set<string>(), errors: [] as string[] };
    const path = (url: string) => url.replace(baseURL, "");
    cdp.on("Preload.preloadingAttemptSourcesUpdated", ({ preloadingAttemptSources }) => {
      expect(preloadingAttemptSources.filter(({ key }) => key.action !== "Prefetch")).toEqual([]);
      watched.candidates = [...new Set(preloadingAttemptSources.map(({ key }) => path(key.url)))].sort();
    });
    cdp.on("Preload.prefetchStatusUpdated", ({ key }) => watched.started.add(path(key.url)));
    cdp.on("Preload.ruleSetUpdated", ({ ruleSet }) => ruleSet.errorMessage && watched.errors.push(ruleSet.errorMessage));
    await cdp.send("Preload.enable");
    return watched;
  }

  for (const path of ["/", "/en/", "/guides/", "/guides/corne-classic/", "/guides/omnis/", "/en/guides/omnis/"]) {
    test(`${path}: 詳細ページへのリンクだけを候補にする`, async ({ page, baseURL }) => {
      const watched = await watchPreloads(page, baseURL!);
      await page.goto(path);
      // 対象外にすべきリンクを足しても、候補は増えない
      const expected = await page.evaluate(() => {
        const own = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]
          .filter((a) => a.origin === location.origin && /^(\/en)?\/guides\/[^/]+\/$/.test(a.pathname) && a.pathname !== location.pathname)
          .map((a) => a.pathname + a.hash);
        for (const href of [
          "/share/omnis/", "/en/share/omnis/", "/feed.xml", "/en/feed.xml", "/data/guides-ja.json", "/og/omnis.png",
          "/guides/omnis.json", "/guides/x/figure.webp", "/guides/", "/en/guides/", "/", "#guide",
          "https://example.com/guides/omnis/",
        ]) document.body.insertAdjacentHTML("beforeend", `<a href="${href}">x</a>`);
        document.body.insertAdjacentHTML("beforeend", '<a href="/guides/new-tab/" target="_blank">x</a><a href="/guides/save/" download>x</a>');
        document.body.insertAdjacentHTML("beforeend", '<a href="/guides/added-later/">x</a>');
        return [...new Set([...own, "/guides/added-later/"])].sort();
      });
      expect(expected.length).toBeGreaterThan(4);
      await expect.poll(() => watched.candidates).toEqual(expected);
      expect(watched.errors).toEqual([]);
      expect([...watched.started]).toEqual([]);
    });
  }

  test("リンクにポインタを重ねるまで読まず、重ねた機種だけを読んで移動に使う", async ({ page, baseURL }) => {
    const watched = await watchPreloads(page, baseURL!);
    await page.goto("/");
    const href = (await titleLink(page, 2).getAttribute("href"))!;
    await page.locator(".site-header .logo").hover();
    await page.waitForTimeout(600);
    expect([...watched.started]).toEqual([]);
    await titleLink(page, 2).hover();
    await expect.poll(() => [...watched.started]).toEqual([href]);
    await titleLink(page, 2).click();
    await expect(page).toHaveURL(href);
    const delivery = await page.evaluate(() => {
      const [entry] = performance.getEntriesByType("navigation");
      return (entry as PerformanceNavigationTiming & { deliveryType: string }).deliveryType;
    });
    expect(delivery).toBe("navigational-prefetch");
    expect([...watched.started]).toEqual([href]);
  });
});
