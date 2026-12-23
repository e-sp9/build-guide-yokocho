/** 実データ（src/content/guides）がルールを満たしているかを確認する。データ追加時の安全網。 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { todayInJst } from "../../src/lib/dates";
import { buildClientPayload } from "../../src/lib/guides";
import { buildIndex, matchesQuery, tokenize } from "../../src/lib/search";
import { validateGuides } from "../../src/lib/validate";

const dir = join(import.meta.dirname, "../../src/content/guides");
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((file) => ({ file, raw: readFileSync(join(dir, file), "utf8") }));

describe("Omnis の日英原稿", () => {
  const root = join(dir, "../native-guides/omnis");
  const images = readdirSync(join(root, "images")).filter((name) => name.endsWith(".webp"));

  it.each(["ja", "en"])("%s は全13図を一度ずつ使い、図4と図5を別に掲載する", (lang) => {
    const md = readFileSync(join(root, `${lang}.md`), "utf8");
    const refs = Array.from(md.matchAll(/^!\[.+?\]\(\.\/images\/(.+?\.webp)\)$/gm), (m) => m[1]);
    expect(refs).toHaveLength(13);
    expect(refs.slice(2, 5)).toEqual(["fig-05-pcb-overview-7boards.webp", "fig-03a-screw-map.webp", "fig-03b-ceramic-bearings.webp"]);
    expect(refs.sort()).toEqual([...images].sort());
  });

  it.each(["ja", "en"])("%s の31表にある10か所の締結本数が長さ別・左右別の内訳と一致する", (lang) => {
    const md = readFileSync(join(root, `${lang}.md`), "utf8");
    const tables = md.split("\n\n").filter((block) => block.startsWith("| "));
    expect(tables).toHaveLength(31);
    const rows = (heading: string) => tables.find((t) => t.startsWith(`| ${heading} |`))!
      .split("\n").slice(2).map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
    const summary = rows(lang === "ja" ? "ネジ" : "Screw");
    const joints = rows(lang === "ja" ? "固定する場所" : "Joint");
    expect(joints).toHaveLength(10);
    expect(summary.map((row) => row.slice(2).map(Number))).toEqual([[14, 12, 26], [7, 5, 12], [2, 0, 2], [23, 17, 40]]);
    for (const [size, , left, right] of summary.slice(0, -1)) {
      const matches = joints.filter((row) => row[1] === size);
      const count = (column: number) => matches.reduce((n, row) => n + Number(row[column]), 0);
      expect([count(2), count(3)], size).toEqual([Number(left), Number(right)]);
    }
  });
});

describe("掲載データ", () => {
  const { issues, guides } = validateGuides(files, { today: todayInJst(), checkFormat: true });

  it("バリデーションエラーが 0 件", () => {
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
    expect(guides).toHaveLength(files.length);
  });

  it("書式が揃っている（pnpm validate --fix 済み）", () => {
    expect(issues.filter((i) => i.message.includes("書式"))).toEqual([]);
  });

  it("日英とも全機種を機種名・設計者・タグ・掲載先のショップ名で検索できる", () => {
    for (const lang of ["ja", "en"] as const) {
      const { guides: items, tags } = buildClientPayload(guides, lang);
      const names = new Map(tags.map((tag) => [tag.key, tag[lang]]));
      for (const entry of buildIndex(items, tags)) {
        const { name, designer, shops, tags: keys, id } = entry.guide;
        const queries = [name, designer, ...keys.map((key) => names.get(key)!), ...shops.map((shop) => shop.name)];
        expect(queries.filter((q) => !matchesQuery(entry, tokenize(q))), `${lang} ${id}`).toEqual([]);
      }
    }
  });

  it("タグキーが一意で、すべてのガイドが形状で絞り込める", () => {
    const payload = buildClientPayload(guides, "ja");
    const keys = payload.tags.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(payload.guides.filter((g) => g.facets.form.length === 0).map((g) => g.id)).toEqual([]);
  });
});
