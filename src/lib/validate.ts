/**
 * 一覧データの検証ロジック（CLI `pnpm guide:validate` とテストで共用）。
 * スキーマ（必須項目・型・文字数・日付形式）に加えて、データ全体での重複や表記揺れを検出する。
 */
import { SITE_URL } from "./site";
import { GUIDE_ID_PATTERN, guideSchema } from "./guide-schema";
import type { GuideData } from "./guide-schema";
import { formatGuideJson } from "./guide-format";
import { FACET_TAGS } from "./facets";

export type IssueLevel = "error" | "warning";

export type Issue = {
  level: IssueLevel;
  file: string;
  message: string;
  field?: string;
  /** 直し方。省いたときは、項目ごとの説明（scripts/lib/issue-format.ts）を使う。 */
  fix?: string;
};

export type GuideFile = {
  /** ファイル名（例: corne.json） */
  file: string;
  raw: string;
};

export type ValidateOptions = {
  /** 未来日の判定に使う基準日（YYYY-MM-DD, 日本時間） */
  today: string;
  /** /images/... のようなサイト内パスが public/ に存在するか */
  publicFileExists?: (path: string) => boolean;
  /** src/content/native-guides にあるフォルダ名。一覧への登録と、本文のフォルダを双方向に照合する。 */
  nativeIds?: ReadonlySet<string>;
  /** 書式（キー順・インデント）の揺れも警告する */
  checkFormat?: boolean;
};

export type ValidatedGuide = GuideData & { id: string; file: string };

export type ValidateResult = {
  issues: Issue[];
  guides: ValidatedGuide[];
};

const FORM_TAGS = ["分割", "一体型", "マクロパッド"];

/** 説明文に書かれているのにタグが無いと、絞り込みで見つからなくなる特徴 */
export const TAG_HINTS: { tag: string; en: string; pattern: RegExp }[] = [
  { tag: "トラックボール", en: "trackball", pattern: /トラックボール|trackball/i },
  { tag: "無線", en: "wireless", pattern: /無線|ワイヤレス|Bluetooth|BLE\b/i },
  { tag: "ホットスワップ", en: "hotswap", pattern: /ホットスワップ/ },
  { tag: "ロータリーエンコーダ", en: "rotary encoder", pattern: /エンコーダ/ },
  { tag: "OLED", en: "OLED", pattern: /OLED/ },
];

/** 重複判定用に URL を正規化する（https/http・www・末尾スラッシュ・#・utm_* を無視） */
export function normalizeUrl(input: string): string {
  try {
    const u = new URL(input);
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (/^utm_|^ref$|^fbclid$|^gclid$/i.test(key)) u.searchParams.delete(key);
    }
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const search = u.searchParams.toString();
    return `${host}${path}${search ? `?${search}` : ""}`;
  } catch {
    return input.trim().toLowerCase();
  }
}

export function normalizeName(input: string): string {
  return input.normalize("NFKC").toLowerCase().replace(/[\s\-_.·・/]+/g, "");
}

