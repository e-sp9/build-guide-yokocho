import { describe, expect, it } from "vitest";
import {
  buildIndex,
  compactText,
  effectiveSort,
  emptyState,
  facetCounts,
  filterGuides,
  normalizeText,
  pageWindow,
  paginate,
  runQuery,
  sortGuides,
  tokenize,
} from "../../src/lib/search";
import type { BrowserState } from "../../src/lib/search";
import { payloadEn, payloadJa } from "./fixtures";

const index = buildIndex(payloadJa.guides, payloadJa.tags);
const ids = (list: { guide: { id: string } }[]) => list.map((ix) => ix.guide.id);
const state = (patch: Partial<BrowserState> = {}): BrowserState => ({ ...emptyState(), ...patch });
const tagKey = (ja: string) => payloadJa.tags.find((t) => t.ja === ja)!.key;

describe("正規化", () => {
  it("全角/半角・大文字/小文字・カタカナ/ひらがなを同一視する", () => {
    expect(normalizeText("ＣＯＲＮＥ　Ｖ４")).toBe("corne v4");
    expect(normalizeText("トラックボール")).toBe(normalizeText("とらっくぼーる"));
    expect(normalizeText("ｷｰﾎﾞｰﾄﾞ")).toBe(normalizeText("キーボード"));
    expect(normalizeText("A–B—C")).toBe("a-b-c");
  });

  it("区切り文字を除いた形を作る", () => {
    expect(compactText("corne v4")).toBe("cornev4");
    expect(compactText("bdn9 rev.2")).toBe("bdn9rev2");
  });

  it("スペース区切り（全角スペース含む）で複数キーワードに分ける", () => {
    expect(tokenize("  Corne　無線  corne ")).toEqual(["corne", "無線"]);
    expect(tokenize("   ")).toEqual([]);
  });
});

describe("検索", () => {
  it("名前・設計者・説明・タグ・ショップ名を横断して探す", () => {
    expect(ids(filterGuides(index, state({ q: "keyball" })))).toEqual(["keyball44"]);
    expect(ids(filterGuides(index, state({ q: "FOOSTAN" })))).toEqual(["corne-classic"]);
    expect(ids(filterGuides(index, state({ q: "エンコーダ" })))).toEqual(["bdn9"]);
    expect(ids(filterGuides(index, state({ q: "遊舎工房" })))).toEqual(["corne-classic"]);
  });

  it("日本語ページでも英語タグで探せる", () => {
    expect(ids(filterGuides(index, state({ q: "trackball" })))).toEqual(["keyball44"]);
  });

  it("複数キーワードはすべてを含むもの（AND）に絞る", () => {
    expect(ids(filterGuides(index, state({ q: "分割 無線" }))).sort()).toEqual(["keyball44", "sofle-choc"]);
    expect(ids(filterGuides(index, state({ q: "分割 無線 choc" })))).toEqual(["sofle-choc"]);
  });

  it("全角・区切り違いの入力でも一致する", () => {
    expect(ids(filterGuides(index, state({ q: "ＫＥＹＢＡＬＬ４４" })))).toEqual(["keyball44"]);
    expect(ids(filterGuides(index, state({ q: "bdn9 rev2" })))).toEqual(["bdn9"]);
    expect(ids(filterGuides(index, state({ q: "corneclassic" })))).toEqual(["corne-classic"]);
  });

  it("一致しなければ 0 件", () => {
    expect(filterGuides(index, state({ q: "存在しないキーボード" }))).toHaveLength(0);
  });

  it("英語ページの説明でも検索できる", () => {
    const en = buildIndex(payloadEn.guides, payloadEn.tags);
    expect(ids(filterGuides(en, state({ q: "low-profile" })))).toEqual(["sofle-choc"]);
  });
});

describe("絞り込み", () => {
  it("同じグループ内は OR、グループ間は AND", () => {
    expect(ids(filterGuides(index, state({ size: ["40", "60"] }))).sort()).toEqual([
      "corne-classic",
      "keyball44",
      "mint60",
      "sofle-choc",
    ]);
    expect(ids(filterGuides(index, state({ size: ["60"], layout: ["column"] })))).toEqual(["sofle-choc"]);
    expect(ids(filterGuides(index, state({ form: ["macropad"] })))).toEqual(["bdn9"]);
  });

  it("特徴タグはすべてを含むもの（AND）に絞る", () => {
    const wireless = tagKey("無線");
    const trackball = tagKey("トラックボール");
    expect(ids(filterGuides(index, state({ tags: [wireless] }))).sort()).toEqual(["keyball44", "sofle-choc"]);
    expect(ids(filterGuides(index, state({ tags: [wireless, trackball] })))).toEqual(["keyball44"]);
  });

  it("購入リンクありで絞り込める", () => {
    expect(ids(filterGuides(index, state({ shop: true }))).sort()).toEqual(["bdn9", "corne-classic"]);
  });

  it("キーワードと絞り込みを組み合わせられる", () => {
    expect(ids(filterGuides(index, state({ q: "分割", switch: ["choc"] })))).toEqual(["sofle-choc"]);
  });

  it("選択肢ごとの件数（同じグループの条件は外して数える）", () => {
    const counts = facetCounts(index, state({ size: ["40"] }));
    expect(counts.size["40"]).toBe(2);
    expect(counts.size["60"]).toBe(2);
    expect(counts.form.split).toBe(2);
    expect(counts.form.macropad ?? 0).toBe(0);
    expect(counts.tags[tagKey("無線")]).toBe(1);
    expect(counts.shop).toBe(1);
  });
});

