import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMPONENTS } from "../../src/lib/native-guide/expand";
import { TABLES } from "../../src/lib/native-guide/facts";
import { SOURCE_KINDS } from "../../src/lib/native-guide/schema";

const read = (path: string) => readFileSync(path, "utf8");
const SKILLS = ".agents/skills";
const AUTHOR = `${SKILLS}/yokocho-guide-author/SKILL.md`;
const DOCS = ["AGENTS.md", "CONTRIBUTING.md", "README.md", AUTHOR, `${SKILLS}/guide-research/SKILL.md`];

describe("エージェント向けの文書", () => {
  it("CLAUDE.md は AGENTS.md を読み込むだけにする", () => {
    expect(read("CLAUDE.md").trim()).toBe("@AGENTS.md");
  });

  it("どちらのスキル置き場からも、同じファイルが見える", () => {
    expect(realpathSync(".claude/skills")).toBe(realpathSync(SKILLS));
    for (const name of readdirSync(SKILLS)) {
      expect(read(`.claude/skills/${name}/SKILL.md`)).toMatch(new RegExp(`^---\\nname: ${name}\\n`));
    }
  });

  it.each(DOCS)("%s に書いた pnpm のコマンドがある", (path) => {
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const names = [...read(path).matchAll(/pnpm ([a-z][\w:-]*)/g)].map((m) => m[1]).filter((name) => !["install", "exec"].includes(name));
    expect(names.filter((name) => !Object.hasOwn(scripts, name))).toEqual([]);
  });

  it.each(["AGENTS.md", AUTHOR])("%s に書いたファイルがある", (path) => {
    const paths = [...read(path).matchAll(/`((?:src|public|tests|scripts|\.agents|\.claude)\/[\w./-]+)`/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((file) => !existsSync(file))).toEqual([]);
  });

  it.each(DOCS)("%s のリンク先のファイルと見出しがある", (path) => {
    // GitHub が見出しに付ける ID（記号を除き、空白をハイフンにする）
    const anchors = (file: string) => [...read(file).matchAll(/^#+ (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-"));
    const links = [...read(path).matchAll(/\]\((\.\/[^)#]+|)(?:#([^)]+))?\)/g)].map(([, file, anchor]) => ({ file: file ? join(dirname(path), file) : path, anchor }));
    expect(links.filter(({ file, anchor }) => !existsSync(file) || (anchor && !anchors(file).includes(anchor)))).toEqual([]);
  });

  it("執筆スキルと投稿の手引きは、残りが status/draft だけになってから公開状態に変え、検査し直すよう案内する", () => {
    for (const path of [AUTHOR, "CONTRIBUTING.md"]) {
      expect(read(path)).toMatch(/`status\/draft` だけになったら[^\n]*`status` を `prototype`（試作版）か `released`（正式版）に変え[\s\S]{0,40}もう一度検査し/);
    }
  });

  it("執筆スキルに、使える部品・表・出典の種類がすべて書いてある", () => {
    const skill = read(AUTHOR);
    const words = [...Object.keys(COMPONENTS).map((c) => `<${c} `), ...TABLES.map((t) => `\`${t}\``), ...SOURCE_KINDS.map((k) => `\`${k}:\``)];
    expect(words.filter((word) => !skill.includes(word))).toEqual([]);
  });
});
