/**
 * リンクチェック結果（--json の出力）から Issue の扱いを決めて、GitHub Actions の出力形式で表示する。
 *   pnpm -s exec tsx scripts/link-issue-action.ts link-report.json <open-issue-number|"">
 * 出力: action=<create|update|keep|close|none> / problems=<n> / blocked=<n>
 */
import { readFileSync } from "node:fs";
import { linkIssueAction, summarizeLinks } from "./lib/link-report";
import type { LinkStatus } from "./lib/link-report";

const [file, openIssue] = process.argv.slice(2);
if (!file) {
  console.error("使い方: link-issue-action.ts <link-report.json> [open-issue-number]");
  process.exit(2);
}
const report = JSON.parse(readFileSync(file, "utf8")) as { results: { status: LinkStatus }[] };
const summary = summarizeLinks(report.results);
const action = linkIssueAction(summary, Boolean(openIssue && openIssue.trim()));
console.log(`action=${action}`);
console.log(`problems=${summary.problems}`);
console.log(`blocked=${summary.blocked}`);
