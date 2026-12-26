import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { ClientPayload } from "../../src/lib/guides";
import { buildIndex, emptyState, filterGuides, sortGuides } from "../../src/lib/search";
import type { BrowserState, IndexedGuide } from "../../src/lib/search";

const PAGE_SIZE = 24;
let payload: ClientPayload;
let index: IndexedGuide[];

test.beforeAll(async ({ request }) => {
  payload = await (await request.get("/data/guides-ja.json")).json();
  index = buildIndex(payload.guides, payload.tags);
});

/** サイトと同じロジックで期待値を求める（ガイドが何件に増えても成り立つように） */
const expected = (patch: Partial<BrowserState>) => {
  const s = { ...emptyState(), ...patch };
  return sortGuides(filterGuides(index, s), s);
};
const shown = (total: number) => Math.min(total, PAGE_SIZE);

const cards = (page: Page) => page.locator("[data-grid] .guide-card");
const summary = (page: Page) => page.locator("[data-summary]");
const search = (page: Page) => page.getByRole("searchbox", { name: "ガイドを検索" });

async function ready(page: Page) {
  await expect(page.locator("html")).toHaveClass(/browser-ready/);
  await expect(page.locator("[data-grid]")).toHaveAttribute("aria-busy", "false");
}

test("初期表示: 訪問ごとの並びで 1 ページ目と件数・ページ送りを表示する", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const total = payload.guides.length;
  await expect(cards(page)).toHaveCount(Math.min(PAGE_SIZE, total));
  await expect(summary(page)).toHaveText(`${total} 件`);
  await expect(page.locator("[data-sort]")).toHaveValue("random");
  const seed = await page.evaluate(() => history.state.seed);
  expect(await cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-guide-id"))))
    .toEqual(expected({ seed }).slice(0, PAGE_SIZE).map((x) => x.guide.id));
  const pages = Math.ceil(total / PAGE_SIZE);
  await expect(page.getByRole("navigation", { name: "ページ送り" })).toContainText(`1 / ${pages} ページ`);
});

test("検索: 入力に合わせて絞り込み、URL に反映し、クリアで戻る", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await search(page).fill("keyball");
  await expect(page).toHaveURL(/\?q=keyball$/);
  const total = expected({ q: "keyball" }).length;
  await expect(summary(page)).toContainText(`${total} 件`);
  // 1 ページ 24 件まで。Stage 2 で一致件数が 25 件以上になっても成り立つ
  await expect(cards(page)).toHaveCount(shown(total));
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
  const total = expected({ q: "keyball" }).length;
  await expect(summary(page)).toContainText(`${total} 件`);
  await search(page).fill("ＫＥＹＢＡＬＬ");
  // デバウンス後に URL が全角の検索語へ更新されるのを待ってから比べる
  await expect(page).toHaveURL(/\?q=%EF%BC%AB%EF%BC%A5%EF%BC%B9/);
  await expect(summary(page)).toContainText(`${total} 件`);
  await expect(cards(page)).toHaveCount(shown(total));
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

test("絞り込み: 項目を開いて絞り込み、件数・URL・選択中の条件を更新する", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const splitCount = expected({ form: ["split"] }).length;
  const chip = page.locator('[data-facet="form"][data-value="split"]');
  await page.locator('[data-group="form"]').click();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\?form=split$/);
  await expect(summary(page)).toContainText(`${splitCount} 件`);
  await expect(page.locator("[data-active-filters]")).toBeVisible();

  const wireless = payload.tags.find((t) => t.ja === "無線")!;
  await page.locator('[data-group="tags"]').click();
  await expect(chip).toBeHidden();
  await page.locator(`[data-tag="${wireless.key}"]`).click();
  await expect(page).toHaveURL(new RegExp(`form=split&tag=${wireless.key}`));
  const both = expected({ form: ["split"], tags: [wireless.key] }).length;
  await expect(summary(page)).toContainText(`${both} 件`);

  await page.getByRole("button", { name: `条件を外す: 分割` }).click();
  await expect(page).toHaveURL(new RegExp(`\\?tag=${wireless.key}$`));
});

