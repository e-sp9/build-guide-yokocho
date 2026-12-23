import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { guideSchema, nativeGuideSchema } from "./lib/guide-schema";

/**
 * ビルドガイドのデータ（1 ファイル 1 ガイド）。
 * スキーマは src/lib/guide-schema.ts に集約し、CLI の `pnpm validate` と共有している。
 */
const guides = defineCollection({
  loader: glob({ pattern: "**/*.json", base: "./src/content/guides" }),
  schema: guideSchema,
});

/** サイト内に載せるガイドの本文。ID は "<ガイド ID>/<言語>"。 */
const nativeGuides = defineCollection({
  loader: glob({ pattern: "*/{ja,en}.md", base: "./src/content/native-guides" }),
  schema: nativeGuideSchema,
});

export const collections = { guides, nativeGuides };
