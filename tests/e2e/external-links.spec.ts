import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";

const SITES = [
  { base: "", newTab: "（新しいタブで開きます）", index: "すべての節" },
  { base: "/en", newTab: "(opens in a new tab)", index: "All sections" },
];
/** 確認用のサーバーは http なので、https のリンクは外部だけになる。 */
const external = 'a[href^="https:"]';

/** 外部のサイトには接続せず、開いたことだけを確かめる。 */
test.beforeEach(({ context, baseURL }) =>
  context.route((url) => url.origin !== baseURL, (route) => route.fulfill({ contentType: "text/html", body: "<title>外部のページ</title>" })));

async function expectNewTab(links: Locator) {
  await expect(links).not.toHaveCount(0);
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
}

/** 複数の販売元があるカードはサイト内の #shops に移る。 */
async function expectCardLinks(page: Page) {
  const grid = page.locator('.browser-ready [data-grid][aria-busy="false"]');
  await expect(grid.locator(".guide-card__title a").first()).toBeVisible();
  const invalid = await grid.locator("a[href]").evaluateAll((links) =>
    (links as HTMLAnchorElement[]).filter((a) => a.origin === location.origin
      ? a.hasAttribute("target") || a.hasAttribute("rel")
      : a.target !== "_blank" || a.rel !== "noopener noreferrer"
    ).map((a) => a.outerHTML));
  expect(invalid).toEqual([]);
}

/** 押すと新しいタブが開き、元のページはそのまま残る。 */
async function opensNewTab(page: Page, context: BrowserContext, link: Locator) {
  const { pathname } = new URL(page.url());
  const href = (await link.getAttribute("href"))!;
  const [tab] = await Promise.all([context.waitForEvent("page"), link.click()]);
  await expect(tab).toHaveURL(href);
  expect(await tab.evaluate(() => [window.opener, document.referrer])).toEqual([null, ""]);
  await tab.close();
  expect(new URL(page.url()).pathname).toBe(pathname);
}

/** 押すと同じタブで移り、新しいタブは開かない。 */
async function staysInTab(page: Page, context: BrowserContext, link: Locator, url: string | RegExp) {
  await expect(link).not.toHaveAttribute("target");
  await link.click();
  await expect(page).toHaveURL(url);
  expect(context.pages()).toEqual([page]);
}

for (const { base, newTab, index } of SITES) {
  const omnis = `${base}/guides/omnis/`;

  test(`${omnis}: 本文とフッターの外部リンクは新しいタブで開く`, async ({ page, context }) => {
    await page.goto(omnis);
    const body = page.locator(".manual-body");
    await expectNewTab(body.locator(external));
    await expectNewTab(page.locator("footer").locator(external));
    for (const host of ["https://github.com/e-sp9/omnis-keyboard", "https://omnis-studio.e-sp9.dev/", "https://e-sp9.dev/omnis"]) {
      const link = body.locator(`a[href="${host}"]:visible`).first();
      // 本文に見える文字は変えず、読み上げる名前で知らせる。
      await expect(link).toHaveAccessibleName(`${await link.textContent()}${base ? " " : ""}${newTab}`);
      await opensNewTab(page, context, link);
    }
  });

  test(`${omnis}: 節・言語の切り替え・似ているガイド・一覧へは同じタブで移る`, async ({ page, context }) => {
    await page.goto(omnis);
    expect(await page.locator("a[target]").evaluateAll((links) =>
      (links as HTMLAnchorElement[]).filter((a) => a.origin === location.origin).map((a) => a.outerHTML))).toEqual([]);
    await page.getByRole("button", { name: index }).click();
    await staysInTab(page, context, page.locator('.outline nav a[href="#phase-4-1"]'), /\/guides\/omnis\/#phase-4-1$/);

    await page.goto(omnis);
    await staysInTab(page, context, page.locator("[data-lang-toggle]"), base ? "/guides/omnis/" : "/en/guides/omnis/");
    await page.goto(omnis);
    const related = page.locator('[aria-labelledby="related-title"] .guide-card__title a').first();
    await staysInTab(page, context, related, (await related.getAttribute("href"))!);
    await page.goto(omnis);
    await staysInTab(page, context, page.locator("[data-back]"), `${base}/`);
  });

  test(`${base}/guides/keyball39/: ガイド本体とショップは新しいタブ、一覧と言語の切り替えは同じタブで開く`, async ({ page, context }) => {
    const path = `${base}/guides/keyball39/`;
    await page.goto(path);
    const open = page.locator(".detail-guide-link");
    const shops = page.locator("#shops a");
    for (const links of [open, shops, page.locator(".detail-info a")]) await expectNewTab(links);
    await opensNewTab(page, context, open);
    await opensNewTab(page, context, shops.first());
    await staysInTab(page, context, page.locator("[data-lang-toggle]"), base ? "/guides/keyball39/" : "/en/guides/keyball39/");
    await page.goto(path);
    await staysInTab(page, context, page.locator("[data-back]"), `${base}/`);
  });

  test(`${base}/: 入れ替え・絞り込み・ページ送りの後も外部のショップだけを新しいタブで開く`, async ({ page, context }) => {
    await page.goto(`${base}/`);
    await expectCardLinks(page);
    await page.locator("[data-shuffle]").click();
    await expectCardLinks(page);
    await page.locator("[data-shop]").click();
    await expectCardLinks(page);
    await page.locator('a[rel="next"]').click();
    await expectCardLinks(page);
    const shops = page.locator(".guide-card__shop").and(page.locator(external));
    await expectNewTab(shops);
    await opensNewTab(page, context, shops.first());
    const title = page.locator(".guide-card__title a").first();
    await staysInTab(page, context, title, (await title.getAttribute("href"))!);
  });
}
