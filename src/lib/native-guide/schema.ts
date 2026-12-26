/**
 * サイト内ガイドの構造データ（guide.yaml）の型と、そこから数える集計。
 *
 * 本数・枚数・刻印・図の座標は guide.yaml だけに書き、本文の表・早見表・検索索引・検査が
 * すべてここから値を取る。合計は書かせず、必ず内訳から計算する。
 * describe はエディタに出す説明（schemas/native-guide.schema.json）。変えたら pnpm schema:generate で書き出し直す。
 */
import { z } from "astro/zod";
import type { Locale } from "../../i18n/ui";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "小文字の英数字とハイフンだけにしてください");
const line = z.string().trim().min(1, "空にできません").refine((v) => !v.includes("\n"), "1 行で書いてください");
const bilingual = z.strictObject({ ja: line, en: line });
const count = z.number("0 以上の整数で書いてください").int("整数で書いてください").nonnegative("0 以上にしてください").max(9999);
const pixels = z.number("整数で書いてください").int().positive().max(20_000);

export const SOURCE_KINDS = ["bom", "pcb", "cad", "measured", "doc"] as const;
export const UNVERIFIED = "unverified";
const source = z.string().trim().regex(
  new RegExp(`^(?:${UNVERIFIED}|(?:${SOURCE_KINDS.join("|")}):\\S.*)$`),
  `${SOURCE_KINDS.map((k) => `${k}:`).join(" / ")} のどれかで始め、続けて資料の場所を書いてください`,
).describe("値を確かめた一次資料。bom:（部品表）、pcb:（基板）、cad:（ケース）、measured:（実測）、doc:（公式の文書）のどれかと、資料の場所。確かめられない値は unverified とし、公開前にすべて解消する");

const quantity = {
  left: count.optional().describe("左手側の数。left と right は、左右に分かれた機種だけに書く"),
  right: count.optional().describe("右手側の数"),
  total: count.optional().describe("一体型の数。左右に分かれた機種では、合計を書かない"),
};
type Quantity = { left?: number; right?: number; total?: number };
const oneWay = ({ left, right, total }: Quantity) =>
  total === undefined ? left !== undefined && right !== undefined : left === undefined && right === undefined;
const ONE_WAY = "left と right の両方か、total のどちらかで数えてください";

const screwId = z.string().regex(/^M\d+(?:\.\d+)?x\d+(?:\.\d+)?$/, "M2x5 のように半角の x で書いてください");
const point = z.tuple([z.number().nonnegative(), z.number().nonnegative()], "[横, 縦] を元画像のピクセルで書いてください");

