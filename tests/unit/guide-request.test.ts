/** 掲載リクエストの Issue から、登録データと返信のコメントを作るスクリプトのテスト。 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { buildRequest, COMMENT_MARK, fence, FIELDS, newFileLink, parseRequest, TAG_FIELDS, toComment } from "../../scripts/lib/guide-request";
import { readListingFiles } from "../../scripts/lib/listing-files";
import { TAG_EN } from "../../src/lib/tags";
import { validateGuides } from "../../src/lib/validate";

const ROOT = join(import.meta.dirname, "../..");
const TODAY = "2026-12-01";
const existing = readListingFiles(join(ROOT, "src/content/guides")).files;

const complete: Partial<Record<keyof typeof FIELDS, string>> = {
  name: "Slate's 60",
  designer: "tester (Slate Lab)",
  url: "https://example.com/slate_60/build",
  form: "一体型",
  size: "60%",
  switch: "MX互換, Choc互換",
  description: "60%の一体型キーボード。\n3種類の配列に対応。",
  descriptionEn: "A 60% unibody keyboard.\nThree layouts.",
  shops: "遊舎工房 https://shop.yushakobo.jp/products/slate60\nhttps://shop.yushakobo.jp/products/slate60-case",
  relation: "設計者本人",
};
/** GitHub が Issue フォームから作る本文。 */
const body = (answers: Partial<Record<keyof typeof FIELDS, string>>) =>
  Object.entries(FIELDS).map(([field, label]) => `### ${label}\n\n${answers[field as keyof typeof FIELDS] || "_No response_"}`).join("\n\n");
