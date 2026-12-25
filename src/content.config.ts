import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { guideSchema } from "./lib/guide-schema";
import { nativeGuideSchema } from "./lib/native-guide/schema";

/**
 * ビルドガイドのデータ（1 ファイル 1 ガイド）。
 * スキーマは src/lib/guide-schema.ts に集約し、CLI の `pnpm guide:validate` と共有している。
 */
const guides = defineCollection({
  loader: glob({ pattern: "**/*.json", base: "./src/content/guides" }),
  schema: guideSchema,
});

const base = "./src/content/native-guides";

/** サイト内に載せるガイドの構造データ。ID は一覧のガイド ID と同じ。 */
const nativeGuides = defineCollection({
  loader: glob({ pattern: "*/guide.yaml", base, generateId: ({ entry }) => entry.split("/")[0] }),
  schema: nativeGuideSchema,
});

/** その本文。ID は "<ガイド ID>/<言語>"。題名や版は guide.yaml に書くので、frontmatter は使わない。 */
const nativeGuideTexts = defineCollection({
  loader: glob({ pattern: "*/{ja,en}.mdx", base }),
  schema: z.strictObject({}),
});

export const collections = { guides, nativeGuides, nativeGuideTexts };
