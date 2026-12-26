/** Markdown と MDX の本文で、外部のリンクを新しいタブで開く。ページ内とサイト内のリンクは変えない。 */
import { useTranslations } from "../i18n/utils";
import { textOf } from "./native-guide/mdast";
import { SITE_URL } from "./site";

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };

export function isExternalUrl(href: string): boolean {
  if (!URL.canParse(href, SITE_URL)) return false;
  const { protocol, origin } = new URL(href, SITE_URL);
  return /^https?:$/.test(protocol) && origin !== SITE_URL;
}

export function rehypeExternalLinks() {
  return (tree: Node, file: { path?: string }) => {
    const en = /[\\/]en\.mdx?$/.test(file.path ?? "");
    const newTab = useTranslations(en ? "en" : "ja")("a11y.newTab");
    const visit = (node: Node) => {
      const { properties } = node;
      if (node.tagName === "a" && typeof properties?.href === "string" && isExternalUrl(properties.href)) {
        const rel = [properties.rel ?? []].flat().join(" ").split(/\s+/).filter(Boolean);
        properties.target = "_blank";
        properties.rel = [...new Set([...rel, "noopener", "noreferrer"])];
        // 本文の文字は増やさず、読み上げる名前にだけ書き添える。
        properties.ariaLabel = `${properties.ariaLabel ?? textOf(node)}${en ? " " : ""}${newTab}`;
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
