/** 横断検索（⌘K / Ctrl+K）。 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const dialog = (page: Page) => page.locator("dialog.palette");
const input = (page: Page) => dialog(page).getByRole("combobox");
const options = (page: Page) => dialog(page).getByRole("option");
const status = (page: Page) => dialog(page).getByRole("status");

/** 検索のためだけに使うファイルの取得を数える */
function searchRequests(page: Page) {
  const seen: string[] = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (/^\/data\/search-|\/palette\./.test(pathname)) seen.push(pathname.replace(/\.[\w-]{8}\.js$/, ".js"));
  });
  return seen;
}

async function open(page: Page, query?: string) {
  await page.keyboard.press("Control+k");
  await expect(input(page)).toBeFocused();
  if (query !== undefined) {
    await input(page).fill(query);
    await expect(status(page)).toHaveText(/\d+\+? (?:件|results?)|\d+ 件以上/);
  }
}

for (const path of ["/", "/en/", "/guides/corne-classic/", "/guides/omnis/"]) {
  test(`${path}: 開くまで検索用のファイルを読まず、開いたら 1 回だけ読む`, async ({ page }) => {
    const seen = searchRequests(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(seen).toEqual([]);
    await open(page, "M2x5");
    const files = ["/_astro/palette.js", `/data/search-${path.startsWith("/en/") ? "en" : "ja"}.json`];
    expect(seen).toEqual(files);
    await page.keyboard.press("Escape");
    await open(page, "corne");
    expect(seen).toEqual(files);
  });
}

test("ヘッダーのボタンでも開き、Esc・×・背景・もう一度の ⌘K で閉じて元の場所へ戻る", async ({ page }) => {
  await page.goto("/guides/corne-classic/");
  const button = page.getByRole("button", { name: "検索" });
  const closing: (() => Promise<unknown>)[] = [
    () => page.keyboard.press("Escape"),
    () => dialog(page).getByRole("button", { name: "閉じる" }).click(),
    () => page.mouse.click(4, 4),
    () => page.keyboard.press("ControlOrMeta+k"), // Mac の入力欄では、Ctrl+K を行末までの削除に残している
  ];
  for (const close of closing) {
    await button.focus();
    await button.press("Enter");
    await expect(input(page)).toBeFocused();
    await close();
    await expect(dialog(page)).not.toBeVisible();
    await expect(button).toBeFocused();
  }
});

test("上下キーと Enter で、表示中の言語の節へ直接移る", async ({ page }) => {
  for (const [home, title] of [["/", "ネジとインサート"], ["/en/", "Screws and inserts"]] as const) {
    await page.goto(home);
    await open(page, `UC-0206 ${title}`);
    const first = options(page).first();
    await expect(first).toContainText(title);
    await expect(first).toHaveAttribute("aria-selected", "true");
    await expect(input(page)).toHaveAttribute("aria-activedescendant", "palette-0");
    await page.keyboard.press("ArrowUp");
    await expect(options(page).last()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${home}guides/omnis/#chapter-3-4`);
    await expect(page.locator("#chapter-3-4")).toBeInViewport();
  }
});

test("同じページの節を選ぶと、開いている画面をすべて閉じてその節へ移る", async ({ page }) => {
  await page.goto("/guides/omnis/#phase-1-2");
  await page.locator(".rail [data-index]").click();
  await open(page, "電池の入れ方");
  await options(page).filter({ hasText: "単3電池の装填" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL("/guides/omnis/#phase-5-4");
  await expect(page.locator(".location")).toHaveAttribute("href", "#phase-5-4");
});

test("設計者と別の言語の語からも、外部ガイドの詳細へ移れる", async ({ page }) => {
  await page.goto("/");
  await open(page, "Yowkees trackball 44");
  await expect(options(page).first()).toContainText("Keyball44");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/guides/keyball44/");
});

test("索引を読めないときは理由を伝え、Enter で一覧の検索へ送る", async ({ page }) => {
  await page.route("**/data/search-*.json", (route) => route.abort());
  await page.goto("/en/guides/omnis/");
  await page.keyboard.press("Control+k");
  await expect(status(page)).toHaveText(/could not be loaded/);
  await input(page).fill("keyball");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/en/?q=keyball");
  await expect(page.getByRole("searchbox")).toHaveValue("keyball");
});

test("索引を読めなくても、開き直せばもう一度読む", async ({ page }) => {
  await page.route("**/data/search-*.json", (route) => route.abort(), { times: 1 });
  await page.goto("/");
  await page.keyboard.press("Control+k");
  await expect(status(page)).toHaveText(/読み込めませんでした/);
  await page.keyboard.press("Escape");
  await open(page, "omnis");
  await expect(options(page).first()).toContainText("Omnis");
});

test("検索のスクリプトを読めないときは、一覧へ送る", async ({ page }) => {
  await page.route("**/_astro/palette.*.js", (route) => route.abort());
  await page.goto("/guides/omnis/");
  await page.keyboard.press("Control+k");
  await expect(page).toHaveURL("/");
});

test("見つからないときは、その語のまま一覧の検索へ送れる", async ({ page }) => {
  await page.goto("/guides/omnis/");
  await page.keyboard.press("Control+k");
  await input(page).fill("zzzz");
  await expect(status(page)).toHaveText(/見つかりませんでした/);
  await expect(options(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/?q=zzzz");
});

test("変換中の文字では検索せず、確定の Enter で移動しない", async ({ page }) => {
  await page.goto("/");
  await open(page, "omnis");
  const cdp = await page.context().newCDPSession(page);
  await input(page).fill("");
  await cdp.send("Input.imeSetComposition", { text: "でんち", selectionStart: 3, selectionEnd: 3 });
  await expect(options(page)).toHaveCount(0);
  await input(page).dispatchEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true });
  await expect(page).toHaveURL("/");
  await cdp.send("Input.insertText", { text: "電池" });
  await expect(options(page).first()).toBeVisible();
});

for (const scheme of ["light", "dark"] as const) {
  test(`${scheme}: 狭い画面でもはみ出さず、候補を押せて、WCAG AA に準拠する`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await open(page, "M2x5");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const box = (await dialog(page).boundingBox())!;
    expect([box.x >= 0, box.x + box.width <= 320, box.y + box.height <= 640]).toEqual([true, true, true]);
    for (const option of await options(page).all()) expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const { violations } = await new AxeBuilder({ page }).include("dialog.palette").analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.failureSummary)])).toEqual([]);
  });
}

test("横丁で読める機種だけにラベルを付け、本文の節には繰り返さない", async ({ page }) => {
  for (const [base, label] of [["/", "横丁で読める"], ["/en/", "Read on Yokocho"]]) {
    await page.goto(base);
    await open(page, "Omnis");
    await expect(options(page).first().locator(".native-label")).toHaveText(label);
    await expect(options(page).locator(".native-label")).toHaveCount(1);
    await input(page).fill("Keyball44");
    await expect(options(page).first()).toContainText("Keyball44");
    await expect(options(page).first().locator(".native-label")).toHaveCount(0);
  }
});
