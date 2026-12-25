/**
 * タグの日英対応。ガイドの JSON には日本語の tags だけを書けば、英語のタグはここから付く。
 * 新しいタグを使うときは 1 行足し、pnpm schema:generate でエディタの補完にも反映する。
 */
export const TAG_EN: ReadonlyMap<string, string> = new Map([
  // 形状
  ["分割", "split"],
  ["一体型", "unibody"],
  ["マクロパッド", "macropad"],
  // サイズ
  ["30%", "30%"],
  ["40%", "40%"],
  ["45%", "45%"],
  ["50%", "50%"],
  ["60%", "60%"],
  ["65%", "65%"],
  ["70%", "70%"],
  ["75%", "75%"],
  ["80%", "80%"],
  ["TKL", "TKL"],
  ["1800", "1800"],
  ["173%", "173%"],
  // 配列
  ["カラムスタッガード", "column-staggered"],
  ["ロウスタッガード", "row-staggered"],
  ["オーソリニア", "ortholinear"],
  ["Alice配列", "Alice layout"],
  // スイッチ
  ["MX互換", "MX-compatible"],
  ["Choc互換", "Choc-compatible"],
  ["Alps互換", "Alps-compatible"],
  ["磁気式", "magnetic"],
  // 特徴
  ["無線", "wireless"],
  ["ホットスワップ", "hotswap"],
  ["ロープロファイル", "low-profile"],
  ["トラックボール", "trackball"],
  ["ポインティングデバイス", "pointing device"],
  ["ロータリーエンコーダ", "rotary encoder"],
  ["OLED", "OLED"],
  ["RGB LED", "RGB LED"],
  ["ガスケットマウント", "gasket mount"],
  ["スルーホール", "through-hole"],
  ["3Dプリント", "3D-printed"],
  ["手配線", "handwired"],
  ["テンキー", "numpad"],
  ["USB-C", "USB-C"],
  ["RP2040", "RP2040"],
  ["ソレノイド", "solenoid"],
  ["アルミケース", "aluminum case"],
  ["磁気ポゴピン", "magnetic pogo pins"],
  ["フィンガークラスタ", "finger clusters"],
]);