test("ページ送り: 2 ページ目へ移動し、戻る/進むで状態が戻る", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const seed = await page.evaluate(() => history.state.seed);
  const nav = page.getByRole("navigation", { name: "ページ送り" });
  await nav.getByRole("link", { name: "次へ" }).click();
  await expect(page).toHaveURL(/\?page=2$/);
  await expect(cards(page).first()).toHaveAttribute("data-guide-id", expected({ seed })[PAGE_SIZE].guide.id);
  await expect(cards(page).first().locator(".guide-card__title")).toHaveText(expected({ seed })[PAGE_SIZE].guide.name);
  await expect(nav.locator('[aria-current="page"]')).toHaveText("2");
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
  await expect(cards(page).first()).toHaveAttribute("data-guide-id", expected({ seed })[PAGE_SIZE].guide.id);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('[data-pager] [aria-current="page"]')).toHaveText("1");
  await page.goForward();
  await expect(page).toHaveURL(/\?page=2$/);
});

test("条件を変えると 1 ページ目に戻る", async ({ page }) => {
  await page.goto("/?page=3");
  await ready(page);
  const seed = await page.evaluate(() => history.state.seed);
  await expect(cards(page).first()).toHaveAttribute("data-guide-id", expected({ seed })[PAGE_SIZE * 2].guide.id);
  await page.locator("[data-sort]").selectOption("name");
  await expect(page).toHaveURL(/\?sort=name$/);
  await expect(page.locator('[data-pager] [aria-current="page"]')).toHaveText("1");
});

test("URL を直接開くと状態を復元し、リロードしても保たれる", async ({ page }) => {
  await page.goto("/?q=corne&size=40&sort=name&page=1");
  await ready(page);
  await expect(search(page)).toHaveValue("corne");
  await expect(page.locator("[data-sort]")).toHaveValue("name");
  await expect(page.locator('[data-facet="size"][data-value="40"]')).toHaveAttribute("aria-pressed", "true");
  const titles = expected({ q: "corne", size: ["40"], sort: "name" })
    .slice(0, PAGE_SIZE)
    .map((ix) => ix.guide.name);
  expect(titles.length).toBeGreaterThan(0);
  await expect(cards(page).locator(".guide-card__title")).toHaveText(titles);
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

test("全種類の条件と並び順を組み合わせて日英を切り替えられる", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  for (const [group, value] of [["form", "split"], ["size", "40"], ["layout", "column"], ["switch", "mx"]]) {
    await page.locator(`[data-group="${group}"]`).click();
    await page.locator(`[data-facet="${group}"][data-value="${value}"]`).click();
  }
  await page.locator('[data-group="tags"]').click();
  await page.locator('[data-tag="trackball"]').click();
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-group="tags"]')).toHaveAttribute("aria-expanded", "false");
  await page.locator("[data-shop]").click();
  await page.locator("[data-sort]").selectOption("name");
  const query = "?form=split&size=40&layout=column&switch=mx&tag=trackball&shop=1&sort=name";
  const ids = () => cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-guide-id")));
  const selected = await ids();
  expect(selected).toContain("keyball44");
  await expect(page.locator("[data-lang-toggle]")).toHaveAttribute("href", "/en/" + query);
  await page.locator("[data-lang-toggle]").click();
  await expect(page).toHaveURL("/en/" + query);
  await ready(page);
  expect(await ids()).toEqual(selected);
  await expect(page.locator("[data-sort]")).toHaveValue("name");
  await expect(page.locator("[data-lang-toggle]")).toHaveAttribute("href", "/" + query);
});

// ---------------------------------------------------------------------------
// 回帰テスト: デバウンスの競合・IME・Enter と履歴・URL の正規化・読み込み失敗
// ---------------------------------------------------------------------------

/** 入力イベントを発生させてから、同じタスク内で（＝検索が反映される前に）別の操作をする */
async function typeThen(page: Page, value: string, then: string) {
  await page.evaluate(
    ([v, selector]) => {
      const input = document.querySelector<HTMLInputElement>("[data-search-input]")!;
      input.focus();
      input.value = v;
      input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: v }));
      if (selector === "submit") document.querySelector<HTMLFormElement>("[data-search-form]")!.requestSubmit();
      else if (selector) document.querySelector<HTMLElement>(selector)!.click();
    },
    [value, then] as const
  );
}