export const nativeGuideSchema = z.strictObject({
  hardware: line.max(60).describe("このガイドが対象にするハードウェアの版（rev1.2 など）。しおりと組立記録も版ごとに分ける"),
  status: z.enum(["draft", "prototype", "released"]).describe("draft は執筆中で公開できない。prototype は試作版、released は正式版のガイド"),
  title: bilingual.describe("ガイドの題名"),
  routes: z.array(z.strictObject({
    id: slug.describe("URL の route の値"),
    label: bilingual,
    summary: bilingual.describe("この手順で追加する作業や開始条件"),
    start: slug.describe("選ぶと移動する章の ID"),
    include: z.array(slug).default([]).describe("この手順で表示する前工程の章 ID。どの手順にも指定しない章は共通"),
  })).default([]).describe("読み手別の手順。先頭が既定。省くと全文を表示する"),
  versions: z.array(z.strictObject({ value: line, source })).default([]).describe("本文に出てよい、対象とは別の版（流用元の部品、ファームウェアなど）"),
  keys: z.strictObject({ ...quantity, source }).refine(oneWay, ONE_WAY).describe("キー数"),
  screwMaker: line.optional().describe("ネジのメーカー"),
  screws: z.record(screwId, z.strictObject({
    part: line.optional().describe("品番"),
    source,
    recount: z.array(slug).optional().describe("再確認表に並べる締結箇所の順。省くと joints の順になる"),
  })).default({}).describe("使うネジ。M2x5 のような規格ごとに書く。本数は joints から計算する"),
  joints: z.array(z.strictObject({
    id: slug.describe("本文の <Screws joint=\"…\" /> で指す名前"),
    screw: screwId.describe("screws に書いた規格"),
    ...quantity,
    name: bilingual.describe("締結箇所の名前"),
    insert: z.boolean().optional().describe("ネジごとにインサートが必要な締結箇所"),
    into: bilingual.describe("ねじ込む相手"),
    recount: bilingual.describe("再確認表での短い呼び名。英語は前置詞から書く（on the base）"),
    source,
  }).refine(oneWay, ONE_WAY)).default([]).describe("ネジで固定する場所。組み立てる順に書く"),
  boards: z.array(z.strictObject({
    silk: line.describe("基板に印刷された文字を、そのまま写す"),
    name: bilingual,
    faces: z.enum(["front", "back", "both"]).describe("刻印のある面"),
    qty: count.describe("1 台の枚数"),
    keys: count.optional().describe("基板 1 枚あたりのキー数。書いた場合は、機種全体の keys と照合する"),
    orientation: bilingual.optional().describe("ソケットなど向きが異なる部品の位置と角度"),
    populated: count.optional().describe("部品実装を頼んだときに、基板 1 枚に最初から付いている部品の数"),
    fit: bilingual.optional().describe("自分で付ける部品（基板 1 枚あたり）"),
    role: bilingual.describe("基板の役割"),
    source,
  })).default([]).describe("基板"),
  prints: z.array(z.strictObject({
    file: line,
    name: bilingual,
    qty: count,
    kind: z.enum(["main", "upgrade", "test", "mockup"]).default("main"),
    source,
  })).default([]).describe("3D プリントする部品"),
  handsolder: z.array(z.strictObject({
    name: bilingual,
    part: line,
    qty: count,
    place: bilingual,
    side: z.enum(["front", "back"]).describe("部品を置く面"),
    source,
  })).default([]).describe("手ではんだ付けする部品"),
  parts: z.array(z.strictObject({
    name: bilingual,
    qty: count,
    insert: z.boolean().optional().describe("インサートナットなら true。個数を joints の insert: true の合計と照合する"),
    spec: bilingual.describe("仕様"),
    source,
  })).default([]).describe("そのほかの部品"),
  figures: z.record(slug, z.strictObject({
    file: z.string().regex(/^[\w.-]+\.webp$/, "images/ に置いた WebP のファイル名を書いてください").describe("images/ に置いた WebP のファイル名"),
    width: pixels,
    height: pixels,
    sha256: z.string().regex(/^[0-9a-f]{64}$/, "sha256sum の値を小文字 64 桁で書いてください").describe("画像の SHA-256（shasum -a 256）"),
    focus: point.optional().describe("図全体から拡大したときに中央に置く位置。元画像のピクセルで [横, 縦]。省略時は画像の中央"),
    spots: z.record(slug, point).optional().describe("目で確かめた締結箇所の位置。元画像のピクセルで [横, 縦]。画像が変わると、確かめ直すまで使われない"),
  })).default({}).describe("図。本文の <Figure id=\"…\"> で指す名前ごとに書く"),
  sections: z.strictObject({
    inserts: slug.optional().describe("インサートの早見表から移動する章"),
    stop: slug.optional(),
    safety: slug.optional(),
    parts: slug.optional(),
    troubleshooting: slug.optional(),
  }).default({}).describe("目次の近道と強調に使う節。値は本文の見出しに付けた ID"),
  unverified: z.array(line).default([]).describe("一次資料で確かめられなかった項目。推測で埋めず、ここに名前を残す"),
});

export type NativeGuide = z.output<typeof nativeGuideSchema>;
export type Joint = NativeGuide["joints"][number];
export type Bilingual = Record<Locale, string>;

/** guide.yaml の M2x5 を、紙面で使う M2×5 にする。 */
export const screwLabel = (id: string) => id.replace("x", "×");
export const totalOf = ({ left = 0, right = 0, total }: Quantity) => total ?? left + right;
export const insertTotal = (guide: NativeGuide) => guide.joints.reduce((n, j) => n + (j.insert ? totalOf(j) : 0), 0);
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
