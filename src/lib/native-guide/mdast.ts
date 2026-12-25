/** 本文の構文木。remark / rehype の型から、このサイトで使う範囲だけを取り出したもの。 */
type Position = { start: { line: number; column: number } };
export type MdxAttribute = { type: string; name?: string; value?: string | null | { type: string; value?: string }; position?: Position };
export type MdNode = {
  type: string;
  value?: string;
  /** MDX の部品名。フラグメントは null。 */
  name?: string | null;
  attributes?: MdxAttribute[];
  url?: string;
  alt?: string | null;
  depth?: number;
  ordered?: boolean | null;
  align?: ("left" | "right" | "center" | null)[];
  children?: MdNode[];
  position?: Position;
  data?: { hName?: string; hProperties?: Record<string, unknown> };
};

export const textOf = (node: MdNode): string => node.value ?? (node.children ?? []).map(textOf).join("");
export const lineAt = (node: Pick<MdNode, "position">) => node.position?.start.line ?? 1;

export function* walk(node: MdNode): Generator<MdNode> {
  yield node;
  for (const child of node.children ?? []) yield* walk(child);
}

/** 段落の文字列。途中の部品や改行の指定も含めて元と同じ数だけ改行を残すので、改行を数えれば元の行が分かる。 */
export function linedText(node: MdNode): string {
  let result = "";
  let line = lineAt(node);
  for (const { value, position } of walk(node)) {
    if (value === undefined) continue;
    const gap = Math.max(0, (position?.start.line ?? line) - line);
    result += "\n".repeat(gap) + value;
    line += gap + value.split("\n").length - 1;
  }
  return result;
}

export const text = (value: string): MdNode => ({ type: "text", value });
/** HTML の要素になる節点。remark-rehype が hName と hProperties を読む。 */
export const element = (hName: string, children: MdNode[], hProperties: Record<string, unknown> = {}): MdNode =>
  ({ type: hName, children, data: { hName, hProperties } });

/** guide.yaml の文字列。`…` で囲んだ刻印だけを等幅にする。 */
export function inline(value: string): MdNode[] {
  return value.split("`").flatMap((part, i): MdNode[] => part ? [{ type: i % 2 ? "inlineCode" : "text", value: part }] : []);
}
