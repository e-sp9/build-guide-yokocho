/**
 * サムネイル画像が無いガイド用の「キーボードの形」ピクセルアート。
 * タグ（形状・サイズ・配列・特徴）から決定的に SVG を生成する。
 * 縮尺は全ガイド共通なので、30% と フルサイズの大きさの違いもそのまま伝わる。
 */

const VIEW_W = 200;
const VIEW_H = 76;
const KEY = 6;
const PITCH = 8;

type Rect = { x: number; y: number; w: number; accent?: boolean };
type Circle = { cx: number; cy: number; r: number };

type Shape = { rows: number; cols: number };

function sizeShape(tags: readonly string[], split: boolean): Shape | null {
  const has = (t: string) => tags.includes(t);
  const half = (n: number) => (split ? Math.ceil(n / 2) : n);
  if (has("1800") || has("173%")) return { rows: 6, cols: half(20) };
  if (has("80%") || has("TKL")) return { rows: 6, cols: half(18) };
  if (has("75%")) return { rows: 6, cols: half(16) };
  if (has("65%") || has("70%")) return { rows: 5, cols: half(16) };
  if (has("60%")) return { rows: 5, cols: half(14) };
  if (has("50%")) return { rows: 4, cols: half(12) };
  if (has("40%") || has("45%")) return { rows: 3, cols: half(12) };
  if (has("30%")) return { rows: 3, cols: half(10) };
  return null;
}

/** 左手側（外側→内側）の列オフセット（カラムスタッガード） */
function columnStagger(cols: number): number[] {
  const base = [5, 4, 1, 0, 2, 3, 3, 4, 4, 4];
  const offsets = base.slice(Math.max(0, 6 - cols), Math.max(0, 6 - cols) + cols);
  while (offsets.length < cols) offsets.push(4);
  return offsets;
}

function halfKeys(
  shape: Shape,
  layout: "column" | "row" | "ortho",
  thumbs: number,
  mirror: boolean
): Rect[] {
  const rects: Rect[] = [];
  const colOffsets = layout === "column" ? columnStagger(shape.cols) : [];
  const rowShift = [0, 2, 3, 5, 6, 6];
  for (let r = 0; r < shape.rows; r++) {
    for (let c = 0; c < shape.cols; c++) {
      const col = mirror ? shape.cols - 1 - c : c;
      const y = r * PITCH + (layout === "column" ? colOffsets[col] : 0);
      const x = c * PITCH + (layout === "row" ? (mirror ? 0 : rowShift[r] ?? 0) : 0);
      rects.push({ x, y, w: KEY });
    }
  }
  if (thumbs > 0) {
    const y = shape.rows * PITCH + 4;
    for (let i = 0; i < thumbs; i++) {
      const fromInner = thumbs - 1 - i;
      const x = mirror
        ? (i + 0) * PITCH - 2
        : (shape.cols - thumbs + fromInner) * PITCH + 2;
      rects.push({ x, y: y + (i === 0 ? 0 : i), w: KEY });
    }
  }
  return rects;
}

function unibodyKeys(shape: Shape, layout: "column" | "row" | "ortho"): Rect[] {
  if (layout === "column") {
    const half = { rows: shape.rows, cols: Math.ceil(shape.cols / 2) };
    const left = halfKeys(half, "column", 0, false);
    const right = halfKeys(half, "column", 0, true).map((k) => ({
      ...k,
      x: k.x + half.cols * PITCH + 4,
    }));
    return [...left, ...right];
  }
  const rects: Rect[] = [];
  const rowShift = layout === "row" ? [0, 3, 4, 6, 0, 0] : [0, 0, 0, 0, 0, 0];
  const lastRow = shape.rows - 1;
  for (let r = 0; r < shape.rows; r++) {
    const isBottom = layout === "row" && r === lastRow && shape.rows >= 4;
    if (isBottom) {
      // 最下段はスペースバーを長く描く
      const side = 3;
      let x = 0;
      for (let i = 0; i < side; i++) {
        rects.push({ x, y: r * PITCH, w: KEY });
        x += PITCH;
      }
      const spaceW = (shape.cols - side * 2) * PITCH - 2;
      rects.push({ x, y: r * PITCH, w: spaceW });
      x += spaceW + 2;
      for (let i = 0; i < side; i++) {
        rects.push({ x, y: r * PITCH, w: KEY });
        x += PITCH;
      }
      continue;
    }
    const cols = layout === "row" && r > 0 && r < lastRow ? shape.cols - 1 : shape.cols;
    for (let c = 0; c < cols; c++) {
      rects.push({ x: c * PITCH + rowShift[r], y: r * PITCH, w: KEY });
    }
  }
  return rects;
}

