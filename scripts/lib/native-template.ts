/** サイト内ガイドのひな形。値は推測で埋めず、調べる項目を unverified と TODO で残す。 */
import type { GuideFiles } from "../../src/lib/native-guide/check";

type Input = { name: string; hardware: string; split: boolean };

export function nativeTemplate({ name, hardware, split }: Input): Required<GuideFiles["texts"]> {
  const count = split ? "left: 0\n  right: 0" : "total: 0";
  const example = split ? "left: 4, right: 4" : "total: 8";
  const quoted = (value: string) => JSON.stringify(value);
  return {
    "guide.yaml": `# ${name} の構造データ。本数・個数・刻印・版は、本文ではなくここに書く。
# 値ごとに source を付ける: bom:（部品表） pcb:（基板） cad:（ケース） measured:（実測） doc:（公式の文書）
# 確かめられない値は source: unverified にする。すべて解消するまで status は draft のままにする。
# 項目の意味は src/lib/native-guide/schema.ts、書き上がった例は src/content/native-guides/omnis/guide.yaml にある。
hardware: ${quoted(hardware)}
status: draft
title: { ja: ${quoted(`${name} ビルドガイド`)}, en: ${quoted(`${name} Build Guide`)} }

keys:
  ${count}
  source: unverified

# 目次の近道に使う節。値は本文の見出しに付けた ID。
sections:
  parts: parts
  troubleshooting: troubleshooting

# 書き方の例（確かめた値だけを、コメントを外して書く）
# screws:
#   M2x5: { part: 品番, source: "bom:bom.csv の 12 行目" }
# joints:
#   - id: plate
#     screw: M2x5
#     ${example}
#     name: { ja: プレート, en: Plate }
#     into: { ja: スペーサー, en: Spacers }
#     recount: { ja: プレート, en: on the plate }
#     source: "cad:case.step"
# boards:
#   - { silk: 刻印のとおり, name: { ja: …, en: … }, faces: front, qty: 1, role: { ja: …, en: … }, source: "pcb:main.kicad_pcb" }
# figures:
#   screw-map: { file: screw-map.webp, width: 1600, height: 1000, sha256: 画像の SHA-256 }

unverified:
  - 部品と個数
  - ネジの種類・本数・締める場所
  - 基板の刻印と版
`.replace(`#     ${example}`, `#     ${example.replace(", ", "\n#     ")}`),
    "ja.mdx": `TODO: 何キーのどんなキーボードかと、このガイドで説明する範囲を書く。

## 部品表 {/* #parts */}

TODO: guide.yaml に部品を書いたら、表を置く。

{/* <FactsTable of="screws" /> と <FactsTable of="joints" /> は、それぞれ独立した行に置く。 */}

## Phase 1: 組み立て {/* #phase-1 */}

### 最初の節 {/* #phase-1-1 */}

{/* 使うネジは <Screws joint="plate" /> です。のように書くと、種類と本数が guide.yaml から入る。 */}

1. TODO: 1 つの手順に 1 つの作業を書く。

## 困ったとき {/* #troubleshooting */}

TODO: 起きやすい失敗と、確かめる場所を書く。
`,
    "en.mdx": `TODO: Say what kind of keyboard this is and what the guide covers.

## Parts {/* #parts */}

TODO: Add the tables once the parts are in guide.yaml.

## Phase 1: Assembly {/* #phase-1 */}

### First section {/* #phase-1-1 */}

1. TODO: Describe one action per step.

## Troubleshooting {/* #troubleshooting */}

TODO: List common failures and where to look.
`,
  };
}
