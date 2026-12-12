import { defineConfig, fontProviders } from "astro/config";
import cloudflare from "@astrojs/cloudflare";

// https://astro.build/config
export default defineConfig({
  site: "https://yokocho.build",
  adapter: cloudflare(),
  i18n: {
    defaultLocale: "ja",
    locales: ["ja", "en"],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  // フォントはビルド時に取得してセルフホストする（外部ドメインへの接続なし・CLS を抑えるフォールバック自動生成）。
  fonts: [
    {
      // 本文・UI 用（欧文）。和文は各 OS の読みやすいゴシック体に任せる:
      // macOS/iOS = ヒラギノ角ゴ, Windows 10 以降 = BIZ UDPゴシック（UD 書体・標準搭載）, Android = Noto Sans CJK。
      // 和文 Web フォントは @font-face だけで 1 ページ 190KB 超になるため読み込まない。
      provider: fontProviders.google(),
      name: "Inter",
      cssVariable: "--font-inter",
      weights: ["400 700"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: [
        "Hiragino Sans",
        "Hiragino Kaku Gothic ProN",
        "BIZ UDPGothic",
        "Yu Gothic UI",
        "Meiryo",
        "Noto Sans JP",
        "Noto Sans CJK JP",
        "sans-serif",
      ],
    },
    {
      // 看板・見出し用のピクセル書体（欧文）。
      provider: fontProviders.google(),
      name: "Pixelify Sans",
      cssVariable: "--font-pixel",
      weights: ["500 700"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["monospace"],
    },
    {
      // 看板用のドット書体（和文）。使う文字だけに絞って読み込む。
      provider: fontProviders.google(),
      name: "DotGothic16",
      cssVariable: "--font-dot",
      weights: [400],
      styles: ["normal"],
      fallbacks: ["sans-serif"],
      options: {
        experimental: {
          glyphs: ["ビルドガイド横丁"],
        },
      },
    },
  ],
});
