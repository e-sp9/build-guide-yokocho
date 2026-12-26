import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import { defineConfig, passthroughImageService } from "astro/config";
import { assetHeaders } from "./src/lib/asset-headers.ts";
import { rehypeExternalLinks } from "./src/lib/external-links.ts";
import { rehypeNativeGuide } from "./src/lib/native-guide/rehype.ts";
import { nativeGuideWatch, remarkNativeGuide } from "./src/lib/native-guide/remark.ts";

// 全ページを事前生成する。@astrojs/cloudflare を足すと、wrangler.jsonc の設定に関わらず
// Worker 付きのデプロイ設定（.wrangler/deploy/config.json）が生成されるため使わない。
// https://astro.build/config
export default defineConfig({
  site: "https://yokocho.build",
  // 既定の "jsx" は、改行で区切ったインライン要素の間の空白を消す。HTML としての空白を保つ。
  compressHTML: true,
  // 図は WebP で用意済み。sharp を入れずに、そのまま配信する。
  image: { service: passthroughImageService() },
  // サイト内ガイドの MDX もこの設定を受け継ぐ。
  markdown: {
    processor: unified({ smartypants: false, remarkPlugins: [remarkNativeGuide], rehypePlugins: [rehypeNativeGuide, rehypeExternalLinks] }),
  },
  integrations: [mdx(), assetHeaders()],
  vite: {
    plugins: [nativeGuideWatch()],
    // 横断検索のスクリプト（SiteHeader.astro）も、ほかのファイルと同じ名前の付け方にして長期キャッシュの対象にする。
    worker: { rolldownOptions: { output: { entryFileNames: "_astro/[name].[hash].js" } } },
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
