import { unified } from "@astrojs/markdown-remark";
import { defineConfig, passthroughImageService } from "astro/config";
import { assetHeaders } from "./src/lib/asset-headers.ts";
import { rehypeNativeGuide } from "./src/lib/rehype-native-guide.ts";

// 全ページを事前生成する。@astrojs/cloudflare を足すと、wrangler.jsonc の設定に関わらず
// Worker 付きのデプロイ設定（.wrangler/deploy/config.json）が生成されるため使わない。
// https://astro.build/config
export default defineConfig({
  site: "https://yokocho.build",
  // 既定の "jsx" は、改行で区切ったインライン要素の間の空白を消す。HTML としての空白を保つ。
  compressHTML: true,
  // 図は WebP で用意済み。sharp を入れずに、そのまま配信する。
  image: { service: passthroughImageService() },
  markdown: { processor: unified({ smartypants: false, rehypePlugins: [rehypeNativeGuide] }) },
  integrations: [assetHeaders()],
  vite: {
    build: {
      // 指定しないと最新版だけに向けて圧縮され、text-decoration の太さが一括指定にまとめられて、
      // Safari 26.1 以前では本文のリンクの下線が消える。
      cssTarget: ["chrome111", "edge111", "firefox114", "safari16.4", "ios16.4"],
    },
  },
  i18n: {
    defaultLocale: "ja",
    locales: ["ja", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
});