const request = (answers: Partial<Record<keyof typeof FIELDS, string>>) => buildRequest(parseRequest(body({ ...complete, ...answers }))!, existing, TODAY);
/** コメントのうち、GitHub が Markdown や HTML として読む部分（コードの囲みの外）。 */
const outsideFences = (comment: string) => comment.replace(/^(`{3,})[^\n]*\n[\s\S]*?\n\1$/gm, "");

describe("掲載リクエストのフォーム", () => {
  type Item = { type: string; id?: string; attributes: { label?: string; options?: string[]; value?: string }; validations?: { required?: boolean } };
  const form = parse(readFileSync(join(ROOT, ".github/ISSUE_TEMPLATE/guide-request.yml"), "utf8")) as { body: Item[] };
  const items = form.body.filter((item) => item.type !== "markdown");

  it("見出しが、スクリプトの読む項目と同じ順に並ぶ", () => {
    expect(items.map((item) => item.attributes.label)).toEqual(Object.values(FIELDS));
  });

  it("タグの選択肢は、対応表にあるタグだけを文字列で並べる", () => {
    const options = TAG_FIELDS.flatMap((field) => items.find((item) => item.attributes.label === FIELDS[field])!.attributes.options!);
    expect(options.filter((option) => !TAG_EN.has(option))).toEqual([]);
    expect(new Set(options).size).toBe(options.length);
  });

  it("載せるデータのライセンスを送信の前に示す", () => {
    expect(form.body.filter((item) => item.type === "markdown").map((item) => item.attributes.value).join("")).toContain("CC0 1.0");
  });
});

describe("登録データの組み立て", () => {
  it("回答がそろえば、検査を通る JSON と、それを入力済みのリンクを作る", () => {
    const { id, path, json, link, missing, errors, warnings } = request({});
    expect({ id, path, missing, errors, warnings }).toEqual({ id: "slate-s-60", path: "src/content/guides/slate-s-60.json", missing: [], errors: [], warnings: [] });
    expect(JSON.parse(json)).toEqual({
      name: "Slate's 60", designer: "tester (Slate Lab)", url: "https://example.com/slate_60/build",
      description: "60%の一体型キーボード。3種類の配列に対応。", descriptionEn: "A 60% unibody keyboard. Three layouts.",
      tags: ["一体型", "60%", "MX互換", "Choc互換"], addedAt: TODAY,
      shopLinks: [
        { name: "遊舎工房", url: "https://shop.yushakobo.jp/products/slate60" },
        { name: "遊舎工房", url: "https://shop.yushakobo.jp/products/slate60-case" },
      ],
    });
    const { issues } = validateGuides([...existing, { file: `${id}.json`, raw: json }], { today: TODAY, checkFormat: true });
    expect(issues.filter((i) => i.file === `${id}.json`)).toEqual([]);

    const url = new URL(link!);
    expect(url.origin + url.pathname).toBe("https://github.com/e-sp9/build-guide-yokocho/new/main");
    expect(Object.fromEntries(url.searchParams)).toEqual({ filename: path, value: json });
    // Markdown のリンクを途中で閉じる文字が残っていない
    expect(link).not.toMatch(/[()<>\s'*_~`]/);
  });

  it("コマンドは、引用符や記号を含む値でも同じ JSON を作る", { timeout: 30_000 }, () => {
    const { json, command } = request({ designer: "a'b $(touch x) `id` \"c\" \\ !", shops: "Shop=1 & Co https://example.com/p?a=1&b=2" });
    // コマンドの pnpm guide:new を、書き込まない guide:new に置き換えて、実際のシェルに読ませる
    const script = `pnpm() { shift; "$NODE" --import tsx scripts/new-guide.ts "$@" --date=${TODAY} --dry-run; }\n${command}`;
    const { stdout, stderr } = spawnSync("bash", ["-c", script], { cwd: ROOT, encoding: "utf8", env: { ...process.env, NODE: process.execPath } });
    expect(stdout.trim(), stderr).toBe(json.trim());
  });

  it("空欄と誤りをまとめて返し、リンクは出さない", () => {
    const { missing, errors, link } = request({ description: "", descriptionEn: "", url: "example.com/slate", shops: "遊舎工房で販売中" });
    expect(missing).toEqual(["日本語の説明", "英語の説明"]);
    expect(errors).toEqual([
      "購入できるショップ: 「遊舎工房で販売中」に URL がありません",
      "ビルドガイドの URL: http(s):// で始まる正しい URL を指定してください",
    ]);
    expect(link).toBeUndefined();
  });

  it("掲載済みのガイドと、名前から ID を作れないガイドは、登録データを作らせない", () => {
    const listed = request({ name: "Omnis" });
    expect(listed.errors).toEqual([expect.stringContaining("「Omnis」は掲載済みです（https://yokocho.build/guides/omnis/）")]);
    expect(toComment(listed)).not.toContain("<details>");
    const unnamed = request({ name: "石板" });
    expect(unnamed.errors).toEqual([expect.stringContaining("名前を決められません")]);
    expect(unnamed.command).toContain("--id='<英数字の名前>'");
    for (const { link } of [listed, unnamed]) expect(link).toBeUndefined();
  });

  it("長すぎて開けない URL になるときは、内容を入力せずに新規ファイルの画面だけを開く", () => {
    const { json, link } = request({ description: "説".repeat(280), shops: Array.from({ length: 10 }, (_, i) => `お店${"の".repeat(20)} https://example.com/${i}`).join("\n") });
    expect(link).toBe("https://github.com/e-sp9/build-guide-yokocho/new/main?filename=src/content/guides/slate-s-60.json");
    expect(existing.filter(({ file, raw }) => !newFileLink(`src/content/guides/${file}`, raw).includes("&value="))).toEqual([]);
    expect(json.length).toBeLessThan(6000);
  });
});

