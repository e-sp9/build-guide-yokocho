import { defineConfig } from "astro/config";

// 全ページを事前生成する。@astrojs/cloudflare を足すと、wrangler.jsonc の設定に関わらず
// Worker 付きのデプロイ設定（.wrangler/deploy/config.json）が生成されるため使わない。
// https://astro.build/config
export default defineConfig({
  site: "https://yokocho.build",
  i18n: {
    defaultLocale: "ja",
    locales: ["ja", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
