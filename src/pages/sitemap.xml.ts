import type { APIRoute } from "astro";
import { getGuides } from "../lib/content";
import { lastUpdatedOf } from "../lib/guides";
import { SITE_URL } from "../lib/site";

export const prerender = true;

type Entry = { ja: string; en: string; lastmod?: string; priority: string; changefreq: string };

function urlBlock(loc: string, e: Entry): string {
  return `  <url>
    <loc>${new URL(loc, SITE_URL).href}</loc>
    <xhtml:link rel="alternate" hreflang="ja" href="${new URL(e.ja, SITE_URL).href}" />
    <xhtml:link rel="alternate" hreflang="en" href="${new URL(e.en, SITE_URL).href}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${new URL(e.ja, SITE_URL).href}" />
${e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>\n` : ""}    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`;
}

export const GET: APIRoute = async () => {
  const guides = await getGuides();
  const lastUpdated = lastUpdatedOf(guides);
  const entries: Entry[] = [
    { ja: "/", en: "/en/", lastmod: lastUpdated, priority: "1.0", changefreq: "daily" },
    { ja: "/guides/", en: "/en/guides/", lastmod: lastUpdated, priority: "0.8", changefreq: "weekly" },
    ...guides.map((g) => ({
      ja: `/guides/${g.id}/`,
      en: `/en/guides/${g.id}/`,
      lastmod: g.updatedAt ?? g.addedAt,
      priority: "0.7",
      changefreq: "monthly",
    })),
  ];
  const body = entries.flatMap((e) => [urlBlock(e.ja, e), urlBlock(e.en, e)]).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${body}
</urlset>
`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } }
  );
};