describe("Issue の本文は信用しない", () => {
  it("フォームから作っていない本文は読まない", () => {
    for (const text of ["", "掲載してください", "### キーボード名\n\nSlate", "キーボード名\n\nビルドガイドの URL"]) expect(parseRequest(text)).toBeUndefined();
  });

  it("回答の中に見出しを書いても、ほかの項目は書き換わらず、見えない文字は消える", () => {
    const answers = parseRequest(body({ ...complete, description: "説明\u202e\u200b\u0007\n\n### キーボード名\n\nOmnis\n\n### 独自の見出し" }).replaceAll("\n", "\r\n"))!;
    expect(answers.name).toBe("Slate's 60");
    expect(answers.description).toBe("説明\n\n### キーボード名\n\nOmnis\n\n### 独自の見出し");
    expect(answers.note).toBe("");
  });

  it("どんな回答も、コードの囲みの外の文面を変えない", () => {
    const short = "`` ```` @someone </details> [y](//evil.example) $(id)";
    const long = `${short} #1 <!-- x --> ![x](//evil.example/x.png) ::error::z`;
    const outside = (answers: Parameters<typeof request>[0]) => outsideFences(toComment(request(answers), 7)).replace(/&value=[^)]*/, "");
    const comments = [
      [{ designer: short, description: long, shops: `${short} https://example.com/a` }, {}],
      [{ url: long, shops: long }, { url: "x", shops: "x" }],
    ].map((pair) => pair.map(outside));
    for (const [attacked, plain] of comments) {
      expect(attacked).toBe(plain);
      expect(attacked).not.toContain("evil");
    }
  });

  it("囲みは、中のバッククォートより長くする", () => {
    expect(fence("a\n````\nb\n")).toBe("`````text\na\n````\nb\n`````");
    expect(fence("a", "json")).toBe("```json\na\n```");
  });

  it("長い回答でも、GitHub に投稿できる長さに収める", () => {
    const comment = toComment(request({ description: "説".repeat(60_000), shops: "x\n".repeat(200) }), 7);
    expect(comment.length).toBeLessThan(65_536);
    expect(comment).toContain("280 文字以内");
  });
});

describe("返信のコメント", () => {
  const run = (input: unknown) => spawnSync(process.execPath, ["--import", "tsx", "scripts/guide-from-issue.ts"], { cwd: ROOT, encoding: "utf8", input: JSON.stringify(input) });

  it("Actions のイベントと gh issue view のどちらの JSON からも、同じコメントを作る", () => {
    const issue = { number: 7, body: body(complete) };
    const event = run({ action: "opened", issue });
    expect(event.status, event.stderr).toBe(0);
    expect(event.stdout).toBe(run(issue).stdout);
    expect(event.stdout.startsWith(`${COMMENT_MARK}\n`)).toBe(true);
    expect(event.stdout).toContain("`Closes #7`");
  });

  it("フォームの項目がなければ、何も書かずに失敗する", () => {
    expect(run({ number: 7, body: null })).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("見つかりません") });
  });
});

describe("掲載リクエストの検査のワークフロー", () => {
  const source = readFileSync(join(ROOT, ".github/workflows/guide-request.yml"), "utf8");
  const job = (parse(source) as { jobs: { check: { if: string; permissions: object; steps: { run?: string; env?: Record<string, string> }[] } } }).jobs.check;

  it("Issue の内容をシェルへ埋め込まず、書き込める先を Issue だけにする", () => {
    for (const { run } of job.steps) expect(run ?? "").not.toContain("${{");
    expect(source).not.toMatch(/issue\.(title|user)|secrets\./);
    expect(source.match(/\bissue\.body\b/g)).toHaveLength(1);
    expect(job.if).toContain(`'### ${FIELDS.url}'`);
    expect(parse(source).permissions).toEqual({});
    expect(job.permissions).toEqual({ contents: "read", issues: "write" });
  });

  it("前のコメントがあれば書き換え、なければ作る", () => {
    const script = job.steps.at(-1)!.run!;
    expect(script).toContain(COMMENT_MARK);
    // gh を、呼び出しを標準エラーに書くだけの関数に置き換える
    const log = (found: string) => spawnSync("bash", ["-ec", `gh() { echo "gh $*" >&2; case "$*" in *--paginate*) printf '${found}';; esac; }\n${script}`], {
      encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: "o/r", ISSUE: "repos/o/r/issues/7", COMMENTS: "repos/o/r/issues/comments" },
    }).stderr.trim().split("\n").at(-1);
    expect(log("")).toBe("gh api repos/o/r/issues/7/comments -F body=@comment.md --silent");
    expect(log("11\\n12\\n")).toBe("gh api --method PATCH repos/o/r/issues/comments/11 -F body=@comment.md --silent");
  });
});
