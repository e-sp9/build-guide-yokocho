/**
 * KiCad の基板データと BOM の CSV から、guide.yaml に書く値の候補を読み取る（pnpm guide:facts）。
 *
 * ファイルに書いてある事実だけを、出典つきで返す。キー数やネジの本数のように、データだけでは
 * 決まらない値は候補を並べて unverified とし、1 つに絞らない。
 */

/** 読み取れるファイルの種類。設計ソフトによって拡張子が BOM.CSV のような大文字になる。 */
export const factsKind = (path: string) => (/\.kicad_pcb$/i.test(path) ? "board" : /\.csv$/i.test(path) ? "parts" : undefined);

type Sexp = string | Sexp[];

/** KiCad の S 式。引用符の有無は区別しない。 */
export function parseSexp(text: string): Sexp[] {
  const root: Sexp[] = [];
  const stack = [root];
  const token = /\(|\)|"((?:[^"\\]|\\[\s\S])*)"|[^\s()"]+/g;
  for (const match of text.matchAll(token)) {
    if (match[0] === "(") {
      const list: Sexp[] = [];
      stack.at(-1)!.push(list);
      stack.push(list);
    } else if (match[0] === ")") {
      if (stack.length === 1) throw new Error("括弧の対応が崩れています");
      stack.pop();
    } else {
      stack.at(-1)!.push(match[1] === undefined ? match[0] : match[1].replace(/\\([\s\S])/g, (_, c: string) => (c === "n" ? "\n" : c)));
    }
  }
  if (stack.length !== 1) throw new Error("ファイルが途中で終わっています");
  return root;
}

const isList = (node: Sexp): node is Sexp[] => Array.isArray(node);
const childrenOf = (node: Sexp[], ...names: string[]) => node.filter((c): c is Sexp[] => isList(c) && names.includes(c[0] as string));
const valueOf = (node: Sexp[], name: string) => childrenOf(node, name)[0]?.[1] as string | undefined;

export type Sourced<T> = { value: T; source: string };
export type BoardFacts = {
  file: string;
  title?: Sourced<string>;
  revision?: Sourced<string>;
  /** 基板に印刷される文字。同じ文字は面ごとに 1 つにまとめる。 */
  silk: { text: string; side: "front" | "back"; count: number; source: string }[];
  /** スイッチのフットプリントの数。両面対応や差し替え用の位置も数えるので、キー数の上限の参考にしかならない。 */
  switches: { footprints: number; positions: number; references: string; source: string };
};
export type PartFacts = { name: string; qty: number | "unverified"; references?: string; source: string; note?: string };
export type GuideFacts = {
  boards: BoardFacts[];
  parts: PartFacts[];
  keys: { value: "unverified"; reason: string; candidates: Sourced<number>[] };
  screws: { value: "unverified"; reason: string; candidates: PartFacts[] };
  unverified: string[];
};

const SILK = { "F.SilkS": "front", "B.SilkS": "back", "F.Silkscreen": "front", "B.Silkscreen": "back" } as const;
/** キースイッチと分かる名前。エンコーダーや LED と兼用の位置も、上限の参考値なので数える。 */
const SWITCH = /cherry|choc|gateron|\bMX|_MX|MX_|key_?switch|hot-?swap|PG135\d/i;
/** ほかの部品にも使われるメーカー名。別の部品と分かる名前なら数えない。 */
const MAKER = /kailh|alps/i;
const OTHER_PART = /reset|tact|push|slide|spdt|dpdt|toggle|power|encoder|rotary|EC1\d/i;
const isSwitch = (footprint: string) =>
  !/stabilizer/i.test(footprint) && (SWITCH.test(footprint) || (MAKER.test(footprint) && !OTHER_PART.test(footprint)));

export function boardFacts(text: string, file: string): BoardFacts {
  const board = parseSexp(text).find((n): n is Sexp[] => isList(n) && n[0] === "kicad_pcb");
  if (!board) throw new Error("KiCad の基板データ（.kicad_pcb）ではありません");
  const block = childrenOf(board, "title_block")[0] ?? [];
  const [title, revision, date, company] = ["title", "rev", "date", "company"].map((k) => valueOf(block, k)?.trim() || undefined);
  const variables: Record<string, string | undefined> = { TITLE: title, REVISION: revision, ISSUE_DATE: date, COMPANY: company };

  const silk = new Map<string, BoardFacts["silk"][number]>();
  const addText = (node: Sexp[], raw: Sexp | undefined, reference = "") => {
    const layer = valueOf(node, "layer") as keyof typeof SILK;
    const hidden = node.includes("hide") || valueOf(node, "hide") === "yes";
    if (typeof raw !== "string" || !Object.hasOwn(SILK, layer) || hidden) return;
    if (/^%[RV]$|\$\{(?:REFERENCE|VALUE)\}/.test(raw)) return;
    const value = raw.replace(/\$\{(\w+)\}/g, (all, name: string) => variables[name] ?? all).trim();
    if (!value) return;
    const side = SILK[layer];
    const key = `${side}\n${value}`;
    const known = silk.get(key);
    if (known) known.count++;
    else silk.set(key, { text: value, side, count: 1, source: `pcb:${file}（${layer}${reference && `、${reference}`}）` });
  };
  for (const node of childrenOf(board, "gr_text", "gr_text_box")) addText(node, node[1]);

  const references: string[] = [];
  const positions = new Set<string>();
  for (const part of childrenOf(board, "footprint", "module")) {
    const texts = childrenOf(part, "fp_text");
    const reference = childrenOf(part, "property").find((p) => p[1] === "Reference")?.[2] ?? texts.find((t) => t[1] === "reference")?.[2] ?? "?";
    for (const node of texts) if (node[1] === "user") addText(node, node[2], String(reference));
    if (isSwitch(String(part[1]))) {
      references.push(String(reference));
      const at = childrenOf(part, "at")[0] ?? [];
      positions.add([at[1], at[2]].map((v) => Number(v).toFixed(1)).join(","));
    }
  }
  return {
    file,
    ...(title && { title: { value: title, source: `pcb:${file} の title_block` } }),
    ...(revision && { revision: { value: revision, source: `pcb:${file} の title_block` } }),
    silk: [...silk.values()],
    switches: {
      footprints: references.length, positions: positions.size,
      references: references.sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join(", "),
      source: `pcb:${file} のフットプリント`,
    },
  };
}

