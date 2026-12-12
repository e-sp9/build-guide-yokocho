/** 検索用 JSON の読み込み（同じ URL は 1 回だけ取得する。失敗した結果はキャッシュしない）。 */
import type { ClientPayload } from "../lib/guides";

const cache = new Map<string, Promise<ClientPayload>>();

export function loadGuideData(src: string): Promise<ClientPayload> {
  let p = cache.get(src);
  if (!p) {
    p = fetch(src, { credentials: "same-origin" }).then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${src}: ${res.status}`);
      return res.json() as Promise<ClientPayload>;
    });
    const current = p;
    current.catch(() => {
      if (cache.get(src) === current) cache.delete(src);
    });
    cache.set(src, p);
  }
  return p;
}

/** 失敗した読み込みを破棄して、次の loadGuideData で取り直す（再試行用） */
export function resetGuideData(src: string): void {
  cache.delete(src);
}
