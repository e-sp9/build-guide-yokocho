import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guideCard, homeCard, ogSvg, renderOg, type GuideCard, type HomeCard } from "../../scripts/lib/og";
import { syncOgFiles } from "../../scripts/lib/og-files";
import { guideOgPath, siteOgPath } from "../../src/i18n/utils";
import { guideSchema } from "../../src/lib/guide-schema";
import { buildClientPayload } from "../../src/lib/guides";
import { extractKeyCount } from "../../src/lib/key-count";
import { ogImageUrl } from "../../src/lib/og-image";
import { buildIndex, emptyState, sortGuides } from "../../src/lib/search";
import { wordmarkDots } from "../../src/lib/wordmark";

type Box = { x: number; y: number; right: number; bottom: number };

/** 文字・ロゴ・ドット数字が実際に占める範囲。罫線は含めない。 */
function inkBoxes(svg: string): Box[] {
  const boxes = [...svg.matchAll(/<image x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
    .map((m) => m.slice(1).map(Number))
    .map(([x, y, width, height]) => ({ x, y, right: x + width, bottom: y + height }));
  for (const [path] of svg.matchAll(/<path fill="#(?:111111|656565)"[^>]*>/g)) {
    const only = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">${path}</svg>`;
    const { x, y, width, height } = new Resvg(only, { font: { loadSystemFonts: false } }).getBBox()!;
    boxes.push({ x, y, right: x + width, bottom: y + height });
  }
  return boxes;
}

async function expectTidy(card: GuideCard | HomeCard) {
  const boxes = inkBoxes(await ogSvg(card));
  boxes.forEach((a, i) => {
    expect(a.x, JSON.stringify(card)).toBeGreaterThanOrEqual(40);
    expect(a.right, JSON.stringify(card)).toBeLessThanOrEqual(1184);
    expect(a.y, JSON.stringify(card)).toBeGreaterThanOrEqual(28);
    // 左下 3 列は X のドメイン表示が重なるので空けておく。
    expect(a.bottom, JSON.stringify(card)).toBeLessThanOrEqual(a.x < 900 ? 546 : 608);
    for (const b of boxes.slice(i + 1)) {
      const apart = a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y;
      expect(apart, `${JSON.stringify(card)} ${JSON.stringify([a, b])}`).toBe(true);
    }
  });
  return boxes;
}

const dir = join(import.meta.dirname, "../../src/content/guides");
const records = readdirSync(dir).filter((file) => file.endsWith(".json")).map((file) => ({
  id: file.slice(0, -5),
  ...guideSchema.parse(JSON.parse(readFileSync(join(dir, file), "utf8"))),
}));
const payloadJa = buildClientPayload(records, "ja");
const payloadEn = buildClientPayload(records, "en");
const cards = [payloadJa, payloadEn].flatMap((payload) => payload.guides.map((guide) => ({ id: guide.id, card: guideCard(guide, payload) })));

describe("OGP の URL", () => {
  it("従来のパスを保ち、英語版トップには専用の画像を使う", () => {
    expect(siteOgPath("ja")).toBe("/og.png");
    expect(siteOgPath("en")).toBe("/en/og.png");
    expect(guideOgPath("ja", "keyball44")).toBe("/og/keyball44.png");
    expect(guideOgPath("en", "keyball44")).toBe("/og/en/keyball44.png");
  });
});

/** 画像は Git に入れないので、public/ にあるものには頼らず、一時フォルダで確かめる。全件の出力は配信テストで確かめる。 */
describe("OGP のファイル", () => {
  let publicDir: string;
  beforeEach(() => { publicDir = mkdtempSync(join(tmpdir(), "yokocho-og-")); });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(publicDir, { recursive: true });
  });
  const pick = (...ids: string[]) => records.filter((record) => ids.includes(record.id));
  const files = () => readdirSync(publicDir, { recursive: true, encoding: "utf8" }).filter((file) => /\.\w+$/.test(file)).sort();

  it("画像の中身から作った値を ?v= に付ける", () => {
    writeFileSync(join(publicDir, "og.png"), "a");
    const version = createHash("sha256").update("a").digest("hex").slice(0, 10);
    expect(ogImageUrl("/og.png", publicDir)).toBe(`https://yokocho.build/og.png?v=${version}`);
  });

  it("画像がなければ、開発サーバーでは ?v= を省き、ビルドでは止める", () => {
    expect(ogImageUrl("/og/omnis.png", publicDir)).toBe("https://yokocho.build/og/omnis.png");
    vi.stubEnv("DEV", false);
    expect(() => ogImageUrl("/og/omnis.png", publicDir)).toThrow("pnpm build:og");
  });

  it("何もない状態から全件を作り、内容が変わったものだけを作り直し、掲載を終えた機種の画像を消す", async () => {
    const first = await syncOgFiles(publicDir, pick("omnis", "corne-classic"));
    expect(first).toMatchObject({ generated: 6, removed: 0 });
    const expected = ["en/og.png", "og.png", "og/corne-classic.png", "og/en/corne-classic.png", "og/en/omnis.png", "og/omnis.png"];
    expect(first.paths).toEqual(expected.map((file) => `/${file}`));
    expect(files()).toEqual([...expected, "og/manifest.json"].sort());
    expect(await syncOgFiles(publicDir, pick("omnis", "corne-classic"))).toMatchObject({ generated: 0, removed: 0 });

    // トップの 2 枚は件数と機種名が変わる。
    expect(await syncOgFiles(publicDir, pick("omnis"))).toMatchObject({ generated: 2, removed: 2 });
    expect(files()).toEqual(["en/og.png", "og.png", "og/en/omnis.png", "og/manifest.json", "og/omnis.png"]);
  });

  it("途中で止まった次の実行では、残った画像を使わずに作り直す", async () => {
    await syncOgFiles(publicDir, pick("omnis"));
    const whole = readFileSync(join(publicDir, "og/omnis.png"));
    // 書き出しに失敗させる: 英語の画像の置き場所を、同じ名前のフォルダでふさぐ。
    rmSync(join(publicDir, "og/en/omnis.png"));
    mkdirSync(join(publicDir, "og/en/omnis.png/blocked"), { recursive: true });
    await expect(syncOgFiles(publicDir, pick("omnis"), { force: true })).rejects.toThrow();
    expect(existsSync(join(publicDir, "og/manifest.json"))).toBe(false);

    rmSync(join(publicDir, "og/en/omnis.png"), { recursive: true });
    writeFileSync(join(publicDir, "og/omnis.png"), "書きかけ");
    expect(await syncOgFiles(publicDir, pick("omnis"))).toMatchObject({ generated: 4 });
    expect(readFileSync(join(publicDir, "og/omnis.png")).equals(whole)).toBe(true);
  });
});

