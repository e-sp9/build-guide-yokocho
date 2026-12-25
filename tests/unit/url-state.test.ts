import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyState } from "../../src/lib/search";
import type { BrowserState } from "../../src/lib/search";
import {
  activeFilterCount,
  isFiltered,
  isInitialListing,
  parsePage,
  parseState,
  sameState,
  serializeState,
  toQueryString,
  toggleValue,
  updateState,
} from "../../src/lib/url-state";
import type { StateVocabulary } from "../../src/lib/url-state";
import { FACET_GROUPS } from "../../src/lib/facets";

const vocab: StateVocabulary = {
  facets: Object.fromEntries(FACET_GROUPS.map((g) => [g.id, g.options.map((o) => o.value)])) as unknown as StateVocabulary["facets"],
  tags: ["wireless", "hotswap", "trackball"],
};

describe("URL ⇔ 状態", () => {
  it("条件なしは空のクエリ", () => {
    expect(toQueryString(emptyState())).toBe("");
    expect(isFiltered(emptyState())).toBe(false);
  });

  it("クエリを読み取る", () => {
    const s = parseState("?q=corne&form=split&size=60,40&tag=trackball,wireless&shop=1&sort=name&page=3", vocab);
    expect(s).toEqual({
      q: "corne",
      form: ["split"],
      size: ["40", "60"],
      layout: [],
      switch: [],
      tags: ["wireless", "trackball"],
      shop: true,
      native: false,
      sort: "name",
      page: 3,
    });
  });

  it("往復しても同じ URL になる（値の順序は定義順に正規化）", () => {
    const qs = "?q=corne+%E7%84%A1%E7%B7%9A&form=split,unibody&size=40&tag=wireless&shop=1&sort=updated&page=2";
    const s = parseState(qs, vocab);
    expect(parseState(toQueryString(s), vocab)).toEqual(s);
    expect(toQueryString(parseState("?size=60,40", vocab))).toBe(toQueryString(parseState("?size=40,60", vocab)));
  });

  it("不正な値は無視する", () => {
    const s = parseState("?form=round&size=99,40&tag=unknown&sort=random&page=-2&shop=yes", vocab);
    expect(s.form).toEqual([]);
    expect(s.size).toEqual(["40"]);
    expect(s.tags).toEqual([]);
    expect(s.sort).toBeNull();
    expect(s.page).toBe(1);
    expect(s.shop).toBe(false);
  });

  it("page は文字列全体が 1 以上の整数のときだけ受け付ける", () => {
    expect(parsePage("2")).toBe(2);
    expect(parsePage("120")).toBe(120);
    for (const bad of ["2junk", "1e3", "02", "0", "-1", "1.5", " 2", "2 ", "", "abc", "99999999999999999999"]) {
      expect(parsePage(bad), bad).toBe(1);
    }
    expect(parsePage(null)).toBe(1);
    expect(parseState("?page=2junk", vocab).page).toBe(1);
    expect(toQueryString(parseState("?page=2junk&form=split", vocab))).toBe("?form=split");
  });

  it("既定値は URL に含めない", () => {
    const params = serializeState({ ...emptyState(), q: "  ", page: 1 });
    expect(params.toString()).toBe("");
  });

  it("URL に出力する各キーを初期表示の has-query 判定が拾う", () => {
    const layout = readFileSync(new URL("../../src/layouts/Layout.astro", import.meta.url), "utf8");
    const [, pattern] = layout.match(/if \(\/(.+)\/\.test\(location\.search\)\) \{\s*root\.classList\.add\("has-query"\)/) ?? [];
    expect(pattern).toBeDefined();
    const hasQuery = new RegExp(pattern);
    const state: BrowserState = {
      q: "corne",
      form: [vocab.facets.form[0]],
      size: [vocab.facets.size[0]],
      layout: [vocab.facets.layout[0]],
      switch: [vocab.facets.switch[0]],
      tags: [vocab.tags[0]],
      shop: true,
      native: true,
      sort: "name",
      page: 2,
    };

    for (const [key, value] of serializeState(state)) {
      expect(`?${key}=${value}`).toMatch(hasQuery);
      expect(`?other=1&${key}=${value}`).toMatch(hasQuery);
    }
  });

  it("検索語が長すぎる場合は切り詰める", () => {
    expect(parseState(`?q=${"a".repeat(300)}`, vocab).q).toHaveLength(100);
  });
});

describe("状態の更新", () => {
  it("検索・絞り込み・並び替えを変えたら 1 ページ目に戻る", () => {
    const s = { ...emptyState(), page: 4 };
    expect(updateState(s, { q: "corne" }).page).toBe(1);
    expect(updateState(s, { form: ["split"] }).page).toBe(1);
    expect(updateState(s, { sort: "name" }).page).toBe(1);
    expect(updateState(s, { shop: true }).page).toBe(1);
  });

  it("ページだけを変えるときはそのまま", () => {
    expect(updateState(emptyState(), { page: 5 }).page).toBe(5);
  });

  it("入力の途中で検索語が変わっても、絞り込みと並び順は保つ", () => {
    let s = parseState("?form=split&sort=name&page=3", vocab);
    for (const q of ["c", "co", "cor"]) s = updateState(s, { q });
    expect(toQueryString(s)).toBe("?q=cor&form=split&sort=name");
  });

  it("前後の空白だけの違いは同じ状態とみなす（語の区切りを打っただけでは履歴を書き換えない）", () => {
    const s = updateState(emptyState(), { q: "corne" });
    expect(sameState(updateState(s, { q: "corne " }), s)).toBe(true);
    expect(sameState(updateState(s, { q: "corne 40" }), s)).toBe(false);
  });

  it("トグルは定義順を保つ", () => {
    expect(toggleValue(["60"], "40", ["30", "40", "60"])).toEqual(["40", "60"]);
    expect(toggleValue(["40", "60"], "40", ["30", "40", "60"])).toEqual(["60"]);
  });

  it("選択中の条件数を数える（検索語は含めない）", () => {
    expect(activeFilterCount({ ...emptyState(), q: "x", form: ["split"], tags: ["wireless"], shop: true })).toBe(3);
  });
});

describe("isInitialListing（サーバー描画の初期一覧と同じ内容か）", () => {
  it("条件なし・1 ページ目・実際の並びが更新日順なら true", () => {
    expect(isInitialListing(emptyState())).toBe(true);
    expect(isInitialListing(parseState("?sort=updated", vocab))).toBe(true);
    // キーワードなしの関連度順は更新日順として扱われる
    expect(isInitialListing(parseState("?sort=relevance", vocab))).toBe(true);
  });

  it("検索語・絞り込み・2 ページ目以降・更新日順以外の並びなら false", () => {
    for (const qs of ["?q=keyball&sort=new", "?form=split", "?tag=wireless", "?shop=1", "?page=2", "?sort=name", "?sort=new"]) {
      expect(isInitialListing(parseState(qs, vocab)), qs).toBe(false);
    }
  });
});

it("横丁で読めるガイドの条件を URL に残し、パネルの選択数からは除く", () => {
  const state = updateState({ ...emptyState(), page: 4 }, { native: true });
  expect(toQueryString(state)).toBe("?native=1");
  expect(parseState("?native=1", vocab)).toEqual(state);
  expect(isFiltered(state)).toBe(true);
  expect(isInitialListing(state)).toBe(false);
  expect(activeFilterCount({ ...state, shop: true })).toBe(1);
  expect(parseState("?native=0", vocab)).toEqual(emptyState());
});
