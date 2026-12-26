/** サーバー → ブラウザへ渡す検索 UI の設定（ラベル・ファセット定義など）。 */
import { FACET_GROUPS } from "./facets";
import type { FacetGroupId } from "./facets";
import { featureTags } from "./guides";
import type { ClientPayload } from "./guides";
import type { CardLabels } from "./render-card";
import type { PagerLabels } from "./render-pager";
import { PAGE_SIZE } from "./site";
import type { Locale } from "../i18n/ui";
import { getLocalePath, useTranslations } from "../i18n/utils";

export type BrowserConfig = {
  lang: Locale;
  dataSrc: string;
  pageSize: number;
  basePath: string;
  guideBase: string;
  cardLabels: CardLabels;
  pagerLabels: PagerLabels;
  text: {
    summary: string;
    shuffled: string;
    summaryFiltered: string;
    summaryEmpty: string;
    remove: string;
    shop: string;
    loadingData: string;
    loadErrorSummary: string;
  };
  facets: { id: FacetGroupId; label: string; options: { value: string; label: string }[] }[];
  featureTags: { key: string; label: string }[];
};

export function dataPath(lang: Locale): string {
  return `/data/guides-${lang}.json`;
}

export function cardLabels(lang: Locale): CardLabels {
  const t = useTranslations(lang);
  return {
    newTab: t("a11y.newTab"),
    shops: t("card.shops"),
  };
}

export function buildBrowserConfig(lang: Locale, payload: ClientPayload): BrowserConfig {
  const t = useTranslations(lang);
  return {
    lang,
    dataSrc: dataPath(lang),
    pageSize: PAGE_SIZE,
    basePath: getLocalePath(lang, "/"),
    guideBase: getLocalePath(lang, "/guides/"),
    cardLabels: cardLabels(lang),
    pagerLabels: {
      prev: t("pager.prev"),
      next: t("pager.next"),
      page: t("pager.page"),
      status: t("pager.status"),
    },
    text: {
      summary: t("browser.summary"),
      shuffled: t("browser.shuffled"),
      summaryFiltered: t("browser.summaryFiltered"),
      summaryEmpty: t("browser.summaryEmpty"),
      remove: t("browser.remove"),
      shop: t("browser.shop"),
      loadingData: t("browser.loadingData"),
      loadErrorSummary: t("browser.loadErrorSummary"),
    },
    facets: FACET_GROUPS.map((g) => ({
      id: g.id,
      label: g.label[lang],
      options: g.options.map((o) => ({ value: o.value, label: o.label[lang] })),
    })),
    featureTags: featureTags(payload.tags).map((tag) => ({
      key: tag.key,
      label: lang === "en" ? tag.en : tag.ja,
    })),
  };
}
