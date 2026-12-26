/** 書き出した全ページで、外部のリンクだけが新しいタブで開くことを確かめる。 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SITE = "https://yokocho.build";
const dist = join(import.meta.dirname, "../../dist");
const pages = readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".html"));

type Link = { page: string; href: string; target?: string; rel: string[] };

function linksOf(page: string): Link[] {
  // スクリプトの中の文字列は、リンクとして数えない。
  const html = readFileSync(join(dist, page), "utf8").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  return [...html.matchAll(/<a(?=\s)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)].flatMap(([, source]) => {
    const attributes = new Map([...source.matchAll(/([^\s=]+)(?:=(?:"([^"]*)"|'([^']*)'|(\S+)))?/g)]
      .map(([, name, ...values]) => [name.toLowerCase(), values.find((v) => v !== undefined) ?? ""]));
    const href = attributes.get("href")?.replaceAll("&amp;", "&");
    if (href === undefined) return [];
    return [{ page, href, target: attributes.get("target"), rel: attributes.get("rel")?.split(/\s+/) ?? [] }];
  });
}

const isExternal = ({ href }: Link) => {
  const url = new URL(href, SITE);
  return /^https?:$/.test(url.protocol) && url.origin !== SITE;
};
const links = pages.flatMap(linksOf);
const external = links.filter(isExternal);
const internal = links.filter((link) => !isExternal(link));
/** 失敗したときに全ページ分を出さず、件数と最初の数件だけを見せる。 */
const report = (found: Link[]) => ({ count: found.length, first: found.slice(0, 5) });

describe("リンクの開き方", () => {
  it("一覧、詳細、サイト内ガイドのどのページからも、両方の種類のリンクを読み取れている", () => {
    for (const page of ["index.html", "en/index.html", "guides/index.html", "en/guides/index.html", "guides/omnis/index.html", "en/guides/omnis/index.html"]) {
      expect(external.some((link) => link.page === page), `${page} の外部リンク`).toBe(true);
      expect(internal.some((link) => link.page === page), `${page} のサイト内のリンク`).toBe(true);
    }
  });

  it("外部のリンクは、すべて新しいタブで開き、rel に noopener と noreferrer を持つ", () => {
    expect(report(external.filter(({ target, rel }) =>
      target !== "_blank" || !rel.includes("noopener") || !rel.includes("noreferrer")))).toEqual({ count: 0, first: [] });
  });

  it("ページ内とサイト内のリンクは、すべて同じタブで開く", () => {
    expect(report(internal.filter(({ target }) => target !== undefined))).toEqual({ count: 0, first: [] });
  });
});
