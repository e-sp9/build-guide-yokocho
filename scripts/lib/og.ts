/**
 * OGP 画像（1200×630）。サイトの一覧と同じ 4 列の罫線に、図面の表題欄のように情報を置く。
 * 画像に出る語はすべて GuideCard / HomeCard に入れ、差分生成の判定にも同じ値を使う。
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import satori, { type Font } from "satori";
import { fillTemplate, useTranslations } from "../../src/i18n/utils";
import type { ClientGuide, ClientPayload } from "../../src/lib/guides";
import { nativeLabel, specLabels } from "../../src/lib/render-card";
import { buildIndex, emptyState, sortGuides } from "../../src/lib/search";
import { SITE_URL } from "../../src/lib/site";
import { wordmarkDots } from "../../src/lib/wordmark";

type Count = { value: number; unit: string };
export type GuideCard = {
  siteName: string;
  name: string;
  designer: string;
  /** 本体のキー数を一意に確認できない機種は null。画像には何も出さない。 */
  keys: Count | null;
  specs: string[];
  status: string | null;
  native: boolean;
};
export type HomeCard = {
  siteName: string;
  heading: string;
  total: Count;
  guides: { name: string; keyCount: number | null; native: boolean }[];
};

const COLUMN = 300;
const INSET = 44;
const CELL = COLUMN - INSET - 20;
const CONTENT = 1200 - INSET * 2;
const HOME_ROWS = 4;
const FOOTER = 84; // X が左下に重ねるドメイン表示の高さ。左側には何も置かない。
const INK = "#111111";
const NATIVE_BG = "#EBEBEA";
const MUTE = "#656565";
const SANS = "Geist, BIZ UDPGothic";
// サイトの罫線（#E2E2DF）は、縮小された白いタイムラインでは紙との境目ごと消えるため少し濃くする。
const RULE = "2px solid #C8C8C3";

const require = createRequire(import.meta.url);
const font = (name: string, file: string, weight: Font["weight"]): Font => ({
  name,
  weight,
  data: readFileSync(require.resolve(`@fontsource/${file}-${weight}-normal.woff`)),
});
const fonts = [
  font("Geist", "geist/files/geist-latin", 500),
  font("Geist", "geist/files/geist-latin-ext", 500),
  font("IBM Plex Mono", "ibm-plex-mono/files/ibm-plex-mono-latin", 400),
  font("BIZ UDPGothic", "biz-udpgothic/files/biz-udpgothic-japanese", 400),
  font("BIZ UDPGothic", "biz-udpgothic/files/biz-udpgothic-japanese", 700),
];

type Style = Record<string, string | number>;
type Element = { type: string; props: Record<string, unknown> };

function box(style: Style, ...children: (Element | string | null | undefined)[]): Element {
  return { type: "div", props: { style: { display: "flex", ...style }, children: children.filter(Boolean) } };
}

// satori は語ごとに字詰め前の幅で並べ、語間が空きすぎる。改行しない空白でつなぎ、一続きに組む。
function text(value: string, fontSize: number, style: Style = {}): Element {
  return box({ fontSize, color: INK, lineHeight: 1.15, whiteSpace: "nowrap", ...style }, value.replaceAll(" ", "\u00a0"));
}

function circles(width: number, height: number, viewBox: string, dots: readonly object[], fill = INK): Element {
  return {
    type: "svg",
    props: { width, height, viewBox, fill, children: dots.map((dot) => ({ type: "circle", props: dot })) },
  };
}

// サイトのドット数字（yokocho-digits.woff2）と同じ 5 × 7 の点。satori は WOFF2 を読めない。
const digits = [
  ["123", "04", "04", "04", "04", "04", "123"],
  ["2", "12", "02", "2", "2", "2", "01234"],
  ["0123", "4", "4", "123", "0", "0", "01234"],
  ["0123", "4", "4", "123", "4", "4", "0123"],
  ["3", "23", "13", "03", "01234", "3", "3"],
  ["01234", "0", "0", "0123", "4", "4", "0123"],
  ["123", "0", "0", "0123", "04", "04", "123"],
  ["01234", "4", "3", "2", "1", "1", "1"],
  ["123", "04", "04", "123", "04", "04", "123"],
  ["123", "04", "04", "1234", "4", "4", "123"],
];

function digitsWidth(value: number, pitch: number): number {
  return (String(value).length * 6 - 1.14) * pitch;
}

