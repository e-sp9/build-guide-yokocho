import { defineConfig } from "vitest/config";

/** ビルド後のデプロイ設定と、workerd での配信を確認するテスト（pnpm build の後に実行する） */
export default defineConfig({
  test: {
    include: ["tests/deploy/**/*.test.ts"],
    environment: "node",
    hookTimeout: 60_000,
  },
});