export function validateGuides(files: readonly GuideFile[], options: ValidateOptions): ValidateResult {
  const issues: Issue[] = [];
  const guides: ValidatedGuide[] = [];
  const add = (level: IssueLevel, file: string, message: string, field?: string, fix?: string) =>
    issues.push({ level, file, message, field, fix });

  // ---- 1 ファイルごとの検証 -------------------------------------------
  const seenIds = new Map<string, string>();
  for (const { file, raw } of files) {
    const id = file.replace(/\.json$/, "");
    if (!file.endsWith(".json")) {
      add("error", file, "拡張子は .json にしてください", undefined, "ファイル名を <ID>.json に変えます。");
      continue;
    }
    if (!GUIDE_ID_PATTERN.test(id)) {
      add("error", file, "ファイル名（ID）は小文字の英数字とハイフンだけにしてください（例: corne-v4.json）", undefined, "ファイル名を変えます。公開後の ID は URL になるので変えません。");
    }
    const lower = id.toLowerCase();
    if (seenIds.has(lower)) add("error", file, `ID が ${seenIds.get(lower)} と重複しています`, undefined, "別の機種なら ID を変え、同じ機種なら片方を消します。");
    seenIds.set(lower, file);

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch (e) {
      add("error", file, `JSON として読み込めません: ${(e as Error).message}`, undefined, "カンマの過不足と引用符を直します。");
      continue;
    }

    const parsed = guideSchema.safeParse(json);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path.join(".");
        add("error", file, issue.message, field || undefined);
      }
      continue;
    }
    const g = parsed.data;

    if (!g.descriptionEn) add("error", file, "英語版の説明（descriptionEn）が必要です", "descriptionEn");
    if (!g.tagsEn) add("error", file, "英語版のタグ（tagsEn）が必要です", "tagsEn");
    if (g.addedAt > options.today) add("error", file, `addedAt（${g.addedAt}）が未来の日付です`, "addedAt");
    if (g.updatedAt && g.updatedAt > options.today) add("error", file, `updatedAt（${g.updatedAt}）が未来の日付です`, "updatedAt");
    if (/\bTODO\b|TBD|ここに/.test(`${g.description} ${g.descriptionEn ?? ""}`)) {
      add("error", file, "説明文に未記入のプレースホルダ（TODO など）が残っています", "description", "一次資料で確かめた内容を書き、TODO を消します。");
    }
    if (/https?:\/\//.test(g.description)) add("warning", file, "説明文に URL が含まれています", "description", "URL は url か shopLinks に書き、説明文から消します。");
    for (const hint of TAG_HINTS) {
      if (hint.pattern.test(g.description) && !g.tags.includes(hint.tag)) {
        add("warning", file, `説明文に「${hint.tag}」に当たる特徴がありますが、タグにありません（絞り込みで見つからなくなります）`, "tags",
          `tags に「${hint.tag}」、tagsEn の同じ位置に「${hint.en}」を足します。その機能がないという説明なら、そのままで構いません。`);
      }
    }
    if (!g.tags.some((t) => FORM_TAGS.includes(t))) {
      add("warning", file, `形状タグ（${FORM_TAGS.join(" / ")}）のいずれかを入れると絞り込みに出ます`, "tags");
    }

    const ownUrl = `${SITE_URL}/guides/${id}/`;
    if (g.native && g.url !== ownUrl) add("error", file, `サイト内掲載ガイドの url は ${ownUrl} にしてください`, "url");
    if (!g.native && new URL(g.url).hostname.replace(/^www\./, "") === new URL(SITE_URL).hostname) {
      add("error", file, "このサイトの URL を登録できるのは native: true のガイドだけです", "url");
    }
    if (g.native && options.nativeIds && !options.nativeIds.has(id)) {
      add("error", file, `本文のフォルダ src/content/native-guides/${id}/ がありません`, "native");
    }

    const urls = [g.url, ...g.shopLinks.map((s) => s.url)];
    for (const url of urls) {
      if (url.startsWith("http://")) add("warning", file, `https ではない URL です: ${url}`, "url", "https:// でも開ければ書き換えます。開けなければ、そのままで構いません。");
      if (/[?&](utm_[a-z]+|fbclid|gclid)=/i.test(url)) add("warning", file, `トラッキング用パラメータが付いています: ${url}`, "url", "? のあとの utm_ などを消し、同じページが開くか確かめます。");
    }
    const shopUrls = g.shopLinks.map((s) => normalizeUrl(s.url));
    if (new Set(shopUrls).size !== shopUrls.length) add("warning", file, "shopLinks に同じ URL が重複しています", "shopLinks");

    if (g.image?.startsWith("/") && options.publicFileExists && !options.publicFileExists(g.image)) {
      add("error", file, `画像ファイルが public${g.image} にありません`, "image");
    }
    if (g.image && !g.imageAlt) add("warning", file, "画像の代替テキスト（imageAlt）を入れてください", "imageAlt");

    if (options.checkFormat && formatGuideJson(json as Record<string, unknown>) !== raw) {
      add("warning", file, "書式（キーの順序・インデント）が揃っていません。`pnpm guide:validate --fix` で整えられます", undefined, "`pnpm guide:validate --fix` を実行します。");
    }

    guides.push({ ...g, id, file });
  }

  // ---- データ全体での検証 ---------------------------------------------
  const registered = new Set(guides.filter((g) => g.native).map((g) => g.id));
  for (const id of options.nativeIds ?? []) {
    if (!registered.has(id)) add("error", `${id}.json`, `本文 src/content/native-guides/${id}/ に対応する native: true の登録がありません`, "native");
  }

  const byUrl = new Map<string, ValidatedGuide[]>();
  const byName = new Map<string, ValidatedGuide[]>();
  for (const g of guides) {
    const u = normalizeUrl(g.url);
    byUrl.set(u, [...(byUrl.get(u) ?? []), g]);
    const n = normalizeName(g.name);
    byName.set(n, [...(byName.get(n) ?? []), g]);
  }
  for (const list of byName.values()) {
    if (list.length < 2) continue;
    for (const g of list) {
      const others = list.filter((o) => o !== g);
      const sameUrl = others.filter((o) => normalizeUrl(o.url) === normalizeUrl(g.url));
      if (sameUrl.length > 0) {
        add("error", g.file, `同じ名前・同じ URL のガイドが既にあります: ${sameUrl.map((o) => o.file).join(", ")}`, "name");
      } else {
        add("warning", g.file, `同じ名前のガイドがあります（別物なら問題ありません）: ${others.map((o) => o.file).join(", ")}`, "name",
          "別の機種なら、そのままで構いません。同じ機種なら片方を消します。");
      }
    }
  }
  for (const list of byUrl.values()) {
    if (list.length < 2) continue;
    for (const g of list) {
      const others = list.filter((o) => o !== g && normalizeName(o.name) !== normalizeName(g.name));
      if (others.length > 0) {
        add(
          "warning",
          g.file,
          `同じビルドガイド URL を共有しています（バリエーション違いなら問題ありません）: ${others.map((o) => o.file).join(", ")}`,
          "url",
          "同じガイドで作る別の機種なら、そのままで構いません。同じ機種なら片方を消します。",
        );
      }
    }
  }

  // タグの日英対応の揺れ（同じ日本語タグに別の英語タグ）
  const enByJa = new Map<string, Map<string, string[]>>();
  for (const g of guides) {
    g.tags.forEach((ja, i) => {
      const en = g.tagsEn?.[i];
      if (!en) return;
      const m = enByJa.get(ja) ?? new Map<string, string[]>();
      m.set(en, [...(m.get(en) ?? []), g.file]);
      enByJa.set(ja, m);
    });
  }
  for (const [ja, m] of enByJa) {
    if (m.size < 2) continue;
    const sorted = [...m.entries()].sort((a, b) => b[1].length - a[1].length);
    const [major] = sorted[0];
    for (const [en, filesWithEn] of sorted.slice(1)) {
      for (const f of filesWithEn) {
        add("warning", f, `タグ「${ja}」の英語表記は「${major}」に揃えてください（現在: 「${en}」）`, "tagsEn");
      }
    }
  }

  // 1 件しか使われていないタグ（新規タグ）
  const tagCount = new Map<string, number>();
  for (const g of guides) for (const t of g.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
  for (const g of guides) {
    for (const t of g.tags) {
      if (tagCount.get(t) === 1 && guides.length > 20 && !FACET_TAGS.has(t)) {
        add("warning", g.file, `タグ「${t}」は他のガイドで使われていません。既存タグで表せないか確認してください`, "tags",
          "近い意味の既存タグがあれば置き換えます。なければ、そのままで構いません。");
      }
    }
  }

  return { issues, guides };
}

