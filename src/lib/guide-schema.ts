import { z } from "astro/zod";
import { isValidIsoDate } from "./dates";
import { TAG_EN } from "./tags";

/**
 * ビルドガイド 1 件分のスキーマ。
 * Astro の Content Collection、pnpm guide:validate、エディタの補完（schemas/guide.schema.json）で使う。
 * describe と meta はエディタに出す説明と、型だけでは伝わらない形。変えたら pnpm schema:generate で書き出し直す。
 */

/** ファイル名（= ID）の形式。小文字英数字とハイフンのみ。 */
export const GUIDE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** キーボードの名前から作る ID。英数字を含まない名前では空になる。 */
export const guideIdFrom = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const must = (be: string) => ({ error: ({ input }: { input?: unknown }) => (input === undefined ? "必要な項目がありません" : be) });
const string = () => z.string(must("文字列で書いてください"));
const text = (max: number) => string().trim().min(1, "空にできません").max(max, `${max} 文字以内にしてください`);
const list = <T extends z.ZodType>(item: T) => z.array(item, must("[ ] で囲んで並べてください"));

const isoDate = string()
  .refine(isValidIsoDate, { message: "YYYY-MM-DD 形式の実在する日付を指定してください" })
  .meta({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" });

function isWebUrl(value: string): boolean {
  // "https:///example.com" のようにホストの前の区切りが崩れたものは URL パーサーが補正してしまうので先に弾く
  if (!/^https?:\/\/[^/\\\s]/i.test(value)) return false;
  try {
    const u = new URL(value);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

const webUrl = string()
  .trim()
  .refine(isWebUrl, { message: "http(s):// で始まる正しい URL を指定してください" })
  .meta({ pattern: "^https?://" });

const IMAGE_EXTENSION = /\.(png|jpe?g|webp|avif|gif|svg)$/i;

/**
 * サイト内の絶対パスとして安全か（public/ の外を指せないか）。
 * "/images/a.webp" は可、"//host"、"/../x"、"/a/./b"、"\\"、"%2e%2e"、"?#" を含むものは不可。
 */
export function isSafeSitePath(value: string): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  if (/[\\?#%]/.test(value)) return false;
  return value
    .slice(1)
    .split("/")
    .every((seg) => seg !== "" && seg !== "." && seg !== ".." && /^[A-Za-z0-9._-]+$/.test(seg));
}

/** サムネイル画像の指定: ホスト付きの https URL か、public/ 配下の画像ファイルへのサイト内パス */
export function isImageRef(value: string): boolean {
  if (value.startsWith("/")) return isSafeSitePath(value) && IMAGE_EXTENSION.test(value);
  if (!/^https:\/\/[^/\\\s]/i.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username && !u.password;
  } catch {
    return false;
  }
}

const tagText = text(40).refine((v) => !v.includes(","), { message: "タグにカンマ（,）は使えません" });
const unknownKeys = { error: (issue: { code?: string; keys?: string[] }) => (issue.code === "unrecognized_keys" ? `${issue.keys!.join("、")} という項目はありません` : undefined) };

export const shopLinkSchema = z.strictObject({ name: text(60).describe("ショップ名"), url: webUrl.describe("商品ページの URL") }, unknownKeys);

export const guideSchema = z
  .strictObject({
    name: text(80).describe("キーボードの名称"),
    designer: text(80).describe("設計者かブランドの名前"),
    description: text(280).describe("日本語の説明。形状、キー数、配列などの特徴を 280 文字以内で書く"),
    descriptionEn: text(280).optional().describe("英語の説明。日本語と同じ内容を 280 文字以内で書く"),
    url: webUrl.describe("ビルドガイドの URL。日本語のガイドがあれば優先する"),
    native: z.literal(true, "true と書くか、行ごと消してください").optional().describe("本文を src/content/native-guides/<id>/ に置いて、横丁に載せるガイドだけ true"),
    tags: list(tagText.meta({ enum: [...TAG_EN.keys()] })).min(1, "1 つ以上書いてください")
      .describe("日本語のタグ。英語のタグは自動で付く。形状（分割・一体型・マクロパッド）を必ず 1 つ入れる"),
    tagsEn: list(tagText).optional().describe("ふだんは書かない。src/lib/tags.ts にないタグを使うときだけ、tags と同じ数・同じ順で書く"),
    shopLinks: list(shopLinkSchema).default([]).describe("いま購入できるショップ。終売品と在庫切れは入れない"),
    addedAt: isoDate.describe("横丁に載せた日（YYYY-MM-DD）。新着順の並び替えに使う"),
    updatedAt: isoDate.optional().describe("URL、説明、タグ、ショップなどを最後に見直した日（YYYY-MM-DD）"),
    image: string()
      .trim()
      .refine(isImageRef, {
        message: "画像は https:// の URL か、public/ 配下の画像ファイルのパス（例: /images/guides/corne.webp）を指定してください",
      })
      .optional()
      .describe("サムネイル画像。https:// の URL か、public/ に置いた画像のパス（/images/…）"),
    imageAlt: text(120).optional().describe("画像の代替テキスト。image を書いたら必ず書く"),
  }, unknownKeys)
  .superRefine((g, ctx) => {
    if (g.tagsEn && g.tagsEn.length !== g.tags.length) {
      ctx.addIssue({
        code: "custom",
        path: ["tagsEn"],
        message: `tagsEn が tags と同じ数ではありません（tags: ${g.tags.length} 件, tagsEn: ${g.tagsEn.length} 件）`,
      });
    }
    if (!g.tagsEn) {
      g.tags.forEach((tag, i) => {
        if (!TAG_EN.has(tag)) ctx.addIssue({ code: "custom", path: ["tags", i], message: `タグ「${tag}」は対応表（src/lib/tags.ts）にないため、英語のタグを付けられません` });
      });
    }
    if (new Set(g.tags).size !== g.tags.length) {
      ctx.addIssue({ code: "custom", path: ["tags"], message: "tags に重複があります" });
    }
    if (g.updatedAt && g.updatedAt < g.addedAt) {
      ctx.addIssue({
        code: "custom",
        path: ["updatedAt"],
        message: "updatedAt は addedAt 以降の日付にしてください",
      });
    }
  })
  .transform((g) => ({ ...g, tagsEn: g.tagsEn ?? g.tags.map((tag) => TAG_EN.get(tag)!) }));

export type GuideInput = z.input<typeof guideSchema>;
export type GuideData = z.output<typeof guideSchema>;
