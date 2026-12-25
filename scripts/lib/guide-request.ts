/**
 * 掲載リクエストの Issue から一覧の登録データを組み立てて検査し、返信のコメントを作る。
 *
 * Issue の本文は誰でも書ける。値は文字列としてだけ扱い、コメントではコードの囲みの中か、
 * すべての記号を %XX にした URL の中にだけ入れる。メンションやリンク、HTML として働かせないため。
 */
import { formatGuideJson } from "../../src/lib/guide-format";
import { guideIdFrom } from "../../src/lib/guide-schema";
import { REPO_URL, SITE_URL } from "../../src/lib/site";
import { validateGuides, type GuideFile } from "../../src/lib/validate";

/** フォームの見出し。.github/ISSUE_TEMPLATE/guide-request.yml の label と同じにする。 */
export const FIELDS = {
  name: "キーボード名",
  designer: "設計者・ブランド",
  url: "ビルドガイドの URL",
  form: "形状",
  size: "サイズ",
  layout: "配列",
  switch: "スイッチ",
  features: "特徴",
  description: "日本語の説明",
  descriptionEn: "英語の説明",
  shops: "購入できるショップ",
  relation: "設計者との関係",
  note: "補足",
} as const;
type Field = keyof typeof FIELDS;
export const TAG_FIELDS = ["form", "size", "layout", "switch", "features"] as const satisfies Field[];
/** これ以上長い URL は GitHub が受け付けないことがある（実測で 7,300 文字は 500、6,400 文字は受け付けた）。 */
const LINK_LIMIT = 6000;
/** GitHub のコメントは 65,536 文字まで。 */
const COMMENT_LIMIT = 60000;
const REQUIRED = ["name", "designer", "url", "form", "description", "descriptionEn"] as const satisfies Field[];

/** 検査が返す項目名と、フォームの見出し。 */
const LABELS: Record<string, string> = { ...FIELDS, tags: TAG_FIELDS.map((f) => FIELDS[f]).join("・"), shopLinks: FIELDS.shops };

/** フォームの回答。掲載リクエストのフォームから作った Issue でなければ undefined。 */
export function parseRequest(body: string): Record<Field, string> | undefined {
  const fields = new Map(Object.entries(FIELDS).map(([field, label]) => [`### ${label}`, field as Field]));
  const answers = new Map<Field, string[]>();
  let current: string[] | undefined;
  for (const line of body.split(/\r\n?|\n/)) {
    const field = fields.get(line.trimEnd());
    // 同じ見出しが 2 回目に出てきたら、前の回答の続きとして読む
    if (field && !answers.has(field)) answers.set(field, (current = []));
    else current?.push(line);
  }
  if (!answers.has("name") || !answers.has("url")) return undefined;
  return Object.fromEntries(Object.keys(FIELDS).map((field) => {
    const answer = (answers.get(field as Field) ?? []).join("\n").trim();
    return [field, /^(?:_No response_|None)$/.test(answer) ? "" : visible(answer)];
  })) as Record<Field, string>;
}

/** 画面に見えない文字（制御文字、ゼロ幅文字、文字の向きを変える文字）を除く。 */
const visible = (text: string) => text.replaceAll("\t", " ").replace(/[^\n\P{C}]/gu, "");
const oneLine = (text: string, between = " ") => text.split(/\s*\n\s*/).join(between).replace(/\s+/g, " ").trim();

export type GuideRequest = {
  /** 名前から決められなければ空。 */
  id: string;
  path: string;
  json: string;
  /** 同じ ID のガイドを掲載している。 */
  taken: boolean;
  /** 空欄のままの項目。 */
  missing: string[];
  errors: string[];
  warnings: string[];
  /** 手元で同じデータを作るコマンド。 */
  command: string;
  /** GitHub の新規ファイルの画面。空欄や誤りがあれば出さない。 */
  link?: string;
};