describe("並び替え", () => {
  it("既定は更新日順で、同じ日の並びは入力順が変わっても同じ", () => {
    expect(effectiveSort(state())).toBe("updated");
    const sorted = ids(sortGuides(index, state()));
    expect(sorted[0]).toBe("keyball44");
    expect(ids(sortGuides([...index].reverse(), state()))).toEqual(sorted);
  });

  it("新着順（掲載日の新しい順）", () => {
    expect(ids(sortGuides(index, state({ sort: "new" })))).toEqual(["sofle-choc", "bdn9", "mint60", "keyball44", "corne-classic"]);
  });

  it("キーワードがあると関連度順（名前の一致を優先）", () => {
    expect(effectiveSort(state({ q: "corne" }))).toBe("relevance");
    const list = sortGuides(filterGuides(index, state({ q: "分割" })), state({ q: "keyball" }));
    expect(list[0].guide.id).toBe("keyball44");
  });

  it("キーワードなしで関連度順を指定したら更新日順として扱う", () => {
    expect(effectiveSort(state({ sort: "relevance" }))).toBe("updated");
  });

  it("更新日順・名前順・設計者順", () => {
    expect(ids(sortGuides(index, state({ sort: "updated" })))[0]).toBe("keyball44");
    expect(ids(sortGuides(index, state({ sort: "name" })))).toEqual(["bdn9", "corne-classic", "keyball44", "mint60", "sofle-choc"]);
    expect(ids(sortGuides(index, state({ sort: "designer" })))[0]).toBe("sofle-choc");
  });
});

describe("ページ分割", () => {
  it("件数・範囲を計算し、範囲外のページは丸める", () => {
    expect(paginate(240, 1, 24)).toMatchObject({ page: 1, totalPages: 10, start: 0, end: 24, from: 1, to: 24 });
    expect(paginate(240, 10, 24)).toMatchObject({ page: 10, start: 216, end: 240, from: 217, to: 240 });
    expect(paginate(50, 3, 24)).toMatchObject({ page: 3, totalPages: 3, start: 48, end: 50, from: 49, to: 50 });
    expect(paginate(50, 99, 24).page).toBe(3);
    expect(paginate(50, 0, 24).page).toBe(1);
    expect(paginate(0, 1, 24)).toMatchObject({ page: 1, totalPages: 1, from: 0, to: 0 });
  });

  it("ページ番号の並び（省略記号つき・最大 7 要素）", () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 10)).toEqual([1, 2, 3, 4, 5, "gap", 10]);
    expect(pageWindow(6, 10)).toEqual([1, "gap", 5, 6, 7, "gap", 10]);
    expect(pageWindow(10, 10)).toEqual([1, "gap", 6, 7, 8, 9, 10]);
    for (let p = 1; p <= 30; p++) expect(pageWindow(p, 30).length).toBeLessThanOrEqual(7);
  });

  it("runQuery はページ内の項目だけを返す", () => {
    const r = runQuery(index, state({ page: 2, sort: "new" }), 2);
    expect(r.pageInfo).toMatchObject({ page: 2, totalPages: 3, from: 3, to: 4 });
    expect(ids(r.pageItems)).toEqual(["mint60", "keyball44"]);
  });
});

it("横丁で読める機種を、検索語やショップの有無と組み合わせて絞り込む", () => {
  const sample = buildIndex(payloadJa.guides.map((guide) =>
    ["corne-classic", "keyball44"].includes(guide.id) ? { ...guide, native: true } : guide
  ), payloadJa.tags);
  const both = state({ native: true, shop: true });
  expect(ids(filterGuides(sample, both))).toEqual(["corne-classic"]);
  expect(ids(filterGuides(sample, state({ native: true }))).sort()).toEqual(["corne-classic", "keyball44"]);
  expect(facetCounts(sample, both)).toMatchObject({ shop: 1, native: 1 });
  expect(facetCounts(sample, state({ q: "分割" })).native).toBe(2);
  expect(facetCounts(sample, state({ q: "bdn9" })).native).toBe(0);
});
