/** ガイドを書く人とエージェントが使うコマンド（guide:facts・guide:new）のテスト。 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { boardFacts, bomFacts, collectFacts, parseSexp } from "../../scripts/lib/guide-facts";
import { nativeTemplate } from "../../scripts/lib/native-template";
import { checkNativeGuide } from "../../src/lib/native-guide/check";

const ROOT = join(import.meta.dirname, "../..");
const FACTS = join(ROOT, "tests/fixtures/facts");
const read = (path: string) => readFileSync(join(FACTS, path), "utf8");
const run = (script: string, ...args: string[]) =>
  spawnSync(process.execPath, ["--import", "tsx", join(ROOT, "scripts", script), ...args], { cwd: ROOT, encoding: "utf8" });

describe("guide:facts", () => {
  const left = boardFacts(read("pcb/left.kicad_pcb"), "left.kicad_pcb");
  const right = boardFacts(read("pcb/right-kicad5.kicad_pcb"), "right.kicad_pcb");

  it("印刷される文字だけを、面と出典つきで読む", () => {
    expect(left.silk.map((s) => [s.text, s.side])).toEqual([
      ["SLATE L 1.2", "front"], ['say "hi"\n(c) 2026', "back"], ["ORDER ${ORDER_NO}", "back"], ["K", "back"],
    ]);
    expect(left.silk[3].source).toBe("pcb:left.kicad_pcb（B.SilkS、D1）");
    expect(left.silk[0].source).toBe("pcb:left.kicad_pcb（F.SilkS）");
  });

  it("版は title_block から読み、ない場合は未確認に残す", () => {
    expect(left.revision).toEqual({ value: "1.2", source: "pcb:left.kicad_pcb の title_block" });
    expect(right.revision).toBeUndefined();
    const { unverified } = collectFacts([{ path: "right.kicad_pcb", text: read("pcb/right-kicad5.kicad_pcb") }]);
    expect(unverified.filter((u) => u.startsWith("right.kicad_pcb"))).toEqual(["right.kicad_pcb の版（title_block に rev がない）", "right.kicad_pcb の刻印（印刷される文字が見つからない）"]);
  });

  it("スイッチは位置の重なりを分けて数え、エンコーダー兼用の位置は含め、リセットボタンとエンコーダーは含めない", () => {
    expect(left.switches).toMatchObject({ footprints: 4, positions: 3, references: "SW1, SW2, SW91, SW102" });
    expect(right.switches).toMatchObject({ footprints: 1, positions: 1, references: "K1" });
  });

  it("BOM は行ごとの出典を付け、決まらない個数と部品番号との違いを知らせる", () => {
    const parts = bomFacts(read("bom.csv"), "bom.csv");
    expect(parts[0]).toEqual({ name: "Choc V2 switch, silent / PG1353", qty: 3, references: "SW1, SW2, SW102", source: "bom:bom.csv の 2 行目" });
    expect(parts[1]).toMatchObject({ qty: "unverified", note: "個数の欄は 2 ですが、部品番号は 1 個あります" });
    expect(parts[3]).toMatchObject({ qty: "unverified", note: "個数の欄が「4〜6」で、数が決まりません" });
    expect(bomFacts("Comment,Designator\n1k,\"R3,R6\"\n2k,R1-R4", "b.csv").map((p) => [p.qty, p.note])).toEqual([
      [2, "個数の列がないため、部品番号を数えました"], ["unverified", "個数が書かれていません"],
    ]);
    expect(bomFacts("\uFEFF品名;型番;数量\r\nネジ;M2;8\r\n", "b.csv")).toEqual([{ name: "ネジ / M2", qty: 8, source: "bom:b.csv の 2 行目" }]);
  });

  it("キー数とネジの本数は決めつけず、候補と理由を返す", () => {
    const { stdout, status } = run("guide-facts.ts", FACTS);
    expect(status).toBe(0);
    const facts = parse(stdout);
    expect(facts.keys).toMatchObject({ value: "unverified", candidates: [{ value: 3, source: "pcb:pcb/left.kicad_pcb のフットプリント" }, { value: 1 }] });
    expect(facts.screws).toMatchObject({ value: "unverified", candidates: [{ name: "M2x5 screw / UC-0205", qty: 10, source: "bom:bom.csv の 4 行目" }] });
    expect(facts.unverified.join("\n")).toContain("発注時に決まる変数を含む");
    expect(JSON.parse(run("guide-facts.ts", FACTS, "--json").stdout)).toEqual(facts);
  });

  it("読めないファイルは、理由を伝えて失敗する", () => {
    expect(() => parseSexp("(kicad_pcb (version 1)")).toThrow("途中で終わっています");
    expect(() => boardFacts("(kicad_sch)", "x")).toThrow("基板データ");
    expect(() => bomFacts("a,b\n1,2", "x")).toThrow("部品名の列");
    for (const args of [[], ["nothing-here"], [join(ROOT, "package.json")], [FACTS, "--yml"]]) {
      expect(run("guide-facts.ts", ...args)).toMatchObject({ status: 1, stdout: "" });
    }
  });
});

describe("guide:new", () => {
  const base = ["--name", "Slate Sixty", "--designer", "tester", "--tags", "一体型,60%,MX互換", "--date", "2026-12-01", "--dry-run"];

  it.each([["一体型", false], ["左右分割", true]])("%sのひな形は、推測の値を入れず、残りの作業だけが指摘される", (_, split) => {
    const texts = nativeTemplate({ name: "Slate: 60", hardware: "rev1.2", split });
    const issues = checkNativeGuide({ id: "slate60", texts, images: new Map() });
    expect(new Set(issues.map((i) => i.code))).toEqual(new Set(["status/draft", "data/unverified", "text/placeholder"]));
    expect(parse(texts["guide.yaml"])).toMatchObject({ hardware: "rev1.2", status: "draft", title: { en: "Slate: 60 Build Guide" }, keys: { source: "unverified" } });
    expect(Object.keys(parse(texts["guide.yaml"]).keys)).toEqual(split ? ["left", "right", "source"] : ["total", "source"]);
  });

  it("--native は一覧の登録と本文の一式を作り、URL を自分で決める", () => {
    const { stdout, status } = run("new-guide.ts", "--native", "--hardware", "rev1.2", ...base);
    expect(status).toBe(0);
    expect(stdout.match(/^--- .+$/gm)).toEqual([
      "--- src/content/guides/slate-sixty.json", "--- src/content/native-guides/slate-sixty/guide.yaml",
      "--- src/content/native-guides/slate-sixty/ja.mdx", "--- src/content/native-guides/slate-sixty/en.mdx",
    ]);
    expect(stdout).toContain('"url": "https://yokocho.build/guides/slate-sixty/",\n  "native": true,');
  });

  it("外部ガイドの引数と出力は変えない", () => {
    const { stdout, status } = run("new-guide.ts", "--url", "https://example.com/slate", ...base);
    expect(status).toBe(0);
    expect(JSON.parse(stdout)).toMatchObject({ name: "Slate Sixty", url: "https://example.com/slate", tagsEn: ["unibody", "60%", "MX-compatible"], addedAt: "2026-12-01" });
    expect(stdout).not.toContain("native");
  });

  it("既存の ID・指定漏れ・別サイトの URL では何も作らない", () => {
    for (const [args, message] of [
      [["--native", "--hardware", "rev1", "--id", "omnis"], "omnis.json は既にあります"],
      [["--native"], "--hardware"],
      [["--native", "--hardware", "rev1", "--url", "https://example.com/"], "--url を外してください"],
      [[], "--url"],
    ] as const) {
      const result = run("new-guide.ts", ...base, ...args);
      expect(result).toMatchObject({ status: 1, stdout: "" });
      expect(result.stderr).toContain(message);
    }
  });
});

describe("guide:validate", () => {
  it("JSON だけを標準出力へ書き、存在しない ID と指定の書き間違いでは止まる", () => {
    const out = execFileSync(process.execPath, ["--import", "tsx", join(ROOT, "scripts/validate-guides.ts"), "omnis", "--json"], { cwd: ROOT, encoding: "utf8" });
    expect(JSON.parse(out)).toMatchObject({ errors: 0, warnings: 0, issues: [] });
    expect(run("validate-guides.ts", "no-such-guide").status).toBe(2);
    expect(run("validate-guides.ts", "--jsn").status).toBe(2);
  });
});