test.describe("回帰: 入力直後の操作", () => {
  test("入力直後に × でクリアしても、遅れて検索が復活しない", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await typeThen(page, "keyball", "[data-search-clear]");
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/$/);
    await expect(search(page)).toHaveValue("");
    await expect(cards(page)).toHaveCount(shown(payload.guides.length));
  });

  test("入力直後に『すべて解除』しても、検索が復活しない", async ({ page }) => {
    await page.goto("/?form=split");
    await ready(page);
    await typeThen(page, "keyball", "[data-active-filters] [data-clear-all]");
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/$/);
    await expect(search(page)).toHaveValue("");
    await expect(page.locator('[data-facet="form"][data-value="split"]')).toHaveAttribute("aria-pressed", "false");
  });

  test("入力直後に絞り込みを押すと、入力中の語も一緒に確定する（タイマーは残らない）", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await typeThen(page, "corne", '[data-facet="form"][data-value="split"]');
    await expect(page).toHaveURL(/\?q=corne&form=split$/);
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\?q=corne&form=split$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });

  test("入力直後に『戻る』を押しても、古い検索が実行されず『進む』の履歴が残る", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await page.locator('[data-group="form"]').click();
    await page.locator('[data-facet="form"][data-value="split"]').click();
    await expect(page).toHaveURL(/\?form=split$/);
    await typeThen(page, "corne", "");
    await page.goBack();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/$/);
    await expect(search(page)).toHaveValue("");
    await expect(cards(page)).toHaveCount(shown(payload.guides.length));
    await page.goForward();
    await expect(page).toHaveURL(/\?form=split$/);
    await expect(page.locator('[data-facet="form"][data-value="split"]')).toHaveAttribute("aria-pressed", "true");
  });

  test("入力直後にページ送りを押すと、検索語を確定して 1 ページ目から見せる", async ({ page }) => {
    await page.goto("/?form=split&page=2");
    await ready(page);
    await typeThen(page, "corne", '[data-pager] a[data-page="3"]');
    await expect(page).toHaveURL(/\?q=corne&form=split$/);
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\?q=corne&form=split$/);
    await expect(summary(page)).toContainText(`${expected({ q: "corne", form: ["split"] }).length} 件`);
    await page.goBack();
    await expect(page).toHaveURL(/\?form=split&page=2$/);
    await expect(search(page)).toHaveValue("");
  });
});

