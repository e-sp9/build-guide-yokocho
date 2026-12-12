/**
 * 絞り込み（ファセット）の定義。
 * データの `tags`（日本語タグ）を正として、どのタグがどの絞り込み項目に該当するかを決める。
 * ここに無いタグは「特徴タグ」として `tag` パラメータで AND 絞り込みできる。
 */

export type FacetGroupId = "form" | "size" | "layout" | "switch";

export type FacetOption = {
  /** URL に載る値（例: form=split） */
  value: string;
  label: { ja: string; en: string };
  /** この選択肢に該当する日本語タグ（いずれか1つを含めば該当） */
  tags: string[];
};

export type FacetGroup = {
  id: FacetGroupId;
  label: { ja: string; en: string };
  options: FacetOption[];
};

export const FACET_GROUPS: FacetGroup[] = [
  {
    id: "form",
    label: { ja: "形状", en: "Form" },
    options: [
      { value: "split", label: { ja: "分割", en: "Split" }, tags: ["分割"] },
      { value: "unibody", label: { ja: "一体型", en: "Unibody" }, tags: ["一体型"] },
      { value: "macropad", label: { ja: "マクロパッド", en: "Macropad" }, tags: ["マクロパッド"] },
    ],
  },
  {
    id: "size",
    label: { ja: "サイズ", en: "Size" },
    options: [
      { value: "30", label: { ja: "30%", en: "30%" }, tags: ["30%"] },
      { value: "40", label: { ja: "40%台", en: "40–45%" }, tags: ["40%", "45%"] },
      { value: "50", label: { ja: "50%", en: "50%" }, tags: ["50%"] },
      { value: "60", label: { ja: "60%", en: "60%" }, tags: ["60%"] },
      { value: "65", label: { ja: "65–70%", en: "65–70%" }, tags: ["65%", "70%"] },
      { value: "75", label: { ja: "75%", en: "75%" }, tags: ["75%"] },
      {
        value: "80",
        label: { ja: "80%以上", en: "80%+" },
        tags: ["80%", "TKL", "1800", "173%"],
      },
    ],
  },
  {
    id: "layout",
    label: { ja: "配列", en: "Layout" },
    options: [
      { value: "column", label: { ja: "カラムスタッガード", en: "Column-staggered" }, tags: ["カラムスタッガード"] },
      { value: "row", label: { ja: "ロウスタッガード", en: "Row-staggered" }, tags: ["ロウスタッガード"] },
      { value: "ortho", label: { ja: "オーソリニア", en: "Ortholinear" }, tags: ["オーソリニア"] },
      { value: "alice", label: { ja: "Alice配列", en: "Alice layout" }, tags: ["Alice配列"] },
    ],
  },
  {
    id: "switch",
    label: { ja: "スイッチ", en: "Switch" },
    options: [
      { value: "mx", label: { ja: "MX互換", en: "MX" }, tags: ["MX互換"] },
      { value: "choc", label: { ja: "Choc互換", en: "Choc" }, tags: ["Choc互換"] },
      { value: "alps", label: { ja: "Alps互換", en: "Alps" }, tags: ["Alps互換"] },
      { value: "magnetic", label: { ja: "磁気式", en: "Magnetic" }, tags: ["磁気式"] },
    ],
  },
];

/** ファセットに属する日本語タグの集合（特徴タグと区別するため） */
export const FACET_TAGS: ReadonlySet<string> = new Set(
  FACET_GROUPS.flatMap((g) => g.options.flatMap((o) => o.tags))
);

/** タグの順序（特徴タグを並べるときの優先順位）。ここに無いタグは件数順。 */
export const FEATURE_TAG_PRIORITY = [
  "無線",
  "ホットスワップ",
  "ロープロファイル",
  "トラックボール",
  "ポインティングデバイス",
  "ロータリーエンコーダ",
  "OLED",
  "RGB LED",
  "ガスケットマウント",
  "スルーホール",
  "3Dプリント",
  "テンキー",
];

/**
 * 英語タグなどから URL 用のタグキーを作る（例: "rotary encoder" → "rotary-encoder"）。
 * 英字を含まない場合は元の文字列をそのまま使う。
 */
export function tagKeyFrom(text: string): string {
  const slug = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}%+]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || text;
}

/** ガイドの日本語タグから、各ファセットで該当する値の一覧を求める。 */
export function facetValuesFor(tags: readonly string[]): Record<FacetGroupId, string[]> {
  const result = { form: [], size: [], layout: [], switch: [] } as Record<FacetGroupId, string[]>;
  for (const group of FACET_GROUPS) {
    for (const option of group.options) {
      if (option.tags.some((t) => tags.includes(t))) result[group.id].push(option.value);
    }
  }
  return result;
}
