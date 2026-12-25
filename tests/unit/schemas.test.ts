/** エディタの補完に使う JSON Schema（schemas/）と、.vscode の関連付けのテスト。 */
import { matchesGlob } from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { z } from "astro/zod";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { jsonSchemas } from "../../scripts/lib/json-schemas";
import { FACET_TAGS } from "../../src/lib/facets";
import { TAG_EN } from "../../src/lib/tags";

const read = (path: string) => readFileSync(path, "utf8");
const GUIDES = "src/content/guides";
const NATIVE = "src/content/native-guides";
const guides = readdirSync(GUIDES).map((file) => `${GUIDES}/${file}`);
const natives = readdirSync(NATIVE).map((id) => `${NATIVE}/${id}/guide.yaml`);

/** エディタと同じく、書き出した JSON Schema だけで調べる。 */
const checker = (path: string) => {
  const schema = z.fromJSONSchema(JSON.parse(read(path)));
  return (value: unknown) => (schema.safeParse(value).error?.issues ?? []).map((i) => [...i.path, ...((i as { keys?: string[] }).keys ?? [])].join("."));
};

describe("JSON Schema", () => {
  it("型の定義から書き出した最新の内容になっている（違ったら pnpm schema:generate を実行する）", () => {
    for (const [path, text] of Object.entries(jsonSchemas())) expect(read(path), path).toBe(text);
  });

  it("掲載中のガイドはすべて通り、書き間違いは項目ごとに見つかる", () => {
    const check = checker("schemas/guide.schema.json");
    expect(guides.flatMap((path) => check(JSON.parse(read(path))).map((field) => `${path}: ${field}`))).toEqual([]);

    const guide = JSON.parse(read(`${GUIDES}/corne-classic.json`));
    expect(check({ ...guide, tags: ["分割", "ホットスワッブ"] })).toEqual(["tags.1"]);
    expect(check({ ...guide, desc: "x" })).toEqual(["desc"]);
    expect(check({ ...guide, url: "example.com", addedAt: "2026/1/1" })).toEqual(["url", "addedAt"]);
    expect(check({ ...guide, descriptionEn: undefined })).toEqual(["descriptionEn"]);
  });

  it("サイト内ガイドの guide.yaml はすべて通り、書き間違いは見つかる", () => {
    const check = checker("schemas/native-guide.schema.json");
    expect(natives.flatMap((path) => check(parse(read(path))).map((field) => `${path}: ${field}`))).toEqual([]);

    const guide = parse(read(natives[0]));
    expect(check({ ...guide, status: "public" })).toEqual(["status"]);
    expect(check({ ...guide, hardwear: "rev1" })).toEqual(["hardwear"]);
  });

  it("どの項目にも、エディタに出す説明がある", () => {
    const { properties } = JSON.parse(read("schemas/guide.schema.json")) as { properties: Record<string, { description?: string }> };
    expect(Object.entries(properties).filter(([, { description }]) => !description).map(([key]) => key)).toEqual([]);
  });

  it("VS Code の設定が、すべてのガイドにスキーマを関連付ける", () => {
    const settings = JSON.parse(read(".vscode/settings.json")) as { "json.schemas": { fileMatch: string[]; url: string }[]; "yaml.schemas": Record<string, string> };
    const json = settings["json.schemas"].find((s) => s.url === "./schemas/guide.schema.json")!;
    expect(guides.filter((path) => !json.fileMatch.some((glob) => matchesGlob(`/${path}`, glob)))).toEqual([]);
    const yaml = settings["yaml.schemas"]["./schemas/native-guide.schema.json"];
    expect(natives.filter((path) => !matchesGlob(path, yaml))).toEqual([]);
  });
});

describe("タグの対応表", () => {
  it("絞り込みに使うタグがすべてあり、英語の表記が重ならない", () => {
    expect([...FACET_TAGS].filter((tag) => !TAG_EN.has(tag))).toEqual([]);
    expect(new Set(TAG_EN.values()).size).toBe(TAG_EN.size);
  });
});
