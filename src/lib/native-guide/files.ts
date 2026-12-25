/** サイト内ガイドのフォルダを、検査に渡す形で読む。 */
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { GUIDE_FILES, type GuideFiles } from "./check";

export function readGuideFiles(root: string, id: string): GuideFiles {
  const dir = join(root, "src/content/native-guides", id);
  const files: GuideFiles = { id, texts: {}, images: new Map() };
  const images = files.images as Map<string, Uint8Array>;
  const others: string[] = [];
  const names = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory() && f.name !== ".DS_Store");
  for (const file of names) {
    const path = join(file.parentPath, file.name).slice(dir.length + 1).replaceAll("\\", "/");
    const known = GUIDE_FILES.find((name) => name === path);
    // シンボリックリンクの先は、リポジトリの外かもしれないので読まない
    if (!file.isFile()) others.push(path);
    else if (known) files.texts[known] = readFileSync(join(dir, path), "utf8");
    else if (/^images\/[^/]+$/.test(path)) images.set(file.name, readFileSync(join(dir, path)));
    else others.push(path);
  }
  const listing = join(root, "src/content/guides", `${id}.json`);
  if (lstatSync(listing, { throwIfNoEntry: false })?.isFile()) {
    try {
      files.listing = JSON.parse(readFileSync(listing, "utf8"));
    } catch {
      // JSON の誤りは一覧データの検査が知らせる
    }
  }
  return { ...files, others };
}
