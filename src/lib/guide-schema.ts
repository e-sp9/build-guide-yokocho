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
      .refine((v) => /^https:\/\//.test(v) || /^\/[^/]/.test(v), {
        message: "https:// の URL か / から始まるサイト内パスを指定してください",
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

export type GuideInput = z.input<typeof guideSchema>;
export type GuideData = z.output<typeof guideSchema>;
