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

    // Hero
    "hero.badge": "EST. 2026",
    "hero.badgeLine": "— A FIELD GUIDE TO JAPANESE SELF-MADE KEYBOARDS",
    "hero.tagline":
      "秋葉原の路地裏を歩くように、キーボードのビルドガイドをあれこれ眺める場所。\n国内外の自作キーボードのビルドガイドを横断的に集めた、ストック型ポータル。",
    "hero.statGuides": "掲載ガイド",
    "hero.statDesigners": "設計者・ブランド",
    "hero.statUpdated": "最終更新",
    "hero.cta": "ガイドを探す",

    // Nav
    "nav.label": "メインメニュー",
    "nav.guides": "ガイド",
    "nav.updates": "新着",
    "nav.about": "About",
    "nav.toggleTheme": "テーマを切り替え",
    "nav.switchLang": "English 版に切り替え",

    // Updates board
    "updates.title": "/ Updates",
    "updates.lead": "最近の追加・更新",
    "updates.added": "件を掲載",
    "updates.updated": "件を更新",
    "updates.viewAll": "新着順ですべて見る",
    "updates.more": "ほか",

    // Today's pick
    "pick.title": "/ Today's Pick",
    "pick.lead": "日替わりで 3 本を紹介しています",

    // Browser
    "browser.title": "/ Guides",
    "browser.lead": "キーワード・形状・サイズ・配列・スイッチ・特徴で絞り込めます。",
    "browser.searchLabel": "ガイドを検索",
    "browser.searchPlaceholder": "キーボード名・設計者・特徴で検索",
    "browser.searchHint": "例: corne 無線 ／ スペース区切りで複数キーワード（すべてを含む）。全角・半角、大文字・小文字は区別しません。",
    "browser.clearSearch": "検索語を消す",
    "browser.filters": "絞り込み",
    "browser.features": "特徴",
    "browser.moreTags": "すべての特徴タグ",
    "browser.lessTags": "閉じる",
    "browser.shop": "購入リンクあり",
    "browser.shopGroup": "購入",
    "browser.sort": "並び替え",
    "browser.sort.relevance": "関連度順",
    "browser.sort.new": "新着順",
    "browser.sort.updated": "更新日順",
    "browser.sort.name": "名前順（A→Z）",
    "browser.sort.designer": "設計者順",
    "browser.active": "選択中の条件",
    "browser.remove": "条件を外す",
    "browser.clearAll": "条件をすべてクリア",
    "browser.summary": "全 {total} 件中 {from}–{to} 件を表示",
    "browser.summaryFiltered": "{total} 件が見つかりました（全 {all} 件中）・{from}–{to} 件を表示",
    "browser.summaryEmpty": "条件に合うガイドは 0 件です",
    "browser.loading": "読み込み中…",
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
    "browser.showResults": "{total} 件を表示",

    // Pagination
    "pager.label": "ページ送り",
    "pager.prev": "前へ",
    "pager.next": "次へ",
    "pager.page": "{page} ページ目",
    "pager.status": "{page} / {total} ページ",

    // Card
    "card.by": "by",
    "card.openGuide": "ビルドガイドを開く",
    "card.share": "リンクをシェア",
    "card.copied": "リンクをコピーしました",
    "card.copyFailed": "リンクのコピーに失敗しました",
    "card.added": "掲載",
    "card.updated": "更新",
    "card.badgeNew": "NEW",
    "card.badgeUpdated": "UPDATED",
    "card.tags": "タグ",
    "card.shops": "購入できるショップ",

    // Detail
    "detail.home": "トップ",
    "detail.guides": "ガイド一覧",
    "detail.designer": "設計者・ブランド",
    "detail.added": "掲載日",
    "detail.updated": "更新日",
    "detail.tags": "タグ",
    "detail.shops": "ショップ",
    "detail.noShops": "現在、掲載しているショップはありません。",
    "detail.related": "似ているガイド",
    "detail.back": "ガイド一覧に戻る",
    "detail.external": "ビルドガイド本体は設計者のサイトで公開されています。",
    "detail.report": "掲載内容の誤りを報告",
    "detail.metaTitle": "{name} のビルドガイド",
    "detail.metaDescription": "{name}（{designer}）のビルドガイドへのリンクと概要。{description}",

    // Index page
    "index.title": "ガイド一覧（A–Z）",
    "index.lead": "掲載中のすべてのビルドガイドを名前順に並べています。",

    // About
    "about.sectionTitle": "/ About",
    "about.title": "A field guide,\nnot a forge.",
    "about.body1":
      "ビルドガイド横丁は、自作キーボードのビルドガイドを横断的に「眺められる」場所です。各ガイドの本体は作者のサイトに委ねつつ、ここではメタデータの集約と検索性に専念しています。",
    "about.body2":
      "設計者が他の人のガイドから学び、ビルダーが自分のキットの組み立て手順にすぐ辿り着き、愛好家が新しい一台を発見する。そんな、国内の自作キーボード文化の可視化を目指しています。",
    "about.body3prefix":
      "掲載内容に誤りや変更がある場合は、いつでもお気軽にご連絡ください。自分のキーボードを載せたい方は、",
    "about.body3link": "GitHub",
    "about.body3suffix": "にPRを送るだけで誰でも掲載できます。",

    // Footer
    "footer.copy": "© 2026 — curated with care",
    "footer.tagline": "made for the joy of self-made keyboards",
    "footer.index": "ガイド一覧（A–Z）",
    "footer.contribute": "掲載・修正の方法",
    "footer.request": "掲載リクエスト",
    "footer.feed": "RSS フィード",
    "footer.updated": "最終更新",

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

    // Hero
    "hero.badge": "EST. 2026",
    "hero.badgeLine": "— A FIELD GUIDE TO JAPANESE SELF-MADE KEYBOARDS",
    "hero.tagline":
      "Wander through keyboard build guides like strolling down the back alleys of Akihabara.\nA curated stock-type portal collecting self-made keyboard build guides.",
    "hero.statGuides": "Guides",
    "hero.statDesigners": "Designers",
    "hero.statUpdated": "Last updated",
    "hero.cta": "Browse guides",

    // Nav
    "nav.label": "Main menu",
    "nav.guides": "Guides",
    "nav.updates": "Updates",
    "nav.about": "About",
    "nav.toggleTheme": "Toggle theme",
    "nav.switchLang": "Switch to Japanese",

    "updates.title": "/ Updates",
    "updates.lead": "Recent additions and updates",
    "updates.added": "added",
    "updates.updated": "updated",
    "updates.viewAll": "See all, newest first",
    "updates.more": "more",

    "pick.title": "/ Today's Pick",
    "pick.lead": "Three guides, reshuffled every day",

    "browser.title": "/ Guides",
    "browser.lead": "Filter by keyword, form, size, layout, switch, and features.",
    "browser.searchLabel": "Search guides",
    "browser.searchPlaceholder": "Search by keyboard, designer, or feature",
    "browser.searchHint": "e.g. corne wireless / Separate keywords with spaces to match all of them. Case and full/half-width are ignored.",
    "browser.clearSearch": "Clear search",
    "browser.filters": "Filters",
    "browser.features": "Features",
    "browser.moreTags": "All feature tags",
    "browser.lessTags": "Close",
    "browser.shop": "Has shop link",
    "browser.shopGroup": "Shop",
    "browser.sort": "Sort",
    "browser.sort.relevance": "Best match",
    "browser.sort.new": "Newest",
    "browser.sort.updated": "Recently updated",
    "browser.sort.name": "Name (A→Z)",
    "browser.sort.designer": "Designer",
    "browser.active": "Active filters",
    "browser.remove": "Remove filter",
    "browser.clearAll": "Clear all",
    "browser.summary": "Showing {from}–{to} of {total}",
    "browser.summaryFiltered": "{total} found (of {all}) · showing {from}–{to}",
    "browser.summaryEmpty": "No guides match",
    "browser.loading": "Loading…",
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
    "browser.showResults": "Show {total}",

    "pager.label": "Pagination",
    "pager.prev": "Prev",
    "pager.next": "Next",
    "pager.page": "Page {page}",
    "pager.status": "Page {page} of {total}",

    // Card
    "card.by": "by",
    "card.openGuide": "Open build guide",
    "card.share": "Share link",
    "card.copied": "Link copied",
    "card.copyFailed": "Failed to copy link",
    "card.added": "Added",
    "card.updated": "Updated",
    "card.badgeNew": "NEW",
    "card.badgeUpdated": "UPDATED",
    "card.tags": "Tags",
    "card.shops": "Shops",

    "detail.home": "Home",
    "detail.guides": "Guides",
    "detail.designer": "Designer",
    "detail.added": "Added",
    "detail.updated": "Updated",
    "detail.tags": "Tags",
    "detail.shops": "Shops",
    "detail.noShops": "No shop links are listed right now.",
    "detail.related": "Similar guides",
    "detail.back": "Back to all guides",
    "detail.external": "The build guide itself is hosted on the designer's site.",
    "detail.report": "Report a mistake",
    "detail.metaTitle": "{name} build guide",
    "detail.metaDescription": "Build guide link and overview for {name} by {designer}. {description}",

    "index.title": "All guides (A–Z)",
    "index.lead": "Every build guide on the site, sorted by name.",

    // About
    "about.sectionTitle": "/ About",
    "about.title": "A field guide,\nnot a forge.",
    "about.body1":
      "Build Guide Yokocho is a place to browse self-made keyboard build guides at a glance. The actual guides live on each creator's site — here we focus on aggregating metadata and making them searchable.",
    "about.body2":
      "Designers learn from each other's guides, builders quickly find assembly instructions for their kits, and enthusiasts discover their next board. Our goal is to make Japan's self-made keyboard culture visible to the world.",
    "about.body3prefix":
      "If you spot any errors or outdated info, feel free to reach out. Want to list your keyboard? Just send a PR on ",
    "about.body3link": "GitHub",
    "about.body3suffix": ".",

    // Footer
    "footer.copy": "© 2026 — curated with care",
    "footer.tagline": "made for the joy of self-made keyboards",
    "footer.index": "All guides (A–Z)",
    "footer.contribute": "How to contribute",
    "footer.request": "Request a keyboard",
    "footer.feed": "RSS feed",
    "footer.updated": "Last updated",

    "404.title": "This alley is a dead end",
    "404.body": "The page you are looking for may have moved or been removed.",
    "404.back": "Back to top",
  },
} as const;

export type UiKey = keyof (typeof ui)[typeof defaultLocale];
