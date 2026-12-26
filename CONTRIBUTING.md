# ビルドガイド横丁への投稿と改修

キーボードの掲載、情報の修正、サイトの改善を歓迎します。したいことに近い入口から始めてください。

| したいこと | 入口 | 必要なもの |
| --- | --- | --- |
| 公開されているビルドガイドを一覧に載せたい | [外部のガイドを一覧に載せる](#外部のガイドを一覧に載せる) | GitHub のアカウント。ブラウザだけでできます |
| ビルドガイドの本文を横丁の中に書きたい | [サイト内にガイドの本文を書く](#サイト内にガイドの本文を書く) | 設計者本人であること、または設計者の許諾。Node.js と pnpm |
| サイトの見た目や機能を直したい | [サイトのコードを直す](#サイトのコードを直す) | Node.js と pnpm |

掲載済みの情報を直すときは、`src/content/guides/<id>.json` を編集して PR を送るか、[Issue](https://github.com/e-sp9/build-guide-yokocho/issues/new/choose) で知らせてください。

投稿したものは[対象ごとに決めたライセンス](#ライセンス)で公開します。

## 外部のガイドを一覧に載せる

載せられるのは、組み立て手順を説明したビルドガイドが公開されているキーボードです。設計者への敬意を最優先するため、次のどれかを満たしてください。

- あなたが設計者本人である
- 設計者から掲載の許可を得ている（PR の本文に連絡した日などを書く）
- 設計者と連絡がつかず、公開されている情報だけでリンクを紹介する

掲載したあとに設計者から取り下げの希望があれば、速やかに対応します。

### ブラウザだけで載せる

1. [掲載リクエスト](https://github.com/e-sp9/build-guide-yokocho/issues/new?template=guide-request.yml)のフォームに書いて送ります。
2. 自動の検査が終わると、結果が Issue にコメントされます。直すところがあれば、Issue の本文を編集すると検査し直します。
3. 直すところがなければ、コメントに入力済みのファイルを開くリンクが付きます。開いて「Commit changes...」、「Propose changes」、「Create pull request」の順に押すと、自分の名前でコミットした PR になります。

書けない項目が残っていても構いません。運営者が確かめて補います。

### 手元で載せる

```bash
pnpm install
pnpm guide:new --name "Corne V4" --designer foostan \
  --url https://github.com/foostan/crkbd/blob/main/corne-v4/buildguide.md \
  --tags 分割,40%,カラムスタッガード,MX互換,ホットスワップ \
  --description "日本語の説明" --description-en "English description"
pnpm guide:validate corne-v4         # 項目、重複、日付、URL の形式を検査する
pnpm check-links --only corne-v4     # URL を実際に開いて確かめる
```

できた `src/content/guides/<id>.json` だけをコミットして、PR を送ります。OGP 画像はビルドのたびに作り、Git には入れません。ほかの人の PR と同じファイルを変えることがないので、並行して追加しても競合しません。

VS Code で開くと、JSON の項目名とタグの候補、項目の説明が表示されます。

### 登録データの項目

1 つのガイドを 1 つのファイルに書きます。ファイル名の `<id>` はページの URL（`/guides/<id>/`）になるので、小文字の英数字とハイフンだけを使い、公開後は変えません。

```json
{
  "name": "Corne Classic",
  "designer": "foostan",
  "description": "初代Corneキーボード。3x6カラムスタッガード+3キーの分割構成。",
  "descriptionEn": "The original Corne keyboard: a 3x6 column-staggered split layout with three thumb keys.",
  "url": "https://github.com/foostan/crkbd/blob/main/docs/corne-classic/buildguide_jp.md",
  "tags": ["分割", "40%", "カラムスタッガード", "MX互換"],
  "shopLinks": [
    { "name": "遊舎工房", "url": "https://shop.yushakobo.jp/products/corne-cherry" }
  ],
  "addedAt": "2026-04-12",
  "updatedAt": "2026-12-12"
}
```

| 項目 | 必須 | 内容 |
| --- | --- | --- |
| `name` | ✓ | キーボードの名称（80 文字以内） |
| `designer` | ✓ | 設計者かブランドの名前（80 文字以内） |
| `description` | ✓ | 日本語の説明（280 文字以内） |
| `descriptionEn` | ✓ | 英語の説明（280 文字以内）。日本語と同じ内容にする |
| `url` | ✓ | ビルドガイドの URL。日本語のガイドがあれば優先する |
| `tags` | ✓ | 日本語のタグ。英語のタグは自動で付く |
| `shopLinks` | | いま購入できるキットか完成品の販売ページ |
| `addedAt` | ✓ | 横丁に載せた日（`YYYY-MM-DD`）。新着順の並び替えに使う |
| `updatedAt` | | URL、説明、タグ、ショップを最後に見直した日（`YYYY-MM-DD`） |
| `image` | | サムネイル画像。`https://` の URL か、`public/` に置いた画像のパス（例: `/images/guides/corne.webp`） |
| `imageAlt` | | 画像の代替テキスト。`image` を書いたら必ず書く |
| `native` | | 本文を横丁に載せるガイドだけ `true` にする。一覧に「横丁で読める」（英語では「Read on Yokocho」）と表示される。外部ガイドではこの項目を省く |

項目の定義は [`src/lib/guide-schema.ts`](./src/lib/guide-schema.ts) にあります。項目名を打ち間違えると、検査がエラーにします。

### タグの方針

絞り込みには次のタグを使います。当てはまるものはすべて付けてください。形状は必ず 1 つ以上選びます。

| 絞り込み | タグ |
| --- | --- |
| 形状 | `分割` `一体型` `マクロパッド` |
| サイズ | `30%` `40%` `45%` `50%` `60%` `65%` `70%` `75%` `80%` `TKL` `1800` |
| 配列 | `カラムスタッガード` `ロウスタッガード` `オーソリニア` `Alice配列` |
| スイッチ | `MX互換` `Choc互換` `Alps互換` `磁気式` |
| 特徴 | `無線` `ホットスワップ` `ロープロファイル` `トラックボール` `ポインティングデバイス` `ロータリーエンコーダ` `OLED` `RGB LED` `ガスケットマウント` `スルーホール` `3Dプリント` `テンキー` |

- 英語のタグは対応表の [`src/lib/tags.ts`](./src/lib/tags.ts) から付きます。以前からある JSON の `tagsEn` は残して構いませんが、対応表と違うとエラーになります。
- 新しいタグは既存のタグで表せない特徴があるときだけ作ります。対応表に日本語と英語を 1 行足し、`pnpm schema:generate` を実行します。
- ほぼすべてに当てはまるタグ（`自作キーボード`）や、主観によるタグ（`かっこいい`）は作りません。

## サイト内にガイドの本文を書く

本文と図を横丁の中に日英で載せます。受け付けるのは、設計者本人の投稿か、設計者から本文と図の掲載の許諾を得たことを確認できる投稿です。許諾を確かめられないときは、外部のガイドへのリンクだけを載せます。本文と図は [CC BY 4.0](#ライセンス) で公開するので、許諾を得るときにそのことも伝えてください。

本数、個数、寸法、刻印、版は推測で書かず、資料で確かめます。値は `guide.yaml` だけに出典つきで書き、本文の表、目次のネジ早見表、検索の索引はすべてそこから作ります。

```
src/content/native-guides/<id>/
├── guide.yaml   # 版、公開状態、キー数、ネジと締結箇所、基板、部品、図の寸法と座標、値の出典
├── ja.mdx       # 日本語の本文
├── en.mdx       # 英語の本文
└── images/      # 図（WebP）
```

AI エージェントで書くときは、`yokocho-guide-author` スキルを使うと次の手順に沿って進みます。

1. 本文と図の掲載の許諾を確かめます。
2. ひな形を作ります。一覧の登録データも一緒にできます。

   ```bash
   pnpm guide:new --native --id slate60 --name Slate60 --designer foostan --hardware rev1.2 --tags 一体型,60%,MX互換
   ```

3. 基板データと部品表があれば、`pnpm guide:facts <フォルダ>` で刻印や個数の候補を出典つきで読み取れます。別の資料でも確かめた値だけを `guide.yaml` に写します。
4. 値ごとに出典の `source` を書きます。`bom:`（部品表）、`pcb:`（基板）、`cad:`（ケース）、`measured:`（実測）、`doc:`（公式の文書）のどれかで始め、続けて資料の場所を書きます。確かめられない値は `unverified` にします。残っている間は公開できません。
5. 日英で章、節、表、手順をそろえて本文を書きます。書き方は次の表のとおりです。
6. `pnpm guide:validate <id>` の指摘を直します。残りが `status/draft` だけになったら、`status` を `prototype`（試作版）か `released`（正式版）に変え、もう一度検査してエラーが 0 件になったことを確かめます。
7. `pnpm verify` と `pnpm test:e2e` を実行して PR を送ります。テストは `guide.yaml` と本文から期待値を作るので、書き足す必要はありません。

| 書くもの | 書き方 |
| --- | --- |
| 章と節 | `## 部品表 {/* #parts */}`、`### 電池受けを付ける {/* #phase-4-2 */}`。ID は日英で同じにし、公開後は変えない（言語の切り替え、しおり、組立の記録に使う） |
| 工程の章 | `## Phase 1: 組み立て {/* #phase-1 */}`。目次に番号と近道が付く |
| ネジの種類と本数 | `<Screws joint="締結箇所の ID" />`。仮合わせの手順には `trial`、短く書くときは `short` を付ける |
| 部品、造形品、基板、手はんだ部品、ネジ、締結箇所の表 | `<FactsTable of="parts" />`。`of` は `parts`、`prints`、`boards`、`handsolder`、`screws`、`joints`、`recount`（ネジの再確認表） |
| 図 | `guide.yaml` の `figures` に登録し、`<Figure id="図の ID" alt="代替テキスト">説明</Figure>` を置く。番号は置いた順に付く。1 枚 200 KB 以下、幅 2000px 以下 |

使える部品はこの 3 つだけで、HTML タグ、`style`、`import`、式は使えません。安全上の注意や作業を止める条件は、常に見える本文に書きます。

`figures` の `spots` に締結箇所の座標を書くと、ネジの表と本文から図のその位置を拡大して開けます。座標は画像の寸法と SHA-256 に結び付いています。画像を差し替えると、座標を確かめ直して `guide.yaml` を更新するまで検査がエラーになり、図の位置へのリンクも付きません。

書き上がった例は [`src/content/native-guides/omnis/`](./src/content/native-guides/omnis/)、項目の意味は [`src/lib/native-guide/schema.ts`](./src/lib/native-guide/schema.ts) にあります。VS Code に推奨の YAML 拡張機能を入れると、`guide.yaml` でも項目の候補と説明が表示されます。

## サイトのコードを直す

大きめの変更は先に Issue で相談してもらえると進めやすいです。Node.js 22.23.4 以上と pnpm を使います。

```bash
pnpm install
pnpm dev                              # 開発サーバー（http://localhost:4321/。使用中なら --port で変える）
pnpm verify                           # 検査、lint、型、単体テスト、ビルドを順に実行する
pnpm exec playwright install chromium # E2E テストの準備（初回だけ）
pnpm test:e2e                         # 配信と画面のテスト。先に pnpm verify か pnpm build が要る
```

### 守ること

見た目は足すより減らして整えます。

- 色は `src/styles/global.css` の変数だけを使います。強調の色は赤 `#D71921` の 1 色で、小さな目印にとどめます。
- 区切りは 1px の罫線と余白で示します。囲み箱、影、装飾のアイコン、目を引くためのアニメーションは加えません。
- 明るい表示と暗い表示、幅 320px から 1280px 以上、キーボードだけの操作で確かめます。

配信は静的なファイルだけで行います。

- Astro で全ページを書き出し、Cloudflare Workers の Static Assets で配ります。Worker のコード、SSR、サーバーの API は加えません。
- ブラウザの処理は素の TypeScript と標準の Web API で書きます。UI のフレームワークは使いません。
- 検索やサイト内ガイドの CSS と JavaScript は、使うページや操作のときだけ読み込みます。

### コードの場所

- 一覧のカードとページ送りは、サーバーとブラウザの両方で同じ関数（`src/lib/render-card.ts`、`src/lib/render-pager.ts`）から描きます。
- 検索と絞り込みは `src/lib/search.ts`、URL との同期は `src/lib/url-state.ts` にあります。
- `⌘K` の検索は [`src/scripts/palette.ts`](./src/scripts/palette.ts)、索引と並び順は [`src/lib/palette.ts`](./src/lib/palette.ts) にあります。スクリプト、CSS、索引（`/data/search-ja.json`、`/data/search-en.json`）は、検索を開くまで読み込みません。
- サイト内ガイドの `guide.yaml` と本文は [`src/lib/native-guide/`](./src/lib/native-guide/) で読み取り、展開し、検査します。サイトのビルド、`pnpm guide:validate`、検索の索引、テストが同じ処理を使います。
- 外部のリンクは新しいタブ、ページ内とサイト内のリンクは同じタブで開きます。サイト内ガイドの本文には [`src/lib/external-links.ts`](./src/lib/external-links.ts) がビルド時に指定を付けます。コンポーネントに外部のリンクを書くときは `target="_blank" rel="noopener noreferrer"` と、新しいタブで開くことを伝える読み上げ用の文字を付けます。漏れは `pnpm test:deploy` で見つかります。
- ページの遷移と詳細ページの先読みは [`src/layouts/Layout.astro`](./src/layouts/Layout.astro) にまとめてあり、`tests/e2e/navigation.spec.ts` で確認しています。
- 登録データや `guide.yaml` の項目を変えたら、`pnpm schema:generate` で `schemas/` を書き出し直します。エディタの候補と説明に使います。
- OGP 画像は `scripts/lib/og.ts` で描きます。`pnpm build` が `public/og/` などに作り、`dist/` に入ります。見た目を変えたら `scripts/lib/og-files.ts` の `TEMPLATE_VERSION` を上げてください。画像の URL には中身に応じた `?v=` が付くので、SNS には新しい画像として伝わります。
- ハッシュ付きのファイル（`/_astro/`）には、ビルドのたびに作る `dist/_headers` で 1 年のキャッシュを付けます。Cloudflare の上限は 100 件です。CSS、JavaScript、フォントに先に割り当て、残りを画像に使います。入りきらない画像では、再訪のたびに変更の有無を確かめる通信が起きます（[`src/lib/asset-headers.ts`](./src/lib/asset-headers.ts)）。
- ロゴは SVG の丸い点で組みます。本文は Geist、仕様は IBM Plex Mono、和文は各 OS のゴシック体を使います。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm guide:new ...` | 登録データを作る。ID、名前、URL の重複も調べる。`--dry-run` で書き込まずに表示し、`--native` で本文のひな形も作る。既にあるガイドは上書きしない |
| `pnpm guide:from-issue [file]` | 掲載リクエストの Issue から登録データを組み立てて検査し、返信のコメントを表示する。例: `gh issue view 123 --json number,body \| pnpm -s guide:from-issue` |
| `pnpm guide:facts <ファイルかフォルダ ...>` | KiCad の基板（`.kicad_pcb`）と部品表（`.csv`）から、刻印、個数、上限のキー数などの候補を出典つきで読み取る。キー数とネジの本数は必ず `unverified` で出す。`--json` で JSON を出力 |
| `pnpm guide:validate [id ...]` | 登録データの項目、ID、日付、URL の形式、重複、タグと、サイト内ガイドの出典、日英の食い違い、根拠のない数値、使えない部品や HTML、画像を検査する。`pnpm validate` でも同じ |
| `pnpm guide:validate --json` / `--github` | 指摘を JSON（行番号、期待する値、実際の値、直し方）か GitHub Actions の注釈で出力する。Actions の中では、指定しなくても注釈を付ける |
| `pnpm guide:validate --fix [id ...]` | 登録データの書式（項目の順、インデント）を整える。JSON として読めないファイル、項目に誤りのあるファイル、シンボリックリンクは書き換えない |
| `pnpm guide:validate --strict` | 警告も失敗として扱う |
| `pnpm check-links` | 全ガイドとショップの URL を実際に開いて、リンク切れを調べる（`--only <id,...>`、`--changed`、`--no-shops`、`--markdown <file>`、`--json <file>`） |
| `pnpm guide:candidates` | GitHub から未掲載のビルドガイドの候補を探す。データは変えない。`GITHUB_TOKEN` を設定すると多く調べられる。取得が不完全なときは、レポートを書かずに失敗する |
| `pnpm schema:generate` | エディタの補完に使う `schemas/` を書き出す |
| `pnpm build:og` | OGP 画像のうち、載せる内容が変わったものを作る。`--force` で全件を作り直す |
| `pnpm build` | OGP 画像を作り、サイトを `dist/` に書き出す |
| `pnpm test` | 単体テスト |
| `pnpm test:deploy` | `dist/` の配信テスト。Cloudflare の設定、404、キャッシュ、全ページの OGP 画像とリンクの開き方を確かめる |
| `pnpm test:e2e` | `pnpm test:deploy` のあと、`dist/` をブラウザで開いて確かめる。ポートは環境変数 `E2E_PORT`（既定は 4399） |
| `pnpm verify` | `guide:validate`、lint、型チェック、単体テスト、ビルドを順に実行する |

## 自動で動くもの

| ワークフロー | 動くとき | 内容 |
| --- | --- | --- |
| `ci.yml` | PR と `main` への push | 検査、lint、型チェック、単体テスト、ビルド、E2E テスト。PR では、追加か変更をしたガイドの URL も実際に開く |
| `guide-request.yml` | 掲載リクエストの Issue の作成と編集 | 内容を検査し、結果と PR を作るリンクを Issue にコメントする |
| `deploy.yml` | `main` への push | 検査、テスト、ビルドのあと、同じ `dist/` で配信テストを通してから Cloudflare Workers に公開する |
| `link-check.yml` | 毎週月曜 9:00 | 全 URL のリンク切れを調べ、対応が必要なものを `link-check` ラベルの Issue にまとめる |
| `guide-candidates.yml` | 毎週木曜 9:00 | 未掲載のビルドガイドの候補を探し、`guide-candidates` ラベルの Issue にまとめる |

どのワークフローも、データの書き換えとマージは行いません。人が確かめて、PR で反映します。

## ライセンス

PR か掲載リクエストを送ると、その内容を次のライセンスで公開することに同意したことになります。適用範囲の詳細は [LICENSE](./LICENSE) にあります。

| 対象 | ライセンス |
| --- | --- |
| サイトのコード、スクリプト、文書 | [MIT](./LICENSE) |
| 一覧に載せる登録データ（`src/content/guides/`） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.ja)。誰でも自由に使えます |
| サイト内ガイドの本文と図（`src/content/native-guides/`） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)。著作権は投稿者に残り、作者名を示せば誰でも使えます |

リンク先のビルドガイドや商品ページの権利は、それぞれの作者にあります。
