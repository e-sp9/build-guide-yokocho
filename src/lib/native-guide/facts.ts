/** guide.yaml の値から、本文に差し込む表とネジの表記を作る。日英どちらも同じ値を使う。 */
import type { Locale } from "../../i18n/ui";
import { inline, text, type MdNode } from "./mdast";
import { isSplit, recountJoints, screwLabel, screwTotals, totalOf, type Joint, type NativeGuide } from "./schema";

export const TABLES = ["prints", "boards", "handsolder", "screws", "joints", "parts", "recount"] as const;
export type TableName = (typeof TABLES)[number];

type Column<T> = { head: string; cell: (row: T) => string | number | MdNode[]; number?: boolean };
type RowData = Record<string, unknown>;

function table<T>(rows: T[], columns: (Column<T> | false)[], attributes: (row: T) => RowData | undefined = () => undefined): MdNode {
  const used = columns.filter((c): c is Column<T> => c !== false);
  const cell = (children: MdNode[]): MdNode => ({ type: "tableCell", children });
  return {
    type: "table",
    align: used.map((c) => (c.number ? "right" : null)),
    children: [
      { type: "tableRow", children: used.map((c) => cell([text(c.head)])) },
      ...rows.map((row): MdNode => {
        const hProperties = attributes(row);
        return {
          type: "tableRow",
          ...(hProperties && { data: { hProperties } }),
          children: used.map((c) => {
            const value = c.cell(row);
            return cell(Array.isArray(value) ? value : inline(String(value)));
          }),
        };
      }),
    ],
  };
}

const FACES = { ja: { front: "表", back: "裏", both: "表と裏" }, en: { front: "Front", back: "Back", both: "Front and back" } };
const SIDES = { ja: { front: "表面", back: "裏面" }, en: { front: "Front", back: "Back" } };
const KINDS = {
  ja: { main: "本体", upgrade: "差分", test: "試験片", mockup: "模型" },
  en: { main: "Main", upgrade: "Upgrade", test: "Test piece", mockup: "Mock-up" },
};

/** 締結箇所を締める節への案内。本文に置いた <Screws> の位置から決まる。 */
export type WhereToTighten = (joint: Joint) => MdNode[];

