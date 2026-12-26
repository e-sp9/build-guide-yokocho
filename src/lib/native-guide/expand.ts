/**
 * 本文（ja.mdx / en.mdx）の構文木に guide.yaml の値を差し込む。
 *
 * 部品は実行時のコンポーネントにせず、ここで普通の見出し・表・図に展開する。サイトのビルド、
 * `pnpm guide:validate`、検索索引、テストが同じ展開結果を使うので、検査を通った本文だけが載る。
 */
import remarkGfm from "remark-gfm";
import remarkMdx from "remark-mdx";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { Locale } from "../../i18n/ui";
import { factsTable, screwPhrase, TABLES, type TableName } from "./facts";
import { nearest, type Finding } from "./issue";
import { element, lineAt, text, textOf, type MdNode } from "./mdast";
import type { NativeGuide } from "./schema";

export type Section = { id: string; depth: number; text: string; line: number; prep?: string; phase?: string; step?: string };
type Use = { line: number; section?: Section };
export type ScrewUse = Use & { joints: string[]; trial: boolean };
export type FigureUse = Use & { id: string; number: number; alt: string };
export type TableUse = Use & { of: TableName };
export type Outline = { sections: Section[]; screws: ScrewUse[]; figures: FigureUse[]; tables: TableUse[] };

/** 本文で使える部品と属性。値の型は文字列（value）か、付けるだけの印（flag）だけ。 */
export const COMPONENTS: Record<string, Record<string, "value" | "flag">> = {
  Screws: { joint: "value", short: "flag", trial: "flag" },
  FactsTable: { of: "value" },
  Figure: { id: "value", alt: "value" },
};
const BLOCKS = new Set(["FactsTable", "Figure"]);
const COMPONENT_LIST = Object.keys(COMPONENTS).map((c) => `<${c}>`).join(" ");

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm);
export const parseGuideMdx = (source: string) => parser.parse(source) as MdNode;

const isJsx = (n: MdNode) => n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement";
const isComment = (n: MdNode) => /^mdx(Text|Flow)Expression$/.test(n.type) && /^\s*(\/\*[\s\S]*\*\/\s*)?$/.test(n.value ?? "");
const isBlank = (n: MdNode) => n.type === "text" && !n.value!.trim();

/** 段落に部品だけを置いたとき、段落を外して部品そのものを返す。 */
function lone(node: MdNode): MdNode | undefined {
  if (isJsx(node)) return node;
  if (node.type !== "paragraph") return undefined;
  const rest = node.children!.filter((c) => !isBlank(c));
  return rest.length === 1 && isJsx(rest[0]) ? rest[0] : undefined;
}

type Options = {
  /** 図の画像が、座標を確かめたときのままか。違えば座標を出さない。 */
  spotsValid?: (figure: string) => boolean;
};

