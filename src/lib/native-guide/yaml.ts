/** guide.yaml を読み、型の誤りと項目どうしの食い違いを、行番号と直し方つきで返す。 */
import { LineCounter, isAlias, isMap, isNode, isScalar, isSeq, parseDocument, visit as visitNodes, type Document } from "yaml";
import type { z } from "astro/zod";
import { nearest, type Finding } from "./issue";
import { digitsIn, type NumberAt } from "./numbers";
import { insertTotal, isSplit, nativeGuideSchema, totalOf, type NativeGuide } from "./schema";
import { conflictingScrewCounts, COUNT_FIX, spelledScrewCounts } from "./screw-counts";

type Path = (string | number)[];
export type LineOf = (path: Path) => number;
export type ParsedYaml = { data: NativeGuide | null; findings: Finding[]; lineOf: LineOf };

export const APPROXIMATE = /約|およそ|くらい|ぐらい|程度|前後|\b(?:about|around|approximately|roughly|approx)\b|[~〜～]/i;

const show = (path: Path) => path.reduce<string>((s, k) => s + (typeof k === "number" ? `[${k}]` : s ? `.${k}` : k), "");

export function parseGuideYaml(text: string): ParsedYaml {
  const lines = new LineCounter();
  const doc = parseDocument(text, { lineCounter: lines });

  /** 項目名のある行。省かれた項目では、いちばん近い親の行を返す。 */
  const lineOf: LineOf = (path) => {
    let node: unknown = doc.contents;
    let offset = isNode(node) ? node.range?.[0] : undefined;
    for (const key of path) {
      let next: unknown;
      let at: unknown;
      if (isMap(node)) {
        const pair = node.items.find((p) => isScalar(p.key) && String(p.key.value) === String(key));
        [next, at] = [pair?.value, pair?.key];
      } else if (isSeq(node)) next = at = node.items[Number(key)];
      if (!isNode(at)) break;
      offset = at.range?.[0] ?? offset;
      node = next;
    }
    return offset === undefined ? 1 : lines.linePos(offset).line;
  };

  if (doc.errors.length) {
    return {
      data: null,
      lineOf,
      findings: doc.errors.map((e) => ({
        code: "yaml/syntax",
        line: e.linePos?.[0].line ?? 1,
        message: `YAML として読めません: ${e.message.split("\n")[0].replace(/:$/, "")}`,
        fix: "字下げと引用符を直します。`、:、# を含む値は \"…\" で囲みます。",
      })),
    };
  }
  const aliases = brokenAliases(doc, lines);
  if (aliases.length) return { data: null, lineOf, findings: aliases };
  let raw: unknown;
  try {
    raw = doc.toJS() ?? {};
  } catch (e) {
    return {
      data: null, lineOf,
      findings: [{
        code: "yaml/syntax", line: 1, message: `YAML の値を読み取れません: ${(e as Error).message}`,
        fix: "& と * を使った参照を減らし、値をその場所に直接書きます。",
      }],
    };
  }
  const result = nativeGuideSchema.safeParse(raw);
  if (!result.success) return { data: null, lineOf, findings: result.error.issues.flatMap((i) => describe(i, raw, lineOf)) };
  return { data: result.data, lineOf, findings: crossCheck(result.data, lineOf) };
}

/** 値に直せないエイリアス（参照先がない、自分を含む項目を指す）を、例外になる前に見つける。 */
function brokenAliases(doc: Document, lines: LineCounter): Finding[] {
  const findings: Finding[] = [];
  const anchors: string[] = [];
  visitNodes(doc, {
    Node: (_, node) => { if (!isAlias(node) && node.anchor) anchors.push(node.anchor); },
    Alias(_, node, ancestors) {
      const target = node.resolve(doc);
      if (target && !(ancestors as readonly unknown[]).includes(target)) return;
      const close = nearest(node.source, anchors);
      findings.push({
        code: "yaml/alias", line: lines.linePos(node.range?.[0] ?? 0).line, expected: anchors.map((name) => `*${name}`), actual: `*${node.source}`,
        message: target ? `エイリアス *${node.source} が、自分を含む項目を指しています` : `エイリアス *${node.source} の参照先（&${node.source}）が、この行より前にありません`,
        fix: !target && close && close.distance <= 2 ? `*${close.value} の書き間違いを直すか、値をそのまま書きます。` : "値をそのまま書きます。同じ値を使い回すときは、先に書いた方に & で名前を付けます。",
      });
    },
  });
  return findings;
}

