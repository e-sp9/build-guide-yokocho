import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";
import type { Locale } from "../../i18n/ui";
import { getGuides } from "../../lib/content";
import { paletteSections } from "../../lib/native-guide/sections";
import { buildPaletteIndex } from "../../lib/palette";

export const prerender = true;

export const getStaticPaths = (() => [{ params: { lang: "ja" } }, { params: { lang: "en" } }]) satisfies GetStaticPaths;

/** 横断検索（⌘K）の索引。検索を開いたときだけ読み込まれる。 */
export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale;
  const texts = new Map((await getCollection("nativeGuideTexts")).map((entry) => [entry.id, entry.body ?? ""]));
  const sections = (await getCollection("nativeGuides")).flatMap(({ id, data }) =>
    paletteSections(id, data, { ja: texts.get(`${id}/ja`)!, en: texts.get(`${id}/en`)! }, lang));
  return new Response(JSON.stringify(buildPaletteIndex(await getGuides(), sections, lang)), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
