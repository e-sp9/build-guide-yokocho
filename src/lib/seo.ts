/** 構造化データ（JSON-LD）の生成。 */
import type { GuideRecord } from "./guides";
import { SITE_URL } from "./site";
import type { Locale } from "../i18n/ui";
import { getLocalePath, guidePath, useTranslations } from "../i18n/utils";

export function websiteJsonLd(lang: Locale) {
  const t = useTranslations(lang);
  const home = new URL(getLocalePath(lang, "/"), SITE_URL).href;
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: t("meta.siteName"),
    alternateName: "build guide yokocho",
    url: home,
    inLanguage: lang,
    description: t("meta.description"),
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${home}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

export function guideJsonLd(guide: GuideRecord, lang: Locale) {
  const t = useTranslations(lang);
  const home = new URL(getLocalePath(lang, "/"), SITE_URL).href;
  const pageUrl = new URL(guidePath(lang, guide.id), SITE_URL).href;
  const description = lang === "en" && guide.descriptionEn ? guide.descriptionEn : guide.description;
  const keywords = lang === "en" && guide.tagsEn ? guide.tagsEn : guide.tags;
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: t("meta.siteName"), item: home },
        { "@type": "ListItem", position: 2, name: t("detail.guides"), item: new URL(getLocalePath(lang, "/guides/"), SITE_URL).href },
        { "@type": "ListItem", position: 3, name: guide.name, item: pageUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      url: pageUrl,
      name: guide.name,
      inLanguage: lang,
      datePublished: guide.addedAt,
      dateModified: guide.updatedAt ?? guide.addedAt,
      isPartOf: { "@type": "WebSite", name: t("meta.siteName"), url: home },
      mainEntity: {
        "@type": "TechArticle",
        headline: `${guide.name} build guide`,
        name: guide.name,
        url: guide.native ? pageUrl : guide.url,
        ...(guide.native ? { inLanguage: lang } : {}),
        description,
        keywords: keywords.join(", "),
        author: { "@type": "Person", name: guide.designer },
        ...(guide.image ? { image: guide.image.startsWith("/") ? new URL(guide.image, SITE_URL).href : guide.image } : {}),
      },
    },
  ];
}
