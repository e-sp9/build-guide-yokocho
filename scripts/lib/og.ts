import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import satori, { type Font } from "satori";
import type { Locale } from "../../src/i18n/ui";
import { useTranslations } from "../../src/i18n/utils";
import type { GuideData } from "../../src/lib/guide-schema";
import { SITE_URL } from "../../src/lib/site";
import { wordmarkDots } from "../../src/lib/wordmark";

type Guide = Pick<GuideData, "name" | "designer">;
const require = createRequire(import.meta.url);
const fonts: Font[] = [
  ...["latin", "latin-ext"].map((subset) => ({
    name: "Geist",
    data: readFileSync(require.resolve(`@fontsource/geist/files/geist-${subset}-500-normal.woff`)),
  })),
  {
    name: "BIZ UDPGothic",
    data: readFileSync(require.resolve("@fontsource/biz-udpgothic/files/biz-udpgothic-japanese-400-normal.woff")),
  },
];

function logo(width: number) {
  return {
    type: "svg",
    props: {
      width, height: width * 36 / 260, viewBox: "0 0 260 36", fill: "#111111",
      children: wordmarkDots.map((dot) => ({ type: "circle", props: dot })),
    },
  };
}

function line(value: string, size: number, color = "#111111", letterSpacing = "-0.015em") {
  return {
    type: "div",
    props: {
      style: { fontSize: size, color, letterSpacing, lineHeight: 1.15, whiteSpace: "nowrap" },
      children: value,
    },
  };
}

// 実際のフォントで一行の幅を測り、左右の余白に収まらないときだけ縮小する。
async function fit(value: string, max: number, color: string, spacing: string) {
  let width = 0;
  await satori(line(value, max, color, spacing), {
    fonts, height: 180, embedFont: false,
    onNodeDetected: (node) => { width = node.width; },
  });
  const size = width > 1040 ? Math.floor(max * 1040 / width) : max;
  return line(value, size, color, spacing);
}

export async function renderOg(guide?: Guide, lang: Locale = "ja") {
  const siteName = useTranslations(lang)("meta.siteName");
  const heading = guide ? [
    logo(312),
    {
      type: "div",
      props: {
        style: { display: "flex", flexDirection: "column", gap: 18 },
        children: [
          await fit(guide.name, 136, "#111111", "-0.04em"),
          await fit(guide.designer, 44, "#656565", "-0.015em"),
        ],
      },
    },
  ] : [logo(1040)];
  const svg = await satori({
    type: "div",
    props: {
      style: {
        width: "100%", height: "100%", padding: guide ? "72px 80px" : "192px 80px 72px",
        backgroundColor: "#F7F7F5", fontFamily: "Geist, BIZ UDPGothic",
        display: "flex", flexDirection: "column", justifyContent: "space-between",
      },
      children: [
        ...heading,
        {
          type: "div",
          props: {
            style: { display: "flex", justifyContent: "space-between", alignItems: "center" },
            children: [
              line(guide ? siteName : `${siteName} / ${useTranslations("en")("meta.siteName")}`, 32),
              line(new URL(SITE_URL).hostname, 32, "#656565"),
            ],
          },
        },
      ],
    },
  }, { width: 1200, height: 630, fonts });
  return new Resvg(svg, { font: { loadSystemFonts: false } }).render();
}