function bounds(rects: Rect[], circles: Circle[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + KEY);
  }
  for (const c of circles) {
    minX = Math.min(minX, c.cx - c.r);
    minY = Math.min(minY, c.cy - c.r);
    maxX = Math.max(maxX, c.cx + c.r);
    maxY = Math.max(maxY, c.cy + c.r);
  }
  return { minX, minY, maxX, maxY };
}

export function keyboardGlyphSvg(tags: readonly string[]): string {
  const has = (t: string) => tags.includes(t);
  const isMacro = has("マクロパッド") || (has("テンキー") && !has("分割") && !has("一体型"));
  const isSplit = !isMacro && has("分割");
  const layout: "column" | "row" | "ortho" = has("カラムスタッガード")
    ? "column"
    : has("オーソリニア")
      ? "ortho"
      : has("ロウスタッガード") || has("Alice配列")
        ? "row"
        : isSplit
          ? "column"
          : "row";

  let rects: Rect[];
  const circles: Circle[] = [];

  if (isMacro) {
    const shape = has("テンキー") ? { rows: 5, cols: 4 } : { rows: 3, cols: 3 };
    rects = unibodyKeys(shape, "ortho");
  } else if (isSplit) {
    const shape = sizeShape(tags, true) ?? { rows: 4, cols: 6 };
    const thumbs = layout === "column" ? (shape.cols <= 5 ? 2 : 3) : 0;
    const left = halfKeys(shape, layout, thumbs, false);
    const gap = shape.cols >= 8 ? 14 : 18;
    const width = shape.cols * PITCH;
    const right = halfKeys(shape, layout, thumbs, true).map((k) => ({
      ...k,
      x: k.x + width + gap,
    }));
    rects = [...left, ...right];
    if (has("トラックボール") || has("ポインティングデバイス")) {
      const b = bounds(right, []);
      circles.push({ cx: b.minX + 6, cy: b.maxY + 6, r: 6 });
    }
  } else {
    const shape = sizeShape(tags, false) ?? { rows: 4, cols: 12 };
    rects = unibodyKeys(shape, layout);
    if (has("トラックボール") || has("ポインティングデバイス")) {
      const b = bounds(rects, []);
      circles.push({ cx: (b.minX + b.maxX) / 2, cy: b.maxY + 8, r: 6 });
    }
  }

  if (has("ロータリーエンコーダ")) {
    const b = bounds(rects, []);
    circles.push({ cx: b.maxX + 7, cy: b.minY + 3, r: 3.5 });
  }

  if (rects.length > 0) rects[0].accent = true;

  const b = bounds(rects, circles);
  const dx = Math.round((VIEW_W - (b.maxX - b.minX)) / 2 - b.minX);
  const dy = Math.round((VIEW_H - (b.maxY - b.minY)) / 2 - b.minY);

  const path = (list: Rect[]) =>
    list.map((r) => `M${r.x + dx} ${r.y + dy}h${r.w}v${KEY}h-${r.w}z`).join("");
  const keys = path(rects.filter((r) => !r.accent));
  const accent = path(rects.filter((r) => r.accent));
  const dots = circles
    .map((c) => `<circle cx="${c.cx + dx}" cy="${c.cy + dy}" r="${c.r}"/>`)
    .join("");

  return `<svg class="kb-glyph" viewBox="0 0 ${VIEW_W} ${VIEW_H}" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet"><path class="kb-glyph__keys" d="${keys}"/><path class="kb-glyph__accent" d="${accent}"/>${dots ? `<g class="kb-glyph__extra">${dots}</g>` : ""}</svg>`;
}
