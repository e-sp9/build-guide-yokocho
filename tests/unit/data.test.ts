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

describe("掲載データ", () => {
  const { issues, guides } = validateGuides(files, { today: todayInJst(), checkFormat: true });

  it("バリデーションエラーが 0 件", () => {
    expect(issues.filter((i) => i.level === "error")).toEqual([]);
    expect(guides).toHaveLength(files.length);
  });

  it("書式が揃っている（pnpm guide:validate --fix 済み）", () => {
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
