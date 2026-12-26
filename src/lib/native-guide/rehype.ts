/** 展開済みの本文に、組版と、図・表・組立記録を操作するための構造を付ける。文章は変更しない。 */
import { OVERVIEW } from "./contents";
import { isNativeGuidePath } from "./remark";

type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
type Properties = NonNullable<Node["properties"]>;
const element = (tagName: string, children: Node[], properties: Properties = {}): Node =>
  ({ type: "element", tagName, properties, children });
const text = (value: string): Node => ({ type: "text", value });
const textOf = (n: Node): string => n.value ?? (n.children ?? []).map(textOf).join("");

const unbroken = /[−±]?\d[\d,.]*(?:[〜–][−±]?\d[\d,.]*)? *(?:[mkµμ]?[VAΩW]|mm|°C|°|%|g|個|枚|本|秒|回|キー|か所|極|種類)(?![a-zA-Z])|M\d+×\d+|Phase \d+/gu;
const readingTerms = new RegExp(unbroken.source + "|[\\p{Script=Katakana}ー]{3,12}", "gu");
const caution = /進まない|ないでください|止めます|電源を切り、原因|必ず.*ください|do not|stop here|always use|switch the power off and/i;

function typeset(node: Node) {
  if (!node.children || node.tagName === "pre" || node.tagName === "code") return;
  const properties = (node.properties ??= {});
  if (node.tagName === "td") {
    const value = textOf(node);
    // 短い型番・判定は一続きにし、長い説明には読みやすい折り返し幅を残す。
    const width = value.replace(/[^ -~]/gu, "xx").length;
    const className = /^(止める|Stop)$/.test(value) ? "stop" : width <= 16 ? "compact" : width > 28 ? "prose" : "medium";
    properties.className = [className];
  }
  if (node.tagName === "th") properties.scope = "col";
  if (properties.align) {
    // MDX は align をインライン style に変えるため、紙面の指定が届くクラスにしておく。
    if (properties.align === "right") properties.className = [...((properties.className as string[]) ?? []), "num"];
    delete properties.align;
  }
  if ((node.tagName === "p" || node.tagName === "li") && caution.test(textOf(node))) properties.className = ["caution"];
  node.children = node.children.flatMap((child) => {
    if (child.type !== "text" || !child.value) {
      typeset(child);
      return [child];
    }
    const result: Node[] = [];
    // 段落とキャプションでは短いカタカナ語の途中で改行しない。
    const terms = node.tagName === "p" || node.tagName === "figcaption" ? readingTerms : unbroken;
    let start = 0;
    for (const match of child.value.matchAll(terms)) {
      result.push(text(child.value.slice(start, match.index)), element("span", [text(match[0])], { className: ["unit"] }));
      start = match.index + match[0].length;
    }
    result.push(text(child.value.slice(start)));
    return result;
  });
}

export function rehypeNativeGuide() {
  return (tree: Node, file: { path: string }) => {
    if (!isNativeGuidePath(file.path)) return;
    const ja = file.path.endsWith("/ja.mdx");
    const nodes = (tree.children ?? []).filter((n) => n.type !== "text" || n.value?.trim());
    const out: Node[] = [];
    let heading = OVERVIEW[ja ? "ja" : "en"];
    let figures = 0;
    /** 組立の工程にあたる節。最後に「組立済み」の欄を置く。 */
    let step: Node | undefined;
    const closeStep = () => {
      if (!step) return;
      const label = ja ? "組立済み" : "Done";
      const { id, dataStep } = step.properties!;
      out.push(element("label", [
        element("input", [], {
          type: "checkbox", autoComplete: "off", name: `phase-${String(dataStep).split(".")[0]}`, value: id, ariaLabel: `${label}: ${textOf(step)}`,
        }),
        text(label),
      ], { className: ["done"] }));
      step = undefined;
    };

    for (const n of nodes) {
      if (n.tagName === "h2" || n.tagName === "h3") {
        closeStep();
        heading = textOf(n);
        // Astro の rehype-raw を通ると、data-step は HTML の属性名から hast のプロパティ名に変わる。
        if (n.properties?.dataStep) step = n;
        out.push(n);
      } else if (n.tagName === "figure") {
        if (figures === 0 && out.length && out.every((p) => p.tagName === "p")) {
          out.splice(0, out.length, element("div", [...out], { className: ["lead"] }));
        }
        figures++;
        typeset(n.children!.find((c) => c.tagName === "figcaption")!);
        out.push(n);
      } else {
        typeset(n);
        out.push(n.tagName === "table"
          ? element("div", [
            element("div", [n], { className: ["table-scroll"], role: "region", tabIndex: 0, ariaLabel: heading }),
          ], { className: ["sheet"], "data-hint": ja ? "左右にスクロール" : "Scroll sideways" })
          : n);
      }
    }
    closeStep();
    // 図に隣接する一連の手順は、広い画面で図を参照しながら読めるようにする。
    tree.children = [];
    let prep: unknown;
    for (let i = 0; i < out.length; i++) {
      const first = out[i];
      const second = out[i + 1];
      if (first.tagName === "h2") prep = first.properties?.dataPrep;
      if ((first.tagName === "ol" && second?.tagName === "figure") ||
          (first.tagName === "figure" && second?.tagName === "ol" && out[i - 1]?.tagName === "h3")) {
        tree.children.push(element("div", [first, second], { className: ["illustrated"] }));
        i++;
      } else tree.children.push(first);
      if (prep) (tree.children.at(-1)!.properties ??= {}).dataPrep = prep;
    }
  };
}
