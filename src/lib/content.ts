/** Astro のページから使うデータ取得ヘルパー（ビルド時のみ）。 */
import { getCollection } from "astro:content";
import { buildTagDictionary, sortByNewest } from "./guides";
import type { GuideRecord, TagInfo } from "./guides";

let cache: Promise<GuideRecord[]> | undefined;

export function getGuides(): Promise<GuideRecord[]> {
  cache ??= getCollection("guides").then((entries) =>
    sortByNewest(entries.map((entry) => ({ id: entry.id, ...entry.data })))
  );
  return cache;
}

export async function getTagDictionary(): Promise<TagInfo[]> {
  return buildTagDictionary(await getGuides());
}
