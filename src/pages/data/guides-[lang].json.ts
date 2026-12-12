import type { APIRoute, GetStaticPaths } from "astro";
import { getGuides } from "../../lib/content";
import { buildClientPayload } from "../../lib/guides";
import type { Locale } from "../../i18n/ui";

export const prerender = true;

export const getStaticPaths = (() => [{ params: { lang: "ja" } }, { params: { lang: "en" } }]) satisfies GetStaticPaths;

/** 検索・絞り込み用のガイドデータ（言語別）。 */
export const GET: APIRoute = async ({ params }) => {
  const lang = params.lang as Locale;
  const payload = buildClientPayload(await getGuides(), lang);
  return new Response(JSON.stringify(payload), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
