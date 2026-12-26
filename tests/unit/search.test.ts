import { shuffle } from "../../src/lib/discovery";
import { PAGE_SIZE } from "../../src/lib/site";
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
  it("既定はランダムで、同じシードなら日英で並びが一致する", () => {
    const query = state({ seed: 42 });
    const en = buildIndex(payloadEn.guides, payloadEn.tags);
    expect(effectiveSort(query)).toBe("random");
    expect(ids(sortGuides(en, query))).toEqual(ids(sortGuides(index, query)));
    expect(ids(sortGuides(index, query))).not.toEqual(ids(sortGuides(index, state({ seed: 13 }))));
  });

  it("更新日順で、同じ日の並びは入力順やシードが変わっても同じ", () => {
    const sorted = ids(sortGuides(index, state({ sort: "updated" })));
    expect(sorted[0]).toBe("keyball44");
    expect(ids(sortGuides([...index].reverse(), state({ sort: "updated", seed: 23 })))).toEqual(sorted);
  });

  it("新着順（掲載日の新しい順）", () => {
    expect(ids(sortGuides(index, state({ sort: "new" })))).toEqual(["sofle-choc", "bdn9", "mint60", "keyball44", "corne-classic"]);
  });

  it("キーワードがあると関連度順（名前の一致を優先）", () => {
    expect(effectiveSort(state({ q: "corne" }))).toBe("relevance");
    const list = sortGuides(filterGuides(index, state({ q: "分割" })), state({ q: "keyball" }));
    expect(list[0].guide.id).toBe("keyball44");
  });

  it("キーワードなしで関連度順を指定したらランダムに戻る", () => {
    expect(effectiveSort(state({ sort: "relevance" }))).toBe("random");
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

describe("訪問ごとの並び", () => {
  const corne = payloadJa.guides.find((guide) => guide.id === "corne-classic")!;
  const model = (id: string, designer = id) => ({ ...corne, id, designer });

  it("設計者が違っても keyball44 と keyball61 は隣り合わせにしない", () => {
    const list = buildIndex([model("keyball44"), model("keyball61"), model("mint60")], payloadJa.tags);
    const seed = 5;
    expect(ids(shuffle(list, seed))).toEqual(["keyball44", "keyball61", "mint60"]);
    expect(ids(sortGuides(list, state({ seed })))).toEqual(["keyball44", "mint60", "keyball61"]);
  });

  it.each(["設計者", "系列"])("末尾に同じ%sの 2 件だけが残ったら、前の機種の間に差し込む", (kind) => {
    const pair = kind === "設計者"
      ? [model("alpha", "same"), model("beta", "same")]
      : [model("alpha-a"), model("alpha-b")];
    const list = buildIndex([model("mint60"), model("corne"), ...pair], payloadJa.tags);
    const seed = 80;
    expect(ids(shuffle(list, seed))).toEqual(ids(list));
    expect(ids(sortGuides(list, state({ seed })))).toEqual(["mint60", pair[1].id, "corne", pair[0].id]);
  });

  it.each([["form", "unibody"], ["size", "60"], ["switch", "choc"]])(
    "先頭ページにまだない仕様（%s）を持つ機種を優先する", (key, value) => {
      const guides = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => model(`k${i}`));
      const last = guides[PAGE_SIZE];
      last.facets = { ...last.facets, [key]: [value] };
      const list = buildIndex(guides, payloadJa.tags);
      const seed = 43;
      expect(shuffle(list, seed).at(-1)?.guide.id).toBe(last.id);
      expect(ids(runQuery(list, state({ seed }), PAGE_SIZE).pageItems)).toContain(last.id);
    }
  );

  // 設計者と系譜がそれぞれ異なる繰り返し方で現れる一覧。
  const sample = buildIndex(Array.from({ length: 96 }, (_, i) => ({
    ...payloadJa.guides[i % payloadJa.guides.length],
    id: `k${i % 16}-${i}`,
    designer: `Designer ${i % 24}`,
  })), payloadJa.tags);

  it("同じシードの全ページをつなぐと、元の全機種が 1 度ずつ現れる", () => {
    const query = state({ seed: 123 });
    const pages = Array.from({ length: 4 }, (_, i) => runQuery(sample, { ...query, page: i + 1 }, 24));
    const all = pages.flatMap((page) => ids(page.pageItems));
    expect(all).toEqual(ids(sortGuides(sample, query)));
    expect(all.sort()).toEqual(ids(sample).sort());
  });

  it("100 通りで、無作為に並べたときより隣り合う同じ設計者と系列を減らす", () => {
    const count = (items: typeof sample) => items.filter((x, i) => i > 0 &&
      (x.designer === items[i - 1].designer ||
       x.guide.id.split("-")[0] === items[i - 1].guide.id.split("-")[0])).length;
    let random = 0;
    let mixed = 0;
    for (let seed = 0; seed < 100; seed++) {
      const baseline = shuffle(sample, seed);
      const result = sortGuides(sample, state({ seed }));
      expect(result[0]).toBe(baseline[0]);
      random += count(baseline);
      mixed += count(result);
    }
    expect(mixed).toBeLessThan(random / 4);
  });

  it("同じ設計者しかいなくても、空の結果でも、機種を落とさない", () => {
    const single = sample.map((x) => ({ ...x, designer: "only" }));
    expect(ids(sortGuides(single, state())).sort()).toEqual(ids(sample).sort());
    expect(sortGuides([], state())).toEqual([]);
  });
});
