/**
 * 新しいビルドガイドの候補を GitHub から探してレポートする（データは変更しない）。
 *
 *   GITHUB_TOKEN=... pnpm guide:candidates
 *   pnpm guide:candidates --since 180 --limit 50 --markdown out.md --json out.json
 *   pnpm guide:candidates --no-owners       # 掲載済み設計者の新作チェックを省く
 *
 * 探し方:
 *   1. 掲載済みガイドの GitHub オーナー（設計者）が最近更新したリポジトリ（新作・改版の可能性が高い）
 *   2. 自作キーボード関連トピック・「build guide / ビルドガイド」を含むリポジトリの検索
 * それぞれについてリポジトリ内のビルドガイドらしいファイルを探し、掲載済みのものは除外する。
 * 結果は人が確認してから `pnpm guide:new` で追加する（自動で掲載はしない）。
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { todayInJst } from "../src/lib/dates";

const ROOT = join(import.meta.dirname, "..");
const GUIDES_DIR = join(ROOT, "src/content/guides");

const args = process.argv.slice(2);
const getArg = (name: string): string | undefined => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : undefined;
};
const sinceDays = Number(getArg("since") ?? 120);
const limit = Number(getArg("limit") ?? 40);
const includeOwners = !args.includes("--no-owners");
const mdOut = getArg("markdown");
const jsonOut = getArg("json");

function token(): string | undefined {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || undefined;
  } catch {
    return undefined;
  }
}
const TOKEN = token();

type Repo = {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  pushed_at: string;
  created_at: string;
  default_branch: string;
  fork: boolean;
  archived: boolean;
  topics?: string[];
  owner: { login: string };
};

let apiCalls = 0;
async function gh<T>(path: string): Promise<T | null> {
  apiCalls++;
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "build-guide-yokocho-candidate-finder",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
    },
  });
  if (res.status === 403 || res.status === 429) {
    console.warn(`GitHub API の制限に達しました（${path}）。GITHUB_TOKEN を設定すると緩和されます。`);
    return null;
  }
  if (!res.ok) return null;
  return (await res.json()) as T;
}

// ---- 掲載済みデータ -------------------------------------------------------
type Guide = { id: string; name: string; designer: string; url: string; shopLinks?: { url: string }[] };
const guides: Guide[] = readdirSync(GUIDES_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ id: f.replace(/\.json$/, ""), ...JSON.parse(readFileSync(join(GUIDES_DIR, f), "utf8")) }));

const repoOf = (url: string): string | null => {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)/i.exec(url);
  return m ? `${m[1]}/${m[2].replace(/\.git$/, "")}`.toLowerCase() : null;
};
const pagesOwner = (url: string): string | null => {
  const m = /^https?:\/\/([^.]+)\.github\.io\/([^/#?]+)?/i.exec(url);
  return m ? m[1].toLowerCase() : null;
};

const knownRepos = new Set<string>();
const knownOwners = new Map<string, string>();
for (const g of guides) {
  for (const u of [g.url, ...(g.shopLinks ?? []).map((s) => s.url)]) {
    const r = repoOf(u);
    if (r) {
      knownRepos.add(r);
      knownOwners.set(r.split("/")[0], g.designer);
    }
    const p = pagesOwner(u);
    if (p) {
      knownOwners.set(p, g.designer);
      const m = /github\.io\/([^/#?]+)/.exec(u);
      if (m) knownRepos.add(`${p}/${m[1].toLowerCase()}`);
    }
  }
}
const knownNames = new Set(guides.map((g) => g.name.normalize("NFKC").toLowerCase().replace(/[\s\-_.]/g, "")));

// ---- 候補の収集 -----------------------------------------------------------
const since = new Date(Date.now() - sinceDays * 86_400_000).toISOString().slice(0, 10);
const NON_KEYBOARD = /(firmware|config|keymap|dotfiles|zmk-config|qmk_firmware|layout-editor|tool|library|lib|website|docs?$)/i;

type Candidate = {
  repo: Repo;
  source: string;
  knownDesigner?: string;
  guidePaths: string[];
  score: number;
};

const candidates = new Map<string, Candidate>();
function consider(repo: Repo, source: string) {
  const key = repo.full_name.toLowerCase();
  if (knownRepos.has(key) || repo.fork || repo.archived) return;
  if (repo.pushed_at.slice(0, 10) < since) return;
  if (NON_KEYBOARD.test(repo.full_name.split("/")[1])) return;
  const repoName = repo.full_name.split("/")[1].toLowerCase().replace(/[\s\-_.]/g, "");
  if (knownNames.has(repoName)) return;
  const existing = candidates.get(key);
  if (existing) {
    if (!existing.source.includes(source)) existing.source += `, ${source}`;
    return;
  }
  candidates.set(key, {
    repo,
    source,
    knownDesigner: knownOwners.get(repo.owner.login.toLowerCase()),
    guidePaths: [],
    score: 0,
  });
}

const QUERIES = [
  { q: `topic:split-keyboard pushed:>${since}`, label: "topic:split-keyboard" },
  { q: `topic:ergonomic-keyboard pushed:>${since}`, label: "topic:ergonomic-keyboard" },
  { q: `topic:keyboard-pcb pushed:>${since}`, label: "topic:keyboard-pcb" },
  { q: `topic:mechanical-keyboard topic:kicad pushed:>${since}`, label: "topic:mechanical-keyboard+kicad" },
  { q: `topic:zmk-keyboard pushed:>${since}`, label: "topic:zmk-keyboard" },
  { q: `"build guide" keyboard in:readme pushed:>${since}`, label: '"build guide" in:readme' },
  { q: `ビルドガイド キーボード in:readme pushed:>${since}`, label: "ビルドガイド in:readme" },
];

console.log(`GitHub を検索しています（${since} 以降に更新, トークン: ${TOKEN ? "あり" : "なし"}）…`);

if (includeOwners) {
  const owners = [...knownOwners.keys()].slice(0, TOKEN ? 200 : 20);
  for (const owner of owners) {
    const repos = await gh<Repo[]>(`/users/${owner}/repos?sort=pushed&per_page=30&type=owner`);
    for (const r of repos ?? []) consider(r, "掲載済み設計者の新しいリポジトリ");
  }
}

for (const { q, label } of QUERIES) {
  const res = await gh<{ items: Repo[] }>(`/search/repositories?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=50`);
  for (const r of res?.items ?? []) consider(r, label);
  await new Promise((r) => setTimeout(r, TOKEN ? 2500 : 7000)); // 検索 API のレート制限対策
}

// ---- ビルドガイドらしいファイルを探す ---------------------------------------
const GUIDE_FILE =
  /(build[-_ ]?guide|buildguide|build[-_ ]?instructions?|(?<!dis)assembly|how[-_ ]?to[-_ ]?build|組み立て|組立|ビルドガイド)[^/]*\.(md|html?|pdf)$|\/(build[-_ ]?guide|buildguide)s?\/[^/]+\.(md|html?|pdf)$/i;

const KEYBOARD_HINT = /keyboard|keeb|kbd|kybd|split|zmk|qmk|keypad|macropad|keycap|キーボード|分割/i;
const isKeyboardRepo = (c: Candidate) =>
  KEYBOARD_HINT.test(`${c.repo.full_name} ${c.repo.description ?? ""} ${(c.repo.topics ?? []).join(" ")}`);

// 掲載済み設計者のリポジトリと、検索で見つかった新しい設計者のリポジトリを半分ずつ調べる
const half = TOKEN ? 70 : 12;
const byStars = (a: Candidate, b: Candidate) => b.repo.stargazers_count - a.repo.stargazers_count;
const all = [...candidates.values()];
const byPushed = (a: Candidate, b: Candidate) => Date.parse(b.repo.pushed_at) - Date.parse(a.repo.pushed_at);
const pool = [
  // 掲載済み設計者の新作はスターが少ないことが多いので、更新が新しい順に調べる
  ...all.filter((c) => c.knownDesigner).sort(byPushed).slice(0, half),
  ...all.filter((c) => !c.knownDesigner && isKeyboardRepo(c)).sort(byStars).slice(0, half),
];

for (const c of pool) {
  const tree = await gh<{ tree: { path: string; type: string }[] }>(
    `/repos/${c.repo.full_name}/git/trees/${encodeURIComponent(c.repo.default_branch)}?recursive=1`
  );
  c.guidePaths = (tree?.tree ?? [])
    .filter((t) => t.type === "blob" && GUIDE_FILE.test(`/${t.path}`))
    .map((t) => t.path)
    .slice(0, 5);
  const days = (Date.now() - Date.parse(c.repo.pushed_at)) / 86_400_000;
  c.score =
    (c.guidePaths.length > 0 ? 50 : 0) +
    (c.knownDesigner ? 20 : 0) +
    Math.min(20, Math.log2(1 + c.repo.stargazers_count) * 3) +
    Math.max(0, 10 - days / 18);
}

const ranked = pool
  .filter((c) => c.guidePaths.length > 0 && (c.knownDesigner || isKeyboardRepo(c)))
  .sort((a, b) => b.score - a.score)
  .slice(0, limit);

// ビルドガイドは見つからないが、掲載済み設計者が最近更新したキーボード関連リポジトリ（参考）
const watch = pool
  .filter(
    (c) =>
      c.guidePaths.length === 0 &&
      c.knownDesigner &&
      isKeyboardRepo(c) &&
      !NON_KEYBOARD.test(c.repo.description ?? "")
  )
  .sort((a, b) => Date.parse(b.repo.pushed_at) - Date.parse(a.repo.pushed_at))
  .slice(0, 15);

// ---- 出力 ---------------------------------------------------------------
const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
const md = `## 新規ビルドガイド候補（${todayInJst()}）

GitHub で ${since} 以降に更新された自作キーボード関連リポジトリのうち、未掲載でビルドガイドらしいファイルがあるもの・掲載済み設計者の新しいリポジトリを並べています。
**自動では掲載しません。** 内容を確認し、掲載するものは \`pnpm guide:new\` でエントリを作成して PR を送ってください。

| # | リポジトリ | ★ | 最終更新 | 説明 | ガイドらしいファイル | 備考 |
| --- | --- | --- | --- | --- | --- | --- |
${ranked
  .map(
    (c, i) =>
      `| ${i + 1} | [${c.repo.full_name}](${c.repo.html_url}) | ${c.repo.stargazers_count} | ${c.repo.pushed_at.slice(0, 10)} | ${esc(c.repo.description ?? "")} | ${
        c.guidePaths.length
          ? c.guidePaths.map((p) => `[${esc(p)}](${c.repo.html_url}/blob/${c.repo.default_branch}/${encodeURI(p)})`).join("<br>")
          : "（見つからず）"
      } | ${c.knownDesigner ? `掲載済み設計者（${esc(c.knownDesigner)}）・` : ""}${esc(c.source)} |`
  )
  .join("\n")}

${
  watch.length
    ? `
### 参考: 掲載済み設計者が最近更新したキーボード関連リポジトリ（ビルドガイドは未確認）

${watch
  .map((c) => `- [${c.repo.full_name}](${c.repo.html_url})（${c.repo.pushed_at.slice(0, 10)} 更新・${esc(c.knownDesigner ?? "")}）${c.repo.description ? `: ${esc(c.repo.description)}` : ""}`)
  .join("\n")}
`
    : ""
}
<sub>GitHub API 呼び出し ${apiCalls} 回 / 候補 ${candidates.size} 件から抽出</sub>
`;

console.log(md);
if (mdOut) writeFileSync(mdOut, md);
if (jsonOut)
  writeFileSync(
    jsonOut,
    JSON.stringify(
      ranked.map((c) => ({
        repo: c.repo.full_name,
        url: c.repo.html_url,
        stars: c.repo.stargazers_count,
        pushedAt: c.repo.pushed_at,
        description: c.repo.description,
        guidePaths: c.guidePaths,
        knownDesigner: c.knownDesigner ?? null,
        source: c.source,
        score: Math.round(c.score),
      })),
      null,
      2
    )
  );