function parseCsv(text: string): { cells: string[]; line: number }[] {
  const source = text.replace(/^\uFEFF/, "");
  const head = source.split("\n", 1)[0];
  const separator = [",", ";", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows: { cells: string[]; line: number }[] = [];
  let [cell, line, quoted] = ["", 1, false];
  let row = { cells: [] as string[], line };
  const endCell = () => { row.cells.push(cell.trim()); cell = ""; };
  const endRow = () => {
    endCell();
    if (row.cells.some(Boolean)) rows.push(row);
    row = { cells: [], line };
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator) endCell();
    else if (c === "\n") endRow();
    else if (c !== "\r") cell += c;
  }
  if (cell || row.cells.length) endRow();
  return rows;
}

const COLUMNS = {
  qty: /^(?:qty|quantity|count|q'?ty|数量|個数|本数|枚数)\b|^(?:数量|個数|本数|枚数)/i,
  references: /^(?:ref|designator|reference|位置|部品番号)/i,
  part: /^(?:mpn|mfr|manufacturer.?part|part.?(?:no|number|#)|型番|品番|lcsc)/i,
  name: /^(?:name|item|part|description|comment|value|品名|部品|名称|種類)/i,
};
const SCREW = /\bM\d+(?:\.\d+)?\s*[x×*]\s*\d|screw|bolt|ネジ|ねじ|ボルト/i;

export function bomFacts(text: string, file: string): PartFacts[] {
  const [header, ...rows] = parseCsv(text);
  const column = (pattern: RegExp) => header?.cells.findIndex((h) => pattern.test(h)) ?? -1;
  const [qty, references, part] = [COLUMNS.qty, COLUMNS.references, COLUMNS.part].map(column);
  const name = header?.cells.findIndex((h, i) => i !== part && COLUMNS.name.test(h)) ?? -1;
  if (name < 0 && part < 0) throw new Error("部品名の列（name / value / description / 品名 など）がある CSV ではありません");
  return rows.map(({ cells, line }) => {
    const listed = cells[qty] ?? "";
    const refs = cells[references] ?? "";
    // 「R1-R4」のような範囲は、いくつ付くかを決めつけない。
    const count = /\d\s*[-~〜]\s*[A-Z]*\d/i.test(refs) ? 0 : refs.split(/[\s,;]+/).filter(Boolean).length;
    const value = qty < 0 && count ? String(count) : listed;
    const exact = /^\d+$/.test(value);
    const conflict = exact && count > 0 && count !== Number(value);
    const note = conflict ? `個数の欄は ${value} ですが、部品番号は ${count} 個あります`
      : !exact ? (listed ? `個数の欄が「${listed}」で、数が決まりません` : "個数が書かれていません")
        : qty < 0 ? "個数の列がないため、部品番号を数えました" : undefined;
    return {
      name: [cells[name], cells[part]].filter(Boolean).join(" / "),
      qty: exact && !conflict ? Number(value) : "unverified",
      ...(refs && { references: refs }),
      source: `bom:${file} の ${line} 行目`,
      ...(note && { note }),
    };
  });
}

export function collectFacts(files: readonly { path: string; text: string }[]): GuideFacts {
  const boards = files.filter((f) => factsKind(f.path) === "board").map((f) => boardFacts(f.text, f.path));
  const parts = files.filter((f) => factsKind(f.path) === "parts").flatMap((f) => bomFacts(f.text, f.path));
  const screws = parts.filter((p) => SCREW.test(p.name));
  const unverified = [
    "キー数（基板のスイッチの位置は上限。左右の枚数と、同時に使わない位置を設計者の資料で確かめる）",
    "ネジの本数と締める場所（BOM の個数は予備や複数台分を含むことがある。CAD か実物で数える）",
    ...boards.filter((b) => !b.revision).map((b) => `${b.file} の版（title_block に rev がない）`),
    ...boards.filter((b) => !b.silk.length).map((b) => `${b.file} の刻印（印刷される文字が見つからない）`),
    ...boards.flatMap((b) => b.silk.filter((s) => s.text.includes("${")).map((s) => `${b.file} の刻印「${s.text}」（発注時に決まる変数を含む）`)),
    ...parts.filter((p) => p.qty === "unverified").map((p) => `${p.name} の個数（${p.source}: ${p.note}）`),
  ];
  return {
    boards,
    parts,
    keys: {
      value: "unverified", reason: "スイッチの位置の数は、両面対応や差し替え用の位置も含む上限です",
      candidates: boards.filter((b) => b.switches.footprints).map((b) => ({ value: b.switches.positions, source: b.switches.source })),
    },
    screws: { value: "unverified", reason: "BOM の個数だけでは、締める場所と 1 台分の本数が決まりません", candidates: screws },
    unverified,
  };
}