test.describe("入力の反映（最後の入力から 50 ミリ秒）", () => {
  const DELAY = 50;

  /** ページの時計を止め、以降は runFor で進めた分だけ時間がたつようにする */
  async function readyWithClock(page: Page, path = "/") {
    await page.clock.install();
    await page.goto(path);
    await ready(page);
    await page.clock.pauseAt(Date.now() + 60_000);
    await search(page).focus();
  }

  test("待っている間は何もせず、50 ミリ秒で件数・一覧・URL をまとめて更新する", async ({ page }) => {
    await readyWithClock(page);
    await page.keyboard.type("keyball");
    await page.clock.runFor(DELAY - 1);
    await expect(page).toHaveURL(/\/$/);
    await expect(summary(page)).toHaveText(`${payload.guides.length} 件`);
    await page.clock.runFor(1);
    await expect(page).toHaveURL(/\?q=keyball$/);
    const found = expected({ q: "keyball" });
    await expect(summary(page)).toContainText(`${found.length} 件`);
    await expect(cards(page).first()).toHaveAttribute("data-guide-id", found[0].guide.id);
  });

  test("1 文字ごとに反映される速さで打っても、履歴は 1 件だけ増え、戻ると入力前、進むと最後の語になる", async ({ page }) => {
    await readyWithClock(page, "/?form=split");
    const before = await page.evaluate(() => history.length);
    let typed = "";
    for (const key of "keyball") {
      await page.keyboard.press(key);
      await page.clock.runFor(DELAY + 10);
      typed += key;
      await expect(page).toHaveURL(new RegExp(`\\?q=${typed}&form=split$`));
    }
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Backspace");
      await page.clock.runFor(DELAY + 10);
    }
    await expect(page).toHaveURL(/\?q=key&form=split$/);
    expect(await page.evaluate(() => history.length)).toBe(before + 1);

    await page.goBack();
    await expect(page).toHaveURL(/\?form=split$/);
    await expect(search(page)).toHaveValue("");
    await expect(summary(page)).toContainText(`${expected({ form: ["split"] }).length} 件`);
    await page.goForward();
    await expect(page).toHaveURL(/\?q=key&form=split$/);
    await expect(search(page)).toHaveValue("key");
  });

  test("変換が長引いても、文節を続けて確定しても、変換中の文字では検索しない", async ({ page }) => {
    await readyWithClock(page);
    const before = await page.evaluate(() => history.length);
    const cdp = await page.context().newCDPSession(page);
    const compose = (text: string) =>
      cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    for (const text of ["m", "む", "むs", "むせ", "むせん", "無線"]) {
      await compose(text);
      await page.clock.runFor(DELAY * 4);
      await expect(page).toHaveURL(/\/$/);
      await expect(summary(page)).toHaveText(`${payload.guides.length} 件`);
    }
    // 確定してから待ち時間の内に次の変換を始めたら、確定した語だけでは検索しない
    await cdp.send("Input.insertText", { text: "無線" });
    await page.clock.runFor(DELAY - 1);
    await compose("ぶ");
    await page.clock.runFor(DELAY * 4);
    await expect(page).toHaveURL(/\/$/);

    await compose("");
    await cdp.send("Input.insertText", { text: " 分割" });
    await page.clock.runFor(DELAY);
    await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("無線 分割");
    await expect(summary(page)).toContainText(`${expected({ q: "無線 分割" }).length} 件`);
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
  });

  test("履歴の更新をブラウザに断られても、検索結果は表示する", async ({ page }) => {
    const errors: Error[] = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto("/");
    await ready(page);
    await page.evaluate(() => {
      history.pushState = history.replaceState = () => {
        throw new DOMException("too many calls", "SecurityError");
      };
    });
    await search(page).fill("keyball");
    await expect(summary(page)).toContainText(`${expected({ q: "keyball" }).length} 件`);
    expect(errors).toEqual([]);
  });

  test("最初の pushState だけ断られても、続きの入力で履歴に積み直し、戻ると入力前になる", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const before = await page.evaluate(() => {
      const push = history.pushState.bind(history);
      history.pushState = () => {
        history.pushState = push;
        throw new DOMException("too many calls", "SecurityError");
      };
      return history.length;
    });
    await search(page).fill("key");
    await expect(summary(page)).toContainText(`${expected({ q: "key" }).length} 件`);
    await expect(page).toHaveURL("/");
    await search(page).fill("keyball");
    await expect(page).toHaveURL("/?q=keyball");
    expect(await page.evaluate(() => history.length)).toBe(before + 1);
    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(search(page)).toHaveValue("");
  });

  test("/ で検索欄に移り、欄の中では文字として入力できる", async ({ page }) => {
    await page.goto("/?q=corne");
    await ready(page);
    await page.keyboard.press("/");
    await expect(search(page)).toBeFocused();
    await expect(search(page)).toHaveValue("corne");
    await page.keyboard.type("a/b"); // 選択済みの語を置き換える
    await expect(search(page)).toHaveValue("a/b");
    await expect(page).toHaveURL(/\?q=a%2Fb$/);
  });
});

test.describe("回帰: IME（日本語入力）", () => {
  test("変換中の文字列は検索・URL に反映せず、確定してから検索する", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await search(page).focus();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "むせ", selectionStart: 2, selectionEnd: 2 });
    await expect(search(page)).toHaveValue("むせ");
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/$/);
    await expect(summary(page)).toContainText(`${payload.guides.length} 件`);

    await cdp.send("Input.insertText", { text: "無線" });
    await expect(page).toHaveURL(/\?q=%E7%84%A1%E7%B7%9A$/);
    await expect(summary(page)).toContainText(`${expected({ q: "無線" }).length} 件`);
  });
});

