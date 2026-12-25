/** エディタの補完と説明に使う JSON Schema。Zod の型定義から作るので、手では直さない。 */
import { z } from "astro/zod";
import { guideSchema } from "../../src/lib/guide-schema";
import { nativeGuideSchema } from "../../src/lib/native-guide/schema";

const toJsonSchema = (schema: z.ZodType) => z.toJSONSchema(schema, { target: "draft-07", io: "input" });

export function jsonSchemas(): Record<string, string> {
  const guide = toJsonSchema(guideSchema);
  // 型では省けるが、guide:validate は英語の説明も必須にしている。
  guide.required!.push("descriptionEn");
  const files = {
    "schemas/guide.schema.json": { title: "ビルドガイドの登録（src/content/guides/<id>.json）", ...guide },
    "schemas/native-guide.schema.json": { title: "サイト内ガイドの構造データ（guide.yaml）", ...toJsonSchema(nativeGuideSchema) },
  };
  return Object.fromEntries(Object.entries(files).map(([path, schema]) => [path, `${JSON.stringify(schema, null, 2)}\n`]));
}