describe("OGP に載せる内容", () => {
  it("キー数は一意に確認できた機種だけに載せる", () => {
    const expected = new Map(records.map((record) => [record.id, extractKeyCount(record)]));
    for (const { id, card } of cards) expect(card.keys?.value ?? null, id).toBe(expected.get(id));
    expect(cards.some(({ card }) => card.keys) && cards.some(({ card }) => !card.keys)).toBe(true);
  });

  it("横丁に本文があるガイドとショップの有無を区別する", () => {
    const status = (id: string) => cards.filter((c) => c.id === id).map(({ card }) => card.status);
    expect(status("omnis")).toEqual(["横丁で読める", "Read on Yokocho"]);
    expect(status("corne-cherry")).toEqual(["ショップあり", "Shop available"]);
    expect(status("dactyl")).toEqual([null, null]);
  });

  it("トップには実際の件数と、一覧と同じ並びの機種名を載せる", async () => {
    for (const payload of [payloadJa, payloadEn]) {
      const card = await homeCard(payload);
      expect(card.total.value).toBe(records.length);
      expect(card.guides).toHaveLength(16);
      const order = sortGuides(buildIndex(payload.guides, payload.tags), emptyState()).map(({ guide }) => guide.name);
      const positions = card.guides.map(({ name }) => order.indexOf(name));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
      await expectTidy(card);
    }
  });
});

