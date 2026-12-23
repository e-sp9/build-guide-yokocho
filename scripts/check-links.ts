/**
 * ガイド URL・ショップ URL のリンク切れチェック（実際に HTTP アクセスする）。
 *
 *   pnpm check-links                         # 全件
 *   pnpm check-links --only corne,lily58     # ID を指定
 *   pnpm check-links --changed               # origin/main から変更されたガイドだけ（PR 用）
 *   pnpm check-links --changed=HEAD~3        # 比較対象を指定
 *   pnpm check-links --no-shops              # ショップリンクを除く
 *   pnpm check-links --json out.json --markdown out.md
 *   pnpm check-links --fail-on=none          # 結果に関わらず終了コード 0（定期レポート用）
 *
 * 判定:
 *   ok        2xx（リダイレクト後を含む）
 *   moved     別の URL へ恒久的に移動（URL の更新候補）
 *   broken    404 / 410 / ドメインが存在しない → 修正が必要
 *   blocked   401 / 403 / 429 など。ボット対策の可能性が高いので目視で確認
 *   error     5xx・タイムアウト・接続エラー（一時的な可能性あり、2 回試して失敗）
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { todayInJst } from "../src/lib/dates";
import { normalizeUrl } from "../src/lib/validate";

const ROOT = join(import.meta.dirname, "..");
const GUIDES_DIR = join(ROOT, "src/content/guides");
const USER_AGENT =
  "Mozilla/5.0 (compatible; build-guide-yokocho-link-checker/1.0; +https://github.com/e-sp9/build-guide-yokocho)";
const TIMEOUT_MS = 20_000;
const CONCURRENCY = 8;
const PER_HOST = 2;

type Status = "ok" | "moved" | "broken" | "blocked" | "error";
type Target = { id: string; kind: "guide" | "shop"; label: string; url: string };
type Result = Target & { status: Status; code?: number; finalUrl?: string; note?: string };

// ---- 引数 ---------------------------------------------------------------
const args = process.argv.slice(2);
const getArg = (name: string): string | undefined => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith("--")) return args[i + 1];
  return args.includes(`--${name}`) ? "" : undefined;
};
const includeShops = !args.includes("--no-shops");
const failOn = (getArg("fail-on") || "broken") as "broken" | "error" | "none";
const jsonOut = getArg("json");
const mdOut = getArg("markdown");

function changedIds(base: string): string[] {
  const out = execFileSync("git", ["diff", "--name-only", "--diff-filter=AMR", `${base}...HEAD`, "--", "src/content/guides"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  return out
    .split("\n")
    .filter((l) => l.endsWith(".json"))
    .map((l) => l.split("/").pop()!.replace(/\.json$/, ""));
}

let ids = readdirSync(GUIDES_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""))
  .sort();
const only = getArg("only");
if (only) ids = ids.filter((id) => only.split(",").includes(id));
const changed = getArg("changed");
if (changed !== undefined) {
  const set = new Set(changedIds(changed || "origin/main"));
  ids = ids.filter((id) => set.has(id));
}

const targets: Target[] = [];
for (const id of ids) {
  const g = JSON.parse(readFileSync(join(GUIDES_DIR, `${id}.json`), "utf8")) as {
    name: string;
    url: string;
    native?: true;
    shopLinks?: { name: string; url: string }[];
  };
  // PR では未公開のサイト内ガイドをビルド結果で検証する。定期チェックでは本番にもアクセスする。
  if (!g.native || changed === undefined) targets.push({ id, kind: "guide", label: g.name, url: g.url });
  if (includeShops) for (const s of g.shopLinks ?? []) targets.push({ id, kind: "shop", label: s.name, url: s.url });
}

// ---- チェック -------------------------------------------------------------
async function request(url: string, method: "HEAD" | "GET") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,*/*;q=0.8" },
    });
    if (method === "GET") await res.body?.cancel().catch(() => undefined);
    return { code: res.status, finalUrl: res.url, redirected: res.redirected };
  } finally {
    clearTimeout(timer);
  }
}

function classify(code: number): Status {
  if (code >= 200 && code < 400) return "ok";
  if (code === 404 || code === 410) return "broken";
  if ([401, 403, 405, 406, 429, 451, 999].includes(code)) return "blocked";
  return "error";
}

async function check(target: Target): Promise<Result> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      let r = await request(target.url, "HEAD");
      // HEAD を受け付けないサーバーが多いので、成功以外は GET で再確認
      if (r.code >= 400) r = await request(target.url, "GET");
      let status = classify(r.code);
      let note: string | undefined;
      if (status === "ok" && r.redirected && normalizeUrl(r.finalUrl) !== normalizeUrl(target.url)) {
        status = "moved";
        note = "リダイレクト先の URL に更新できるか確認";
      }
      if (status === "error" && attempt === 0) {
        lastError = `HTTP ${r.code}`;
        await new Promise((res) => setTimeout(res, 1500));
        continue;
      }
      return { ...target, status, code: r.code, finalUrl: r.finalUrl, note };
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      const code = err.cause?.code ?? err.name;
      if (code === "ENOTFOUND") return { ...target, status: "broken", note: "ドメインが見つかりません" };
      lastError = code === "AbortError" ? "タイムアウト" : `${code}: ${err.message}`;
      await new Promise((res) => setTimeout(res, 1500));
    }
  }
  return { ...target, status: "error", note: lastError };
}