function describe(issue: z.core.$ZodIssue, raw: unknown, lineOf: LineOf): Finding[] {
  const path = issue.path as Path;
  if (issue.code === "unrecognized_keys") {
    return issue.keys.map((key) => ({
      code: "data/unknown-key",
      line: lineOf([...path, key]),
      message: `${show([...path, key])} という項目はありません`,
      actual: key,
      fix: "項目名の書き間違いを直すか、行ごと消します。項目の一覧は src/lib/native-guide/schema.ts にあります。",
    }));
  }
  const actual = path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], raw);
  const name = show(path) || "guide.yaml";
  const line = lineOf(path);
  if (path.at(-1) === "source") {
    return actual === undefined
      ? [{
        code: "data/no-source", line, message: `${name}: 値を確かめた一次資料がありません`, expected: "bom: / pcb: / cad: / measured: / doc:",
        fix: "BOM の行、基板の部品番号、CAD のファイル、測った日付などを書きます。確かめられない値は source: unverified とし、公開前に調べます。",
      }]
      : [{
        code: "data/source", line, message: `${name}: 出典の書き方が違います`, expected: "bom: / pcb: / cad: / measured: / doc:", actual,
        fix: "資料の種類を先頭に付け、続けて場所を書きます（例: \"bom:bom.csv の 12 行目\"）。",
      }];
  }
  if (typeof actual === "string" && APPROXIMATE.test(actual) && /\d/.test(actual)) {
    return [{
      code: "fact/approximate", line, message: `${name}: 部品の数を曖昧に書いています`, expected: "整数", actual,
      fix: "一次資料で数え直した整数を書きます。確かめられないときは項目を unverified の一覧へ移します。",
    }];
  }
  return [{
    code: "data/schema", line,
    message: `${name}: ${actual === undefined ? "必要な項目がありません" : issue.message}`,
    ...(actual !== undefined && { actual }),
    fix: actual === undefined ? `${name} を書き足します。` : "値の形を直します。形は src/lib/native-guide/schema.ts にあります。",
  }];
}

