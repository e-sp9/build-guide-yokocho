/**
 * ガイド JSON の書式（キーの順序・インデント）を揃える。
 * scripts/new-guide.ts の出力と `pnpm guide:validate --fix` で使う。
 */

export const GUIDE_KEY_ORDER = [
  "name",
  "designer",
  "description",
  "descriptionEn",
  "url",
  "native",
  "tags",
  "tagsEn",
  "shopLinks",
  "image",
  "imageAlt",
  "addedAt",
  "updatedAt",
] as const;

const str = (v: unknown) => JSON.stringify(v);

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function formatGuideJson(data: Record<string, unknown>): string {
  const keys = [
    ...GUIDE_KEY_ORDER.filter((k) => k in data),
    ...Object.keys(data).filter((k) => !(GUIDE_KEY_ORDER as readonly string[]).includes(k)),
  ];
  const lines = keys.map((key) => {
    const value = data[key];
    // オブジェクトの配列のときだけ 1 行 1 件で整形する（想定外の型は値を壊さずそのまま出す）
    if (key === "shopLinks" && Array.isArray(value) && value.every(isPlainObject)) {
      if (value.length === 0) return `  "shopLinks": []`;
      const items = value.map((obj) => {
        const inner = Object.keys(obj)
          .sort((a, b) => (a === "name" ? -1 : b === "name" ? 1 : 0))
          .map((k) => `${str(k)}: ${str(obj[k])}`)
          .join(", ");
        return `    { ${inner} }`;
      });
      return `  "shopLinks": [\n${items.join(",\n")}\n  ]`;
    }
    if (Array.isArray(value)) return `  ${str(key)}: [${value.map(str).join(", ")}]`;
    return `  ${str(key)}: ${str(value)}`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}
