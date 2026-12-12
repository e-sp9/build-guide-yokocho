import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publicFileExists } from "../../scripts/lib/public-file";

let root: string;
let publicDir: string;

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "yokocho-public-"));
  publicDir = join(root, "public");
  mkdirSync(join(publicDir, "images"), { recursive: true });
  writeFileSync(join(publicDir, "images", "a.png"), "png");
  writeFileSync(join(root, "package.json"), "{}");
  writeFileSync(join(root, "secret.png"), "outside");
  symlinkSync(join(root, "secret.png"), join(publicDir, "images", "link.png"));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("publicFileExists", () => {
  it("public/ 配下に実在するファイルなら true", () => {
    expect(publicFileExists(publicDir, "/images/a.png")).toBe(true);
  });

  it("存在しない・ディレクトリは false", () => {
    expect(publicFileExists(publicDir, "/images/none.png")).toBe(false);
    expect(publicFileExists(publicDir, "/images")).toBe(false);
  });

  it("public/ の外を指すパスは false（パストラバーサル・シンボリックリンク）", () => {
    expect(publicFileExists(publicDir, "/../package.json")).toBe(false);
    expect(publicFileExists(publicDir, "/images/../../package.json")).toBe(false);
    expect(publicFileExists(publicDir, "/images/link.png")).toBe(false);
  });
});
