/** RSS 2.0 フィード（新着ガイド）。 */
import type { GuideRecord } from "./guides";
import { sortByNewest } from "./guides";
import { SITE_URL } from "./site";
import type { Locale } from "../i18n/ui";
import { getLocalePath, guidePath, useTranslations } from "../i18n/utils";
import { escapeHtml } from "./render-card";

const FEED_SIZE = 50;

function rfc822(date: string): string {
  // 掲載日は日付のみなので、日本時間 9:00 として扱う
  return new Date(`${date}T00:00:00Z`).toUTCString();
}

export function buildFeed(guides: readonly GuideRecord[], lang: Locale): string {
  const t = useTranslations(lang);
  const home = new URL(getLocalePath(lang, "/"), SITE_URL).href;
  const self = new URL(getLocalePath(lang, "/feed.xml"), SITE_URL).href;
  const items = sortByNewest([...guides]).slice(0, FEED_SIZE);
  const lastBuild = items[0]?.addedAt;
  const body = items
    .map((g) => {
      const link = new URL(guidePath(lang, g.id), SITE_URL).href;
      const desc = lang === "en" && g.descriptionEn ? g.descriptionEn : g.description;
      const tags = lang === "en" && g.tagsEn ? g.tagsEn : g.tags;
      return `    <item>
      <title>${escapeHtml(`${g.name} — ${g.designer}`)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${rfc822(g.addedAt)}</pubDate>
      <description>${escapeHtml(desc)}</description>
${tags.map((tag) => `      <category>${escapeHtml(tag)}</category>`).join("\n")}
    </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeHtml(t("meta.siteName"))}</title>
    <link>${home}</link>
    <description>${escapeHtml(t("meta.description"))}</description>
    <language>${lang}</language>
${lastBuild ? `    <lastBuildDate>${rfc822(lastBuild)}</lastBuildDate>\n` : ""}    <atom:link href="${self}" rel="self" type="application/rss+xml" />
${body}
  </channel>
</rss>
`;
}
