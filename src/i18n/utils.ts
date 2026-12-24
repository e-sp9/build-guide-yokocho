import { ui, defaultLocale, type Locale, type UiKey } from "./ui";

export function getLangFromUrl(url: URL): Locale {
  const [, lang] = url.pathname.split("/");
  if (lang in ui) return lang as Locale;
  return defaultLocale;
}

export function useTranslations(lang: Locale) {
  return function t(key: UiKey): string {
    return ui[lang][key] ?? ui[defaultLocale][key];
  };
}

/** "{total} 件" のようなテンプレートに値を埋め込む */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

export function getLocalePath(lang: Locale, path: string = "/"): string {
  if (lang === defaultLocale) return path;
  return `/${lang}${path}`;
}

export function guidePath(lang: Locale, id: string): string {
  return getLocalePath(lang, `/guides/${id}/`);
}

export function siteOgPath(lang: Locale): string {
  return getLocalePath(lang, "/og.png");
}

export function guideOgPath(lang: Locale, id: string): string {
  return lang === "ja" ? `/og/${id}.png` : `/og/en/${id}.png`;
}

export function getAlternateLang(lang: Locale): Locale {
  return lang === "ja" ? "en" : "ja";
}

export function getAlternateLocalePath(lang: Locale, pathname: string): string {
  const alternateLang = getAlternateLang(lang);

  if (alternateLang === defaultLocale) {
    return pathname.replace(new RegExp(`^/${lang}(?=/|$)`), "") || "/";
  }

  return pathname === "/" ? `/${alternateLang}/` : `/${alternateLang}${pathname}`;
}
