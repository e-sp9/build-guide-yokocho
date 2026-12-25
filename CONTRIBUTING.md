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
pnpm guide:validate      # スキーマ・重複・日付・URL 形式を確認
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

\* スキーマ上は任意ですが、`pnpm guide:validate` では必須として扱います（日英ページの両方で使うため）。

スキーマは [`src/lib/guide-schema.ts`](./src/lib/guide-schema.ts) に定義され、サイトのビルドと `pnpm guide:validate` の両方で使われます。
未知のキー（`shoplinks` などの打ち間違い）もエラーになります。

### ガイドの本文を横丁に掲載する場合

本文と図の掲載許諾を得たガイドは、サイト内に日英で載せられます。本数、個数、刻印、版は `guide.yaml` だけに書き、本文の表、目次のネジ早見表、検索の索引はすべてそこから作ります。

```
src/content/native-guides/<id>/
├── guide.yaml   # 版・公開状態・キー数・ネジと締結箇所・基板・部品・図の寸法と座標・値の出典
├── ja.mdx       # 日本語の本文
├── en.mdx       # 英語の本文
└── images/      # 図（WebP）
```

1. 本文と図の掲載許諾を確かめます。
2. `pnpm guide:new --native` でひな形を作ります。登録 JSON の `url`（`https://yokocho.build/guides/<id>/`）と `"native": true` も入ります。

   ```bash
   pnpm guide:new --native --id slate60 --name Slate60 --designer foostan --hardware rev1.2 --tags 一体型,60%,MX互換
   ```

3. 基板データと部品表があれば、`pnpm guide:facts <フォルダ>` で刻印や個数の候補を出典つきで読み取れます。別の資料でも確かめた値だけを `guide.yaml` に写します。
4. 値ごとに `source` を書きます。`bom:`（部品表）、`pcb:`（基板）、`cad:`（ケース）、`measured:`（実測）、`doc:`（公式の文書）のどれかで始め、続けて資料の場所を書きます。確かめられない値は `unverified` にします。残っている間は公開できません。
5. 日英で章、節、表、手順をそろえて本文を書きます。書き方は次の表のとおりです。
6. `pnpm guide:validate <id>` の指摘を直します。残りが `status/draft` だけになったら、`status` を `prototype`（試作版）か `released`（正式版）に変え、もう一度検査してエラーが 0 件になったことを確かめます。
7. `pnpm verify` と `pnpm test:e2e` を実行します。テストは `guide.yaml` と本文から期待値を作るので、書き足す必要はありません。生成した日英の OGP 画像とマニフェストもコミットに含めます。

| 書くもの | 書き方 |
| --- | --- |
| 章と節 | `## 部品表 {/* #parts */}`、`### 電池受けを付ける {/* #phase-4-2 */}`。ID は日英で同じにし、公開後は変えない（言語の切り替え、しおり、組立の記録に使う） |
| 工程の章 | `## Phase 1: 組み立て {/* #phase-1 */}`。目次に番号と近道が付く |
| ネジの種類と本数 | `<Screws joint="締結箇所の ID" />`。仮合わせの手順には `trial`、短く書くときは `short` を付ける |
| 部品、造形品、基板、手はんだ部品、ネジ、締結箇所の表 | `<FactsTable of="parts" />`。`of` は `parts`、`prints`、`boards`、`handsolder`、`screws`、`joints`、`recount`（ネジの再確認表） |
| 図 | `guide.yaml` の `figures` に登録し、`<Figure id="図の ID" alt="代替テキスト">説明</Figure>` を置く。番号は置いた順に付く。1 枚 200 KB 以下、幅 2000px 以下 |

使える部品はこの 3 つだけで、HTML タグ、`style`、`import`、式は使えません。安全上の注意や作業を止める条件は、常に見える本文に書きます。

`figures` の `spots` に締結箇所の座標を書くと、ネジの表と本文から図のその位置を拡大して開けます。座標は画像の寸法と SHA-256 に結び付いています。画像を差し替えると、座標を確かめ直して `guide.yaml` を更新するまで検査がエラーになり、図の位置へのリンクも付きません。

書き上がった例は [`src/content/native-guides/omnis/`](./src/content/native-guides/omnis/)、項目の意味は [`src/lib/native-guide/schema.ts`](./src/lib/native-guide/schema.ts) にあります。公開前の自サイト URL は外部リンク検査から外し、ビルド結果で検査します。

### タグの方針

絞り込みは次のタグを見ています。該当するものは必ず入れてください（[`src/lib/facets.ts`](./src/lib/facets.ts)）。

| 絞り込み | 日本語タグ（英語タグ）                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| 形状     | `分割` (split) / `一体型` (unibody) / `マクロパッド` (macropad)                                                           |
| サイズ   | `30%` / `40%` / `45%` / `50%` / `60%` / `65%` / `70%` / `75%` / `80%` / `TKL` / `1800`                                  |
| 配列     | `カラムスタッガード` (column-staggered) / `ロウスタッガード` (row-staggered) / `オーソリニア` (ortholinear) / `Alice配列` (Alice layout) |
| スイッチ | `MX互換` (MX-compatible) / `Choc互換` (Choc-compatible) / `Alps互換` (Alps-compatible) / `磁気式` (magnetic)             |
| 特徴     | `無線` (wireless) / `ホットスワップ` (hotswap) / `ロープロファイル` (low-profile) / `トラックボール` (trackball) / `ポインティングデバイス` (pointing device) / `ロータリーエンコーダ` (rotary encoder) / `OLED` / `RGB LED` / `ガスケットマウント` (gasket mount) / `スルーホール` (through-hole) / `3Dプリント` (3D-printed) / `テンキー` (numpad) |

