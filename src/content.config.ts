import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { guideSchema } from "./lib/guide-schema";

/**
 * ビルドガイドのデータ（1 ファイル 1 ガイド）。
 * スキーマは src/lib/guide-schema.ts に集約し、CLI の `pnpm validate` と共有している。
 */
const guides = defineCollection({
  loader: glob({ pattern: "**/*.json", base: "./src/content/guides" }),
  schema: guideSchema,
});

export const collections = { guides };