function dotNumber(value: number, pitch: number, fill = INK): Element {
  const r = 0.43;
  const dots = [...String(value)].flatMap((digit, i) =>
    digits[Number(digit)].flatMap((row, y) => [...row].map((x) => ({ cx: i * 6 + Number(x) + r, cy: y + r, r })))
  );
  const width = digitsWidth(value, pitch);
  const height = 6.86 * pitch;
  return circles(width, height, `0 0 ${width / pitch} 6.86`, dots, fill);
}

function count({ value, unit }: Count): Element {
  return box(
    { position: "absolute", left: COLUMN * 3 + INSET, bottom: 46, alignItems: "flex-end", gap: 12 },
    dotNumber(value, 7),
    text(unit, 28, { color: MUTE, lineHeight: 1, marginBottom: -3 })
  );
}

const widths = new Map<string, number>();

/** 実際のフォントで一行に組んだ幅。文字サイズ 100 のときの値を返す。 */
async function measure(value: string, style: Style): Promise<number> {
  const key = JSON.stringify([value, style]);
  let width = widths.get(key);
  if (width === undefined) {
    width = 0;
    await satori(text(value, 100, style), {
      fonts, height: 200, embedFont: false,
      onNodeDetected: (node) => { width = node.width; },
    });
    widths.set(key, width);
  }
  return width;
}

/** 幅に収まらないときだけ縮小した文字サイズ。 */
async function fit(value: string, size: number, max: number, style: Style): Promise<number> {
  // どの字も 1em 以下なので、字数だけで収まると分かるものは測らない。
  if ([...value].length * size <= max) return size;
  return Math.min(size, Math.floor(max * 100 / await measure(value, style)));
}

// 欧文は詰めて組み、かな・漢字は長音が隣の字に触れないよう詰めない。
const nameStyle = (value: string) => ({
  fontFamily: SANS, fontWeight: 700, letterSpacing: /[\u3040-\u9fff]/.test(value) ? "0" : "-0.045em",
});
const designerStyle = { fontFamily: SANS, color: MUTE, letterSpacing: "-0.015em" };
const specStyle = { fontFamily: "IBM Plex Mono, BIZ UDPGothic" };
const cellStyle = { fontFamily: SANS, fontWeight: 700, letterSpacing: "-0.03em" };
const NAME_MAX = 148;
const NAME_WRAP = 104;

/** 機種名は一行で大きく組む。小さくなりすぎる長い名前だけ、語の間で二行に分ける。 */
async function nameLines(name: string): Promise<{ lines: string[]; size: number }> {
  const single = await fit(name, NAME_MAX, CONTENT, nameStyle(name));
  let best = { lines: [name], size: single };
  if (single >= NAME_WRAP) return best;
  const words = name.split(" ");
  let shortest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...(await Promise.all(lines.map((line) => measure(line, nameStyle(line))))));
    if (longest >= shortest) continue;
    shortest = longest;
    best = { lines, size: Math.min(NAME_WRAP, Math.floor(CONTENT * 100 / longest)) };
  }
  return best;
}

function header(siteName: string, rule: string, card?: GuideCard): Element {
  const status = card?.status;
  return box(
    { height: 100, alignItems: "center", gap: 26, paddingLeft: INSET, borderBottom: rule },
    circles(260, 36, "0 0 260 36", wordmarkDots),
    text(siteName, 32, { fontWeight: 700 }),
    status && card.native
      ? box({ position: "absolute", left: COLUMN * 3, top: 0, width: COLUMN, height: 98, backgroundColor: NATIVE_BG,
          alignItems: "center", paddingLeft: INSET },
          box({ position: "absolute", left: 20, width: 9, height: 28, backgroundColor: INK }),
          text(status, 27, { fontWeight: 700 }))
      : status ? text(status, 32, { position: "absolute", left: COLUMN * 3 + INSET }) : null
  );
}

/** 4 列の行。空のセルは罫線だけを残す。 */
function row(height: number, cells: (Element | null)[], { rules = [1, 2, 3], last = false } = {}): Element {
  return box(
    { height, borderBottom: last ? "none" : RULE },
    ...[0, 1, 2, 3].map((i) =>
      box({ width: COLUMN, paddingLeft: INSET, alignItems: "center", position: "relative" },
        rules.includes(i) ? box({ position: "absolute", left: 0, top: 0, bottom: 0, borderLeft: RULE }) : null,
        cells[i])
    )
  );
}

function footer(rules: number[]): Element {
  return row(FOOTER, [null, null, null, text(new URL(SITE_URL).hostname, 30, { color: MUTE })], { rules, last: true });
}