/** 長すぎなければ、内容を入力した状態で開く。 */
export function newFileLink(path: string, json: string): string {
  // encodeURIComponent が残す記号も、Markdown のリンクを途中で閉じられるので変換する
  const value = encodeURIComponent(json).replace(/[!'()*~_]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const empty = `${REPO_URL}/new/main?filename=${path}`;
  const filled = `${empty}&value=${value}`;
  return filled.length > LINK_LIMIT ? empty : filled;
}

const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;

function newGuideCommand(g: { id: string; name: string; designer: string; url: string; tags: string[]; description: string; descriptionEn: string; shopLinks: { name: string; url: string }[] }) {
  const options: [string, string][] = [
    ["id", g.id || "<英数字の名前>"], ["name", g.name], ["designer", g.designer], ["url", g.url], ["tags", g.tags.join(",")],
    ["description", g.description], ["description-en", g.descriptionEn], ...g.shopLinks.map((s): [string, string] => ["shop", `${s.name}=${s.url}`]),
  ];
  return ["pnpm guide:new", ...options.filter(([, value]) => value).map(([key, value]) => `--${key}=${quote(value)}`)].join(" \\\n  ");
}

export function buildRequest(answers: Record<Field, string>, existing: readonly GuideFile[], today: string): GuideRequest {
  const errors: string[] = [];
  const warnings: string[] = [];
  const listed = existing.map(({ file, raw }) => ({ file, ...(JSON.parse(raw) as { name: string; shopLinks?: { name: string; url: string }[] }) }));
  const shopNames = new Map(listed.flatMap((g) => (g.shopLinks ?? []).map((s) => [new URL(s.url).hostname, s.name] as const)));

  const shopLinks = answers.shops.split("\n").filter((line) => line.trim()).flatMap((line) => {
    const [, label, url] = line.match(/^(.*?)<?(https?:\/\/[^\s>]+)/) ?? [];
    if (!url) {
      errors.push(`${FIELDS.shops}: 「${oneLine(line)}」に URL がありません`);
      return [];
    }
    const host = URL.canParse(url) ? new URL(url).hostname : url;
    const name = oneLine(label.replace(/^\s*[-*・]\s*/, "").replaceAll("=", " ").replace(/[\s:：]+$/, ""));
    return [{ name: name || (shopNames.get(host) ?? host), url }];
  });
  const text = {
    name: oneLine(answers.name),
    designer: oneLine(answers.designer),
    description: oneLine(answers.description, ""),
    descriptionEn: oneLine(answers.descriptionEn),
  };
  const url = oneLine(answers.url).replace(/^<(.*)>$/, "$1");
  const tags = [...new Set(TAG_FIELDS.flatMap((field) => answers[field].split(",").map((tag) => tag.trim()).filter(Boolean)))];

  const id = guideIdFrom(text.name);
  const path = `src/content/guides/${id || "<ID>"}.json`;
  const taken = listed.find((g) => g.file === `${id}.json`);
  if (taken) errors.push(`${FIELDS.name}: 「${taken.name}」は掲載済みです（${SITE_URL}/guides/${id}/）。情報の修正なら、直したい箇所を「${FIELDS.note}」に書いてください`);
  else if (!id && text.name) errors.push(`${FIELDS.name}: 英数字がないため、ページの URL に使う名前を決められません。使いたい名前を「${FIELDS.note}」に書いてください`);

  const entry = (blank?: string) => formatGuideJson(Object.fromEntries(
    Object.entries({ ...text, url, tags, shopLinks, addedAt: today }).map(([key, value]) => [key, value || blank]).filter(([, value]) => value),
  ));
  const missing = REQUIRED.filter((field) => !answers[field].trim());
  // 空欄があっても、ほかの項目の誤りをまとめて知らせる。
  const file = taken || !id ? "new-guide-request.json" : `${id}.json`;
  for (const { file: at, level, field, message } of validateGuides([...existing, { file, raw: entry("未記入") }], { today }).issues) {
    const key = field?.split(".")[0] ?? "";
    if (at !== file || (taken && key === "name") || missing.some((m) => m === key || (key === "tags" && m === "form"))) continue;
    (level === "error" ? errors : warnings).push(`${LABELS[key] ? `${LABELS[key]}: ` : ""}${message}`);
  }

  const json = entry();
  const ready = !missing.length && !errors.length;
  return {
    id, path, json, errors, warnings,
    taken: Boolean(taken),
    missing: missing.map((field) => FIELDS[field]),
    command: newGuideCommand({ id, ...text, url, tags, shopLinks }),
    ...(ready && { link: newFileLink(path, json) }),
  };
}

/** 中に ``` があっても途中で閉じない囲み。 */
export function fence(text: string, language = "text") {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([run]) => run.length));
  const mark = "`".repeat(longest + 1);
  return `${mark}${language}\n${text.trimEnd()}\n${mark}`;
}
const clip = (text: string) => (text.length > 200 ? `${text.slice(0, 200)}…` : text);

/** 前のコメントを見つけて書き換えるための目印。 */
export const COMMENT_MARK = "<!-- guide-request -->";

export function toComment(request: GuideRequest, issueNumber?: number): string {
  const { path, json, taken, missing, errors, warnings, command, link } = request;
  const findings = [
    ...(missing.length ? [`空欄: ${missing.join("、")}`] : []),
    ...errors.map((message) => `要修正: ${clip(message)}`),
    ...warnings.map((message) => `要確認: ${clip(message)}`),
  ];
  const parts = [COMMENT_MARK];
  if (link) {
    const filled = link.includes("&value=");
    parts.push(
      "ありがとうございます。検査で直すところは見つかりませんでした。次の手順で PR を作ると、あなたの名前でコミットが残ります。",
      [
        `1. [${filled ? "入力済みの新規ファイル" : "新規ファイルの画面"}](${link})を開きます。「Fork this repository」と表示されたら、押して進みます。`,
        `2. ${filled ? "内容を確かめます。空で表示されたときは、" : ""}下の「登録データ」の JSON を貼り付け${filled ? "てください" : "ます"}。`,
        `3. 「Commit changes...」、「Propose changes」、「Create pull request」の順に押します。${issueNumber ? `PR の本文に \`Closes #${issueNumber}\` と書くと、掲載と同時にこの Issue が閉じます。` : ""}`,
      ].join("\n"),
      "PR を作らずに待っていただいても構いません。運営者が内容を確かめて掲載します。",
    );
    if (findings.length) parts.push("次の点は、問題がなければそのままで構いません。", fence(findings.join("\n")));
  } else {
    parts.push(
      "ありがとうございます。検査したところ、次の項目が残っています。",
      fence(findings.join("\n")),
      "この Issue の本文を編集すると、もう一度検査し、そろえば PR を作るリンクを出します。わからない項目はそのままで構いません。運営者が確かめて補います。",
    );
  }
  const data = [
    "<details>\n<summary>登録データと、手元で作るコマンド</summary>",
    `\`${path}\``,
    fence(json, "json"),
    "リポジトリを手元に用意しているときは、次のコマンドでも同じファイルを作れます。",
    fence(command, "sh"),
    "</details>",
  ];
  const full = [...parts, ...data].join("\n\n");
  return `${taken || full.length > COMMENT_LIMIT ? parts.join("\n\n") : full}\n`;
}
