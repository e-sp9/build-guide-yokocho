import { describe, expect, it } from "vitest";
import { formatGuideJson } from "../../src/lib/guide-format";
import { isImageRef, isSafeSitePath, nativeGuideSchema } from "../../src/lib/guide-schema";
import { findDuplicates, normalizeUrl, planFormatFixes, validateGuides } from "../../src/lib/validate";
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
    expect(errors([file("e.json", { ...valid, url: "https:///github.com/foo" })]).some((i) => i.field === "url")).toBe(true);
    expect(errors([file("f.json", { ...valid, url: "https://" })]).some((i) => i.field === "url")).toBe(true);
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

describe("画像の指定", () => {
  it("ホスト付きの https URL と、public/ 配下の画像パスだけを受け付ける", () => {
    expect(isImageRef("https://example.com/a.jpg")).toBe(true);
    expect(isImageRef("https://cdn.example.com/img?id=1")).toBe(true);
    expect(isImageRef("/images/guides/corne.webp")).toBe(true);
    for (const bad of [
      "https://",
      "https:///a.png",
      "https://localhost/a.png",
      "http://example.com/a.png",
      "https://user:pass@example.com/a.png",
      "javascript:alert(1)",
      "/../package.json",
      "/images/../../package.json",
      "/images/./a.png",
      "//evil.example.com/a.png",
      "/images\\a.png",
      "/images/%2e%2e/a.png",
      "/images/a.png?x=1",
      "/images/a.txt",
      "images/a.png",
    ]) {
      expect(isImageRef(bad), bad).toBe(false);
    }
  });

  it("スキーマでも不正な画像指定はエラーになる", () => {
    for (const image of ["https://", "/../package.json"]) {
      expect(errors([file("a.json", { ...valid, image, imageAlt: "a" })]).some((i) => i.field === "image"), image).toBe(true);
    }
  });

  it("サイト内パスの形式", () => {
    expect(isSafeSitePath("/og/corne.png")).toBe(true);
    expect(isSafeSitePath("/og//corne.png")).toBe(false);
    expect(isSafeSitePath("/")).toBe(false);
  });
});

describe("書式の自動修正（--fix）", () => {
  const messy = JSON.stringify(valid);

  it("指定したファイルだけを対象にする", () => {
    const plan = planFormatFixes(
      [
        { file: "a.json", raw: messy },
        { file: "b.json", raw: messy },
      ],
      ["a.json"]
    );
    expect(plan.fixes.map((f) => f.file)).toEqual(["a.json"]);
    expect(plan.fixes[0].output).toBe(formatGuideJson(valid));
  });

  it("JSON が壊れている・スキーマに合わないファイルは書き換えない", () => {
    const plan = planFormatFixes([
      { file: "broken.json", raw: "{ name: " },
      { file: "bad-shop.json", raw: JSON.stringify({ ...valid, shopLinks: ["遊舎工房"] }) },
      { file: "ok.json", raw: messy },
    ]);
    expect(plan.fixes.map((f) => f.file)).toEqual(["ok.json"]);
    expect(plan.skipped.map((s) => s.file).sort()).toEqual(["bad-shop.json", "broken.json"]);
  });

  it("想定外の型の shopLinks を 1 文字ずつのオブジェクトに壊さない", () => {
    const out = formatGuideJson({ ...valid, shopLinks: ["abc"] });
    expect(JSON.parse(out).shopLinks).toEqual(["abc"]);
    expect(out).not.toContain('"0"');
  });

  it("書式が揃っているファイルは変更しない", () => {
    expect(planFormatFixes([{ file: "a.json", raw: formatGuideJson(valid) }]).fixes).toEqual([]);
  });
});

describe("findDuplicates（guide:new の重複判定）", () => {
  const existing = [
    { file: "alpha.json", name: "Alpha", url: "https://example.com/alpha" },
    { file: "beta.json", name: "Beta", url: "https://example.com/shared" },
  ];

  it("名前と URL が別々のガイドで一致しても『同じ名前・同じ URL』とはみなさない", () => {
    const d = findDuplicates({ id: "new-one", name: "Alpha", url: "https://example.com/shared/" }, existing);
    expect(d).toEqual([
      { file: "alpha.json", reasons: ["name"] },
      { file: "beta.json", reasons: ["url"] },
    ]);
    expect(d.some((x) => x.reasons.includes("name") && x.reasons.includes("url"))).toBe(false);
  });

  it("同じガイドで名前と URL が一致すれば両方の理由を返す", () => {
    const d = findDuplicates({ id: "x", name: "ALPHA", url: "http://www.example.com/alpha#top" }, existing);
    expect(d).toEqual([{ file: "alpha.json", reasons: ["name", "url"] }]);
  });

  it("ID の一致は大文字小文字を区別せずに検出する", () => {
    expect(findDuplicates({ id: "Beta", name: "Other", url: "https://example.com/o" }, existing)).toEqual([
      { file: "beta.json", reasons: ["id"] },
    ]);
  });

  it("一致しなければ空", () => {
    expect(findDuplicates({ id: "gamma", name: "Gamma", url: "https://example.com/gamma" }, existing)).toEqual([]);
  });
});

describe("サイト内掲載", () => {
  const native = { ...valid, native: true, url: "https://yokocho.build/guides/x/" };
  const check = (records: GuideFile[], paths = ["x/ja.md", "x/en.md"]) =>
    validateGuides(records, { today: TODAY, nativeFiles: new Set(paths), checkFormat: true }).issues;

  it("日英原稿がそろい、native が url の次にあれば書式も含めて合格する", () => {
    const record = file("x.json", native);
    expect(record.raw).toContain('"url": "https://yokocho.build/guides/x/",\n  "native": true,\n  "tags":');
    expect(check([record])).toEqual([]);
    expect(planFormatFixes([file("x.json", JSON.stringify(native))]).fixes[0].output).toBe(record.raw);
  });

  it("native は true または省略に限る", () => {
    for (const value of [false, "true", 1, null]) {
      expect(errors([file("x.json", { ...valid, native: value })])).toContainEqual(expect.objectContaining({ field: "native" }));
    }
  });

  it("自サイトの URL を native に限定し、登録 ID と完全一致させる", () => {
    for (const record of [
      { ...native, url: valid.url }, { ...native, url: native.url + "#intro" },
      { ...native, url: "https://yokocho.build/guides/y/" }, { ...valid, url: native.url },
    ]) expect(errors([file("x.json", record)])).toContainEqual(expect.objectContaining({ field: "url" }));
  });

  it.each(["ja", "en"])("%s のみの掲載を拒否する", (lang) => {
    expect(check([file("x.json", native)], [`x/${lang}.md`])).toEqual([expect.objectContaining({ level: "error", field: "native" })]);
  });

  it("未登録または外部ガイドの本文を検出する", () => {
    for (const entries of [[], [file("x.json", valid)]]) {
      expect(check(entries, ["x/ja.md"])).toEqual([expect.objectContaining({ level: "error", field: "native", file: "x.json" })]);
    }
  });

  it("本文の版と公開状態を検証する", () => {
    const meta = { title: "Guide", hardware: "R1", status: "prototype" };
    for (const status of ["prototype", "released"]) expect(nativeGuideSchema.safeParse({ ...meta, status }).success).toBe(true);
    for (const change of [{ title: " " }, { hardware: "" }, { status: "draft" }, { updatedAt: TODAY }]) {
      expect(nativeGuideSchema.safeParse({ ...meta, ...change }).success).toBe(false);
    }
  });
});
