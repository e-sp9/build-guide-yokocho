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
    await expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
    const card = page.locator(".guide-card").nth(5);
    const present = await page.locator(".guide-card").evaluateAll((els) => els.map((el) => el.dataset.guideId));
    const payload = await (await page.request.get("/data/guides-ja.json")).json();
    const absent = payload.guides.find((guide: { id: string }) => !present.includes(guide.id)).id;
    await card.evaluate((el) => {
      const title = el.querySelector(".guide-card__title")!;
      window.scrollTo(0, title.getBoundingClientRect().bottom + window.scrollY + 1);
    });
    const { x, y, height } = (await card.boundingBox())!;
    await page.mouse.click(x + 40, y + height - 8);
    await expect(page.locator("#detail-title")).toBeVisible();
    expect((await revealed(page)).pseudos).not.toContain(OLD);

    // 同じ一覧から来た場合を再現する。新規訪問では並びが変わり、機種が先頭ページに入ることがある。
    await page.goto(`/guides/${absent}/`, { referer: new URL("/", page.url()).href });
    await page.locator("[data-back]").click();
    await expect(page).toHaveURL("/");
    await expect(page.locator('.browser-ready [data-grid][aria-busy="false"]')).toBeVisible();
    expect(await page.locator(".guide-card").evaluateAll((els) => els.map((el) => el.dataset.guideId))).toEqual(present);
    await expect(page.locator(`[data-guide-id="${absent}"]`)).toHaveCount(0);
    expect((await revealed(page)).pseudos).not.toContain(NEW);
    expect(errors).toEqual([]);
  });

  test("前の遷移の終了が後から届いても、付け直した機種名を消さない", async ({ page }) => {
    await page.goto("/");
    await expect(titleLink(page, 0)).toBeVisible();
    const names = await page.evaluate(async () => {
      const title = document.querySelector<HTMLElement>(".guide-card__title span")!;
      const url = title.closest("a")!.href;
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

  test.describe("遷移の途中", () => {
    /** 遅い環境でも遷移中に操作できるように、ページが切り替わった時点で演出を止める */
    const hold = (page: Page) => page.addInitScript(() => {
      addEventListener("pagereveal", (event) => {
        void (event as RevealEvent).viewTransition?.ready.then(() => document.getAnimations().forEach((a) => a.pause()));
      });
      addEventListener("pointerdown", () => {
        sessionStorage.setItem("during", String(document.documentElement.matches(":active-view-transition")));
      }, true);
    });
    /** 要素が押せるようになるのを待たず、いま見えている場所をそのまま押す */
    const press = async (page: Page, selector: string) => {
      const { x, y } = await page.evaluate((selector) => {
        const box = document.querySelector(selector)!.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }, selector);
      await page.mouse.click(x, y);
    };
    const [JA, EN] = ["/guides/omnis/#phase-1-2", "/en/guides/omnis/#phase-1-2"];
    const toggle = ".reader-bar .manual-lang";

    for (const held of [true, false]) {
      test(`${held ? "終わらないうちに" : "着いてすぐ"}、待たずに座標を押しても、言語を切り替えられる`, async ({ page }) => {
        if (held) await hold(page);
        await page.goto(JA);
        await page.locator(toggle).click();
        for (const [here, there] of [[EN, JA], [JA, EN], [EN, JA]]) {
          await page.waitForURL(here, { waitUntil: "domcontentloaded" });
          await page.keyboard.press("j");
          await page.keyboard.press("k");
          await press(page, toggle);
          await page.waitForURL(there, { waitUntil: "commit" });
          if (held) expect(await page.evaluate(() => sessionStorage.getItem("during"))).toBe("true");
        }
      });
    }

    test("一覧のカードも、詳細の戻るリンクも、すぐ押せる", async ({ page }) => {
      await hold(page);
      await page.goto("/");
      const card = ".guide-card:nth-of-type(2) .guide-card__title a";
      await expect(page.locator(card)).toBeVisible();
      const detail = (await page.locator(card).getAttribute("href"))!;
      await page.locator(card).click();
      for (let i = 0; i < 2; i++) {
        await page.waitForURL(detail, { waitUntil: "domcontentloaded" });
        await press(page, "[data-back]");
        await page.waitForURL("/", { waitUntil: "domcontentloaded" });
        await press(page, card);
      }
      await page.waitForURL(detail);
    });

    test("前のページの画像は、下へスクロールした位置に着いても、新しいページに重なって消えていく", async ({ page }) => {
      await hold(page);
      // 既定のキットでは前工程が省かれるので、はんだ付けの節で長いスクロールを再現する。
      await page.goto("/guides/omnis/#phase-2-3");
      await page.evaluate(() => document.body.insertAdjacentHTML("beforeend",
        '<div style="position:fixed;inset:auto 0 0;height:100px;background:rgb(255 0 0);pointer-events:none"></div>'));
      await page.locator(toggle).click();
      await page.waitForURL("/en/guides/omnis/#phase-2-3");
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(10_000);
      /** 前のページにだけある赤い帯の色が、どれだけ残っているか。一部だけを撮ると、画面に出ない部分まで描かれてしまう */
      const redness = async () => {
        const image = (await page.screenshot({ animations: "allow" })).toString("base64");
        return page.evaluate(async (image) => {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
          const context = new OffscreenCanvas(1, 1).getContext("2d")!;
          context.drawImage(bitmap, -1400, -850);
          const [red, green] = context.getImageData(0, 0, 1, 1).data;
          return red - green;
        }, image);
      };
      const at = (time: number) => page.evaluate((time) => document.getAnimations().forEach((a) => { a.currentTime = time; }), time);
      await at(0);
      expect(await redness()).toBeGreaterThan(200);
      await at(75);
      expect(await redness()).toBeLessThan(150);
      await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
      await expect.poll(redness).toBeLessThan(10);
    });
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
      if (path === "/" || path === "/en/") await expect(titleLink(page, 0)).toBeVisible();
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
    await expect(titleLink(page, 2)).toBeVisible();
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
