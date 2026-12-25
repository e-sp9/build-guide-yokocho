/**
 * エディタの補完に使う JSON Schema を schemas/ に書き出す。
 *
 *   pnpm schema:generate
 *
 * 書き出し忘れは単体テスト（tests/unit/schemas.test.ts）が見つける。エディタとの関連付けは .vscode/settings.json にある。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { jsonSchemas } from "./lib/json-schemas";

const root = join(import.meta.dirname, "..");
mkdirSync(join(root, "schemas"), { recursive: true });
for (const [path, text] of Object.entries(jsonSchemas())) {
  writeFileSync(join(root, path), text);
  console.log(`✔ ${path} を書き出しました`);
}
