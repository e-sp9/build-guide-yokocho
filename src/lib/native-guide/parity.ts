/** 日本語と英語の本文を、同じ ID の節どうし・同じ順番の段落どうしで比べる。 */
import type { Locale } from "../../i18n/ui";
import type { Body } from "./check";
import type { Finding } from "./issue";
import { linedText, lineAt, walk, type MdNode } from "./mdast";
import { digitsIn, lineOf, wordsIn, type NumberAt } from "./numbers";
import { conflictingScrewCounts, COUNT_FIX, spelledScrewCounts } from "./screw-counts";

const altAttribute = (figure: MdNode) => figure.attributes?.find((a) => a.name === "alt");
export const altOf = (figure: MdNode) => {
  const value = altAttribute(figure)?.value;
  return typeof value === "string" ? value : "";
};

type Block = { kind: "見出し" | "段落" | "表のセル" | "コード" | "図の代替文"; text: string; codes: string[]; line: number };
type Part = {
  line: number;
  blocks: Block[];
  /** 番号付き手順のかたまりごとの数。 */
  steps: { count: number; line: number }[];
  /** 表ごとの行数と列数。 */
  tables: { size: string; line: number }[];
  components: { label: string; line: number }[];
};

function partsOf({ tree, outline }: Body): Map<string, Part> {
  const empty = (line: number): Part => ({ line, blocks: [], steps: [], tables: [], components: [] });
  let part = empty(1);
  const parts = new Map([["", part]]);
  const add = (kind: Block["kind"], node: MdNode, text = linedText(node), line = lineAt(node)) =>
    part.blocks.push({ kind, text, line, codes: [...walk(node)].filter((n) => n.type === "inlineCode").map((n) => n.value!).sort() });

  const visit = (node: MdNode) => {
    const attribute = (name: string) => node.attributes?.find((a) => a.name === name);
    switch (node.type) {
      case "heading": {
        const section = outline.sections.find((s) => s.line === lineAt(node));
        part = empty(lineAt(node));
        if (section?.id) parts.set(section.id, part);
        break;
      }
      case "paragraph":
        add("段落", node);
        break;
      case "code":
        add("コード", node);
        break;
      case "table":
        part.tables.push({ size: `${node.children!.length} 行 × ${node.children![0].children!.length} 列`, line: lineAt(node) });
        break;
      case "tableCell":
        add("表のセル", node);
        break;
      case "list":
        if (node.ordered) part.steps.push({ count: node.children!.length, line: lineAt(node) });
        break;
      case "mdxJsxFlowElement":
      case "mdxJsxTextElement":
        if (node.name === "Screws") {
          const joints = String(attribute("joint")?.value ?? "").trim().split(/\s+/).sort().join(" ");
          part.components.push({ label: `<Screws joint="${joints}"${attribute("trial") ? " trial" : ""}>`, line: lineAt(node) });
        } else if (node.name === "FactsTable") part.components.push({ label: `<FactsTable of="${String(attribute("of")?.value)}">`, line: lineAt(node) });
        else if (node.name === "Figure") {
          part.components.push({ label: `<Figure id="${String(attribute("id")?.value)}">`, line: lineAt(node) });
          add("図の代替文", { ...node, children: [] }, altOf(node), lineAt(altAttribute(node) ?? node));
        }
        break;
    }
    node.children?.forEach(visit);
  };
  visit(tree);
  return parts;
}

/**
 * 片方の言語にしかない数があれば、その行を返す（もう片方の行は、段落の先頭）。なければ undefined。
 * 英語の two や both は、ネジの本数でなければ、日本語側に数がなくてもよい。
 */
function differentNumbers(ja: string, en: string): Record<Locale, number> | undefined {
  const screws = spelledScrewCounts(en);
  const required = [...digitsIn(en), ...screws];
  const optional = [
    ...wordsIn(en).filter(({ at }) => !screws.some((s) => s.at === at)),
    ...[...en.matchAll(/\b(?:both|pair|twice|double)\b/gi)].map(({ index }) => ({ n: "2", at: index })),
  ];
  const onlyJa = digitsIn(ja).filter(({ n }) => {
    for (const pool of [required, optional]) {
      const i = pool.findIndex((other) => other.n === n);
      if (i >= 0) return void pool.splice(i, 1);
    }
    return n !== "0";
  });
  const onlyEn = required.filter(({ n }) => n !== "0");
  if (!onlyJa.length && !onlyEn.length) return undefined;
  const line = (text: string, numbers: NumberAt[]) => (numbers.length ? lineOf(text, Math.min(...numbers.map(({ at }) => at))) : 1);
  return { ja: line(ja, onlyJa), en: line(en, onlyEn) };
}

const UNIT = /(\d+(?:\.\d+)?)\s*(mm|cm|mV|V|mAh|mA|A|kΩ|Ω|kg|g|N|°C|℃|°|%|[GMk]?Hz|KB|MB)(?![A-Za-z])/g;
const unitsIn = (text: string) => [...text.matchAll(UNIT)].map(([, n, unit]) => `${n} ${unit === "℃" ? "°C" : unit}`).sort();
const screwsIn = (text: string) => [...new Set(text.match(/M\d+(?:\.\d+)?×\d+(?:\.\d+)?/g) ?? [])].sort();

