/** 横断検索。実際の掲載データと Omnis の本文から作った索引で確かめる。 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideSchema } from "../../src/lib/guide-schema";
import { paletteSections } from "../../src/lib/native-guide/sections";
import { parseGuideYaml } from "../../src/lib/native-guide/yaml";
import { buildPaletteIndex, excerpt, openPaletteIndex, searchPalette, type PaletteGuide } from "../../src/lib/palette";
import { compactText, normalizeText } from "../../src/lib/search";

const CONTENT = join(import.meta.dirname, "../../src/content");
const guides: PaletteGuide[] = readdirSync(join(CONTENT, "guides")).filter((f) => f.endsWith(".json"))
  .map((f) => ({ id: f.replace(".json", ""), ...guideSchema.parse(JSON.parse(readFileSync(join(CONTENT, "guides", f), "utf8"))) }));
const omnis = (name: string) => readFileSync(join(CONTENT, "native-guides/omnis", name), "utf8");
const guide = parseGuideYaml(omnis("guide.yaml")).data!;
const texts = { ja: omnis("ja.mdx"), en: omnis("en.mdx") };
const index = (lang: "ja" | "en") => buildPaletteIndex(guides, paletteSections("omnis", guide, texts, lang), lang);
const entries = { ja: openPaletteIndex(index("ja"), "ja"), en: openPaletteIndex(index("en"), "en") };
const hrefs = (query: string, lang: "ja" | "en" = "ja", limit = 30) => searchPalette(entries[lang], query, lang, limit).hits.map((h) => h.href);

describe("表記のゆれ", () => {
  it("ネジの x と ×、全角と半角を同じ語として扱う", () => {
    const [plain, ...others] = ["M2x12", "M2×12", "Ｍ２×１２", "m2✕12", "M2 x 12"].map((q) => compactText(normalizeText(q)));
    for (const other of others) expect(other).toBe(plain);
    expect(normalizeText("max xda")).toBe("max xda");
  });

  it.each(["M2x6", "M2×6", "Ｍ２×６", "UC-0206", "uc0206"])("%s で、そのネジを使う節が出る", (query) => {
    const found = hrefs(query);
    expect(found).toContain("/guides/omnis/#chapter-3-4");
    expect(found).toContain("/guides/omnis/#phase-4-2");
  });

  it("ひらがな・カタカナ・半角カナで同じ結果になる", () => {
    const [kana, ...others] = ["トラックボール", "とらっくぼーる", "ﾄﾗｯｸﾎﾞｰﾙ"].map((q) => hrefs(q));
    expect(kana.length).toBeGreaterThan(5);
    for (const other of others) expect(other).toEqual(kana);
  });
});

describe("探す範囲", () => {
  it("全機種を、名前・設計者・両言語の説明・タグ・ショップ名から探せる", () => {
    expect(entries.ja.filter((e) => !e.section)).toHaveLength(guides.length);
    for (const lang of ["ja", "en"] as const) {
      const base = lang === "en" ? "/en/guides/" : "/guides/";
      for (const g of guides) {
        const queries = [
          g.name, g.designer, g.description.slice(0, 30), g.descriptionEn!.slice(0, 40), `${g.name} ${g.tags[0]}`, `${g.name} ${g.tagsEn![0]}`,
          ...g.shopLinks.map((s) => `${g.name} ${s.name}`),
        ];
        const missed = queries.filter((q) => !hrefs(q, lang, 1000).includes(`${base}${g.id}/`));
        expect(missed, `${lang} ${g.id}`).toEqual([]);
      }
    }
  });

  it("本文の節を、部品の品番・基板の刻印・もう一方の言語の見出しから探せる", () => {
    expect(hrefs("CPG135001S30")).toContain("/guides/omnis/#chapter-3-3");
    expect(hrefs("03L·R USB").length).toBeGreaterThan(0);
    expect(hrefs("Troubleshooting")).toContain("/guides/omnis/#phase-5-7");
    expect(hrefs("困ったとき", "en")).toContain("/en/guides/omnis/#phase-5-7");
  });

  it("最初の見出しより前の概要も、ガイドの先頭を指す節として探せる", () => {
    for (const [lang, base, words] of [["ja", "/guides/", "Omnis 無線 40"], ["en", "/en/guides/", "Omnis wireless 40"]] as const) {
      for (const query of ["Kailh Choc V2", "RMK 0.9.0", words]) expect(hrefs(query, lang), `${lang} ${query}`).toContain(`${base}omnis/#guide`);
    }
    expect(searchPalette(entries.ja, "RMK 0.9.0", "ja").hits[0]).toMatchObject({ title: "概要", meta: "Omnis" });
    expect(searchPalette(entries.en, "RMK 0.9.0", "en").hits[0]).toMatchObject({ title: "Overview", meta: "Omnis" });
  });

  it("本文の節は、日英とも概要と見出しの数だけあり、同じ ID を指す", () => {
    const anchors = (lang: "ja" | "en") => index(lang).sections.map((s) => s[1]);
    expect(anchors("ja")).toEqual(anchors("en"));
    expect(anchors("ja")).toHaveLength(1 + 79);
    expect(anchors("ja")[0]).toBe("guide");
  });

  it("本文は表示中の言語の言葉だけで、見出しは日英どちらの言葉でも探せる", () => {
    const sections = (query: string, lang: "ja" | "en") => hrefs(query, lang, 1000).filter((href) => href.includes("#"));
    for (const [word, own, other] of [["ノギス", "ja", "en"], ["calipers", "en", "ja"]] as const) {
      expect(sections(word, own), word).not.toEqual([]);
      expect(sections(word, other), word).toEqual([]);
    }
    for (const word of ["ネジとインサート", "Screws and inserts"]) {
      for (const lang of ["ja", "en"] as const) expect(sections(word, lang)[0], `${lang} ${word}`).toMatch(/#chapter-3-4$/);
    }
  });
});

describe("並び順と抜粋", () => {
  it("機種名の一致を先に出し、名前だけが一致した本文の節は並べない", () => {
    const found = searchPalette(entries.ja, "Omnis", "ja").hits;
    expect(found[0].href).toBe("/guides/omnis/");
    for (const hit of found.slice(1)) expect(`${hit.title} ${hit.text}`.toLowerCase()).toContain("omnis");
    expect(hrefs("omnis 電池")).toEqual(expect.arrayContaining(["/guides/omnis/", "/guides/omnis/#phase-5-4"]));
    expect(hrefs("Keyball44")[0]).toBe("/guides/keyball44/");
  });

  it("続けて書いた語は助詞で区切って探し直し、どこにもない語は 0 件にする", () => {
    expect(hrefs("電池の入れ方")).toContain("/guides/omnis/#phase-5-4");
    expect(hrefs("zzzz")).toEqual([]);
    expect(hrefs("   ")).toEqual([]);
  });

  it("抜粋は、一致した語の前後を元の表記のまま切り出す", () => {
    const text = `${"あ".repeat(80)}M2×12 は２本です。${"い".repeat(80)}`;
    const cut = excerpt(text, ["m2x12"], 40);
    expect(cut).toContain("M2×12 は２本です");
    expect(cut.startsWith("…") && cut.endsWith("…")).toBe(true);
    expect(excerpt("短い文", ["短い"])).toBe("短い文");
  });
});

it("索引は、日英それぞれ gzip 100 KB 以内に収まる", async () => {
  const { gzipSync } = await import("node:zlib");
  for (const lang of ["ja", "en"] as const) expect(gzipSync(JSON.stringify(index(lang))).byteLength).toBeLessThan(100 * 1024);
});
