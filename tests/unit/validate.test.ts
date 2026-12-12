import { describe, expect, it } from "vitest";
import { formatGuideJson } from "../../src/lib/guide-format";
import { normalizeUrl, validateGuides } from "../../src/lib/validate";
import type { GuideFile } from "../../src/lib/validate";

const TODAY = "2026-12-12";

const valid = {
  name: "Corne Classic",
  designer: "foostan",
  description: "3x6カラムスタッガード+3キーの分割キーボード。",
  descriptionEn: "A 3x6 column-staggered split keyboard.",
  url: "https://github.com/foostan/crkbd",
  tags: ["分割", "40%", "カラムスタッガード", "MX互換"],
  tagsEn: ["split", "40%", "column-staggered", "MX-compatible"],
  shopLinks: [],
  addedAt: "2026-04-12",
};

const file = (name: string, data: unknown): GuideFile => ({
  file: name,
  raw: typeof data === "string" ? data : formatGuideJson(data as Record<string, unknown>),
});
const run = (files: GuideFile[]) => validateGuides(files, { today: TODAY, checkFormat: true });
const errors = (files: GuideFile[]) => run(files).issues.filter((i) => i.level === "error");
const warnings = (files: GuideFile[]) => run(files).issues.filter((i) => i.level === "warning");

describe("validateGuides", () => {
  it("正しいエントリはエラーなし", () => {
    expect(errors([file("corne-classic.json", valid)])).toEqual([]);
  });

  it("必須項目の欠落を検出する", () => {
    const { name: _n, ...noName } = valid;
    const e = errors([file("x.json", noName)]);
    expect(e.some((i) => i.field === "name")).toBe(true);
  });

  it("日付の形式・実在・未来日・順序を検出する", () => {
    expect(errors([file("a.json", { ...valid, addedAt: "2026/04/12" })]).some((i) => i.field === "addedAt")).toBe(true);
    expect(errors([file("b.json", { ...valid, addedAt: "2026-02-30" })]).some((i) => i.field === "addedAt")).toBe(true);
    expect(errors([file("c.json", { ...valid, addedAt: "2027-01-01" })]).some((i) => i.message.includes("未来"))).toBe(true);
    expect(errors([file("d.json", { ...valid, updatedAt: "2026-01-01" })]).some((i) => i.field === "updatedAt")).toBe(true);
  });

  it("URL の形式を検証する", () => {
    expect(errors([file("a.json", { ...valid, url: "github.com/foo" })]).some((i) => i.field === "url")).toBe(true);
    expect(errors([file("b.json", { ...valid, url: "ftp://example.com/x" })]).some((i) => i.field === "url")).toBe(true);
    expect(warnings([file("c.json", { ...valid, url: "http://example.com/x" })]).some((i) => i.message.includes("https"))).toBe(true);
    expect(
      warnings([file("d.json", { ...valid, url: "https://example.com/x?utm_source=x" })]).some((i) => i.message.includes("トラッキング"))
    ).toBe(true);
  });

  it("説明文の文字数とプレースホルダを検出する", () => {
    expect(errors([file("a.json", { ...valid, description: "あ".repeat(281) })]).some((i) => i.field === "description")).toBe(true);
    expect(errors([file("b.json", { ...valid, description: "TODO: 書く" })]).length).toBeGreaterThan(0);
  });

  it("英語版の欠落・タグ数の不一致を検出する", () => {
    const { descriptionEn: _d, ...noEn } = valid;
    expect(errors([file("a.json", noEn)]).some((i) => i.field === "descriptionEn")).toBe(true);
    expect(errors([file("b.json", { ...valid, tagsEn: ["split"] })]).some((i) => i.field === "tagsEn")).toBe(true);
  });

  it("未知のキー（打ち間違い）を検出する", () => {
    expect(errors([file("a.json", { ...valid, shoplinks: [] })]).length).toBeGreaterThan(0);
  });

  it("ファイル名（ID）の形式を検証する", () => {
    expect(errors([file("Corne_Classic.json", valid)]).some((i) => i.message.includes("ファイル名"))).toBe(true);
  });

  it("壊れた JSON を検出する", () => {
    expect(errors([{ file: "a.json", raw: "{ name: " }]).some((i) => i.message.includes("JSON"))).toBe(true);
  });

  it("同じ名前・同じ URL の重複はエラー、URL だけの共有は警告", () => {
    const dup = errors([file("a.json", valid), file("b.json", { ...valid, url: "https://github.com/foostan/crkbd/" })]);
    expect(dup.filter((i) => i.message.includes("同じ名前・同じ URL"))).toHaveLength(2);

    const shared = warnings([file("a.json", valid), file("b.json", { ...valid, name: "Corne Chocolate" })]);
    expect(shared.some((i) => i.message.includes("URL を共有"))).toBe(true);
  });

  it("タグの英語表記の揺れを警告する", () => {
    const w = warnings([
      file("a.json", valid),
      file("b.json", { ...valid, name: "B", url: "https://example.com/b" }),
      file("c.json", { ...valid, name: "C", url: "https://example.com/c", tagsEn: ["Split", "40%", "column-staggered", "MX-compatible"] }),
    ]);
    expect(w.some((i) => i.file === "c.json" && i.field === "tagsEn")).toBe(true);
  });

  it("書式の揺れを警告する", () => {
    const raw = JSON.stringify(valid);
    expect(warnings([{ file: "a.json", raw }]).some((i) => i.message.includes("書式"))).toBe(true);
  });

  it("サイト内画像パスの存在を確認する", () => {
    const r = validateGuides([file("a.json", { ...valid, image: "/images/a.png", imageAlt: "a" })], {
      today: TODAY,
      publicFileExists: () => false,
    });
    expect(r.issues.some((i) => i.level === "error" && i.field === "image")).toBe(true);
  });
});

describe("normalizeUrl", () => {
  it("末尾スラッシュ・www・#・utm を無視する", () => {
    expect(normalizeUrl("https://www.example.com/a/?utm_source=x#top")).toBe(normalizeUrl("http://example.com/a"));
    expect(normalizeUrl("https://example.com/a?b=1")).not.toBe(normalizeUrl("https://example.com/a?b=2"));
  });
});