describe("OGP の組版", () => {
  const longest = (key: (card: GuideCard) => number, n: number) =>
    [...cards].sort((a, b) => key(b.card) - key(a.card)).slice(0, n).map(({ card }) => card);

  it("極端に長い・短い実データでも、はみ出さず重ならない", { timeout: 30_000 }, async () => {
    const samples = new Set([
      ...longest((card) => card.name.length, 16),
      ...longest((card) => -card.name.length, 6),
      ...longest((card) => card.designer.length, 8),
      ...longest((card) => (card.keys ? card.name.length : 0), 12),
      ...longest((card) => Math.max(0, ...card.specs.map((spec) => spec.length)), 8),
      ...cards.filter(({ id }) => ["omnis", "kobito-key"].includes(id)).map(({ card }) => card),
    ]);
    for (const card of samples) await expectTidy(card);
  });

  it("スキーマの上限いっぱいの名前と 3 桁のキー数も収める", async () => {
    const base = cards.find(({ id }) => id === "omnis")!.card;
    await expectTidy({ ...base, name: "WWWWWWWWW ".repeat(8).trim(), designer: "W".repeat(80), keys: { value: 104, unit: "keys" } });
    await expectTidy({ ...base, name: "W".repeat(80) });
  });

  it("長い名前だけを語の間で二行に分ける", async () => {
    const lines = async (name: string) =>
      (await ogSvg({ ...cards[0].card, name, keys: null })).match(/<path fill="#111111"/g)!.length;
    expect(await lines("Handwired Macropad (Tilted Deck)")).toBe(await lines("Omnis") + 1);
    expect(await lines("CROSSARROW60")).toBe(await lines("Omnis"));
  });
});

it("紙色・スミ黒・罫線と、一点だけの赤で描く", async () => {
  expect(wordmarkDots.filter((dot) => "fill" in dot)).toEqual([expect.objectContaining({ fill: "#D71921" })]);
  const native = cards.find(({ id }) => id === "omnis")!.card;
  for (const card of [await homeCard(payloadJa), native, { ...native, native: false }]) {
    const { width, height, pixels } = await renderOg(card);
    expect([width, height]).toEqual([1200, 630]);
    const at = (x: number, y: number) => pixels.readUInt32BE((y * width + x) * 4);
    expect(at(20, 20)).toBe(0xf7f7f5ff);
    if ("native" in card) {
      expect(at(924, 48)).toBe(card.native ? 0x111111ff : 0xf7f7f5ff);
      expect(at(904, 12)).toBe(card.native ? 0xebebeaff : 0xf7f7f5ff);
    } else {
      card.guides.forEach(({ native }, i) => {
        expect(at(24 + i % 4 * 300, 294 + Math.floor(i / 4) * 72)).toBe(native ? 0x111111ff : 0xf7f7f5ff);
      });
    }
    // 外周の罫線は、白い画面でも紙の輪郭を残すために四辺とも引く。
    for (const [x, y] of [[600, 0], [600, 629], [0, 300], [1199, 300]]) expect(at(x, y)).toBe(0xc8c8c3ff);
    expect(at(600, 99)).toBe("native" in card && card.native ? 0x111111ff : 0xc8c8c3ff);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [r, g, b] = pixels.subarray((y * width + x) * 4);
        if (r - Math.max(g, b) > 40) expect(x > 290 && x < 310 && y > 50 && y < 72, `${x},${y}`).toBe(true);
      }
    }
  }
});
