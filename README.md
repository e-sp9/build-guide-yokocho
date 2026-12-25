# ◉ build guide yokocho — ビルドガイド横丁

自作キーボードのビルドガイドを横丁のように歩いて探せる、キュレーション型ポータルサイトです。

**https://yokocho.build**

## これは何？

ビルドガイド横丁は、自作キーボードのビルドガイドを探せるフィールドガイドです。設計者が公開しているガイドへ案内し、一部の機種では組み立て手順と図を日英で掲載しています。

- キーボード名・設計者・説明・タグ・ショップ名を横断する検索（全角/半角・大文字/小文字を区別しない、スペース区切りで AND）
- どのページからも `⌘K` / `Ctrl+K` で開ける検索。全機種に加えて、サイト内ガイドを冒頭の概要から最後の節まで探し、該当する節へ移動。節の見出しは日英どちらの言葉でも、部品の品番・ネジ・基板の刻印を含む本文は表示中の言語で探す
- 形状・サイズ・配列・スイッチ・特徴・購入リンクの有無で絞り込み（選択肢ごとの件数つき）
- 更新日順（既定）・新着順・名前順・設計者順・関連度順の並び替えと、24 件ずつのページ送り
- 検索条件はすべて URL に保存（リロード・戻る/進む・URL 共有に対応）
- ガイドごとの詳細ページ（構造化データ・OGP・似ているガイド）、A–Z 一覧、RSS フィード、サイトマップ
- 罫線で区切った一覧から詳細へ移動。バッグのアイコンからショップへ（販売元が複数ならショップ一覧へ）
- サイト内に本文を載せたガイドでは、ネジの表から締める工程と図の位置へ移動でき、節ごとに「組立済み」を記録できる（ブラウザに保存。日英共通）
- 日英の説明で本体のキー数が一意に確認できた場合だけ、一覧右上にドット数字、詳細の仕様表にキー数を表示
- PR ベースのコミュニティ運営と、リンク切れ・新規候補の定期レポート

## Tech Stack

- [Astro](https://astro.build/) v7 — 静的サイト生成（Fontsource でフォントをセルフホスト）
- TypeScript + Zod — 型安全なコンテンツ管理（サイトと CLI でスキーマを共有）
- MDX + YAML — サイト内ガイドの本文と構造データ。本数や刻印は `guide.yaml` だけに書き、表と早見表はビルド時に生成
- [Cloudflare Workers](https://workers.cloudflare.com/) — ホスティング（静的ファイルの配信のみ。Worker コードはなし。ハッシュ付きファイルは長期キャッシュ）
- CSS の View Transitions と Speculation Rules — ページの移動をつなぎ、詳細ページを先読み（画面の部品は素の TypeScript で書き、フレームワークは不使用）
- [Satori](https://github.com/vercel/satori) + Resvg — OG 画像の自動生成（差分のみ）
- Vitest / Playwright / axe-core — ユニット・E2E・アクセシビリティのテスト

## Getting Started

Node.js 22.23.4 以上が必要です。

```bash
pnpm install
pnpm dev          # 開発サーバー (http://localhost:4321/)
pnpm verify       # guide:validate → lint → 型チェック → ユニットテスト → ビルド
pnpm test:e2e     # ビルド結果に対する E2E テスト
```

## キーボードを掲載する

```bash
pnpm guide:new --name "Corne V4" --designer foostan --url https://... --tags 分割,40%,カラムスタッガード,MX互換
pnpm guide:validate
```

データ形式・タグの方針・運用コマンドは [CONTRIBUTING.md](./CONTRIBUTING.md) にまとめています。AI エージェントで作業するときは、先に [AGENTS.md](./AGENTS.md) を読ませてください。

## プロジェクト構成

```
src/
├── content/guides/        # ガイドの JSON データ（1 ファイル 1 ガイド）
├── content/native-guides/ # サイト内ガイドの本文（guide.yaml・ja.mdx・en.mdx・images/）
├── content.config.ts      # Content Collection 定義（スキーマは lib/guide-schema.ts と lib/native-guide/schema.ts）
├── lib/                   # 検索・絞り込み・URL 同期・カード描画・検証などのロジック
├── scripts/               # ブラウザで動くスクリプト（検索 UI・テーマ・シェア・サイト内ガイドの操作）
├── components/            # ヘッダー、検索、一覧、詳細ページなど
├── layouts/Layout.astro   # 共通レイアウト（メタタグ・OGP・JSON-LD・フォント）
├── styles/                # グローバルスタイル（配色トークン・カード・検索 UI）
└── pages/                 # トップ、/guides/<id>/、/guides/（A–Z）、フィード、サイトマップ、検索用 JSON
scripts/                   # guide:new / guide:facts / guide:validate / check-links / guide:candidates / OG 画像生成
tests/                     # unit（Vitest）と e2e（Playwright）
.agents/skills/            # AI エージェント用の手順（.claude/skills は同じ場所へのリンク）
.github/workflows/         # CI・デプロイ・定期リンクチェック・新規候補レポート
```

## License

ISC