export function factsTable(name: TableName, guide: NativeGuide, lang: Locale, where: WhereToTighten, phased: boolean): MdNode {
  const t = (ja: string, en: string) => (lang === "ja" ? ja : en);
  const split = isSplit(guide);
  const sum = t("合計", "Total");

  switch (name) {
    case "prints":
      return table(guide.prints, [
        { head: t("ファイル", "File"), cell: (p) => p.file },
        { head: t("部品", "Parts"), cell: (p) => p.name[lang] },
        { head: t("個数", "Count"), cell: (p) => p.qty, number: true },
        guide.prints.some((p) => p.kind !== "main") && { head: t("区分", "Type"), cell: (p) => KINDS[lang][p.kind] },
      ]);
    case "boards":
      return table(guide.boards, [
        { head: t("基板", "Board"), cell: (b) => b.name[lang] },
        { head: t("刻印", "Marking"), cell: (b) => [{ type: "inlineCode", value: b.silk }] },
        { head: t("刻印のある面", "Marked side"), cell: (b) => FACES[lang][b.faces] },
        { head: t("1台の枚数", "Per keyboard"), cell: (b) => b.qty, number: true },
        guide.boards.some((b) => b.populated !== undefined) &&
          { head: t("実装済み（1枚）", "Pre-assembled (per board)"), cell: (b) => b.populated ?? "", number: true },
        guide.boards.some((b) => b.fit) &&
          { head: t("自分で付ける部品（1枚）", "You fit (per board)"), cell: (b) => b.fit?.[lang] ?? t("なし", "None") },
        guide.boards.some((b) => b.orientation) &&
          { head: t("取り付け向き", "Orientation"), cell: (b) => b.orientation?.[lang] ?? "—" },
        { head: t("役割", "Role"), cell: (b) => b.role[lang] },
      ]);
    case "handsolder":
      return table(guide.handsolder, [
        { head: t("部品", "Part"), cell: (p) => p.name[lang] },
        { head: t("型番・仕様", "Part number or size"), cell: (p) => p.part },
        { head: t("1台の個数", "Per keyboard"), cell: (p) => p.qty, number: true },
        { head: t("付ける場所", "Location"), cell: (p) => p.place[lang] },
        { head: t("部品を置く面", "Side the part sits on"), cell: (p) => SIDES[lang][p.side] },
      ]);
    case "parts":
      return table(guide.parts, [
        { head: t("部品", "Part"), cell: (p) => p.name[lang] },
        { head: t("1台の個数", "Per keyboard"), cell: (p) => p.qty, number: true },
        { head: t("仕様", "Specification"), cell: (p) => p.spec[lang] },
      ]);
    case "screws": {
      const totals = screwTotals(guide);
      const all = { id: "", label: sum, part: "", left: 0, right: 0, total: 0 };
      for (const row of totals) for (const side of ["left", "right", "total"] as const) all[side] += row[side];
      const maker = guide.screwMaker ? `${guide.screwMaker} ` : "";
      return table([...totals, all], [
        { head: t("ネジ", "Screw"), cell: (s) => s.label },
        totals.some((s) => s.part) && {
          head: maker ? `${maker}${t("品番", "part number")}` : t("品番", "Part number"), cell: (s) => s.part ?? "",
        },
        split && { head: t("左", "Left"), cell: (s) => s.left, number: true },
        split && { head: t("右", "Right"), cell: (s) => s.right, number: true },
        { head: sum, cell: (s) => s.total, number: true },
      ], (s) => s.id ? { "data-screw": s.id } : undefined);
    }
    case "joints":
      return table(guide.joints, [
        { head: t("固定する場所", "Joint"), cell: (j) => j.name[lang] },
        { head: t("ネジ", "Screw"), cell: (j) => screwLabel(j.screw) },
        split && { head: t("左", "Left"), cell: (j) => j.left!, number: true },
        split && { head: t("右", "Right"), cell: (j) => j.right!, number: true },
        !split && { head: t("本数", "Count"), cell: (j) => j.total!, number: true },
        { head: t("ねじ込む相手", "Threads into"), cell: (j) => j.into[lang] },
        { head: phased ? t("締める Phase と節", "Phase and section") : t("締める節", "Section"), cell: where },
      ], (j) => ({ "data-joint": j.id, "data-screw": j.screw }));
    case "recount":
      return table(screwTotals(guide), [
        { head: t("長さ", "Length"), cell: (s) => s.label },
        {
          head: t("使う場所", "Used for"),
          cell: (s) => inline(recountJoints(guide, s.id).map((j) =>
            lang === "ja"
              ? `${j.recount.ja}${j.recount.ja.endsWith("`") ? " " : ""}に${j.left && j.right ? "計" : ""}${totalOf(j)}`
              : `${totalOf(j)} ${j.recount.en}`,
          ).join(t("、", ", "))),
        },
        { head: t("本数", "Quantity"), cell: (s) => s.total, number: true },
      ], (s) => ({ "data-screw": s.id }));
  }
}

/**
 * 本文の <Screws>。short は手順の文中で使う、品番を省いた短い表記。
 * ネジの呼び名（name）だけを図の位置へのリンクにできるよう、前後の文と分けて返す。
 */
export function screwPhrase(guide: NativeGuide, joints: Joint[], lang: Locale, short: boolean): { before: string; name: string; after: string } {
  const { screw } = joints[0];
  const label = screwLabel(screw);
  const total = joints.reduce((n, j) => n + totalOf(j), 0);
  if (short) {
    return lang === "ja"
      ? { before: "", name: label, after: ` の${total}本` }
      : { before: `${total} `, name: label, after: total === 1 ? " screw" : " screws" };
  }
  const { part } = guide.screws[screw];
  const { left, right } = joints.length === 1 ? joints[0] : {};
  if (lang === "ja") {
    const each = !left || !right ? "" : left === right ? `左右${left}本ずつ、` : `左${left}本、右${right}本、`;
    return { before: "", name: part ? `${label}（${part}）` : label, after: `が${each}${each || joints.length > 1 ? "計" : ""}${total}本` };
  }
  const each = !left || !right ? "" : left === right ? `, ${left} per hand` : `, ${left} left, ${right} right`;
  return { before: "", name: part ? `${label} (${part})` : label, after: `${each}, ${total} in total` };
}
