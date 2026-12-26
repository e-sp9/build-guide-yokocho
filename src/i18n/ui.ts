export const languages = {
  ja: "日本語",
  en: "English",
} as const;

export type Locale = keyof typeof languages;

export const defaultLocale: Locale = "ja";

export const ui = {
  ja: {
    // Meta
    "meta.title": "自作キーボード ビルドガイド横丁 / build guide yokocho",
    "meta.description":
      "秋葉原の路地裏を歩くように、キーボードのビルドガイドをあれこれ眺める場所。国内外の自作キーボードのビルドガイドを横断的に集めたストック型ポータル。",
    "meta.siteName": "ビルドガイド横丁",

    // Skip link
    "a11y.skip": "メインコンテンツへ移動",
    "a11y.newTab": "（新しいタブで開きます）",

    // Nav
    "nav.label": "メインメニュー",
    "nav.search": "検索",
    "nav.toggleTheme": "テーマを切り替え",

    // Browser
    "browser.title": "自作キーボードのビルドガイド",
    "browser.searchLabel": "ガイドを検索",
    "browser.searchPlaceholder": "機種名、設計者、特徴で検索",
    "browser.searchHint": "スペースで区切ると、すべての語を含むガイドを検索します。",
    "browser.clearSearch": "検索語を消す",
    "browser.features": "特徴",
    "browser.shop": "ショップあり",
    "browser.nativeHint": "横丁で本文を読めるガイドだけを表示",
    "browser.sort": "並び替え",
    "browser.sort.random": "ランダム",
    "browser.shuffle": "入れ替える",
    "browser.shuffleHint": "訪れるたびに変わる並びを、もう一度入れ替えます",
    "browser.shuffled": "並びを入れ替えました。先頭は {name} です。",
    "browser.sort.relevance": "関連度順",
    "browser.sort.new": "新着順",
    "browser.sort.updated": "更新日順",
    "browser.sort.name": "名前順",
    "browser.sort.designer": "設計者順",
    "browser.active": "選択中の条件",
    "browser.remove": "条件を外す",
    "browser.clearAll": "すべて解除",
    "browser.summary": "{total} 件",
    "browser.summaryFiltered": "{total} 件",
    "browser.summaryEmpty": "0 件",
    "browser.loadingData": "検索用のデータを読み込み中です…",
    "browser.loadErrorTitle": "検索用のデータを読み込めませんでした",
    "browser.loadErrorBody": "通信環境を確認して、もう一度お試しください。読み込めるまで、検索・絞り込み・ページ送りの結果は表示できません。",
    "browser.loadErrorRetry": "再試行する",
    "browser.loadErrorIndex": "ガイド一覧（A–Z）から探す",
    "browser.loadErrorSummary": "検索結果を表示できません（データの読み込みに失敗しました）",
    "browser.noscript": "検索・絞り込み・ページ送りには JavaScript が必要です。すべてのガイドは「ガイド一覧（A–Z）」から辿れます。",
    "browser.emptyTitle": "条件に合うガイドが見つかりませんでした",
    "browser.emptyBody": "キーワードを減らす、別の言い方（例: 無線 → wireless）を試す、絞り込みを外すと見つかるかもしれません。",
    "browser.emptyReset": "条件をリセットする",
    "browser.emptyRequest": "掲載してほしいキーボードをリクエスト",
    "browser.filtersToggle": "絞り込み",

    // Pagination
    "pager.label": "ページ送り",
    "pager.prev": "前へ",
    "pager.next": "次へ",
    "pager.page": "{page} ページ目",
    "pager.status": "{page} / {total} ページ",

    // Card
    "card.openGuide": "ビルドガイドを開く",
    "card.readGuide": "ビルドガイドを読む",
    "native.toc": "目次",
    "card.share": "共有",
    "card.copied": "リンクをコピーしました",
    "card.copyFailed": "リンクのコピーに失敗しました",
    "card.shops": "購入できるショップ",

    // Detail
    "detail.home": "トップ",
    "detail.guides": "ガイド一覧",
    "detail.keys": "キー数",
    "detail.features": "特徴",
    "detail.added": "掲載日",
    "detail.updated": "更新日",
    "detail.shops": "ショップ",
    "detail.related": "似ているガイド",
    "detail.back": "一覧に戻る",
    "detail.report": "掲載内容の誤りを報告",
    "detail.metaTitle": "{name} のビルドガイド",
    "detail.metaDescription": "{name}（{designer}）のビルドガイドへのリンクと概要。{description}",
    "detail.metaDescriptionNative": "{name}（{designer}）のビルドガイドを横丁で読めます。{description}",

    // Index page
    "index.title": "ガイド一覧（A–Z）",
    "index.lead": "掲載中のすべてのビルドガイドを名前順に並べています。",

    // Footer
    "footer.index": "ガイド一覧（A–Z）",
    "footer.contribute": "掲載・修正の方法",
    "footer.request": "掲載リクエスト",
    "footer.feed": "RSS フィード",

    // 404
    "404.title": "この路地は行き止まりのようです",
    "404.body": "お探しのページは移動したか、削除された可能性があります。",
    "404.back": "トップに戻る",
  },
  en: {
    // Meta
    "meta.title": "Build Guide Yokocho — Self-Made Keyboard Build Guides",
    "meta.description":
      "A curated portal for self-made keyboard build guides. Browse, search, and discover guides from the Japanese keyboard community and beyond.",
    "meta.siteName": "Build Guide Yokocho",

    "a11y.skip": "Skip to main content",
    "a11y.newTab": "(opens in a new tab)",

    // Nav
    "nav.label": "Main menu",
    "nav.search": "Search",
    "nav.toggleTheme": "Toggle theme",

    "browser.title": "Keyboard build guides",
    "browser.searchLabel": "Search guides",
    "browser.searchPlaceholder": "Keyboard, designer, or feature",
    "browser.searchHint": "Separate keywords with spaces to match all of them.",
    "browser.clearSearch": "Clear search",
    "browser.features": "Features",
    "browser.shop": "Shop available",
    "browser.nativeHint": "Show only guides you can read on Yokocho",
    "browser.sort": "Sort",
    "browser.sort.random": "Random",
    "browser.shuffle": "Shuffle",
    "browser.shuffleHint": "The order changes each visit. Shuffle again to see a different mix.",
    "browser.shuffled": "Shuffled. First up is {name}.",
    "browser.sort.relevance": "Best match",
    "browser.sort.new": "Newest",
    "browser.sort.updated": "Updated",
    "browser.sort.name": "Name",
    "browser.sort.designer": "Designer",
    "browser.active": "Active filters",
    "browser.remove": "Remove filter",
    "browser.clearAll": "Clear all",
    "browser.summary": "{total} guides",
    "browser.summaryFiltered": "{total} found",
    "browser.summaryEmpty": "No guides match",
    "browser.loadingData": "Loading search data…",
    "browser.loadErrorTitle": "Couldn't load the search data",
    "browser.loadErrorBody": "Check your connection and try again. Search, filter, and pagination results can't be shown until the data loads.",
    "browser.loadErrorRetry": "Try again",
    "browser.loadErrorIndex": "Browse the A–Z index",
    "browser.loadErrorSummary": "Results unavailable (failed to load data)",
    "browser.noscript": "Search, filters, and pagination need JavaScript. Every guide is also listed on the A–Z index.",
    "browser.emptyTitle": "No guides match these conditions",
    "browser.emptyBody": "Try fewer keywords, a different wording (e.g. wireless → 無線), or remove some filters.",
    "browser.emptyReset": "Reset conditions",
    "browser.emptyRequest": "Request a keyboard",
    "browser.filtersToggle": "Filters",

    "pager.label": "Pagination",
    "pager.prev": "Prev",
    "pager.next": "Next",
    "pager.page": "Page {page}",
    "pager.status": "Page {page} of {total}",

    // Card
    "card.openGuide": "Open build guide",
    "card.readGuide": "Read build guide",
    "native.toc": "Contents",
    "card.share": "Share",
    "card.copied": "Link copied",
    "card.copyFailed": "Failed to copy link",
    "card.shops": "Shops",

    "detail.home": "Home",
    "detail.guides": "Guides",
    "detail.keys": "Keys",
    "detail.features": "Features",
    "detail.added": "Added",
    "detail.updated": "Updated",
    "detail.shops": "Shops",
    "detail.related": "Similar guides",
    "detail.back": "Back to all guides",
    "detail.report": "Report a mistake",
    "detail.metaTitle": "{name} build guide",
    "detail.metaDescription": "Build guide link and overview for {name} by {designer}. {description}",
    "detail.metaDescriptionNative": "Read the build guide for {name} by {designer} on Yokocho. {description}",

    "index.title": "All guides (A–Z)",
    "index.lead": "Every build guide on the site, sorted by name.",

    // Footer
    "footer.index": "All guides (A–Z)",
    "footer.contribute": "How to contribute",
    "footer.request": "Request a keyboard",
    "footer.feed": "RSS feed",

    "404.title": "This alley is a dead end",
    "404.body": "The page you are looking for may have moved or been removed.",
    "404.back": "Back to top",
  },
} as const;

export type UiKey = keyof (typeof ui)[typeof defaultLocale];
