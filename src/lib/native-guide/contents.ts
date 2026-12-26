/** 目次・近道・ネジの早見表。見出しの文言ではなく、guide.yaml の値と節の ID から組み立てる。 */
import type { Locale } from "../../i18n/ui";
import type { Outline } from "./expand";
import { insertTotal, screwTotals, type NativeGuide } from "./schema";

/** 本文を展開したときに分かる、節の役割。remark から Astro の部品へ渡す。 */
export type SectionRoles = {
  sections: { id: string; phase?: string; step?: string }[];
  prepOwners: Record<string, string>;
  /** 長さ別ネジ集計表を置いた節。 */
  screwsSection?: string;
};
export const sectionRoles = ({ sections, tables, figures }: Outline): SectionRoles => ({
  sections: sections.map(({ id, phase, step }) => ({ id, phase, step })),
  prepOwners: Object.fromEntries([
    ...sections.flatMap((s) => s.prep ? [[s.id, s.prep]] : []),
    ...figures.flatMap((f) => f.section?.prep ? [[`figure-${f.id}`, f.section.prep]] : []),
  ]),
  screwsSection: tables.find((t) => t.of === "screws")?.section?.id,
});

/** 最初の見出しより前の部分。ページでは #guide に当たる。 */
export const OVERVIEW: Record<Locale, string> = { ja: "概要", en: "Overview" };

export type Entry = { depth: number; slug: string; text: string; phase?: string; step?: string };

export function guideContents(guide: NativeGuide, headings: readonly { depth: number; slug: string; text: string }[], roles: SectionRoles, lang: Locale) {
  const ja = lang === "ja";
  const index: Entry[] = [
    { depth: 2, slug: "guide", text: OVERVIEW[lang] },
    ...headings.map((h) => ({ ...h, ...roles.sections.find((s) => s.id === h.slug) })),
  ];
  const at = (slug: string | undefined) => index.find((h) => h.slug === slug);
  const [stop, screws, parts, troubleshooting] = [guide.sections.stop, roles.screwsSection, guide.sections.parts, guide.sections.troubleshooting].map(at);
  const totals = screwTotals(guide);
  const extra = new Set(guide.routes.flatMap((r) => r.include));
  return {
    index,
    parts,
    prepOwners: roles.prepOwners,
    inserts: guide.sections.inserts ? { slug: guide.sections.inserts, total: insertTotal(guide) } : undefined,
    /** 左の目次。章と、作業中によく開く節だけを並べる。 */
    rail: index.filter((h) => h.depth === 2 || (!guide.routes.length && [screws, stop, troubleshooting].includes(h))),
    /** 狭い画面で上に並べる近道。 */
    preparation: index.filter((h) => extra.has(h.slug)),
    quick: [
      { heading: stop, label: ja ? "停止点" : "Stop" },
      { heading: screws, label: ja ? "ネジ" : "Screws" },
      ...index.filter((h) => h.phase && h.depth === 2).map((heading) => ({ heading, label: `P${heading.phase}` })),
    ].flatMap(({ heading, label }) => (heading ? [{ heading, label }] : [])),
    /** ネジ本数の早見表。集計表がどの節にあっても、そこへ案内する。 */
    fasteners: screws && { slug: screws.slug, rows: totals, total: totals.reduce((n, s) => n + s.total, 0) },
  };
}