test.describe("回帰: Enter キーと履歴", () => {
  test("検索が反映された後に Enter を押しても、一覧の先頭へ移動する", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await search(page).fill("keyball");
    await expect(page).toHaveURL(/\?q=keyball$/);
    await page.evaluate(() => window.scrollTo(0, 0));
    await search(page).press("Enter");
    await expect(summary(page)).toBeFocused();
    await expect.poll(() => summary(page).evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeGreaterThanOrEqual(0);
    await expect.poll(() => summary(page).evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(300);
  });

  test("入力直後の Enter でも直前の履歴を消さない（戻ると絞り込みだけの状態に戻る）", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await page.locator('[data-group="form"]').click();
    await page.locator('[data-facet="form"][data-value="split"]').click();
    await expect(page).toHaveURL(/\?form=split$/);
    await typeThen(page, "keyball", "submit");
    await expect(page).toHaveURL(/\?q=keyball&form=split$/);
    await page.goBack();
    await expect(page).toHaveURL(/\?form=split$/);
    await expect(search(page)).toHaveValue("");
  });

  test("一続きの入力は履歴 1 件にまとまる", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await search(page).fill("key");
    await expect(page).toHaveURL(/\?q=key$/);
    await search(page).fill("keyball");
    await expect(page).toHaveURL(/\?q=keyball$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(search(page)).toHaveValue("");
  });
});

test.describe("回帰: URL とヘッダーのリンク", () => {
  test("page=2junk のような不正な値は 1 ページ目として扱い、URL を正規化する", async ({ page }) => {
    await page.goto("/?page=2junk&form=split");
    await ready(page);
    await expect(page).toHaveURL(/\?form=split$/);
    await expect(page.locator('[data-pager] [aria-current="page"]')).toHaveText("1");
  });

  test("一覧の空白を押して詳細へ移動し、一覧に戻ると絞り込み条件が残る", async ({ page }) => {
    await page.goto("/?form=split&sort=name");
    await ready(page);
    const card = cards(page).first();
    const id = await card.getAttribute("data-guide-id");
    await card.click({ position: { x: 8, y: 10 } });
    await expect(page).toHaveURL(`/guides/${id}/`);
    await page.locator("[data-back]").click();
    await expect(page).toHaveURL(/\?form=split&sort=name$/);
    await expect(page.locator('[data-facet="form"][data-value="split"]')).toHaveAttribute("aria-pressed", "true");
    await expect(summary(page)).toContainText(`${expected({ form: ["split"] }).length} 件`);
  });

  test("索引からヘッダーのロゴで一覧に戻れる", async ({ page }) => {
    await page.goto("/guides/");
    await expect(page.locator(".site-header .logo")).toHaveAttribute("href", "/");
  });
});

