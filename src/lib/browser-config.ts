/** サーバー → ブラウザへ渡す検索 UI の設定（ラベル・ファセット定義など）。 */
import { FACET_GROUPS } from "./facets";
import type { FacetGroupId } from "./facets";
import { featureTags } from "./guides";
import type { ClientPayload } from "./guides";
import type { CardLabels } from "./render-card";
import type { PagerLabels } from "./render-pager";
import { FRESH_DAYS, PAGE_SIZE } from "./site";
import type { Locale } from "../i18n/ui";
import { getLocalePath, useTranslations } from "../i18n/utils";

/** 特徴タグのうち最初から見せる数（残りは「すべての特徴タグ」で展開） */
export const VISIBLE_FEATURE_TAGS = 10;

export type BrowserConfig = {
  lang: Locale;
  dataSrc: string;
  pageSize: number;
  freshDays: number;
  basePath: string;
  guideBase: string;
  total: number;
  cardLabels: CardLabels;
  pagerLabels: PagerLabels;
  text: {
    summary: string;
    summaryFiltered: string;
    summaryEmpty: string;
    remove: string;
    shop: string;
    features: string;
    sortRelevance: string;
    loading: string;
    loadingData: string;
    loadErrorSummary: string;
  };
  facets: { id: FacetGroupId; label: string; options: { value: string; label: string }[] }[];
  featureTags: { key: string; label: string; extra: boolean }[];
};

export function dataPath(lang: Locale): string {
  return `/data/guides-${lang}.json`;
}

export function cardLabels(lang: Locale): CardLabels {
  const t = useTranslations(lang);
  return {
    by: t("card.by"),
    openGuide: t("card.openGuide"),
    newTab: t("a11y.newTab"),
    share: t("card.share"),
    copied: t("card.copied"),
    copyFailed: t("card.copyFailed"),
    added: t("card.added"),
    updated: t("card.updated"),
    badgeNew: t("card.badgeNew"),
    badgeUpdated: t("card.badgeUpdated"),
    tags: t("card.tags"),
    shops: t("card.shops"),
  };
}

export function buildBrowserConfig(lang: Locale, payload: ClientPayload): BrowserConfig {
  const t = useTranslations(lang);
  return {
    lang,
    dataSrc: dataPath(lang),
    pageSize: PAGE_SIZE,
    freshDays: FRESH_DAYS,
    basePath: getLocalePath(lang, "/"),
    guideBase: getLocalePath(lang, "/guides/"),
    total: payload.guides.length,
    cardLabels: cardLabels(lang),
    pagerLabels: {
      prev: t("pager.prev"),
      next: t("pager.next"),
      page: t("pager.page"),
      status: t("pager.status"),
    },
    text: {
      summary: t("browser.summary"),
      summaryFiltered: t("browser.summaryFiltered"),
      summaryEmpty: t("browser.summaryEmpty"),
      remove: t("browser.remove"),
      shop: t("browser.shop"),
      features: t("browser.features"),
      sortRelevance: t("browser.sort.relevance"),
      loading: t("browser.loading"),
      loadingData: t("browser.loadingData"),
      loadErrorSummary: t("browser.loadErrorSummary"),
    },
    facets: FACET_GROUPS.map((g) => ({
      id: g.id,
      label: g.label[lang],
      options: g.options.map((o) => ({ value: o.value, label: o.label[lang] })),
    })),
    featureTags: featureTags(payload.tags).map((tag, i) => ({
      key: tag.key,
      label: lang === "en" ? tag.en : tag.ja,
      extra: i >= VISIBLE_FEATURE_TAGS,
    })),
  };
}
