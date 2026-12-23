import type { GuideData } from "./guide-schema";

// 英語では冒頭で本体を修飾する数だけを採る。比較対象や部品の数は探しに行かない。
const counted = /^(?:an? )?(?:(?:compact|wireless|low-profile|simple|tiny|minimal|symmetric|beginner-friendly|ultra-compact|low-cost) )?([1-9]\d{0,2})-key (.+)/i;
const device = /^(?:(?:\d+%|wireless|low-profile|row-staggered|column-staggered|ortholinear|alice-style|mx-compatible|choc|hotswap|symmetric|narrow-pitch|left-hand) ){0,2}(?:keyboard|board|split|unibody|macropad|keypad|numpad)\b/i;
const withKeys = /^(?:an? )?(?:split )?(?:keyboard|macropad|keypad|numpad) with ([1-9]\d{0,2}) keys?(?:[.,]|$)/i;

// 日本語も一文目の明示的なキー数に限定。範囲の終点や「3x6+3キー」は拾わない。
const total = /^(?:.*?(?:の|た|る|な|ピッチ・))?([1-9]\d{0,2})\s*キー(?=の|分割|キーボード|マクロパッド|テンキー|一体型|低背|\d+%|$)/;
const reference = /キー(?:の|分割|キーボード).*?(?:を参考に|をベースに|をもとに|を改良|と比較|から派生)/;

// 最大数、片側のみの数、構成によりキー数が変わる機種は表示しない。
const ambiguousJa = /最大|最小|最多|最低|約\d|片側|片手|左右各|ずつ|標準構成|キー(?:の代わり|削減)|折り取|切り離せ|(?:または|もしくは|から|[~〜/–—-])\s*\d+\s*キー/;
const ambiguousEn = /\b(?:up to|at most|at least|around|approximately|per (?:side|half|hand)|each (?:side|half|hand)|breakaway|(?:or|to|plus|optional) \d+|replace keys|keycaps?|keysets?)\b/i;

export function extractKeyCount(
  { description, descriptionEn }: Pick<GuideData, "description" | "descriptionEn">
): number | null {
  if (!descriptionEn) return null;
  const ja = description.normalize("NFKC");
  const en = descriptionEn.normalize("NFKC");
  const [first] = ja.split("。", 1);
  if (reference.test(first)) return null;
  const count = total.exec(first)?.[1];
  if (!count || ambiguousJa.test(ja) || ambiguousEn.test(en)) return null;
  if (ja.match(/\d+\s*キー/g)?.length !== 1 || en.match(/\d+[-\s]+keys?\b/gi)?.length !== 1) return null;

  const subject = counted.exec(en);
  const english = subject && device.test(subject[2]) ? subject[1] : withKeys.exec(en)?.[1];
  return english === count ? Number(count) : null;
}
