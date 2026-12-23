/** 本文は変更せず、日英で共通の節番号と、図・表を操作するための構造を付ける。 */
type Node = { type: string; tagName?: string; value?: string; properties?: Record<string, unknown>; children?: Node[] };
type Properties = NonNullable<Node["properties"]>;
const element = (tagName: string, children: Node[], properties: Properties = {}): Node =>
  ({ type: "element", tagName, properties, children });
const text = (value: string): Node => ({ type: "text", value });
const textOf = (n: Node): string => n.value ?? (n.children ?? []).map(textOf).join("");

const caption = /^(図\d+|Figure \d+\.) /;
const unbroken = /[−±]?\d[\d,.]*(?:[〜–][−±]?\d[\d,.]*)? *(?:[mkµμ]?[VAΩW]|mm|°C|°|%|g|個|枚|本|秒|回|キー|か所|極|種類)(?![a-zA-Z])|M\d+×\d+|Phase \d+/gu;
const readingTerms = new RegExp(unbroken.source + "|[\\p{Script=Katakana}ー]{3,12}", "gu");
const caution = /進まない|ないでください|止めます|電源を切り、原因|必ず.*ください|do not|stop here|always use|switch the power off and/i;

function typeset(node: Node) {
  if (!node.children || node.tagName === "pre" || node.tagName === "code") return;
  if (node.tagName === "td") {
    const value = textOf(node);
    // 短い型番・判定は一続きにし、長い説明には読みやすい折り返し幅を残す。
    const width = value.replace(/[^ -~]/gu, "xx").length;
    if (/^(止める|Stop)$/.test(value)) node.properties!.className = ["stop"];
    else if (width <= 16) node.properties!.className = ["compact"];
    else node.properties!.className = [width > 28 ? "prose" : "medium"];
  }
  if (node.tagName === "th") node.properties!.scope = "col";
  if ((node.tagName === "p" || node.tagName === "li") && caution.test(textOf(node))) node.properties!.className = ["caution"];
  node.children = node.children.flatMap((child) => {
    if (child.type !== "text" || !child.value) {
      typeset(child);
      return [child];
    }
    const result: Node[] = [];
    // 段落とキャプションでは短いカタカナ語の途中で改行しない。
    const terms = node.tagName === "p" ? readingTerms : unbroken;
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
    const path = file.path?.replaceAll("\\", "/");
    if (!path?.includes("/native-guides/")) return;
    const ja = path.endsWith("/ja.md");
    const nodes = (tree.children ?? []).filter((n) => n.type !== "text" || n.value?.trim());
    const out: Node[] = [];
    let heading = ja ? "概要" : "Overview";
    let chapter = 0;
    let step = 0;
    let phase = "";
    let figure = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.tagName === "h2" || n.tagName === "h3") {
        heading = textOf(n);
        const main = n.tagName === "h2";
        if (main) {
          chapter++;
          step = 0;
          phase = heading.match(/^Phase (\d+)\b/)?.[1] ?? "";
        } else step++;
        const group = phase ? `phase-${phase}` : `chapter-${chapter}`;
        n.properties = {
          id: main ? group : `${group}-${step}`,
          tabIndex: -1,
          ...(phase && !main && { "data-step": `${phase}.${String(step).padStart(2, "0")}` }),
          ...(/^(安全|Safety)/.test(heading) && { className: ["safety"] }),
        };
        if (main && phase && n.children?.length === 1 && n.children[0].type === "text") {
          const label = heading.match(/^Phase \d+:?/)![0];
          n.children = [element("span", [text(label)], { className: ["phase"] }), text(heading.slice(label.length))];
        }
        out.push(n);
        continue;
      }

      const img = n.children?.length === 1 && n.children[0].tagName === "img" ? n.children[0] : null;
      if (n.tagName === "p" && img) {
        if (figure === 0 && out.length && out.every((p) => p.tagName === "p")) {
          out.splice(0, out.length, element("div", [...out], { className: ["lead"] }));
        }
        if (figure === 0) img.properties!.loading = "eager";
        figure++;
        const next = nodes[i + 1];
        const label = next?.tagName === "p" && textOf(next).match(caption)?.[1];
        const zoom = element("button", [img], {
          type: "button", ariaHasPopup: "dialog",
          ariaLabel: ja ? `図${figure}を拡大` : `Enlarge figure ${figure}`,
        });
        const contents = [zoom];
        if (label) {
          const first = next.children![0];
          if (first.value?.startsWith(label)) {
            first.value = first.value.slice(label.length);
            next.children!.unshift(element("b", [text(label)]));
          }
          typeset(next);
          contents.push({ ...next, tagName: "figcaption" });
          i++;
        }
        out.push(element("figure", contents));
        continue;
      }

      typeset(n);
      if (n.tagName === "table") {
        out.push(element("div", [
          element("div", [n], { className: ["table-scroll"], role: "region", tabIndex: 0, ariaLabel: heading }),
        ], { className: ["sheet"], "data-hint": ja ? "左右にスクロール" : "Scroll sideways" }));
      } else out.push(n);
    }
    // 図に隣接する一連の手順は、広い画面で図を参照しながら読めるようにする。
    tree.children = [];
    for (let i = 0; i < out.length; i++) {
      const first = out[i];
      const second = out[i + 1];
      if ((first.tagName === "ol" && second?.tagName === "figure") ||
          (first.tagName === "figure" && second?.tagName === "ol" && out[i - 1]?.tagName === "h3")) {
        tree.children.push(element("div", [first, second], { className: ["illustrated"] }));
        i++;
      } else tree.children.push(first);
    }
  };
}
