import { describe, expect, it } from "vitest";
import { isExternalUrl, rehypeExternalLinks } from "../../src/lib/external-links";

const link = (properties: Record<string, unknown>, ...text: string[]) => ({
  type: "element", tagName: "a", properties,
  // 本文の組版では、単位や型番が span で包まれる。
  children: text.map((value) => ({ type: "element", tagName: "span", properties: {}, children: [{ type: "text", value }] })),
});
/** 段落の中に置いたリンクを変換し、属性を返す。 */
function transform(properties: Record<string, unknown>, path = "/native-guides/slate60/ja.mdx", ...text: string[]) {
  const a = link(properties, ...text);
  rehypeExternalLinks()({ type: "root", children: [{ type: "element", tagName: "p", children: [a] }] }, { path });
  return a.properties;
}

describe("本文の外部リンク", () => {
  it.each(["https://github.com/e-sp9/omnis-keyboard", "http://example.com/", "//example.com/a.svg", "https://omnis-studio.e-sp9.dev/", "https://yokocho.build.example.com/"])("%s は新しいタブで開く", (href) => {
    expect(isExternalUrl(href)).toBe(true);
    expect(transform({ href })).toMatchObject({ href, target: "_blank", rel: ["noopener", "noreferrer"] });
  });

  it.each(["#phase-4-1", "/", "/en/guides/omnis/", "?route=kit#parts", "./#guide", "https://yokocho.build/guides/omnis/", "mailto:a@example.com", "https://"])("%s は変えない", (href) => {
    expect(isExternalUrl(href)).toBe(false);
    expect(transform({ href })).toEqual({ href });
  });

  it.each([["nofollow noopener"], [["nofollow", "noopener"]]])("元の rel（%j）を残し、足りない値だけを加える", (rel) => {
    expect(transform({ href: "https://example.com/", rel }).rel).toEqual(["nofollow", "noopener", "noreferrer"]);
  });

  it("本文の文字は変えず、読み上げる名前で新しいタブを知らせる", () => {
    const href = "https://example.com/";
    expect(transform({ href }, "/native-guides/slate60/ja.mdx", "型紙", "4枚").ariaLabel).toBe("型紙4枚（新しいタブで開きます）");
    expect(transform({ href }, "/native-guides/slate60/en.mdx", "4 templates").ariaLabel).toBe("4 templates (opens in a new tab)");
    expect(transform({ href, ariaLabel: "公式の型紙" }, undefined, "型紙").ariaLabel).toBe("公式の型紙（新しいタブで開きます）");
  });
});