async function guideBody(card: GuideCard): Promise<Element[]> {
  // 横丁に本文があるガイドは、機種名を挟む罫線だけを墨色にする。
  const rule = card.native ? `2px solid ${INK}` : RULE;
  const { lines, size } = await nameLines(card.name);
  const designerSize = await fit(card.designer, 44, card.keys ? COLUMN * 3 - INSET : CONTENT, designerStyle);
  const specs = await Promise.all(card.specs.map(async (spec) =>
    text(spec, await fit(spec, 32, CELL, specStyle), specStyle)
  ));
  return [
    header(card.siteName, rule, card),
    box(
      { flexGrow: 1, flexDirection: "column", justifyContent: "flex-end", padding: `0 ${INSET}px 34px`, position: "relative", borderBottom: rule },
      ...lines.map((line) => text(line, size, { ...nameStyle(line), lineHeight: 1.04 })),
      // 長い名前を縮めても行の高さは変えず、機種名がキー数へ下がらないようにする。
      text(card.designer, designerSize, { ...designerStyle, marginTop: 24, height: 51, alignItems: "flex-end" }),
      card.keys ? count(card.keys) : null
    ),
    row(100, specs),
    footer([3]),
  ];
}

async function homeBody(card: HomeCard): Promise<Element[]> {
  const headingSize = await fit(card.heading, 84, COLUMN * 3 - INSET - 40, nameStyle(card.heading));
  const cells = card.guides.map(({ name, keyCount, native }) =>
    box({ width: CELL, justifyContent: "space-between", alignItems: "center" },
      native ? box({ position: "absolute", left: 20 - INSET, width: 9, height: 28, backgroundColor: INK }) : null,
      text(name, 30, cellStyle),
      keyCount === null ? null : dotNumber(keyCount, 3, MUTE))
  );
  return [
    header(card.siteName, RULE),
    box(
      { flexGrow: 1, alignItems: "flex-end", padding: `0 ${INSET}px 34px`, position: "relative", borderBottom: RULE },
      text(card.heading, headingSize, { ...nameStyle(card.heading), lineHeight: 1 }),
      count(card.total)
    ),
    ...Array.from({ length: HOME_ROWS }, (_, i) => row(72, cells.slice(i * 4, i * 4 + 4))),
    footer([1, 2, 3]),
  ];
}

export function guideCard(guide: ClientGuide, { lang, tags }: Pick<ClientPayload, "lang" | "tags">): GuideCard {
  const t = useTranslations(lang);
  return {
    siteName: t("meta.siteName"),
    name: guide.name,
    designer: guide.designer,
    keys: guide.keyCount === null ? null : { value: guide.keyCount, unit: lang === "ja" ? "キー" : guide.keyCount === 1 ? "key" : "keys" },
    specs: specLabels(guide, { lang, tagsByKey: new Map(tags.map((tag) => [tag.key, tag])) }),
    status: guide.native ? nativeLabel[lang] : guide.shops.length ? t("browser.shop") : null,
    native: !!guide.native,
  };
}

/** 一覧を開いたときと同じ並び（更新日順）で、一行に収まる機種を先頭から載せる。 */
export async function homeCard({ lang, tags, guides }: ClientPayload): Promise<HomeCard> {
  const t = useTranslations(lang);
  const shown: HomeCard["guides"] = [];
  for (const { guide: { name, keyCount, native } } of sortGuides(buildIndex(guides, tags), emptyState())) {
    const room = CELL - (keyCount === null ? 0 : digitsWidth(keyCount, 3) + 20);
    if (await measure(name, cellStyle) * 0.3 > room) continue;
    if (shown.push({ name, keyCount, native: !!native }) === HOME_ROWS * 4) break;
  }
  return {
    siteName: t("meta.siteName"),
    heading: t("browser.title"),
    total: { value: guides.length, unit: fillTemplate(t("browser.summary"), { total: "" }).trim() },
    guides: shown,
  };
}

export async function ogSvg(card: GuideCard | HomeCard): Promise<string> {
  const body = await ("heading" in card ? homeBody(card) : guideBody(card));
  return satori(
    box(
      { width: "100%", height: "100%", flexDirection: "column", position: "relative", backgroundColor: "#F7F7F5", fontFamily: SANS, fontWeight: 400 },
      ...body,
      // 白い画面でも紙の輪郭が残るよう、外周にも罫線を引く。
      box({ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", border: RULE })
    ),
    { width: 1200, height: 630, fonts }
  );
}

export async function renderOg(card: GuideCard | HomeCard) {
  return new Resvg(await ogSvg(card), { font: { loadSystemFonts: false } }).render();
}