test.describe("回帰: 検索用データの読み込み失敗", () => {
  test("応答がなければ読み込みを打ち切り、再試行で一覧を表示する", async ({ page }) => {
    const held = Promise.withResolvers<void>();
    await page.route("**/data/guides-ja.json", async (route) => {
      await held.promise;
      await route.abort();
    }, { times: 1 });
    await page.clock.install();
    try {
      await page.goto("/");
      const grid = page.locator("[data-grid]");
      await expect(grid).toHaveAttribute("aria-busy", "true");
      await page.clock.fastForward(8100);
      const alert = page.getByRole("alert");
      await expect(alert).toBeVisible();
      await expect(grid).toHaveAttribute("aria-busy", "false");
      await alert.getByRole("button", { name: "再試行する" }).click();
      await expect(alert).toBeHidden();
      await expect(page.locator("[data-shuffle]")).toBeEnabled();
      await expect(grid).toBeVisible();
      await expect(cards(page)).toHaveCount(shown(payload.guides.length));
    } finally {
      held.resolve();
    }
  });

  test("詳細から戻るとき、保存したデータの版が違えば最新の一覧を取得する", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const before = await cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-guide-id")));
    await cards(page).first().locator(".guide-card__title a").click();
    await expect(page.locator("#detail-title")).toBeVisible();
    await page.evaluate(() => {
      const saved = JSON.parse(sessionStorage.getItem("last-list")!);
      saved.revision = "old";
      saved.payload.guides = [];
      sessionStorage.setItem("last-list", JSON.stringify(saved));
    });
    const requests: string[] = [];
    page.on("request", (request) => requests.push(new URL(request.url()).pathname));
    await page.goBack();
    await ready(page);
    expect(await cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-guide-id")))).toEqual(before);
    expect(requests).toContain("/data/guides-ja.json");
  });

  for (const [query, filters] of [
    ["q=corne", { q: "corne" }], ["native=1", { native: true }],
    ["shop=1", { shop: true }], ["form=split", { form: ["split"] }],
  ] satisfies [string, Partial<BrowserState>][]) {
    test(`JS の起動に 4 秒以上かかっても ${query} の結果だけを見せる`, async ({ page }) => {
      const scripts = Promise.withResolvers<void>();
      await page.route("**/_astro/*.js", async (route) => {
        await scripts.promise;
        await route.continue();
      });
      await page.clock.install();
      try {
        await page.goto("/?" + query, { waitUntil: "commit" });
        await expect(page.locator("[data-browser-config]")).toBeAttached();
        await page.clock.fastForward(4600);
        await expect(page.locator(".browser-loading")).toBeVisible();
        await expect(page.locator("[data-grid]")).toBeHidden();
        await expect(page.locator("[data-pager]")).toBeHidden();
      } finally {
        scripts.resolve();
      }
      await ready(page);
      await expect(page.locator(".browser-loading")).toBeHidden();
      const seed = await page.evaluate(() => history.state.seed);
      const matches = expected({ ...filters, seed });
      await expect(page.locator("[data-grid]")).toBeVisible();
      expect(await cards(page).evaluateAll((els) => els.map((el) => el.getAttribute("data-guide-id"))))
        .toEqual(matches.slice(0, PAGE_SIZE).map((x) => x.guide.id));
    });
  }

  test("条件付きの URL で失敗したら、絞り込まれていない一覧を見せずにエラーと再試行を出し、再試行で復旧する", async ({ page }) => {
    let fail = true;
    await page.route("**/data/guides-ja.json", (route) => (fail ? route.abort() : route.continue()));
    await page.goto("/?q=keyball");
    await expect(page.locator("html")).toHaveClass(/browser-ready/);

    const alert = page.getByRole("alert");
    await expect(alert).toContainText("検索用のデータを読み込めませんでした");
    await expect(alert.getByRole("link", { name: "ガイド一覧（A–Z）から探す" })).toHaveAttribute("href", "/guides/");
    await expect(page.locator("[data-grid]")).toBeHidden();
    await expect(page.locator("[data-grid]")).toHaveAttribute("aria-busy", "false");
    await expect(page.locator("[data-pager]")).toBeHidden();
    await expect(summary(page)).toContainText("検索結果を表示できません");

    // 失敗中に条件を変えても、読み込み中のまま固まらない
    await page.locator('[data-group="form"]').click();
    await page.locator('[data-facet="form"][data-value="split"]').click();
    await expect(page).toHaveURL(/\?q=keyball&form=split$/);
    await expect(page.locator("[data-grid]")).toHaveAttribute("aria-busy", "false");
    await expect(alert).toBeVisible();

    fail = false;
    await alert.getByRole("button", { name: "再試行する" }).click();
    await expect(alert).toBeHidden();
    const total = expected({ q: "keyball", form: ["split"] }).length;
    await expect(summary(page)).toContainText(`${total} 件`);
    await expect(cards(page)).toHaveCount(shown(total));
  });

  test("失敗後に条件をすべて消すと、初期の件数表示・一覧・ページ送りに戻る", async ({ page }) => {
    await page.route("**/data/guides-ja.json", (route) => route.abort());
    await page.goto("/?q=keyball&form=split");
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(summary(page)).toContainText("検索結果を表示できません");

    await page.locator("[data-active-filters] [data-clear-all]").click();
    await expect(page).toHaveURL(/\/$/);
    const total = payload.guides.length;
    await expect(summary(page)).toHaveText(`${total} 件`);
    await expect(page.locator("[data-grid]")).toBeVisible();
    await expect(cards(page)).toHaveCount(shown(total));
    await expect(page.locator("[data-pager]")).toBeVisible();
    // 検索・絞り込みはまだ使えないので、再試行の案内は残す
    await expect(page.getByRole("alert").getByRole("button", { name: "再試行する" })).toBeVisible();
  });

  for (const how of ["検索語を消す", "すべて解除"] as const) {
    test(`?q=keyball&sort=updated で失敗した後に『${how}』と、更新日順の初期の件数表示・一覧・ページ送りに戻る`, async ({ page }) => {
      await page.route("**/data/guides-ja.json", (route) => route.abort());
      await page.goto(how === "検索語を消す" ? "/?q=keyball&sort=updated" : "/?q=keyball&form=split&sort=updated");
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(summary(page)).toContainText("検索結果を表示できません");
      await expect(page.locator("[data-grid]")).toBeHidden();

      if (how === "検索語を消す") {
        await page.getByRole("button", { name: "検索語を消す" }).click();
      } else {
        await page.locator("[data-active-filters] [data-clear-all]").click();
      }
      // 並び順の指定（更新日順）は残るが、表示はサーバー描画の初期一覧と同じになる
      await expect(page).toHaveURL(/\/\?sort=updated$/);
      const total = payload.guides.length;
      await expect(summary(page)).toHaveText(`${total} 件`);
      await expect(page.locator("[data-grid]")).toBeVisible();
      await expect(cards(page)).toHaveCount(shown(total));
      await expect(cards(page).first().locator(".guide-card__title")).toHaveText(expected({ sort: "updated" })[0].guide.name);
      const pages = Math.ceil(total / PAGE_SIZE);
      const pager = page.locator("[data-pager]");
      await expect(pager).toBeVisible();
      await expect(page.getByRole("navigation", { name: "ページ送り" })).toContainText(`1 / ${pages} ページ`);
      await expect(page.getByRole("alert").getByRole("button", { name: "再試行する" })).toBeVisible();
    });
  }

  test("再試行の読み込みが遅いあいだは、未絞り込みの一覧とページ送りを隠して『読み込み中』を出し続ける", async ({ page }) => {
    let mode: "fail" | "hold" = "fail";
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/data/guides-ja.json", async (route) => {
      if (mode === "fail") return route.abort();
      await gate;
      await route.continue();
    });
    await page.goto("/?q=keyball");
    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();

    mode = "hold";
    await alert.getByRole("button", { name: "再試行する" }).click();
    const grid = page.locator("[data-grid]");
    await expect(alert).toBeHidden();
    await expect(summary(page)).toHaveText("検索用のデータを読み込み中です…");
    await expect(grid).toBeHidden();
    await expect(grid).toHaveAttribute("aria-busy", "true");
    await expect(page.locator("[data-pager]")).toBeHidden();

    // 読み込み中に条件を変えても、未絞り込みの一覧やページ送りは出てこない
    await page.locator('[data-group="form"]').click();
    await page.locator('[data-facet="form"][data-value="split"]').click();
    await search(page).fill("corne");
    await expect(page).toHaveURL(/\?q=corne&form=split$/);
    await page.waitForTimeout(400);
    await expect(grid).toBeHidden();
    await expect(page.locator("[data-pager]")).toBeHidden();
    await expect(summary(page)).toHaveText("検索用のデータを読み込み中です…");

    release();
    const total = expected({ q: "corne", form: ["split"] }).length;
    await expect(summary(page)).toContainText(`${total} 件`);
    await expect(grid).toBeVisible();
    await expect(cards(page)).toHaveCount(shown(total));
  });

  test("最初の読み込みが 4 秒以上かかっても、条件付きの URL では未絞り込みの一覧を見せない", async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    await page.route("**/data/guides-ja.json", async (route) => {
      await gate;
      await route.continue();
    });
    await page.clock.install();
    await page.goto("/?q=keyball");
    await expect(page.locator("html")).toHaveClass(/browser-ready/);
    // ページ側の 4 秒の保険タイマーを進めても、一覧・ページ送りは隠れたまま
    await page.clock.fastForward(5000);
    await expect(summary(page)).toBeVisible();
    await expect(summary(page)).toHaveText("検索用のデータを読み込み中です…");
    await expect(page.locator("[data-grid]")).toBeHidden();
    await expect(page.locator("[data-pager]")).toBeHidden();

    release();
    const total = expected({ q: "keyball" }).length;
    await expect(summary(page)).toContainText(`${total} 件`);
    await expect(cards(page)).toHaveCount(shown(total));
  });

  test("条件なしで失敗したときは、サーバー描画の一覧を残したままエラーを出す", async ({ page }) => {
    await page.route("**/data/guides-ja.json", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("html")).toHaveClass(/browser-ready/);
    await expect(page.getByRole("alert")).toContainText("検索用のデータを読み込めませんでした");
    await expect(cards(page)).toHaveCount(shown(payload.guides.length));
    await expect(page.locator("[data-grid]")).toHaveAttribute("aria-busy", "false");
  });
});

