/** ガイド検査の結果 1 件。人にも AI にも、場所・理由・直し方が 1 回で伝わる形にそろえる。 */
export type GuideIssue = {
  code: string;
  level: "error" | "warning";
  file: string;
  line: number;
  message: string;
  expected?: unknown;
  actual?: unknown;
  fix: string;
};

/** ファイル名を付ける前の指摘。1 つのファイルだけを見る処理が返す。 */
export type Finding = Omit<GuideIssue, "file" | "level"> & { level?: GuideIssue["level"] };

/** 編集距離がいちばん近い候補。書き間違いの直し方を示すために使う。 */
export function nearest(value: string, candidates: Iterable<string>): { value: string; distance: number } | undefined {
  let best: { value: string; distance: number } | undefined;
  for (const candidate of candidates) {
    let row = Array.from({ length: candidate.length + 1 }, (_, i) => i);
    for (let i = 1; i <= value.length; i++) {
      const next = [i];
      for (let j = 1; j <= candidate.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (value[i - 1] === candidate[j - 1] ? 0 : 1));
      }
      row = next;
    }
    const distance = row[candidate.length];
    if (!best || distance < best.distance) best = { value: candidate, distance };
  }
  return best;
}
