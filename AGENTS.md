# ビルドガイド横丁で作業するエージェントへ

自作キーボードのビルドガイドを探せるサイト（https://yokocho.build）のリポジトリです。Astro で全ページを静的に書き出し、Cloudflare Workers の Static Assets だけで配信しています。

## 依頼ごとに読むもの

| 依頼 | 最初に読むもの | 主に変えるファイル |
| --- | --- | --- |
| 外部のビルドガイドを一覧に載せる、情報を直す | [CONTRIBUTING.md](./CONTRIBUTING.md) | `src/content/guides/<id>.json` |
| 設計者の作品を調べて掲載候補を選ぶ | `guide-research` スキル | 承認されるまで変更しない |
| ガイドの本文をサイト内に載せる、本文を直す | `yokocho-guide-author` スキル | `src/content/native-guides/<id>/` |
| 一覧、検索、詳細ページの見た目や動きを直す | [CONTRIBUTING.md の「サイト本体の改修」](./CONTRIBUTING.md#サイト本体の改修) | `src/components/`、`src/scripts/`、`src/styles/`、`src/lib/` |
| リンク切れを直す | [CONTRIBUTING.md の「コマンド」](./CONTRIBUTING.md#コマンド) | `src/content/guides/<id>.json` |

スキルの実体は `.agents/skills/` にあります。`.claude/skills` は同じ場所を指すシンボリックリンクなので、直すのは `.agents/skills/` だけです。

## 変えてよい範囲

- 依頼に関係するファイルだけを変えます。ガイドの依頼で、サイト本体のコードやテストは変えません。
- 次のファイルは生成物です。手で書き換えず、コマンドで作り直します。
  - `public/og.png`、`public/en/og.png`、`public/og/` は `pnpm build:og` が作ります。掲載データを変えると中身も変わるので、一緒にコミットします。
  - `dist/`、`.astro/` はコミットしません。
- ロゴ（`src/lib/wordmark.ts`、`public/favicon.svg`）は、ロゴの変更を頼まれたとき以外は変えません。
- `main` へ直接 push しません。作業ブランチから PR を送ります。`main` にマージすると本番に公開されるため、マージと `wrangler deploy` は頼まれたとき以外は行いません。

## 守ること

### ガイドの内容

- 本数、個数、寸法、版、刻印、品番を推測で書きません。確かめた資料を `source` に書き、確かめられない値は `unverified` のまま残して依頼者に伝えます。
- 日本語と英語は同時に直します。片方だけの変更は `pnpm guide:validate` がエラーにします。
- 本文や図をサイト内に載せるには、設計者の許諾が要ります。許諾を確かめられないときは、リンクの掲載にとどめます。

### 配信

- 静的ファイルだけで配信します。Worker のコード（`wrangler.jsonc` の `main`）、SSR、サーバーの API は追加しません。
- `dist/_headers` はビルドが作ります。Cloudflare の上限は 100 件で、CSS、JavaScript、フォントに先に割り当て、残りを画像に使います。
- UI フレームワークは使いません。ブラウザの処理は素の TypeScript と標準の Web API で書きます。
- 横断検索の索引、スクリプト、CSS は、利用者が検索を開くまで読み込みません。外部ガイドの詳細ページでは、サイト内ガイド用の CSS と JavaScript を読み込みません。

### デザイン

- 色は `src/styles/global.css` の `--bg`、`--text`、`--text-soft`、`--text-mute`、`--border` を使います。強調に使う色は赤 `#D71921` の 1 色だけです。ロゴの句点のほかは、いま読んでいる場所や選んだネジのような小さな目印にとどめます。
- 区切りは 1px の罫線と余白で示します。多色のラベル、囲み箱、影、装飾のアイコン、目を引くためのアニメーションは加えません。
- 明るい表示と暗い表示、幅 320px から 1280px 以上、キーボードだけの操作で確かめます。
- 表とネジの早見表は、JavaScript が無効でも読めるようにします。

## 確かめ方

| コマンド | 使う場面 |
| --- | --- |
| `pnpm guide:validate <id> --json` | ガイドを直すたび。指摘ごとに行番号と直し方が出る |
| `pnpm verify` | コミットする前。検査、lint、型、単体テスト、ビルドを順に実行する |
| `pnpm test:e2e` | 画面、本文、配信に関わる変更のあと。先に `pnpm build` が要る。配信テスト（`pnpm test:deploy`）も実行する |

- 開発サーバーは `pnpm dev`、ビルド結果の表示は `pnpm serve:dist` です。ポートが使用中なら、動いているプロセスを止めずに別のポートを `--port`（E2E テストは環境変数 `E2E_PORT`）で指定します。
- `tests/e2e/native.spec.ts` は `guide.yaml` と本文から期待値を作ります。サイト内ガイドを足しても、テストは書き換えません。