export function summarize(issues: readonly Pick<Issue, "level">[]) {
  return {
    errors: issues.filter((i) => i.level === "error").length,
    warnings: issues.filter((i) => i.level === "warning").length,
  };
}

// ---------------------------------------------------------------------------
// 書式の自動修正（pnpm guide:validate --fix）
// ---------------------------------------------------------------------------

export type FormatPlan = {
  fixes: { file: string; output: string }[];
  skipped: { file: string; reason: string }[];
};

/**
 * 書式を整えてよいファイルと、その結果を求める（書き込みはしない）。
 * - targets を指定したら、その中のファイルだけを対象にする
 * - JSON として読めない・スキーマに合わないファイルは触らない（値を壊さないため）
 */
export function planFormatFixes(files: readonly GuideFile[], targets: readonly string[] = []): FormatPlan {
  const plan: FormatPlan = { fixes: [], skipped: [] };
  for (const { file, raw } of files) {
    if (targets.length > 0 && !targets.includes(file)) continue;
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      plan.skipped.push({ file, reason: "JSON として読み込めないため書式を整えません" });
      continue;
    }
    if (!guideSchema.safeParse(json).success) {
      plan.skipped.push({ file, reason: "スキーマに合わないため書式を整えません（先に内容を直してください）" });
      continue;
    }
    const output = formatGuideJson(json as Record<string, unknown>);
    if (output !== raw) plan.fixes.push({ file, output });
  }
  return plan;
}

// ---------------------------------------------------------------------------
// 重複の判定（pnpm guide:new）
// ---------------------------------------------------------------------------

export type DuplicateReason = "id" | "name" | "url";
export type DuplicateMatch = { file: string; reasons: DuplicateReason[] };

/** 既存ガイド 1 件ずつについて、ID・正規化した名前・正規化した URL が一致するかを調べる */
export function findDuplicates(
  candidate: { id: string; name: string; url: string },
  existing: readonly { file: string; name: string; url: string }[]
): DuplicateMatch[] {
  const out: DuplicateMatch[] = [];
  for (const g of existing) {
    const reasons: DuplicateReason[] = [];
    if (g.file.replace(/\.json$/, "").toLowerCase() === candidate.id.toLowerCase()) reasons.push("id");
    if (normalizeName(g.name) === normalizeName(candidate.name)) reasons.push("name");
    if (normalizeUrl(g.url) === normalizeUrl(candidate.url)) reasons.push("url");
    if (reasons.length > 0) out.push({ file: g.file, reasons });
  }
  return out;
}
