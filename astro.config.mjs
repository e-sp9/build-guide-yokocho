import { defineConfig, passthroughImageService } from "astro/config";
import { rehypeNativeGuide } from "./src/lib/rehype-native-guide.ts";

// 全ページを事前生成する。@astrojs/cloudflare を足すと、wrangler.jsonc の設定に関わらず
// Worker 付きのデプロイ設定（.wrangler/deploy/config.json）が生成されるため使わない。
// https://astro.build/config
export default defineConfig({
  site: "https://yokocho.build",
  // 図は WebP で用意済み。sharp を入れずに、そのまま配信する。
  image: { service: passthroughImageService() },
  markdown: { smartypants: false, rehypePlugins: [rehypeNativeGuide] },
  i18n: {
    defaultLocale: "ja",
    locales: ["ja", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
