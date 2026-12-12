import { buildClientPayload } from "../../src/lib/guides";
import type { GuideRecord } from "../../src/lib/guides";

const base = { shopLinks: [] as { name: string; url: string }[] };

export const records: GuideRecord[] = [
  {
    ...base,
    id: "corne-classic",
    name: "Corne Classic",
    designer: "foostan",
    description: "3x6カラムスタッガード+3キーの分割キーボード。",
    descriptionEn: "A 3x6 column-staggered split keyboard with 3 thumb keys.",
    url: "https://github.com/foostan/crkbd",
    tags: ["分割", "40%", "カラムスタッガード", "MX互換"],
    tagsEn: ["split", "40%", "column-staggered", "MX-compatible"],
    shopLinks: [{ name: "遊舎工房", url: "https://shop.yushakobo.jp/products/corne" }],
    addedAt: "2026-04-12",
  },
  {
    ...base,
    id: "keyball44",
    name: "Keyball44",
    designer: "Yowkees",
    description: "トラックボール付きの分割キーボード。無線化もできる。",
    descriptionEn: "A split keyboard with a trackball.",
    url: "https://github.com/Yowkees/keyball",
    tags: ["分割", "40%", "カラムスタッガード", "MX互換", "トラックボール", "無線"],
    tagsEn: ["split", "40%", "column-staggered", "MX-compatible", "trackball", "wireless"],
    addedAt: "2026-05-01",
    updatedAt: "2026-11-30",
  },
  {
    ...base,
    id: "mint60",
    name: "Mint60",
    designer: "eucalyn",
    description: "60%のロウスタッガード分割キーボード。",
    descriptionEn: "A 60% row-staggered split keyboard.",
    url: "https://example.com/mint60",
    tags: ["分割", "60%", "ロウスタッガード", "MX互換"],
    tagsEn: ["split", "60%", "row-staggered", "MX-compatible"],
    addedAt: "2026-06-01",
  },
  {
    ...base,
    id: "bdn9",
    name: "BDN9 Rev.2",
    designer: "Keebio",
    description: "9キーのマクロパッド。ロータリーエンコーダ対応。",
    descriptionEn: "A 9-key macropad with rotary encoders.",
    url: "https://docs.keeb.io/bdn9",
    tags: ["マクロパッド", "オーソリニア", "MX互換", "ロータリーエンコーダ"],
    tagsEn: ["macropad", "ortholinear", "MX-compatible", "rotary encoder"],
    shopLinks: [{ name: "Keebio", url: "https://keeb.io/bdn9" }],
    addedAt: "2026-06-01",
  },
  {
    ...base,
    id: "sofle-choc",
    name: "Sofle Choc",
    designer: "Brian Low",
    description: "ロープロファイルの分割キーボード。",
    descriptionEn: "A low-profile split keyboard.",
    url: "https://example.com/sofle",
    tags: ["分割", "60%", "カラムスタッガード", "Choc互換", "ロープロファイル", "無線"],
    tagsEn: ["split", "60%", "column-staggered", "Choc-compatible", "low-profile", "wireless"],
    addedAt: "2026-07-15",
  },
];

export const payloadJa = buildClientPayload(records, "ja");
export const payloadEn = buildClientPayload(records, "en");