export function expandGuide(tree: MdNode, guide: NativeGuide | null, lang: Locale, { spotsValid = () => true }: Options = {}) {
  const ja = lang === "ja";
  const findings: Finding[] = [];
  const outline: Outline = { sections: [], screws: [], figures: [], tables: [] };
  const report = (code: string, node: MdNode, message: string, fix: string, values: Pick<Finding, "expected" | "actual"> = {}) =>
    findings.push({ code, line: lineAt(node), message, ...values, fix });

  let section: Section | undefined;
  const prep = new Set(guide?.routes.flatMap((r) => r.include));
  let chapter: Section | undefined;
  let step = 0;

  function heading(node: MdNode): MdNode {
    const children = [...node.children!];
    const id = children.at(-1)?.value?.match(/^\s*\/\*\s*#([a-z0-9]+(?:-[a-z0-9]+)*)\s*\*\/\s*$/)?.[1];
    if (id && children.at(-1)!.type === "mdxTextExpression") {
      children.pop();
      const last = children.at(-1);
      if (last?.type === "text") children[children.length - 1] = { ...last, value: last.value!.trimEnd() };
    }
    const label = textOf({ type: "heading", children });
    if (node.depth !== 2 && node.depth !== 3) {
      report("section/depth", node, "見出しは ## と ### だけを使います", "章は ##、章の中の節は ### にします。", { actual: "#".repeat(node.depth!) });
    }
    if (!id) {
      report("section/no-id", node, `見出し「${label}」に ID がありません`,
        `行の終わりに {/* #battery */} のような ID を付けます。日英で同じ ID にし、公開後は変えません。`);
    } else if (outline.sections.some((s) => s.id === id)) {
      report("section/duplicate-id", node, `見出しの ID ${id} が 2 回出てきます`, "節ごとに別の ID を付けます。", { actual: id });
    }
    section = { id: id ?? "", depth: node.depth!, text: label, line: lineAt(node) };
    if (node.depth === 2) {
      chapter = section;
      step = 0;
      section.phase = id?.match(/^phase-(\d+)$/)?.[1];
    } else {
      step++;
      if (chapter?.phase) {
        section.phase = chapter.phase;
        section.step = `${chapter.phase}.${String(step).padStart(2, "0")}`;
      }
    }
    if (chapter && prep.has(chapter.id)) section.prep = chapter.id;
    outline.sections.push(section);

    const first = children[0];
    const phase = first?.type === "text" ? first.value!.match(/^Phase (\d+):?/) : null;
    if (node.depth === 2 && section.phase && phase) {
      if (phase[1] !== section.phase) {
        report("section/phase", node, "見出しの Phase 番号が ID と違います", "見出しか ID のどちらかを直します。", { expected: `Phase ${section.phase}`, actual: phase[0] });
      }
      children.splice(0, 1, element("span", [text(phase[0])], { className: ["phase"] }), text(first.value!.slice(phase[0].length)));
    }
    return {
      ...node,
      children,
      data: {
        hProperties: {
          id: section.id,
          tabIndex: -1,
          ...(section.prep && { "data-prep": section.prep }),
          ...(section.step && { "data-step": section.step }),
          ...(id && guide?.sections.safety === id && { className: ["safety"] }),
        },
      },
    };
  }

  /** 属性を読む。書き間違いは、ビルドで黙って捨てられる前にすべて指摘する。 */
  function propsOf(node: MdNode): Record<string, string | true> | undefined {
    const name = node.name!;
    const known = COMPONENTS[name];
    const props: Record<string, string | true> = {};
    let valid = true;
    const fail = (message: string, fix: string, values: Pick<Finding, "expected" | "actual">, code = "component/props") => {
      valid = false;
      report(code, node, message, fix, values);
    };
    const noAlt = () => fail(`<${name}> に代替テキストがありません`, "図を見なくても作業の要点が伝わるように、写っているものと位置関係を alt=\"…\" に書きます。", { expected: "alt=\"…\"" }, "figure/alt");
    for (const { name: key, value } of node.attributes ?? []) {
      if (!key || (value && typeof value === "object")) {
        fail(`<${name}> の属性に式 { … } は使えません`, "値を \"…\" で書きます。", { expected: Object.keys(known), actual: key ?? "{...}" });
      } else if (!Object.hasOwn(known, key)) {
        const guess = nearest(key, Object.keys(known));
        fail(`<${name}> に ${key} という属性はありません`,
          guess && guess.distance <= 2 ? `${guess.value} の書き間違いを直します。`
            : `${key} を消します。${name === "Screws" ? "ネジの種類と本数は guide.yaml の joints から入ります。" : ""}`,
          { expected: Object.keys(known), actual: key });
      } else if (key === "alt" && !value?.trim()) {
        noAlt();
      } else if (known[key] === "flag" ? value !== null && value !== undefined : !value) {
        fail(`<${name}> の ${key} の書き方が違います`, known[key] === "flag" ? `値を付けずに ${key} とだけ書きます。` : `${key}="…" の形で値を書きます。`,
          { expected: known[key] === "flag" ? key : `${key}="…"`, actual: value ?? key });
      } else props[key] = value || true;
    }
    for (const [key, type] of Object.entries(known)) {
      if (type === "value" && !(node.attributes ?? []).some((a) => a.name === key)) {
        if (key === "alt") noAlt();
        else fail(`<${name}> に ${key} がありません`, `${key}="…" を足します。`, { expected: Object.keys(known), actual: Object.keys(props) });
      }
    }
    return valid ? props : undefined;
  }

  /**
   * 締結箇所を写した図へのリンク。JS があれば、図の中のその位置を拡大して開く。
   * 文字は変えず、座標を確かめ直していない図には付けない。
   */
  function showOnFigure(joint: string, children: MdNode[]): MdNode[] {
    for (const { id, number } of outline.figures) {
      const figure = guide!.figures[id];
      const at = figure?.spots?.[joint];
      if (!at || !spotsValid(id)) continue;
      const name = children.map(textOf).join("");
      return [element("a", children, {
        href: `#figure-${id}`,
        className: ["spot"],
        "data-spot": [number, at[0] / figure.width, at[1] / figure.height].map((n) => +n.toFixed(3)).join(" "),
        ariaLabel: ja ? `${name}（図${number}で位置を見る）` : `${name} (show on Figure ${number})`,
      })];
    }
    return children;
  }

  /** 図の番号と締める節は本文の最後まで読まないと決まらないので、差し込みは 2 周目で行う。 */
  const later: (() => void)[] = [];

  function screws(node: MdNode, props: Record<string, string | true>): MdNode[] {
    const listed = String(props.joint).trim().split(/\s+/);
    const ids = [...new Set(listed)];
    outline.screws.push({ joints: ids, trial: props.trial === true, line: lineAt(node), section });
    if (ids.length < listed.length) {
      const repeated = ids.filter((id) => listed.indexOf(id) !== listed.lastIndexOf(id));
      report("joint/duplicate", node, `1 つの <Screws> に、締結箇所 ${repeated.join("、")} を 2 回以上書いています`,
        `本数が二重に数えられます。余分な ${repeated.join("、")} を消し、joint="${ids.join(" ")}" にします。`, { expected: ids, actual: listed });
      return [];
    }
    if (!guide) return [];
    const joints = ids.flatMap((id) => {
      const joint = guide.joints.find((j) => j.id === id);
      if (!joint) {
        const known = guide.joints.map((j) => j.id);
        report("joint/unknown", node, `締結箇所 ${id} が guide.yaml にありません`,
          `joint="${nearest(id, known)?.value ?? "…"}" の書き間違いを直すか、joints に根拠つきで足します。`, { expected: known, actual: id });
      }
      return joint ?? [];
    });
    if (!joints.length || joints.length !== ids.length || !joints.every((j) => guide.screws[j.screw])) return [];
    if (new Set(joints.map((j) => j.screw)).size > 1) {
      report("screw/mixed", node, "1 つの <Screws> に違う長さのネジが混ざっています", "ネジの種類ごとに <Screws> を分けます。", { actual: joints.map((j) => `${j.id}: ${j.screw}`) });
      return [];
    }
    const { before, name, after } = screwPhrase(guide, joints, lang, props.short === true);
    const label = element("span", [], { className: ["screws"], "data-joint": ids.join(" "), "data-screw": joints[0].screw });
    later.push(() => {
      label.children = [text(before), ...showOnFigure(ids[0], [text(name)]), text(after)].filter((c) => c.value !== "");
    });
    return [label];
  }

  function factsTableAt(node: MdNode, props: Record<string, string | true>): MdNode[] {
    const of = props.of as TableName;
    if (!TABLES.includes(of)) {
      report("component/props", node, `<FactsTable> に of="${of}" という表はありません`, `of="${nearest(of, TABLES)!.value}" の書き間違いを直します。`, { expected: TABLES, actual: of });
      return [];
    }
    outline.tables.push({ of, line: lineAt(node), section });
    if (!guide) return [];
    const table: MdNode = { type: "table", position: node.position };
    later.push(() => {
      const tightenedAt = (joint: string) => outline.screws.find((s) => !s.trial && s.joints.includes(joint))?.section;
      const at = guide.joints.map((j) => tightenedAt(j.id));
      Object.assign(table, factsTable(of, guide, lang, (joint) => {
        const target = tightenedAt(joint.id);
        if (!target) return [];
        const name = ja ? `「${target.text}」` : `${target.phase ? ", " : ""}"${target.text}"`;
        return [{ type: "link", url: `#${target.id}`, children: [text(`${target.phase ? `Phase ${target.phase}` : ""}${name}`)] }];
      }, at.some((s) => s?.phase)));
      for (const row of table.children!) {
        const joint = row.data?.hProperties?.["data-joint"];
        if (joint) row.children![0].children = showOnFigure(joint as string, row.children![0].children!);
      }
    });
    return [table];
  }

  function figure(node: MdNode, props: Record<string, string | true>): MdNode[] {
    const id = String(props.id);
    const paragraphs = node.children!.filter((c) => !isBlank(c));
    const caption = paragraphs.length === 1 && paragraphs[0].type === "paragraph" ? paragraphs[0].children! : paragraphs;
    if (!caption.length || caption.some((c) => /^(paragraph|list|table|heading|mdxJsxFlowElement)$/.test(c.type))) {
      report("figure/caption", node, `図 ${id} の説明は 1 つの段落で書いてください`, "<Figure …> と </Figure> の間に、図から読み取ることを 1 段落で書きます。");
    }
    if (outline.figures.some((f) => f.id === id)) {
      report("figure/duplicate", node, `図 ${id} を 2 回載せています`, "2 回目は「図4」のように番号で参照します。", { actual: id });
    }
    const number = outline.figures.length + 1;
    outline.figures.push({ id, number, alt: String(props.alt), line: lineAt(node), section });
    if (!guide) return [];
    const data = guide.figures[id];
    if (!data) {
      const known = Object.keys(guide.figures);
      report("figure/unknown", node, `図 ${id} が guide.yaml の figures にありません`,
        `id="${nearest(id, known)?.value ?? "…"}" の書き間違いを直すか、figures に画像を登録します。`, { expected: known, actual: id });
      return [];
    }
    const image: MdNode = {
      type: "image", url: `./images/${data.file}`, alt: String(props.alt),
      data: { hProperties: number === 1 ? { loading: "eager" } : {} },
    };
    const focus = data.focus && spotsValid(id) ? [data.focus[0] / data.width, data.focus[1] / data.height] : undefined;
    return [element("figure", [
      element("button", [image], {
        type: "button", ariaHasPopup: "dialog", ariaLabel: ja ? `図${number}を拡大` : `Enlarge figure ${number}`,
        ...(focus && { "data-focus": focus.join(" ") }),
      }),
      element("figcaption", [element("b", [text(ja ? `図${number}` : `Figure ${number}.`)]), text(" "), ...caption.flatMap(expand)]),
    ], { id: `figure-${id}` })];
  }

  function component(node: MdNode): MdNode[] {
    const { name } = node;
    const attributes = (node.attributes ?? []).map((a) => a.name ?? "{...}");
    if (!name || /^[a-z]/.test(name)) {
      const styled = attributes.filter((a) => /^(style|class|className)$/.test(a));
      if (styled.length) {
        report("ui/style", node, `<${name}> で見た目を指定しています`, "見た目はサイト側でそろえるので、指定ごと消します。", { actual: styled });
      }
      report("ui/raw-html", node, `HTML の <${name ?? ""}> は使えません`,
        `見出し・表・箇条書きは Markdown で、図と数値は ${COMPONENT_LIST} で書きます。`, { actual: `<${[name ?? "", ...attributes].join(" ")}>` });
      return (node.children ?? []).flatMap(expand);
    }
    if (!Object.hasOwn(COMPONENTS, name)) {
      const guess = nearest(name, Object.keys(COMPONENTS))!;
      report("component/unknown", node, `<${name}> という部品はありません`,
        guess.distance <= 3 ? `<${guess.value}> の書き間違いを直します。` : `使える部品は ${COMPONENT_LIST} だけです。普通の文章か Markdown の表で書き直します。`,
        { expected: Object.keys(COMPONENTS), actual: name });
      return [];
    }
    const props = propsOf(node);
    if (!props) return [];
    if (name === "Screws") return screws(node, props);
    return name === "Figure" ? figure(node, props) : factsTableAt(node, props);
  }

  function expand(node: MdNode): MdNode[] {
    if (isJsx(node)) {
      if (BLOCKS.has(node.name ?? "")) {
        report("component/place", node, `<${node.name}> は独立した行に置いてください`, "前後に空行を入れ、文や箇条書きの外に出します。");
        return [];
      }
      return component(node);
    }
    if (node.type === "mdxjsEsm") {
      report("ui/import", node, "本文で import / export は使えません", `行ごと消します。${COMPONENT_LIST} は import なしで使えます。`, { actual: node.value?.split("\n")[0] });
      return [];
    }
    if (/^mdx(Text|Flow)Expression$/.test(node.type)) {
      if (!isComment(node)) {
        report("ui/expression", node, "本文に式 { … } は書けません", "値をそのまま書くか、guide.yaml に入れて部品で表示します。", { actual: `{${node.value}}` });
      }
      return [];
    }
    if (node.type === "image" || node.type === "imageReference") {
      report("figure/markdown", node, "図は ![…](…) では載せられません",
        "画像を guide.yaml の figures に登録し、<Figure id=\"…\" alt=\"…\">説明</Figure> で載せます。", { actual: node.url });
      return [];
    }
    return [node.children ? { ...node, children: node.children.flatMap(expand) } : node];
  }

  tree.children = (tree.children ?? []).flatMap((node) => {
    if (node.type === "heading") {
      const next = heading(node);
      return [{ ...next, children: next.children!.flatMap(expand) }];
    }
    const only = lone(node);
    if (!only) return expand(node);
    if (BLOCKS.has(only.name ?? "")) return component(only);
    const inside = component(only);
    return inside.length ? [{ type: "paragraph", children: inside, position: node.position }] : [];
  });
  for (const run of later) run();
  return { outline, findings };
}

