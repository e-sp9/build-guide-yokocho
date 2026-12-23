import { z } from "astro/zod";
import { isValidIsoDate } from "./dates";

/**
 * ビルドガイド 1 件分のスキーマ。
 * Astro の Content Collection と CLI のバリデーター（scripts/validate-guides.ts）の両方で使う。
 */

/** ファイル名（= ID）の形式。小文字英数字とハイフンのみ。 */
export const GUIDE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const isoDate = z
  .string()
  .refine(isValidIsoDate, { message: "YYYY-MM-DD 形式の実在する日付を指定してください" });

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

const webUrl = z
  .string()
  .trim()
  .refine(isWebUrl, { message: "http(s):// で始まる正しい URL を指定してください" });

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

const tagText = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((v) => !v.includes(","), { message: "タグにカンマ（,）は使えません" });

export const shopLinkSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    url: webUrl,
  })
  .strict();

export const guideSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    designer: z.string().trim().min(1).max(80),
    description: z.string().trim().min(1).max(280),
    descriptionEn: z.string().trim().min(1).max(280).optional(),
    url: webUrl,
    /** 本文をこのサイトに載せているガイド。本文は src/content/native-guides/<id>/{ja,en}.md。 */
    native: z.literal(true).optional(),
    tags: z.array(tagText).min(1),
    tagsEn: z.array(tagText).min(1).optional(),
    shopLinks: z.array(shopLinkSchema).default([]),
    /** サイトに掲載した日（YYYY-MM-DD）。新着順の並び替えに使う。 */
    addedAt: isoDate,
    /** 掲載内容（URL・説明・タグ・ショップなど）を最後に見直した日（YYYY-MM-DD）。 */
    updatedAt: isoDate.optional(),
    /** サムネイル画像。https の URL か、public/ 配下の絶対パス（/images/...）。 */
    image: z
      .string()
      .trim()
      .refine(isImageRef, {
        message: "画像は https:// の URL か、public/ 配下の画像ファイルのパス（例: /images/guides/corne.webp）を指定してください",
      })
      .optional(),
    imageAlt: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .superRefine((g, ctx) => {
    if (g.tagsEn && g.tagsEn.length !== g.tags.length) {
      ctx.addIssue({
        code: "custom",
        path: ["tagsEn"],
        message: `tagsEn は tags と同じ数・同じ順序で指定してください（tags: ${g.tags.length} 件, tagsEn: ${g.tagsEn.length} 件）`,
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
  });

/** サイト内掲載ガイドの本文（Markdown）の frontmatter。 */
export const nativeGuideSchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    /** 対象にした設計データの版。 */
    hardware: z.string().trim().min(1).max(60),
    status: z.enum(["prototype", "released"]),
  })
  .strict();

export type GuideInput = z.input<typeof guideSchema>;
export type GuideData = z.output<typeof guideSchema>;
