# Contributing — 自作キーボード ビルドガイド横丁

ビルドガイド横丁は **PR ドリブン** で運営されています。
キーボードの掲載、誤りの修正、サイト本体の改善、どれも歓迎します。

## TL;DR — キーボードを掲載したい

```bash
pnpm install
pnpm guide:new --name "Corne V4" --designer foostan \
  --url https://github.com/foostan/crkbd/blob/main/corne-v4/buildguide.md \
  --tags 分割,40%,カラムスタッガード,MX互換,ホットスワップ \
  --description "日本語の説明" --description-en "English description"
pnpm validate            # スキーマ・重複・日付・URL 形式を確認
pnpm check-links --only corne-v4   # URL に実際にアクセスして確認
```

できた `src/content/guides/<id>.json` をコミットして PR を送ってください。
自分で PR を作るのが難しい場合は [掲載リクエスト](https://github.com/e-sp9/build-guide-yokocho/issues/new?template=guide-request.yml) からでも大丈夫です。

---

## ガイド JSON のスキーマ

`src/content/guides/<id>.json` に 1 ファイル 1 ガイドで置きます。
ファイル名（`<id>`）は URL（`/guides/<id>/`）にも使われるため、**小文字の英数字とハイフンだけ**にしてください。

```json
{
  "name": "Corne Classic",
  "designer": "foostan",
  "description": "初代Corneキーボード。3x6カラムスタッガード+3キーの分割構成。",
  "descriptionEn": "The original Corne keyboard: a 3x6 column-staggered split layout with three thumb keys.",
  "url": "https://github.com/foostan/crkbd/blob/main/docs/corne-classic/buildguide_jp.md",
  "tags": ["分割", "40%", "カラムスタッガード", "MX互換"],
  "tagsEn": ["split", "40%", "column-staggered", "MX-compatible"],
  "shopLinks": [
    { "name": "遊舎工房", "url": "https://shop.yushakobo.jp/products/corne-cherry" }
  ],
  "addedAt": "2026-04-12",
  "updatedAt": "2026-12-12"
}
```

| フィールド      | 必須 | 内容                                                                                       |
| --------------- | ---- | ------------------------------------------------------------------------------------------ |
| `name`          | ✓    | キーボードの名称（80 文字以内）                                                            |
| `designer`      | ✓    | 設計者・ブランド名（80 文字以内）                                                          |
| `description`   | ✓    | 日本語の説明（280 文字以内）。特徴が伝わる短い文章                                         |
| `descriptionEn` | ✓\*  | 英語の説明（280 文字以内）。英語ページで使う                                               |
| `url`           | ✓    | ビルドガイドの URL（https 推奨）。日本語ガイドがあれば優先                                 |
| `native`        | -    | 横丁に本文を掲載する場合だけ `true` を指定 |
| `tags`          | ✓    | 日本語タグの配列（重複不可・カンマ不可）。既存タグを優先                                   |
| `tagsEn`        | ✓\*  | `tags` と**同じ数・同じ順序**の英語タグ                                                    |
| `shopLinks`     | -    | `{ "name", "url" }` の配列。**現在購入できる**キット・完成品のみ                            |
| `addedAt`       | ✓    | 掲載日（`YYYY-MM-DD`）。新着順と詳細表示に使う                                |
| `updatedAt`     | -    | URL・説明・タグ・ショップを見直した日（`YYYY-MM-DD`）。`addedAt` 以降。更新日順と詳細表示に使う |
| `image`         | -    | サムネイル画像。ホスト付きの `https://` URL か、`public/` 配下に実在する画像ファイルのパス（例: `/images/guides/corne.webp`。`..` などで `public/` の外は指せない）。未設定なら画像の枠は表示しない |
| `imageAlt`      | -    | 画像の代替テキスト（`image` を設定したら必須）                                             |

\* スキーマ上は任意ですが、`pnpm validate` では必須として扱います（日英ページの両方で使うため）。

スキーマは [`src/lib/guide-schema.ts`](./src/lib/guide-schema.ts) に定義され、サイトのビルドと `pnpm validate` の両方で使われます。
未知のキー（`shoplinks` などの打ち間違い）もエラーになります。

### ガイドの本文を横丁に掲載する場合

1. 本文と図の掲載許諾を確認します。登録 JSON では `url` の直後に `"native": true` を加え、`url` に `https://yokocho.build/guides/<id>/` を指定します。
2. `src/content/native-guides/<id>/` に `ja.md` と `en.md` を置きます。冒頭の frontmatter に `title`（ガイド名）、`hardware`（設計の版）、`status`（`prototype` または `released`）を記入します。
3. 日英で章（`##`）と節（`###`）の順序をそろえます。`## Phase 1 …` の形式で工程を書くと、目次に番号とショートカットが付きます。対応する節には同じ ID が付き、言語の切り替えやしおりに使われます。
4. 図を `images/` に WebP で置き、`![代替テキスト](./images/example.webp)` の次の段落を「図1 」または「Figure 1. 」から始めます。安全上の注意や作業を止める条件は常に見える本文に書きます。
5. `tests/e2e/native.spec.ts` の一覧に ID と図の枚数を加え、`pnpm verify` と `pnpm test:e2e` を実行します。公開前の自サイト URL は外部リンク検査から外し、ビルド結果で検査します。生成した日英の OGP 画像とマニフェストも含めます。

### タグの方針

絞り込みは次のタグを見ています。該当するものは必ず入れてください（[`src/lib/facets.ts`](./src/lib/facets.ts)）。

| 絞り込み | 日本語タグ（英語タグ）                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| 形状     | `分割` (split) / `一体型` (unibody) / `マクロパッド` (macropad)                                                           |
| サイズ   | `30%` / `40%` / `45%` / `50%` / `60%` / `65%` / `70%` / `75%` / `80%` / `TKL` / `1800`                                  |
| 配列     | `カラムスタッガード` (column-staggered) / `ロウスタッガード` (row-staggered) / `オーソリニア` (ortholinear) / `Alice配列` (Alice layout) |
| スイッチ | `MX互換` (MX-compatible) / `Choc互換` (Choc-compatible) / `Alps互換` (Alps-compatible) / `磁気式` (magnetic)             |
| 特徴     | `無線` (wireless) / `ホットスワップ` (hotswap) / `ロープロファイル` (low-profile) / `トラックボール` (trackball) / `ポインティングデバイス` (pointing device) / `ロータリーエンコーダ` (rotary encoder) / `OLED` / `RGB LED` / `ガスケットマウント` (gasket mount) / `スルーホール` (through-hole) / `3Dプリント` (3D-printed) / `テンキー` (numpad) |

- 英語タグは既存データの表記に揃えます（`pnpm guide:new` が自動で補完し、`pnpm validate` が揺れを警告します）
- 説明文に「トラックボール」「無線」「ホットスワップ」「エンコーダ」「OLED」があるのにタグが無い場合も警告します
- 新しいタグは必要最小限に。`自作キーボード`（全部該当）や `かっこいい`（主観）のようなタグは避けます

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm guide:new ...` | 新しいエントリを作る（英語タグの補完・重複チェック付き）。`--dry-run` で書き込まずに表示 |
| `pnpm validate` | スキーマ・ID 形式・日付（形式・実在・未来日・順序）・URL 形式・重複（ID / 名前 / URL）・タグの揺れを検証。エラーがあれば失敗 |
| `pnpm validate --fix [file.json ...]` | JSON の書式（キー順・インデント）を整える。ファイル名を指定するとそのファイルだけ。JSON として読めない・スキーマに合わないファイルは書き換えない |
| `pnpm validate --strict` | 警告も失敗扱いにする |
| `pnpm check-links` | 全ガイド・ショップの URL に実際にアクセスしてリンク切れを確認（`--only <id,...>` / `--changed` / `--no-shops` / `--markdown <file>` / `--json <file>`） |
| `pnpm guide:candidates` | GitHub から未掲載のビルドガイド候補を探してレポート（データは変更しない）。`GITHUB_TOKEN` を設定すると多く調べられます。API の制限（429 など。待ち時間の指定がない二次制限は 60 秒から倍々）は待って再試行し、検索の `incomplete_results` やファイル一覧の `truncated` も取り直し・補完します。それでも取得できない・不完全な呼び出しがあれば、レポートを書き出さずに失敗します |
| `pnpm test` | ユニットテスト（検索・絞り込み・並び替え・ページ送り・URL 同期・バリデーション・実データ） |
| `pnpm build` | OG 画像の生成（差分のみ）＋本番ビルド |
| `pnpm test:deploy` | デプロイ設定（`wrangler deploy --dry-run`）と、不正な URL・404・各ページの配信・キャッシュの指定を workerd で確認（要 `pnpm build`） |
| `pnpm test:e2e` | `test:deploy` の後、ビルド結果を配信して E2E テスト（要 `pnpm build`。ポートは `E2E_PORT`、既定 4399） |
| `pnpm verify` | validate → lint → 型チェック → ユニットテスト → ビルドをまとめて実行 |

## 自動化（GitHub Actions）

| ワークフロー | タイミング | 内容 |
| --- | --- | --- |
| `ci.yml` | PR・main への push | validate / lint / 型チェック / ユニットテスト / ビルド / E2E。PR では追加・変更したガイドの URL にも実際にアクセス |
| `deploy.yml` | main への push | validate・テスト・ビルドの後、同じ `dist` で `pnpm test:deploy` を通してから Cloudflare Workers へデプロイ |
| `link-check.yml` | 毎週月曜 9:00 | 全 URL のリンク切れを確認し、要対応（リンク切れ・エラー・移動）があれば `link-check` ラベルの Issue を作成・更新。アクセスを拒否されて確認できない URL（要目視確認）が残っている間は Issue を閉じない |
| `guide-candidates.yml` | 毎週木曜 9:00 | 未掲載のビルドガイド候補を探し、`guide-candidates` ラベルの追跡用 Issue（1 件）を最新の内容に更新。手動実行と重ならないよう 1 本ずつ実行し、取得が不完全なときは Issue を更新しない |

定期ワークフローは **レポートを作るだけ** で、データを書き換えたり自動でマージしたりはしません。
候補やリンク切れは人が確認し、通常の PR として反映します。

## 掲載許可について

ビルドガイド横丁はリンク集の性格を持つため、URL の紹介自体は問題ないと考えています。
ただし、設計者への敬意を最優先するため、以下のいずれかを満たしてください。

- あなたが設計者本人である
- 設計者から掲載許可を得ている（PR 本文に連絡日などを記載）
- 設計者と連絡がつかない場合、公開情報のみに基づくリンク紹介として掲載

掲載後に設計者から取り下げの希望があれば、速やかに対応します。

## ローカルでの動作確認

```bash
pnpm install
pnpm dev        # 開発サーバー（http://localhost:4321/。使用中なら --port で変更）
pnpm verify     # まとめて確認
```

## サイト本体の改修

UI、検索、デザイン、SEO などの改善 PR も歓迎します。大きめの変更は事前に Issue で相談してもらえると進めやすいです。

- 一覧のカードとページ送りは、サーバーとブラウザの両方で同じ関数（`src/lib/render-card.ts` / `src/lib/render-pager.ts`）から描画しています
- 検索・絞り込みのロジックは `src/lib/search.ts`、URL との同期は `src/lib/url-state.ts` にあり、ユニットテストで確認しています
- ハッシュ付きのファイル（`/_astro/`）には、ビルドのたびに作る `dist/_headers` で 1 年のキャッシュを付けます。Cloudflare の上限は 100 件で、超えるとビルドが止まります（[`src/lib/asset-headers.ts`](./src/lib/asset-headers.ts)）
- ページの遷移と詳細ページの先読みは [`src/layouts/Layout.astro`](./src/layouts/Layout.astro) にまとめてあり、`tests/e2e/navigation.spec.ts` で確認しています
- OGP 画像は `scripts/lib/og.ts` で描きます。見た目を変えたら `scripts/generate-og.ts` の `TEMPLATE_VERSION` を上げて `pnpm build:og` を実行します。画像の URL には中身に応じた `?v=` が付き、SNS には新しい画像として伝わります
- トップの OGP には件数と一覧の先頭の機種名が入るため、ガイドを追加・更新すると `public/og.png` と `public/en/og.png` も変わります
- ロゴは SVG の丸い点で組み、本文は Geist、仕様は IBM Plex Mono、和文は各 OS のゴシック体を使います
