/**
 * 基板データと部品表から、guide.yaml に書く値の候補を出典つきで読み取る。ファイルは変更しない。
 *
 *   pnpm guide:facts ../my-keyboard/pcb/main.kicad_pcb ../my-keyboard/bom.csv
 *   pnpm guide:facts ../my-keyboard          # フォルダの中の .kicad_pcb と、名前に bom を含む .csv を探す
 *   pnpm guide:facts ../my-keyboard --json   # JSON で出力
 *
 * キー数とネジの本数は、データだけでは決まらないので必ず unverified で返す。候補を別の資料で確かめてから書く。
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { stringify } from "yaml";
import { collectFacts, factsKind } from "./lib/guide-facts";

const args = process.argv.slice(2);
const json = args.includes("--json");
const targets = args.filter((a) => !a.startsWith("--"));

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}
const unknown = args.filter((a) => a.startsWith("--") && a !== "--json");
if (unknown.length) fail(`${unknown.join(" ")} という指定はありません`);
if (!targets.length) fail("読み取る .kicad_pcb・BOM の .csv か、それらを含むフォルダを指定してください");

const SKIP = /^(?:\.git|node_modules|.*-backups)$/;
function* find(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP.test(entry.name)) yield* find(path);
    } else if (entry.isFile()) {
      const kind = factsKind(entry.name);
      if (kind === "board" || (kind === "parts" && /bom/i.test(entry.name))) yield path;
    }
  }
}

const files: { path: string; text: string }[] = [];
for (const target of targets) {
  const root = resolve(target);
  const isDirectory = statSync(root, { throwIfNoEntry: false })?.isDirectory() ?? fail(`${target} がありません`);
  if (!isDirectory && !factsKind(root)) fail(`${target} は読めません。使えるのは .kicad_pcb と .csv です`);
  for (const path of isDirectory ? [...find(root)].sort() : [root]) {
    files.push({ path: isDirectory ? relative(root, path).replaceAll("\\", "/") : basename(path), text: readFileSync(path, "utf8") });
  }
}
if (!files.length) fail("読み取れるファイルが見つかりません（.kicad_pcb と、名前に bom を含む .csv を探しました）");

try {
  const facts = collectFacts(files);
  console.log(json ? JSON.stringify(facts, null, 2)
    : `# 読み取った候補。guide.yaml へは、別の資料でも確かめた値だけを写す。source にはリポジトリ名とコミットも書き足す。\n${stringify(facts, { lineWidth: 0 })}`.trimEnd());
} catch (e) {
  fail((e as Error).message);
}
