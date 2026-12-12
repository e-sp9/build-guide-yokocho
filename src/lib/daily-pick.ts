/** 「Today's Pick」の日替わり抽選（サーバー・クライアント共通、日本時間の日付で決まる）。 */

function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickIndices(dateStr: string, total: number, n: number): number[] {
  const arr = Array.from({ length: total }, (_, i) => i);
  const take = Math.min(n, total);
  if (take <= 0) return [];
  const rng = mulberry32(hashString(dateStr));
  for (let i = 0; i < take; i++) {
    const j = i + Math.floor(rng() * (total - i));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, take);
}

export const PICK_COUNT = 3;
