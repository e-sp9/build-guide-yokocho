/**
 * サイト内ガイドの構造データ（guide.yaml）の型と、そこから数える集計。
 *
 * 本数・枚数・刻印・図の座標は guide.yaml だけに書き、本文の表・早見表・検索索引・検査が
 * すべてここから値を取る。合計は書かせず、必ず内訳から計算する。
 */
import { z } from "astro/zod";
import type { Locale } from "../../i18n/ui";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "小文字の英数字とハイフンだけにしてください");
const line = z.string().trim().min(1, "空にできません").refine((v) => !v.includes("\n"), "1 行で書いてください");
const bilingual = z.strictObject({ ja: line, en: line });
const count = z.number("0 以上の整数で書いてください").int("整数で書いてください").nonnegative("0 以上にしてください").max(9999);
const pixels = z.number("整数で書いてください").int().positive().max(20_000);

/** 値を確かめた一次資料。確かめられない値は `unverified` とし、公開前にすべて解消する。 */
export const SOURCE_KINDS = ["bom", "pcb", "cad", "measured", "doc"] as const;
export const UNVERIFIED = "unverified";
const source = z.string().trim().regex(
  new RegExp(`^(?:${UNVERIFIED}|(?:${SOURCE_KINDS.join("|")}):\\S.*)$`),
  `${SOURCE_KINDS.map((k) => `${k}:`).join(" / ")} のどれかで始め、続けて資料の場所を書いてください`,
);

/** 左右に分かれた機種は left / right、一体型は total で数える。 */
const quantity = { left: count.optional(), right: count.optional(), total: count.optional() };
type Quantity = { left?: number; right?: number; total?: number };
const oneWay = ({ left, right, total }: Quantity) =>
  total === undefined ? left !== undefined && right !== undefined : left === undefined && right === undefined;
const ONE_WAY = "left と right の両方か、total のどちらかで数えてください";

const screwId = z.string().regex(/^M\d+(?:\.\d+)?x\d+(?:\.\d+)?$/, "M2x5 のように半角の x で書いてください");
const point = z.tuple([z.number().nonnegative(), z.number().nonnegative()], "[横, 縦] を元画像のピクセルで書いてください");

export const nativeGuideSchema = z.strictObject({
  /** 本文・しおり・組立記録が対象にするハードウェアの版。 */
  hardware: line.max(60),
  /** draft は執筆中で公開できない。prototype は試作版、released は正式版のガイド。 */
  status: z.enum(["draft", "prototype", "released"]),
  title: bilingual,
  /** 本文に出てよい、対象とは別の版（流用元の部品、ファームウェアなど）。 */
  versions: z.array(z.strictObject({ value: line, source })).default([]),
  keys: z.strictObject({ ...quantity, source }).refine(oneWay, ONE_WAY),
  screwMaker: line.optional(),
  screws: z.record(screwId, z.strictObject({
    part: line.optional(),
    source,
    /** 再確認表に並べる締結箇所の順。省くと joints の順になる。 */
    recount: z.array(slug).optional(),
  })).default({}),
  /** ネジで固定する場所。組み立てる順に書く。 */
  joints: z.array(z.strictObject({
    id: slug,
    screw: screwId,
    ...quantity,
    name: bilingual,
    /** ねじ込む相手。 */
    into: bilingual,
    /** 再確認表での短い呼び名。英語は前置詞から書く（on the base）。 */
    recount: bilingual,
    source,
  }).refine(oneWay, ONE_WAY)).default([]),
  boards: z.array(z.strictObject({
    /** 基板に印刷された文字そのまま。 */
    silk: line,
    name: bilingual,
    faces: z.enum(["front", "back", "both"]),
    qty: count,
    /** 基板 1 枚あたりのキー数。書いた場合は keys と照合する。 */
    keys: count.optional(),
    /** 部品実装を頼んだときに最初から付いている部品の数。 */
    populated: count.optional(),
    fit: bilingual.optional(),
    role: bilingual,
    source,
  })).default([]),
  prints: z.array(z.strictObject({
    file: line,
    name: bilingual,
    qty: count,
    kind: z.enum(["main", "upgrade", "test", "mockup"]).default("main"),
    source,
  })).default([]),
  handsolder: z.array(z.strictObject({
    name: bilingual,
    part: line,
    qty: count,
    place: bilingual,
    side: z.enum(["front", "back"]),
    source,
  })).default([]),
  parts: z.array(z.strictObject({ name: bilingual, qty: count, spec: bilingual, source })).default([]),
  figures: z.record(slug, z.strictObject({
    file: z.string().regex(/^[\w.-]+\.webp$/, "images/ に置いた WebP のファイル名を書いてください"),
    width: pixels,
    height: pixels,
    sha256: z.string().regex(/^[0-9a-f]{64}$/, "sha256sum の値を小文字 64 桁で書いてください"),
    /** 目で確かめた締結箇所の位置。画像が変わると、確かめ直すまで使われない。 */
    spots: z.record(slug, point).optional(),
  })).default({}),
  /** 目次の近道と強調に使う節。値は本文の見出しに付けた ID。 */
  sections: z.strictObject({
    stop: slug.optional(),
    safety: slug.optional(),
    parts: slug.optional(),
    troubleshooting: slug.optional(),
  }).default({}),
  /** 一次資料で確かめられなかった項目。推測で埋めず、ここに名前を残す。 */
  unverified: z.array(line).default([]),
});

export type NativeGuide = z.output<typeof nativeGuideSchema>;
export type Joint = NativeGuide["joints"][number];
export type Bilingual = Record<Locale, string>;

/** guide.yaml の M2x5 を、紙面で使う M2×5 にする。 */
export const screwLabel = (id: string) => id.replace("x", "×");
export const totalOf = ({ left = 0, right = 0, total }: Quantity) => total ?? left + right;
/** 左右を分けて数える機種か。混在は parseGuideYaml が受け付けない。 */
export const isSplit = (guide: NativeGuide) => guide.keys.total === undefined;

export type ScrewTotal = { id: string; label: string; part?: string; left: number; right: number; total: number };

/** 長さ別の本数。締結箇所の内訳から数える。 */
export function screwTotals({ screws, joints }: NativeGuide): ScrewTotal[] {
  return Object.entries(screws).map(([id, { part }]) => {
    const own = joints.filter((j) => j.screw === id);
    const sum = (pick: (j: Joint) => number) => own.reduce((n, j) => n + pick(j), 0);
    return { id, label: screwLabel(id), part, left: sum((j) => j.left ?? 0), right: sum((j) => j.right ?? 0), total: sum(totalOf) };
  });
}

/** 再確認表に並べる順の締結箇所。 */
export function recountJoints({ screws, joints }: NativeGuide, screw: string): Joint[] {
  const own = joints.filter((j) => j.screw === screw);
  const order = screws[screw]?.recount;
  return order ? order.flatMap((id) => own.find((j) => j.id === id) ?? []) : own;
}
