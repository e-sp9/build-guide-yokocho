/** 本文の構文木。remark / rehype の型から、このサイトで使う範囲だけを取り出したもの。 */
export type MdxAttribute = { type: string; name?: string; value?: string | null | { type: string; value?: string } };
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
  position?: { start: { line: number; column: number } };
  data?: { hName?: string; hProperties?: Record<string, unknown> };
};

export const textOf = (node: MdNode): string => node.value ?? (node.children ?? []).map(textOf).join("");
export const lineAt = (node: MdNode) => node.position?.start.line ?? 1;

export function* walk(node: MdNode): Generator<MdNode> {
  yield node;
  for (const child of node.children ?? []) yield* walk(child);
}

export const text = (value: string): MdNode => ({ type: "text", value });
/** HTML の要素になる節点。remark-rehype が hName と hProperties を読む。 */
export const element = (hName: string, children: MdNode[], hProperties: Record<string, unknown> = {}): MdNode =>
  ({ type: hName, children, data: { hName, hProperties } });

/** guide.yaml の文字列。`…` で囲んだ刻印だけを等幅にする。 */
export function inline(value: string): MdNode[] {
  return value.split("`").flatMap((part, i): MdNode[] => part ? [{ type: i % 2 ? "inlineCode" : "text", value: part }] : []);
}