for (const [base, filteredSummary] of [
  ["/", (total: number) => `${total} 件`],
  ["/en/", (total: number) => `${total} found`],
] as const) {
  test(`${base}?native=1 は初期化前に未絞り込みの一覧と件数を隠す`, async ({ page }) => {
    const scripts = Promise.withResolvers<void>();
    await page.route("**/_astro/*.js", async (route) => {
      await scripts.promise;
      await route.continue();
    });

    try {
      await page.goto(`${base}?native=1`, { waitUntil: "commit" });
      const root = page.locator("html");
      await expect(root).toHaveClass(/\bhas-query\b/);
      await expect(cards(page)).toHaveCount(PAGE_SIZE);
      await expect(summary(page)).toBeAttached();
      await expect(page.locator("[data-grid]")).toBeHidden();
      await expect(summary(page)).toBeHidden();
      await expect(root).not.toHaveClass(/\bbrowser-ready\b/);
    } finally {
      scripts.resolve();
    }

    await ready(page);
    const native = expected({ native: true, seed: await page.evaluate(() => history.state.seed) });
    const total = native.length;
    expect(total).toBeGreaterThan(0);
    await expect(cards(page)).toHaveCount(shown(total));
    for (const { guide } of native.slice(0, PAGE_SIZE)) {
      const card = cards(page).and(page.locator(`[data-guide-id="${guide.id}"]`));
      await expect(card.locator(".guide-card__title")).toBeVisible();
    }
    await expect(summary(page)).toBeVisible();
    await expect(summary(page)).toHaveText(filteredSummary(total));
  });
}

