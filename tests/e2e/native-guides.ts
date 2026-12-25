/** サイト内ガイドの期待値を guide.yaml と本文から作る。ガイドを足しても、テストを書き足さなくてよい。 */
import { readdirSync, readFileSync } from "node:fs";
import type { Locale } from "../../src/i18n/ui";
import { guideContents, sectionRoles } from "../../src/lib/native-guide/contents";
import { expandGuide, parseGuideMdx } from "../../src/lib/native-guide/expand";
import { textOf, walk } from "../../src/lib/native-guide/mdast";
import { parseGuideYaml } from "../../src/lib/native-guide/yaml";

const ROOT = "src/content/native-guides";
export const NATIVE_IDS = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

export function expected(id: string, lang: Locale) {
  const guide = parseGuideYaml(readFileSync(`${ROOT}/${id}/guide.yaml`, "utf8")).data!;
  const tree = parseGuideMdx(readFileSync(`${ROOT}/${id}/${lang}.mdx`, "utf8"));
  const { outline } = expandGuide(tree, guide, lang);
  const headings = outline.sections.map(({ id: slug, depth, text }) => ({ slug, depth, text }));
  const text = (value: string) => value.replace(/\s+/g, " ").trim();
  return {
    guide,
    contents: guideContents(guide, headings, sectionRoles(outline), lang),
    sections: outline.sections,
    figures: outline.figures.map((f) => ({ ...f, ...guide.figures[f.id] })),
    tables: [...walk(tree)].filter((n) => n.type === "table").map((t) => t.children!.map((r) => r.children!.map((c) => text(textOf(c))))),
  };
}
