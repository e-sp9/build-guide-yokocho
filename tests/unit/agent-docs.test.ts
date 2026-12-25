import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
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
    const names = [...read(path).matchAll(/pnpm ([a-z][\w:-]*)/g)].map((m) => m[1]).filter((name) => name !== "install");
    expect(names.filter((name) => !Object.hasOwn(scripts, name))).toEqual([]);
  });

  it.each(["AGENTS.md", AUTHOR])("%s に書いたファイルがある", (path) => {
    const paths = [...read(path).matchAll(/`((?:src|public|tests|scripts|\.agents|\.claude)\/[\w./-]+)`/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((file) => !existsSync(file))).toEqual([]);
  });

  it("執筆スキルに、使える部品・表・出典の種類がすべて書いてある", () => {
    const skill = read(AUTHOR);
    const words = [...Object.keys(COMPONENTS).map((c) => `<${c} `), ...TABLES.map((t) => `\`${t}\``), ...SOURCE_KINDS.map((k) => `\`${k}:\``)];
    expect(words.filter((word) => !skill.includes(word))).toEqual([]);
  });
});
