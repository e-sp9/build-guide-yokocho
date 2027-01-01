/** サイト内ガイドの表・早見表・見出しが、guide.yaml と節の ID だけから正しく作られることを確かめる。 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Locale } from "../../src/i18n/ui";
import { checkNativeGuide } from "../../src/lib/native-guide/check";
import { guideContents, sectionRoles } from "../../src/lib/native-guide/contents";
import { expandGuide, parseGuideMdx } from "../../src/lib/native-guide/expand";
import { matchesFigure } from "../../src/lib/native-guide/image";
import { textOf, walk, type MdNode } from "../../src/lib/native-guide/mdast";
import { screwTotals } from "../../src/lib/native-guide/schema";
import { parseGuideYaml } from "../../src/lib/native-guide/yaml";

const ROOT = join(import.meta.dirname, "../..");
const OMNIS = join(ROOT, "src/content/native-guides/omnis");
const UNIBODY = join(ROOT, "tests/fixtures/native/unibody");
const read = (dir: string, name: string) => readFileSync(join(dir, name), "utf8");
const guideOf = (dir: string) => {
  const { data, findings } = parseGuideYaml(read(dir, "guide.yaml"));
  expect(findings).toEqual([]);
  return data!;
};

function expand(dir: string, lang: Locale, edit: (source: string) => string = (s) => s, options = {}) {
  const guide = guideOf(dir);
  const tree = parseGuideMdx(edit(read(dir, `${lang}.mdx`)));
  const { outline, findings } = expandGuide(tree, guide, lang, options);
  expect(findings).toEqual([]);
  const headings = outline.sections.map(({ id, depth, text }) => ({ slug: id, depth, text }));
  return { guide, tree, outline, contents: guideContents(guide, headings, sectionRoles(outline), lang) };
}
const line = (node: MdNode) => textOf(node).replace(/\s+/g, " ").trim();
const find = (tree: MdNode, type: string) => [...walk(tree)].filter((n) => n.type === type);
const rowsOf = (table: MdNode) => table.children!.map((r) => r.children!.map(line));

describe("Omnis の移行", () => {
  /**
   * 見本は REV.0 の原稿から書き出した。
   * 表の全セル・図・手順・見出しの ID のどれかが変わると、ここで差分が出る。意図した変更なら pnpm test -u で更新する。
   */
  it.each(["ja", "en"] as const)("%s の31表・58図・44の工程・全手順が、REV.0 の見本と一致する", async (lang) => {
    const { guide, tree, outline } = expand(OMNIS, lang);
    expect(find(tree, "table")).toHaveLength(31);
    expect(outline.figures).toHaveLength(58);
    expect(outline.sections.filter((s) => s.step)).toHaveLength(44);

    const out: string[] = [];
    let table = 0;
    for (const node of walk(tree)) {
      if (node.type === "heading") {
        const section = outline.sections.find((s) => s.id === node.data!.hProperties!.id)!;
        out.push("", `${"#".repeat(node.depth!)} ${section.id} | ${section.step ?? "-"} | ${line(node)}`);
      } else if (node.type === "table") {
        out.push("", `表 ${++table}`, ...rowsOf(node).map((cells) => `| ${cells.join(" | ")} |`));
      } else if (node.type === "figure") {
        const { id, alt } = outline.figures.find((f) => node.data!.hProperties!.id === `figure-${f.id}`)!;
        const { file, width, height } = guide.figures[id];
        out.push("", `図 ${file} ${width}x${height}`, `  ${alt}`, `  ${line(node.children![1])}`);
      } else if (node.type === "list" && node.ordered) {
        out.push("", ...node.children!.map((item, i) => `${i + 1}. ${line(item)}`));
      }
    }
    await expect(`${out.join("\n").trim()}\n`).toMatchFileSnapshot(`../fixtures/native/omnis.${lang}.txt`);
  });

  it("ネジは左24・右17・計41本で、長さ別の本数が日英の表と早見表で同じ", () => {
    for (const lang of ["ja", "en"] as const) {
      const { guide, tree, contents } = expand(OMNIS, lang);
      const totals = screwTotals(guide).map((s) => [s.label, s.left, s.right, s.total]);
      expect(totals).toEqual([["M2×5", 14, 12, 26], ["M2×6", 10, 5, 15]]);
      const summary = find(tree, "table").map(rowsOf).find((t) => t[0][0] === (lang === "ja" ? "ネジ" : "Screw"))!;
      expect(summary.at(-1)!.slice(-3)).toEqual(["24", "17", "41"]);
      expect(contents.fasteners).toMatchObject({ slug: "chapter-3-4", total: 41, rows: [{ total: 26 }, { total: 15 }] });
    }
  });

  it("部品表のインサート数と締結箇所の合計が違えば検査に失敗する", () => {
    const yaml = read(OMNIS, "guide.yaml").replace("qty: 33", "qty: 32");
    const { findings } = parseGuideYaml(yaml);
    expect(findings).toMatchObject([{ code: "parts/inserts", expected: 33, actual: 32 }]);
    expect(yaml.split("\n")[findings[0].line - 1].trim()).toBe("qty: 32");
  });

  it("REV.0 の造形・インサート・基板・手はんだ部品を内訳から照合する", () => {
    const { guide, contents } = expand(OMNIS, "ja");
    expect(guide.prints).toHaveLength(12);
    expect(guide.prints.reduce((sum, p) => sum + p.qty, 0)).toBe(69);
    expect(contents.inserts).toEqual({ slug: "inserts", total: 33 });
    expect(guide.parts.find((p) => p.name.en === "Threaded inserts")?.qty).toBe(contents.inserts?.total);
    expect(guide.boards.map((b) => [b.silk, b.qty])).toEqual([
      ["01L MAIN", 1], ["02R MAIN", 1], ["03L·R USB", 2], ["04L CORNER", 1],
      ["05L ENC", 1], ["06R OPT", 1], ["07L·R LUG", 2],
    ]);
    expect(guide.boards.slice(0, 2).map((b) => b.orientation?.en)).toEqual(["180° (5) Q R B G T", "180° (7) / P O K I M Option (thumb3, pinky side)"]);
    expect(guide.parts.find((p) => p.name.en === "Same-side FFC")).toMatchObject({ qty: 2, spec: { en: expect.stringContaining("MAIN J3 to USB J2") } });
    expect(guide.handsolder.find((p) => p.part.includes("D23"))).toMatchObject({ side: "front", qty: 2 });
    expect(guide.handsolder.find((p) => p.name.en.includes("socket"))?.qty).toBe(40);
  });

  it.each(["ja", "en"] as const)("%s のインサートは左20・右13・計33個で、左の合計に背当て板の1個を含む", (lang) => {
    const { tree } = expand(OMNIS, lang);
    const rows = find(tree, "table").map(rowsOf).find((t) => t[0][0] === (lang === "ja" ? "圧入済みの部品" : "Part with inserts"))!;
    const count = (row: string[]) => row.slice(1, 3).map(Number);
    const parts = rows.slice(1, -1).map(count);
    expect(parts).toEqual([[5, 3], [6, 6], [2, 4], [4, 0], [2, 0], [1, 0]]);
    expect([0, 1].map((side) => parts.reduce((sum, row) => sum + row[side], 0))).toEqual([20, 13]);
    expect(count(rows.at(-1)!)).toEqual([20, 13]);
    expect(rows.at(-1)![3]).toContain("33");
  });

  it("かんぬきは、仮止め、八角枠の着座、本締め、スイッチプレートの順に進め、外すときはプレート、かんぬき、八角枠の順にする", () => {
    const words = {
      ja: { loose: "仮止め", seated: "着座したこと", tighten: "M2×6 を締めます", plate: "プレートをメイン基板ごと外し", release: "つまみを下げ切って", pull: "枠を表へまっすぐ抜きます", clamps: "窓枠押さえのネジを外し", module: "モジュールの下端" },
      en: { loose: "loosely", seated: "sits flush", tighten: "tighten the M2×6 screw", plate: "remove the switch plate together with the main board", release: "lower the tab all the way", pull: "pull the frame straight out", clamps: "Remove the screws from the window-frame clamps", module: "Draw the lower end of the module" },
    };
    for (const lang of ["ja", "en"] as const) {
      const { guide, tree, outline } = expand(OMNIS, lang);
      const w = words[lang];
      expect(guide.joints.find((j) => j.id === "corner-latch")).toMatchObject({ screw: "M2x6", left: 1, right: 0, insert: true });
      const lists = (id: string) => {
        const at = tree.children!.findIndex((n) => n.type === "heading" && n.data!.hProperties!.id === id);
        const rest = tree.children!.slice(at + 1);
        const end = rest.findIndex((n) => n.type === "heading");
        return rest.slice(0, end).filter((n) => n.type === "list" && n.ordered).map((n) => n.children!.map(line));
      };
      const step = (steps: string[], text: string) => {
        const found = steps.flatMap((s, i) => (s.includes(text) ? [i] : []));
        expect(found, `${lang} ${text}`).toHaveLength(1);
        return found[0];
      };

      // モジュールの仮組みの最後に仮止めし、八角枠を付けたあとで締める
      expect(lists("phase-4-2")[0].at(-1)).toContain(w.loose);
      const [fit, remove] = lists("phase-4-3");
      expect(step(fit, w.seated)).toBeLessThan(step(fit, w.tighten));
      const order = outline.sections.map((s) => s.id);
      expect(order.indexOf("phase-4-3")).toBeLessThan(order.indexOf("phase-4-5"));

      const release = [w.plate, w.release, w.pull, w.clamps, w.module].map((text) => step(remove, text));
      expect(release).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it.each(["ja", "en"] as const)("%s でスイッチ、光学配線、底面、球の固定、電池の順を守る", (lang) => {
    const { outline, tree } = expand(OMNIS, lang);
    const order = ["phase-4-6", "phase-4-11", "phase-4-13", "phase-5-2", "phase-5-3", "phase-5-4"];
    expect(outline.sections.map((s) => s.id).filter((id) => order.includes(id))).toEqual(order);
    expect(line(tree)).toContain(lang === "ja" ? "実機には接続できず" : "cannot connect to your keyboard");
  });

  it("しおりと進捗の保存先は、対象の版が変わらない限り同じ", () => {
    expect(guideOf(OMNIS).hardware).toBe("REV.0");
  });
});

describe("早見表と目次", () => {
  it("一体型（total）は左右の列を作らず、集計・締結箇所・早見表の本数がそろう", () => {
    const { tree, contents } = expand(UNIBODY, "ja");
    const [screws, joints] = find(tree, "table").map(rowsOf);
    expect(screws).toEqual([["ネジ", "品番", "合計"], ["M2×4", "", "8"], ["M2.5×6", "HSB-2506", "6"], ["合計", "", "14"]]);
    expect(joints[0]).toEqual(["固定する場所", "ネジ", "本数", "ねじ込む相手", "締める節"]);
    expect(joints.slice(1).map((r) => [r[0], r[2], r[4]])).toEqual([["プレート", "8", "「プレートを載せる」"], ["底面", "6", "「蓋を閉じる」"]]);
    expect(contents.fasteners).toMatchObject({ slug: "small-parts", total: 14 });
    expect(contents.quick.map((q) => q.heading.slug)).toEqual(["small-parts"]);
    expect(contents.rail.map((h) => h.slug)).toEqual(["guide", "parts", "small-parts", "build", "help"]);
  });

  it("英語の一体型も、同じ節と本数を指す", () => {
    const { tree, contents } = expand(UNIBODY, "en");
    expect(find(tree, "table").map(rowsOf)[1].map((r) => r[4])).toEqual(["Section", '"Fit the plate"', '"Close the case"']);
    expect(contents.fasteners).toMatchObject({ slug: "small-parts", total: 14 });
  });

  it("見出しの文言を変えても、早見表と近道は同じ節を指す", () => {
    const before = expand(OMNIS, "ja").contents;
    const after = expand(OMNIS, "ja", (s) => s.replace(/^(#{2,3}) (?:Phase \d+:? ?)?.*?( \{\/\* #)/gm, "$1 あたらしい題$2")).contents;
    expect(after.index.slice(1).every((h) => h.text === "あたらしい題")).toBe(true);
    expect(after.fasteners).toEqual(before.fasteners);
    for (const key of ["rail", "quick"] as const) {
      const slugs = (c: typeof before) => c[key].map((h) => ("heading" in h ? [h.label, h.heading.slug] : h.slug));
      expect(slugs(after)).toEqual(slugs(before));
    }
  });

  it("集計表を別の節へ移すと、早見表の行き先も移る", () => {
    const { contents } = expand(UNIBODY, "ja", (s) => s.replace('<FactsTable of="screws" />\n\n', "").replace("[小物の数]", '<FactsTable of="screws" />\n\n[小物の数]'));
    expect(contents.fasteners?.slug).toBe("help");
  });
});

describe("ネジと図の位置", () => {
  const spots = (tree: MdNode) => [...walk(tree)].flatMap((n) => {
    const p = n.data?.hProperties;
    return p?.["data-spot"] ? [{ text: line(n), spot: p["data-spot"], label: p.ariaLabel }] : [];
  });

  it("座標は、見える文字を変えずに、図の番号と位置を持つリンクになる", () => {
    const { tree } = expand(OMNIS, "ja");
    const found = spots(tree);
    expect(found.length).toBeGreaterThanOrEqual(20);
    expect(found).toContainEqual({ text: "電池受け", spot: "11 0.619 0.234", label: "電池受け（図11で位置を見る）" });
    expect(find(tree, "figure").map((f) => f.data!.hProperties!.id)).toContain("figure-screw-map");
  });

  it("画像の内容か寸法が登録時と違えば、座標のリンクを作らない", () => {
    const { figures } = guideOf(OMNIS);
    const figure = figures["screw-map"];
    const data = readFileSync(join(OMNIS, "images", figure.file));
    expect(matchesFigure(figure, data)).toBe(true);
    expect(matchesFigure(figure, undefined)).toBe(false);
    expect(matchesFigure({ ...figure, width: figure.width + 1 }, data)).toBe(false);
    const changed = Buffer.from(data);
    changed[changed.length - 1] ^= 1;
    expect(matchesFigure(figure, changed)).toBe(false);

    const { tree } = expand(OMNIS, "ja", undefined, { spotsValid: (id: string) => id !== "screw-map" });
    expect(spots(tree)).toEqual([]);
    const map = find(tree, "figure").find((f) => f.data!.hProperties!.id === "figure-screw-map")!;
    expect(find(map, "button")[0].data!.hProperties).not.toHaveProperty("data-focus");
    expect(find(tree, "table")).toHaveLength(31);
  });
});

describe("新しいガイド", () => {
  it("一体型の見本も、同じ検査に合格する", () => {
    const texts = { "guide.yaml": read(UNIBODY, "guide.yaml"), "ja.mdx": read(UNIBODY, "ja.mdx"), "en.mdx": read(UNIBODY, "en.mdx") };
    expect(checkNativeGuide({ id: "slate60", texts, images: new Map() })).toEqual([]);
  });
});
