/** 検査結果を、画面・CI・エージェントが読む形にする。 */
import type { GuideIssue } from "../../src/lib/native-guide/issue";
import type { Issue } from "../../src/lib/validate";

/** 項目ごとの直し方。スキーマに合わない値と、直し方が 1 つに決まる指摘に使う。 */
const FIXES: Record<string, string> = {
  name: "既存のガイドと同じものなら、この登録を消して既存の方を直します。",
  descriptionEn: "日本語の説明と同じ内容を英語で書きます。",
  description: "一次資料で確かめた特徴を 280 文字以内で書きます。",
  tags: "CONTRIBUTING.md の「タグの方針」にあるタグから選びます。新しいタグが必要なら、src/lib/tags.ts に日英の 1 行を足します。",
  tagsEn: "tagsEn を行ごと消します。英語のタグは src/lib/tags.ts から自動で付きます。",
  url: "ブラウザで開けることを確かめた URL を書きます。",
  shopLinks: "重複を消し、購入できるページの URL だけを残します。",
  image: "public/ に画像を置くか、パスを直します。",
  imageAlt: "画像に写っているものを 1 文で書きます。",
  native: "本文を載せるときは pnpm guide:new --native で一式を作り、載せないときは native とフォルダの両方を消します。",
  addedAt: "掲載した日を日本時間の YYYY-MM-DD で書きます。",
  updatedAt: "見直した日を日本時間の YYYY-MM-DD で書きます。",
};

/** 一覧データの指摘を、本文の検査と同じ形にそろえる。 */
export function fromListing({ level, file, message, field, fix }: Issue, raw: string | undefined): GuideIssue {
  const key = field?.split(".")[0];
  const line = key && raw ? raw.split("\n").findIndex((l) => l.includes(`"${key}":`)) + 1 : 0;
  return {
    code: `listing/${key ?? "file"}`, level, file: `src/content/guides/${file}`, line: line || 1, message,
    fix: fix ?? (key && FIXES[key]) ?? "ファイル全体の形を、既存の src/content/guides/*.json にそろえます。",
  };
}

const show = (value: unknown) => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 200 ? `${text.slice(0, 200)}…` : text;
};

function details({ expected, actual, fix }: GuideIssue): string[] {
  return [
    ...(expected === undefined ? [] : [`期待する値: ${show(expected)}`]),
    ...(actual === undefined ? [] : [`いまの値: ${show(actual)}`]),
    `直し方: ${fix}`,
  ];
}

export function toText(issues: readonly GuideIssue[]): string {
  return issues.map((i) => [
    `${i.level === "error" ? "✖" : "⚠"} ${i.file}:${i.line}  ${i.code}`,
    `  ${i.message}`,
    ...details(i).map((l) => `  ${l}`),
  ].join("\n")).join("\n\n");
}

/** GitHub Actions の注釈。値に改行や記号が入っていても、別の命令として読まれないようにする。 */
export function toGithub(issues: readonly GuideIssue[]): string {
  const data = (s: string) => s.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  const property = (s: string) => data(s).replaceAll(":", "%3A").replaceAll(",", "%2C");
  return issues.map((i) =>
    `::${i.level} file=${property(i.file)},line=${i.line},title=${property(i.code)}::${data([i.message, ...details(i)].join("\n"))}`,
  ).join("\n");
}
