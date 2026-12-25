/** サイト内ガイドの本文を、横断検索の索引に載せる節ごとの文章に分ける。最初の見出しより前は「概要」の節にする。 */
import type { Locale } from "../../i18n/ui";
import type { PaletteSection } from "../palette";
import { OVERVIEW } from "./contents";
import { expandGuide, parseGuideMdx, type Section } from "./expand";
import { textOf, type MdNode } from "./mdast";
import type { NativeGuide } from "./schema";

const BLOCKS = new Set(["paragraph", "tableCell", "figcaption", "code"]);

/** 段落やセルの切れ目を空白にして、語がつながらないようにする。 */
function blocksOf(node: MdNode): string[] {
  if (BLOCKS.has(node.type)) return [textOf(node)];
  return (node.children ?? []).flatMap(blocksOf);
}

export function paletteSections(id: string, guide: NativeGuide, texts: Record<Locale, string>, lang: Locale): PaletteSection[] {
  const read = (l: Locale) => {
    const tree = parseGuideMdx(texts[l]);
    const { outline } = expandGuide(tree, guide, l);
    const bodies: string[][] = [[]];
    for (const node of tree.children!) {
      if (node.type === "heading") bodies.push([]);
      else bodies.at(-1)!.push(...blocksOf(node));
    }
    const sections: Pick<Section, "id" | "text" | "step">[] = [{ id: "guide", text: OVERVIEW[l] }, ...outline.sections];
    return { sections, bodies };
  };
  const [shown, other] = [read(lang), read(lang === "ja" ? "en" : "ja")];
  return shown.sections.map(({ id: anchor, text, step }, i) => {
    const alternate = other.sections[i].text;
    return {
      guide: id, anchor, step,
      heading: lang === "ja" ? { ja: text, en: alternate } : { ja: alternate, en: text },
      body: shown.bodies[i].map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean).join(" "),
    };
  });
}