const FIX = "guide.yaml か一次資料で正しい値を確かめ、間違っている方を直します。";

export function compareBodies(ja: Body, en: Body): Finding[] {
  const findings: Finding[] = [];
  const add = (code: string, line: number, message: string, expected: unknown, actual: unknown, fix = FIX) =>
    findings.push({ code, line, message, expected, actual, fix });

  /** 最初に食い違う位置。片方が途中で終わっているときは、その次。 */
  const firstDifference = (p: unknown[], q: unknown[]) => {
    const at = p.findIndex((v, i) => v !== q[i]);
    return at < 0 ? p.length : at;
  };

  const outline = (body: Body) => body.outline.sections.filter((s) => s.id).map((s) => `${"#".repeat(s.depth)} ${s.id}`);
  const [jaSections, enSections] = [outline(ja), outline(en)];
  if (jaSections.join() !== enSections.join()) {
    const index = firstDifference(jaSections, enSections);
    add("parity/sections", en.outline.sections.filter((s) => s.id)[index]?.line ?? 1, "日英で節の並びが違います",
      `ja: ${jaSections[index] ?? "（ここで終わり）"}`, `en: ${enSections[index] ?? "（ここで終わり）"}`,
      "同じ内容の節には同じ ID を付け、両方の本文で同じ順に並べます。");
  }

  const [jaParts, enParts] = [partsOf(ja), partsOf(en)];
  for (const [id, a] of jaParts) {
    const b = enParts.get(id);
    if (!b) continue;
    const where = id ? `節 ${id}` : "冒頭";
    const list = <T extends { line: number }>(code: string, noun: string, x: T[], y: T[], show: (item: T) => unknown, fix: string) => {
      const [p, q] = [x.map(show), y.map(show)];
      if (p.join() === q.join()) return true;
      const at = firstDifference(p, q);
      add(code, (y[at] ?? y.at(-1) ?? b).line, `${where}: 日英で${noun}が違います（ja.mdx は ${(x[at] ?? x.at(-1) ?? a).line} 行目）`, p, q, fix);
      return false;
    };
    const same = [
      list("parity/steps", "番号付き手順の数", a.steps, b.steps, (s) => s.count, "抜けた手順を足すか、分かれた手順をまとめて、手順の数と順番をそろえます。"),
      list("parity/tables", "表の行数か列数", a.tables, b.tables, (t) => t.size, "抜けた行か列を足します。"),
      list("parity/components", "部品の使い方", a.components, b.components, (c) => c.label, "同じ場所に同じ部品を、同じ属性で置きます。"),
    ].every(Boolean);
    if (!same) continue;
    if (!list("parity/blocks", "段落の並び", a.blocks, b.blocks, (x) => x.kind, "片方だけにある段落を訳すか消して、段落の数と順番をそろえます。")) continue;
    a.blocks.forEach((x, i) => {
      const y = b.blocks[i];
      const differs = (code: string, noun: string, p: string[], q: string[], fix?: string) => {
        if (p.join("\n") === q.join("\n")) return false;
        const only = (from: string[], other: string[]) => from.filter((v) => !other.includes(v));
        const [left, right] = [only(p, q), only(q, p)];
        add(code, y.line, `${where}: 日英で${noun}が違います（ja.mdx は ${x.line} 行目）`, left.length || right.length ? left : p, left.length || right.length ? right : q, fix);
        return true;
      };
      /** 段落の中の行番号を、ファイルの行番号にする。 */
      const lines = (within: Record<Locale, number>) => ({ ja: x.line + within.ja - 1, en: y.line + within.en - 1 });
      if (x.kind === "コード") {
        differs("parity/code-block", "コード", [x.text], [y.text], "コマンドは日英で同じものを載せます。");
        return;
      }
      if (differs("parity/screws", "ネジの種類", screwsIn(x.text), screwsIn(y.text))) return;
      const screws = conflictingScrewCounts(x.text, y.text);
      if (screws) {
        const line = lines(screws.line);
        add("parity/screw-count", line.en, `${where}: 日英で${screws.unread ? "ネジの規格ごとの本数を照合できません" : "ネジの規格ごとの本数が違います"}（ja.mdx は ${line.ja} 行目）`,
          screws.ja, screws.en, screws.unread ? COUNT_FIX : FIX);
        return;
      }
      if (differs("parity/codes", "刻印やコマンドの表記", x.codes, y.codes, "基板の写真か図で文字を確かめ、日英で同じ表記にします。")) return;
      if (differs("parity/units", "単位の付いた値", unitsIn(x.text), unitsIn(y.text))) return;
      const numbers = differentNumbers(x.text, y.text);
      if (numbers) {
        const line = lines(numbers);
        add("parity/number", line.en, `${where}: 日英で数が違います（ja.mdx は ${line.ja} 行目）`, x.text.trim(), y.text.trim());
      }
    });
  }
  return findings;
}
