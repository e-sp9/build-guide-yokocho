// 7 × 9 の各段に点を置く列。字間は 2 列、最後の一点だけ大きくする。
const glyphs = {
  Y: ["06", "06", "15", "24", "3", "3", "3", "3", "3"],
  O: ["234", "15", "06", "06", "06", "06", "06", "15", "234"],
  K: ["06", "05", "04", "03", "012", "03", "04", "05", "06"],
  C: ["234", "15", "06", "0", "0", "0", "06", "15", "234"],
  H: ["06", "06", "06", "06", "0123456", "06", "06", "06", "06"],
};
const word = ["Y", "O", "K", "O", "C", "H", "O"] as const;

type Dot = { cx: number; cy: number; r: number; fill?: string };

export const wordmarkDots: readonly Dot[] = [
  ...word.flatMap((letter, i) =>
    glyphs[letter].flatMap((row, y) =>
      [...row].map((x) => ({ cx: i * 36 + 2 + Number(x) * 4, cy: y * 4 + 2, r: 1.72 }))
    )
  ),
  { cx: 256, cy: 32, r: 3.75, fill: "#D71921" },
];
