import type { IndexedGuide } from "./search";
import { PAGE_SIZE } from "./site";

/** 同じシードから同じ順列を作る。入力は両言語共通の掲載順。 */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    // Mulberry32 + Fisher–Yates
    seed = (seed + 0x6d2b79f5) | 0;
    let n = Math.imul(seed ^ (seed >>> 15), seed | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    const j = Math.floor((((n ^ (n >>> 14)) >>> 0) / 2 ** 32) * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

// 同じ設計者でなくても、corne-* や keyball44 / keyball61 は近い機種とみなす。
export function family(id: string): string {
  return id.match(/^[a-z]{3,}/)?.[0] ?? id.split("-")[0];
}

const axes = ["form", "size", "switch"] as const;

/**
 * 先頭は抽選どおり。以降は次の 3 行分だけを見て、隣や真上に同じ設計者・シリーズが
 * 続かない候補を優先する。全件から珍しい仕様を選び続けると、毎回同じ機種が先頭に来る。
 */
export function discover(list: readonly IndexedGuide[], seed: number): IndexedGuide[] {
  const pool = shuffle(list, seed).map((item) => ({
    item,
    family: family(item.guide.id),
    traits: axes.flatMap((key) => item.guide.facets[key]),
  }));
  const lastDesigner = new Map<string, number>();
  const lastFamily = new Map<string, number>();
  const seen = new Set<string>();
  for (let at = 0; at < pool.length; at++) {
    if (at % PAGE_SIZE === 0) seen.clear();
    let best = at;
    let low = Infinity;
    for (let i = at; i < Math.min(pool.length, at + 12); i++) {
      const { item, family, traits } = pool[i];
      const gap = at - Math.max(lastDesigner.get(item.designer) ?? -Infinity, lastFamily.get(family) ?? -Infinity);
      // 同じ設計者・系譜なら 8 枠後ろに、直近 4 件なら候補の末尾より後ろに回す。
      // そのページでまだ見ていない仕様があれば 8 枠前に出す。
      const repeat = gap === 1 ? 100 : gap <= 4 ? 40 : gap < PAGE_SIZE ? 8 : 0;
      let cost = i - at + repeat;
      if (at > 0) {
        for (const trait of traits) if (!seen.has(trait)) cost -= 8;
      }
      if (cost < low) {
        best = i;
        low = cost;
      }
    }
    const picked = pool[best];
    pool[best] = pool[at];
    pool[at] = picked;
    lastDesigner.set(picked.item.designer, at);
    lastFamily.set(picked.family, at);
    for (const trait of picked.traits) seen.add(trait);
  }

  // 末尾などで候補が尽きて続いたら、直前の別の組の間に差し込む。
  const related = (a: typeof pool[number], b: typeof pool[number]) =>
    a.item.designer === b.item.designer || a.family === b.family;
  for (let i = 1; i < pool.length; i++) {
    const next = pool[i];
    if (!related(pool[i - 1], next)) continue;
    for (let j = i - 2; j > 0; j--) {
      if (related(pool[j - 1], next) || related(pool[j], next)) continue;
      pool.splice(i, 1);
      pool.splice(j, 0, next);
      break;
    }
  }
  return pool.map(({ item }) => item);
}