/** 型だけでは分からない、項目どうしの食い違い。 */
function crossCheck(data: NativeGuide, lineOf: LineOf): Finding[] {
  const findings: Finding[] = [];
  const add = (code: string, path: Path, message: string, fix: string, values: Pick<Finding, "expected" | "actual"> = {}) =>
    findings.push({ code, line: lineOf(path), message, ...values, fix });

  const unique = (field: "joints" | "boards" | "prints" | "routes", pick: (index: number) => string, label: string) => {
    const seen = new Set<string>();
    data[field].forEach((_, i) => {
      const value = pick(i);
      if (seen.has(value)) add("data/duplicate", [field, i], `${label} ${value} が 2 回出てきます`, "片方を消すか、別の名前にします。", { actual: value });
      seen.add(value);
    });
  };
  unique("routes", (i) => data.routes[i].id, "手順");
  unique("joints", (i) => data.joints[i].id, "締結箇所");
  unique("boards", (i) => data.boards[i].silk, "刻印");
  unique("prints", (i) => data.prints[i].file, "造形ファイル");

  const screws = Object.keys(data.screws);
  data.joints.forEach((joint, i) => {
    if (!data.screws[joint.screw]) {
      add("joint/unknown-screw", ["joints", i, "screw"], `締結箇所 ${joint.id} のネジ ${joint.screw} が screws にありません`,
        `${nearest(joint.screw, screws)?.value ?? joint.screw} の書き間違いを直すか、BOM を確かめて screws に足します。`, { expected: screws, actual: joint.screw });
    }
    if ((joint.total === undefined) !== isSplit(data)) {
      const [expected, actual] = isSplit(data) ? ["left / right", "total"] : ["total", "left / right"];
      add("data/mixed-count", ["joints", i], `締結箇所 ${joint.id} の数え方が keys とそろっていません`,
        "左右に分かれた機種は left と right、一体型は total に統一します。", { expected, actual });
    }
  });
  for (const id of screws) {
    const own = data.joints.filter((j) => j.screw === id);
    if (!own.some((j) => totalOf(j) > 0)) {
      add("screw/unused", ["screws", id], `${id} を使う締結箇所がありません`, "joints の書き漏れを足すか、使わないネジを screws から消します。");
    }
    const order = data.screws[id].recount;
    const ids = own.map((j) => j.id);
    if (order && [...order].sort().join() !== [...ids].sort().join()) {
      add("screw/recount", ["screws", id, "recount"], `${id} の recount が、このネジを使う締結箇所と一致しません`,
        "このネジを使う締結箇所を 1 回ずつ書くか、recount を消します。", { expected: ids, actual: order });
    }
  }

  const required = insertTotal(data);
  const listed = data.parts.reduce((n, p) => n + (p.insert ? p.qty : 0), 0);
  if (listed !== required) {
    const first = data.parts.findIndex((p) => p.insert);
    add("parts/inserts", first < 0 ? ["parts"] : ["parts", first, "qty"],
      "部品表のインサートナットの個数と、インサートを使うネジの本数が違います",
      "部品表のインサートナットと対象の締結箇所に insert: true を付け、一次資料で個数と本数を確かめます。",
      { expected: required, actual: listed });
  }

  const keyed = data.boards.filter((b) => b.keys !== undefined);
  const onBoards = keyed.reduce((n, b) => n + b.keys! * b.qty, 0);
  if (keyed.length && onBoards !== totalOf(data.keys)) {
    add("keys/boards", ["keys"], "キー数が、基板ごとのキー数の合計と違います",
      "基板のスイッチを数え直し、keys と boards の間違っている方を直します。", { expected: onBoards, actual: totalOf(data.keys) });
  }

  for (const [id, figure] of Object.entries(data.figures)) {
    if (figure.focus && (figure.focus[0] > figure.width || figure.focus[1] > figure.height)) {
      add("figure/focus", ["figures", id, "focus"], `図 ${id} の拡大位置が画像の外にあります`, "元画像を開いて座標を測り直します。",
        { expected: `0〜${figure.width}, 0〜${figure.height}`, actual: figure.focus });
    }
    for (const [joint, [x, y]] of Object.entries(figure.spots ?? {})) {
      const path = ["figures", id, "spots", joint];
      if (!data.joints.some((j) => j.id === joint)) {
        add("figure/spot", path, `図 ${id} の座標 ${joint} に当たる締結箇所がありません`, "joints の ID に直すか、座標を消します。",
          { expected: data.joints.map((j) => j.id), actual: joint });
      } else if (x > figure.width || y > figure.height) {
        add("figure/spot", path, `図 ${id} の座標 ${joint} が画像の外にあります`, "元画像を開いて座標を測り直します。",
          { expected: `0〜${figure.width}, 0〜${figure.height}`, actual: [x, y] });
      }
    }
  }

  // 表の説明文に書いた数も、日英で同じでなければならない。
  const visit = (value: unknown, path: Path) => {
    if (!value || typeof value !== "object") return;
    const pair = value as { ja?: unknown; en?: unknown };
    if (typeof pair.ja === "string" && typeof pair.en === "string") {
      const key = (numbers: NumberAt[]) => numbers.map(({ n }) => n).sort().join();
      const same = key(digitsIn(pair.ja)) === key([...digitsIn(pair.en), ...spelledScrewCounts(pair.en)]);
      const screws = conflictingScrewCounts(pair.ja, pair.en);
      if (!same || screws) {
        const unread = same && screws?.unread;
        add("data/parity", path, `${show(path)}: 日英で${unread ? "ネジの規格ごとの本数を照合できません" : "数が違います"}`, unread ? COUNT_FIX : "一次資料を見て、間違っている方を直します。",
          { expected: `ja: ${pair.ja}`, actual: `en: ${pair.en}` });
      }
      return;
    }
    for (const [key, child] of Object.entries(value)) visit(child, [...path, Array.isArray(value) ? Number(key) : key]);
  };
  visit(data, []);
  return findings;
}
