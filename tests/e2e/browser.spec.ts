import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";

const PAGE_SIZE = 24;
let payload: ClientPayload;

test.beforeAll(async ({ request }) => {
  payload = await (await request.get("/data/guides-ja.json")).json();
});

const cards = (page: Page) => page.locator("[data-grid] .guide-card");
const summary = (page: Page) => page.locator("[data-summary]");
const search = (page: Page) => page.getByRole("searchbox", { name: "ガイドを検索" });

async function ready(page: Page) {
  await expect(page.locator("html")).toHaveClass(/browser-ready/);
  await expect(page.locator("[data-grid]")).toHaveAttribute("aria-busy", "false");
}

test("初期表示: 新着順で 1 ページ目と件数・ページ送りを表示する", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const total = payload.guides.length;
  await expect(cards(page)).toHaveCount(Math.min(PAGE_SIZE, total));
  await expect(summary(page)).toHaveText(`全 ${total} 件中 1–${Math.min(PAGE_SIZE, total)} 件を表示`);
  await expect(cards(page).first().locator(".guide-card__title")).toHaveText(payload.guides[0].name);
  const pages = Math.ceil(total / PAGE_SIZE);
  await expect(page.getByRole("navigation", { name: "ページ送り" })).toContainText(`1 / ${pages} ページ`);
});

test("検索: 入力に合わせて絞り込み、URL に反映し、クリアで戻る", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await search(page).fill("keyball");
  await expect(page).toHaveURL(/\?q=keyball$/);
  const expected = payload.guides.filter((g) => /keyball/i.test(`${g.name} ${g.description} ${g.designer}`)).length;
  await expect(cards(page)).toHaveCount(expected);
  await expect(summary(page)).toContainText(`${expected} 件が見つかりました`);
  // 関連度順: 名前に一致するものが先頭に来る
  const titles = await cards(page).locator(".guide-card__title").allTextContents();
  const nameHits = titles.filter((t) => /keyball/i.test(t)).length;
  expect(nameHits).toBeGreaterThan(0);
  expect(titles.slice(0, nameHits).every((t) => /keyball/i.test(t))).toBe(true);
  await page.getByRole("button", { name: "検索語を消す" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(cards(page)).toHaveCount(PAGE_SIZE);
});

test("検索: 全角・大文字でも同じ結果になる", async ({ page }) => {
  await page.goto("/?q=keyball");
  await ready(page);
  const n = await cards(page).count();
  await search(page).fill("ＫＥＹＢＡＬＬ");
  await expect(cards(page)).toHaveCount(n);
});

test("0 件: 丁寧なメッセージとリセット導線を出す", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await search(page).fill("zzzz-not-a-keyboard");
  await expect(page.getByText("条件に合うガイドが見つかりませんでした")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await expect(page.locator("[data-pager]")).toBeHidden();
  await page.getByRole("button", { name: "条件をリセットする" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(cards(page)).toHaveCount(PAGE_SIZE);
});

test("絞り込み: チップで絞り込み、件数・URL・選択中の条件を更新する", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const splitCount = payload.guides.filter((g) => g.facets.form.includes("split")).length;
  const chip = page.locator('[data-facet="form"][data-value="split"]');
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\?form=split$/);
  await expect(summary(page)).toContainText(`${splitCount} 件が見つかりました`);
  await expect(page.locator("[data-active-filters]")).toBeVisible();

  const wireless = payload.tags.find((t) => t.ja === "無線")!;
  await page.locator(`[data-tag="${wireless.key}"]`).click();
  await expect(page).toHaveURL(new RegExp(`form=split&tag=${wireless.key}`));
  const both = payload.guides.filter((g) => g.facets.form.includes("split") && g.tags.includes(wireless.key)).length;
  await expect(summary(page)).toContainText(`${both} 件が見つかりました`);

  await page.getByRole("button", { name: `条件を外す: 分割` }).click();
  await expect(page).toHaveURL(new RegExp(`\\?tag=${wireless.key}$`));
});

test("ページ送り: 2 ページ目へ移動し、戻る/進むで状態が戻る", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const nav = page.getByRole("navigation", { name: "ページ送り" });
  await nav.getByRole("link", { name: "次へ" }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(cards(page).first().locator(".guide-card__num")).toHaveText("N°025");
  await expect(cards(page).first().locator(".guide-card__title")).toHaveText(payload.guides[PAGE_SIZE].name);
  await expect(summary(page)).toContainText(`25–${Math.min(48, payload.guides.length)} 件`);
  // 一覧の先頭へスクロールし、件数表示にフォーカスを移している
  await expect
    .poll(async () => summary(page).evaluate((el) => Math.round(el.getBoundingClientRect().top)), { timeout: 5000 })
    .toBeGreaterThanOrEqual(0);
  await expect.poll(async () => summary(page).evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(300);
  await expect(summary(page)).toBeFocused();

  await nav.getByRole("link", { name: "3 ページ目" }).click();
  await expect(page).toHaveURL(/\?page=3$/);
  await page.goBack();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(cards(page).first().locator(".guide-card__num")).toHaveText("N°025");
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(cards(page).first().locator(".guide-card__num")).toHaveText("N°001");
  await page.goForward();
  await expect(page).toHaveURL(/\?page=2$/);
});

test("条件を変えると 1 ページ目に戻る", async ({ page }) => {
  await page.goto("/?page=3");
  await ready(page);
  await expect(cards(page).first().locator(".guide-card__num")).toHaveText("N°049");
  await page.locator("[data-sort]").selectOption("name");
  await expect(page).toHaveURL(/\?sort=name$/);
  await expect(cards(page).first().locator(".guide-card__num")).toHaveText("N°001");
});

test("URL を直接開くと状態を復元し、リロードしても保たれる", async ({ page }) => {
  await page.goto("/?q=corne&size=40&sort=name&page=1");
  await ready(page);
  await expect(search(page)).toHaveValue("corne");
  await expect(page.locator("[data-sort]")).toHaveValue("name");
  await expect(page.locator('[data-facet="size"][data-value="40"]')).toHaveAttribute("aria-pressed", "true");
  const titles = await cards(page).locator(".guide-card__title").allTextContents();
  expect(titles.length).toBeGreaterThan(0);
  expect([...titles].sort((a, b) => a.localeCompare(b, "ja", { numeric: true, sensitivity: "base" }))).toEqual(titles);
  await page.reload();
  await ready(page);
  await expect(search(page)).toHaveValue("corne");
  await expect(cards(page).locator(".guide-card__title")).toHaveText(titles);
});

test("範囲外のページ番号は最後のページに丸める", async ({ page }) => {
  await page.goto("/?page=999");
  await ready(page);
  const pages = Math.ceil(payload.guides.length / PAGE_SIZE);
  await expect(page).toHaveURL(new RegExp(`page=${pages}$`));
});

test("言語切り替えで検索条件を引き継ぐ", async ({ page }) => {
  await page.goto("/?form=split");
  await ready(page);
  await expect(page.locator("[data-lang-toggle]")).toHaveAttribute("href", "/en/?form=split");
});
