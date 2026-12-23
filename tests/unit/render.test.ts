import { describe, expect, it } from "vitest";
import { escapeHtml, renderGuideCard, renderThumb } from "../../src/lib/render-card";
import type { CardContext } from "../../src/lib/render-card";
import { renderPager } from "../../src/lib/render-pager";
import { paginate } from "../../src/lib/search";
import { buildUpdateLog, relatedGuides } from "../../src/lib/guides";
import { payloadJa, records } from "./fixtures";

const ctx: CardContext = {
  lang: "ja",
  labels: {
    by: "by",
    openGuide: "ビルドガイドを開く",
    newTab: "（新しいタブで開きます）",
    share: "リンクをシェア",
    copied: "コピーしました",
    copyFailed: "失敗",
    added: "掲載",
    updated: "更新",
    badgeNew: "NEW",
    badgeUpdated: "UPDATED",
    tags: "タグ",
    shops: "ショップ",
  },
  tagsByKey: new Map(payloadJa.tags.map((t) => [t.key, t])),
  today: "2026-12-12",
  freshDays: 30,
  detailHref: (id) => `/guides/${id}/`,
};

describe("カード", () => {
  it("HTML をエスケープする", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    const guide = { ...payloadJa.guides[0], name: "<script>alert(1)</script>" };
    const html = renderGuideCard(guide, 1, ctx);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("詳細ページ・外部ガイドへのリンクと番号を出す", () => {
    const g = payloadJa.guides.find((x) => x.id === "corne-classic")!;
    const html = renderGuideCard(g, 25, ctx);
    expect(html).toContain('href="/guides/corne-classic/"');
    expect(html).toContain('href="https://github.com/foostan/crkbd" target="_blank" rel="noopener noreferrer"');
    expect(html).toContain("N°025");
    expect(html).toContain("遊舎工房");
  });

  it("画像の無いガイドには図も枠も出さない（タグから配列を推測して描かない）", () => {
    for (const g of payloadJa.guides) {
      expect(g.image).toBeUndefined();
      expect(renderThumb(g)).toBe("");
      const html = renderGuideCard(g, 1, ctx);
      expect(html).not.toContain("thumb");
      expect(html).not.toContain("<img");
      // 残る SVG は共有ボタンのアイコンだけ
      expect(html.replace(/<button[^>]*class="guide-card__share"[\s\S]*?<\/button>/, "")).not.toContain("<svg");
    }
  });

  it("登録された画像は、遅延読み込み・サイズ指定つきで表示する", () => {
    const g = { ...payloadJa.guides[0], image: "https://example.com/a.jpg", imageAlt: "写真" };
    const html = renderGuideCard(g, 1, ctx);
    expect(html).toContain('class="guide-card__thumb"');
    expect(html).toMatch(/<img[^>]+src="https:\/\/example\.com\/a\.jpg" alt="写真"[^>]+loading="lazy"[^>]+decoding="async"/);
    expect(html).toMatch(/width="640" height="320"/);
  });

  it("鮮度バッジ: 30 日以内の掲載は NEW、更新は UPDATED", () => {
    const fresh = { ...payloadJa.guides[0], addedAt: "2026-12-01" };
    expect(renderGuideCard(fresh, 1, ctx)).toContain("badge--new");
    const updated = { ...payloadJa.guides[0], addedAt: "2026-01-01", updatedAt: "2026-11-30" };
    expect(renderGuideCard(updated, 1, ctx)).toContain("badge--updated");
    const old = { ...payloadJa.guides[0], addedAt: "2026-01-01", updatedAt: undefined };
    expect(renderGuideCard(old, 1, ctx)).not.toContain("badge--");
  });
});

describe("ページ送り", () => {
  it("1 ページしかなければ何も出さない", () => {
    expect(renderPager(paginate(10, 1, 24), () => "/", { prev: "前へ", next: "次へ", page: "{page} ページ目", status: "{page} / {total}" })).toBe("");
  });

  it("現在のページに aria-current、前後リンクに rel を付ける", () => {
    const html = renderPager(paginate(240, 2, 24), (p) => `/?page=${p}`, {
      prev: "前へ",
      next: "次へ",
      page: "{page} ページ目",
      status: "{page} / {total}",
    });
    expect(html).toContain('href="/?page=1" data-page="1" rel="prev"');
    expect(html).toContain('href="/?page=3" data-page="3" rel="next"');
    expect(html).toMatch(/data-page="2" aria-current="page"/);
    expect(html).toContain("2 / 10");
  });
});

describe("更新履歴・関連ガイド", () => {
  it("日付ごとに追加・更新をまとめる（新しい順）", () => {
    const log = buildUpdateLog(records, 10);
    expect(log[0]).toMatchObject({ date: "2026-11-30", kind: "updated" });
    expect(log.find((e) => e.date === "2026-06-01")?.guides).toHaveLength(2);
  });

  it("似ているガイドに自分自身を含めない", () => {
    const target = records.find((r) => r.id === "corne-classic")!;
    const related = relatedGuides(target, records, 3);
    expect(related.map((r) => r.id)).not.toContain("corne-classic");
    expect(related[0].id).toBe("keyball44");
  });
});