- 英語タグは既存データの表記に揃えます（`pnpm guide:new` が自動で補完し、`pnpm guide:validate` が揺れを警告します）
- 説明文に「トラックボール」「無線」「ホットスワップ」「エンコーダ」「OLED」があるのにタグが無い場合も警告します
- 新しいタグは必要最小限に。`自作キーボード`（全部該当）や `かっこいい`（主観）のようなタグは避けます

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm guide:new ...` | 新しいエントリを作る（英語タグの補完・重複チェック付き）。`--dry-run` で書き込まずに表示。`--native` で本文のひな形も作る（既にあるガイドは上書きしない） |
| `pnpm guide:facts <ファイルかフォルダ ...>` | KiCad の基板（`.kicad_pcb`）と部品表（`.csv`）から、刻印・個数・上限のキー数などの候補を出典つきで読み取る（ファイルは変更しない）。拡張子の大文字と小文字は区別しない。キー数とネジの本数は必ず `unverified` で出す。`--json` で JSON を出力 |
| `pnpm guide:validate [id ...]` | 一覧データのスキーマ・ID 形式・日付（形式・実在・未来日・順序）・URL 形式・重複（ID / 名前 / URL）・タグの揺れと、サイト内ガイドの出典・日英の食い違い・根拠のない数値・使えない部品や HTML・画像を検証。エラーがあれば失敗。`pnpm validate` でも同じ |
| `pnpm guide:validate --json` / `--github` | 指摘を JSON（行番号・期待する値・実際の値・直し方）または GitHub Actions の注釈で出力。Actions の中では、指定しなくても注釈を付ける |
| `pnpm guide:validate --fix [file.json ...]` | JSON の書式（キー順・インデント）を整える。ファイル名を指定するとそのファイルだけ。JSON として読めない・スキーマに合わないファイルと、シンボリックリンクは書き換えない |
| `pnpm guide:validate --strict` | 警告も失敗扱いにする |
| `pnpm check-links` | 全ガイド・ショップの URL に実際にアクセスしてリンク切れを確認（`--only <id,...>` / `--changed` / `--no-shops` / `--markdown <file>` / `--json <file>`） |
| `pnpm guide:candidates` | GitHub から未掲載のビルドガイド候補を探してレポート（データは変更しない）。`GITHUB_TOKEN` を設定すると多く調べられます。API の制限（429 など。待ち時間の指定がない二次制限は 60 秒から倍々）は待って再試行し、検索の `incomplete_results` やファイル一覧の `truncated` も取り直し・補完します。それでも取得できない・不完全な呼び出しがあれば、レポートを書き出さずに失敗します |
| `pnpm test` | ユニットテスト（検索・絞り込み・並び替え・ページ送り・URL 同期・バリデーション・実データ） |
| `pnpm build` | OG 画像の生成（差分のみ）＋本番ビルド |
| `pnpm test:deploy` | デプロイ設定（`wrangler deploy --dry-run`）と、不正な URL・404・各ページの配信・キャッシュの指定を workerd で確認（要 `pnpm build`） |
| `pnpm test:e2e` | `test:deploy` の後、ビルド結果を配信して E2E テスト（要 `pnpm build`。ポートは `E2E_PORT`、既定 4399） |
| `pnpm verify` | guide:validate → lint → 型チェック → ユニットテスト → ビルドをまとめて実行 |

## 自動化（GitHub Actions）

| ワークフロー | タイミング | 内容 |
| --- | --- | --- |
| `ci.yml` | PR・main への push | guide:validate / lint / 型チェック / ユニットテスト / ビルド / E2E。PR では追加・変更したガイドの URL にも実際にアクセス |
| `deploy.yml` | main への push | guide:validate・テスト・ビルドの後、同じ `dist` で `pnpm test:deploy` を通してから Cloudflare Workers へデプロイ |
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
- ハッシュ付きのファイル（`/_astro/`）には、ビルドのたびに作る `dist/_headers` で 1 年のキャッシュを付けます。Cloudflare の上限は 100 件です。CSS・JavaScript・フォントに先に割り当て、残りを画像に使います。入りきらない画像は長期キャッシュの対象外になり、再訪のたびに変更の有無を確かめる通信が起きます（[`src/lib/asset-headers.ts`](./src/lib/asset-headers.ts)）
- `⌘K` の検索は [`src/scripts/palette.ts`](./src/scripts/palette.ts)、索引と並び順は [`src/lib/palette.ts`](./src/lib/palette.ts) にあります。スクリプト、CSS、索引（`/data/search-ja.json`、`/data/search-en.json`）は、検索を開くまで読み込みません
- サイト内ガイドの `guide.yaml` と本文は [`src/lib/native-guide/`](./src/lib/native-guide/) で読み取り、展開し、検査します。サイトのビルド、`pnpm guide:validate`、検索の索引、テストが同じ処理を使います。CSS と JavaScript もサイト内ガイドのページだけで読み込みます
- ページの遷移と詳細ページの先読みは [`src/layouts/Layout.astro`](./src/layouts/Layout.astro) にまとめてあり、`tests/e2e/navigation.spec.ts` で確認しています
- OGP 画像は `scripts/lib/og.ts` で描きます。見た目を変えたら `scripts/generate-og.ts` の `TEMPLATE_VERSION` を上げて `pnpm build:og` を実行します。画像の URL には中身に応じた `?v=` が付き、SNS には新しい画像として伝わります
- トップの OGP には件数と一覧の先頭の機種名が入るため、ガイドを追加・更新すると `public/og.png` と `public/en/og.png` も変わります
- ロゴは SVG の丸い点で組み、本文は Geist、仕様は IBM Plex Mono、和文は各 OS のゴシック体を使います
