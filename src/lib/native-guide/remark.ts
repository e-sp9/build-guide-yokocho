/** MDX のビルドに guide.yaml を差し込む remark プラグイン。検査で見つかる誤りはビルドも止める。 */
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { sectionRoles } from "./contents";
import { expandGuide } from "./expand";
import { matchesFigure } from "./image";
import type { Finding } from "./issue";
import type { MdNode } from "./mdast";
import { parseGuideYaml } from "./yaml";

export const isNativeGuidePath = (path: string | undefined) =>
  !!path && /\/native-guides\/[^/]+\/(ja|en)\.mdx$/.test(path.replaceAll("\\", "/"));

function stopOn(findings: Finding[], file: string) {
  const errors = findings.filter((f) => f.level !== "warning");
  if (!errors.length) return;
  const [first] = errors;
  const rest = errors.length > 1 ? `（ほか ${errors.length - 1} 件）` : "";
  const error = new Error(`${file}:${first.line} [${first.code}] ${first.message}${rest}\n${first.fix}\npnpm guide:validate ですべての指摘を確認できます。`);
  throw Object.assign(error, { line: first.line, column: 1 });
}

type AstroFile = { path: string; data: { astro?: { frontmatter?: Record<string, unknown> } } };

export function remarkNativeGuide() {
  return (tree: MdNode, file: AstroFile) => {
    if (!isNativeGuidePath(file.path)) return;
    const dir = dirname(file.path);
    const yaml = join(dir, "guide.yaml");
    const { data, findings } = parseGuideYaml(readFileSync(yaml, "utf8"));
    stopOn(findings, yaml);
    const lang = basename(file.path, ".mdx") === "ja" ? "ja" : "en";
    const valid = new Map<string, boolean>();
    const { outline, findings: problems } = expandGuide(tree, data, lang, {
      spotsValid(id) {
        if (!valid.has(id)) {
          const figure = data!.figures[id];
          const same = matchesFigure(figure, readFileSync(join(dir, "images", figure.file)));
          if (!same) console.warn(`[native-guide] ${figure.file} が変わったため、確かめ直すまで図の座標を使いません`);
          valid.set(id, same);
        }
        return valid.get(id)!;
      },
    });
    stopOn(problems, file.path);
    file.data.astro ??= {};
    file.data.astro.frontmatter = { ...file.data.astro.frontmatter, ...sectionRoles(outline) };
  };
}

/** 開発サーバーで guide.yaml を直したとき、本文にもすぐ反映させる。 */
export const nativeGuideWatch = () => ({
  name: "native-guide-watch",
  enforce: "pre" as const,
  transform(this: { addWatchFile(path: string): void }, _code: string, id: string) {
    if (isNativeGuidePath(id)) this.addWatchFile(join(dirname(id), "guide.yaml"));
  },
});
