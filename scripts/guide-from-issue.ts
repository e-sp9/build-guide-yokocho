/**
 * 掲載リクエストの Issue を検査し、返信のコメント（Markdown）を標準出力に書く。GitHub への書き込みはしない。
 *
 *   gh issue view 123 --json number,body | pnpm -s guide:from-issue
 *   pnpm -s guide:from-issue "$GITHUB_EVENT_PATH"      # .github/workflows/guide-request.yml
 *
 * 掲載リクエストのフォームから作った Issue でなければ、終了コード 1。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { todayInJst } from "../src/lib/dates";
import { buildRequest, parseRequest, toComment } from "./lib/guide-request";
import { readListingFiles } from "./lib/listing-files";

const input = JSON.parse(readFileSync(process.argv[2] ?? 0, "utf8")) as { issue?: Issue } & Issue;
type Issue = { number?: number; body?: string | null };
const issue = input.issue ?? input;

const answers = parseRequest(issue.body ?? "");
if (!answers) {
  console.error("✖ 掲載リクエストのフォームの項目（キーボード名、ビルドガイドの URL）が見つかりません");
  process.exit(1);
}
const { files } = readListingFiles(join(import.meta.dirname, "../src/content/guides"));
process.stdout.write(toComment(buildRequest(answers, files, todayInJst()), issue.number));