for (const [base, label] of [["/", "横丁で読める"], ["/en/", "Read on Yokocho"]]) {
  test(`${base} 横丁で読める機種に絞り込み、言語切り替えと履歴移動でも条件を保つ`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}?page=2`);
    await ready(page);
    const native = page.locator("[data-native-filter]");
    const total = payload.guides.filter((guide) => guide.native).length;
    await expect(native.locator("[data-count]")).toHaveText(String(total));
    await expect(native).toBeVisible();
    await native.press("Space");
    await expect(page).toHaveURL(`${base}?native=1`);
    await expect(native).toHaveAttribute("aria-pressed", "true");
    await expect(cards(page)).toHaveCount(shown(total));
    await expect(cards(page).locator(".native-label")).toHaveText(Array(shown(total)).fill(label));
    const seed = await page.evaluate(() => history.state.seed);
    await expect(page.locator("[data-lang-toggle]")).toHaveAttribute("href", `${base === "/" ? "/en/" : "/"}?native=1#seed=${seed}`);
    await expect(page.locator("[data-active-filters]")).toBeHidden();
    await expect(page.locator("[data-filter-count]")).toBeEmpty();
    await native.click();
    await expect(page).toHaveURL(base);
    await page.goBack();
    await expect(native).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await ready(page);
    await expect(cards(page)).toHaveCount(shown(total));
    await page.locator("[data-search-input]").fill("Omnis");
    await page.locator("[data-remove=native]").click();
    await expect(page).toHaveURL(`${base}?q=Omnis`);
  });
}