async function run(list: Target[]): Promise<Result[]> {
  const results: Result[] = new Array(list.length);
  const queue = list.map((_, i) => i);
  const active = new Map<string, number>();
  const host = (u: string) => {
    try {
      return new URL(u).host;
    } catch {
      return u;
    }
  };
  let done = 0;
  async function worker() {
    while (queue.length > 0) {
      // 同じホストへの同時アクセスは PER_HOST 本まで
      const pos = queue.findIndex((i) => (active.get(host(list[i].url)) ?? 0) < PER_HOST);
      if (pos === -1) {
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      const [i] = queue.splice(pos, 1);
      const h = host(list[i].url);
      active.set(h, (active.get(h) ?? 0) + 1);
      try {
        results[i] = await check(list[i]);
      } finally {
        active.set(h, (active.get(h) ?? 1) - 1);
      }
      done++;
      if (process.stdout.isTTY) process.stdout.write(`\r${done}/${list.length} 件確認済み`);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.length) }, worker));
  if (process.stdout.isTTY) process.stdout.write("\n");
  return results;
}

// ---- レポート -------------------------------------------------------------
function toMarkdown(results: Result[]): string {
  const count = (s: Status) => results.filter((r) => r.status === s).length;
  const section = (title: string, s: Status, hint: string) => {
    const rows = results.filter((r) => r.status === s);
    if (rows.length === 0) return "";
    return `\n### ${title}（${rows.length} 件）\n\n${hint}\n\n| ガイド | 種類 | URL | 結果 |\n| --- | --- | --- | --- |\n${rows
      .map(
        (r) =>
          `| \`${r.id}\` ${r.label.replace(/\|/g, "\\|")} | ${r.kind === "guide" ? "ビルドガイド" : "ショップ"} | ${r.url} | ${r.code ?? "-"}${r.status === "moved" && r.finalUrl ? ` → ${r.finalUrl}` : ""}${r.note ? `（${r.note}）` : ""} |`
      )
      .join("\n")}\n`;
  };
  return `## リンクチェック結果（${todayInJst()}）

対象: ${results.length} 件（ガイド ${results.filter((r) => r.kind === "guide").length} / ショップ ${results.filter((r) => r.kind === "shop").length}）

| 正常 | 移動 | リンク切れ | 要目視確認 | エラー |
| --- | --- | --- | --- | --- |
| ${count("ok")} | ${count("moved")} | ${count("broken")} | ${count("blocked")} | ${count("error")} |
${section("リンク切れ", "broken", "404 / 410 またはドメインが存在しません。URL の差し替えか掲載終了を検討してください。")}${section("エラー", "error", "サーバーエラーやタイムアウトです。一時的な障害の可能性があるので、次回の結果も見て判断してください。")}${section("要目視確認", "blocked", "ボット対策でアクセスが拒否された可能性があります。ブラウザで開いて確認してください。")}${section("移動（URL 更新候補）", "moved", "リダイレクト先の URL へ更新できるか確認してください。")}`;
}

if (targets.length === 0) {
  console.log("チェック対象の URL はありません。");
  if (mdOut) writeFileSync(mdOut, "## リンクチェック結果\n\nチェック対象の URL はありません。\n");
  process.exit(0);
}

console.log(`${ids.length} 件のガイド・${targets.length} 件の URL を確認します…`);
const results = await run(targets);
const count = (s: Status) => results.filter((r) => r.status === s).length;

for (const r of results) {
  if (r.status === "ok") continue;
  const mark = { broken: "✖", error: "!", blocked: "?", moved: "→", ok: "" }[r.status];
  console.log(`${mark} [${r.status}] ${r.id} (${r.kind === "guide" ? "guide" : `shop: ${r.label}`}) ${r.url} ${r.code ?? ""} ${r.status === "moved" ? r.finalUrl : ""} ${r.note ?? ""}`);
}
console.log(
  `\n正常 ${count("ok")} / 移動 ${count("moved")} / リンク切れ ${count("broken")} / 要目視確認 ${count("blocked")} / エラー ${count("error")}`
);

if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ checkedAt: todayInJst(), results }, null, 2));
if (mdOut) writeFileSync(mdOut, toMarkdown(results));

const failed =
  failOn === "none" ? false : failOn === "error" ? count("broken") + count("error") > 0 : count("broken") > 0;
process.exit(failed ? 1 : 0);
