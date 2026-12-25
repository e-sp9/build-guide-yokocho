import { createHash } from "node:crypto";
import type { NativeGuide } from "./schema";

export type ImageFacts = { width: number; height: number; sha256: string };

export const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** WebP のヘッダーから原寸を読む。WebP でなければ null。 */
export function webpSize(data: Uint8Array): { width: number; height: number } | null {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  if (b.length < 30 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return null;
  switch (b.toString("latin1", 12, 16)) {
    case "VP8X":
      return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    case "VP8 ":
      return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    case "VP8L": {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    default:
      return null;
  }
}

/**
 * 図の画像が、guide.yaml に寸法と座標を書いたときのままかを確かめる。
 * 1 か所でも違えば、座標が別の部品を指すおそれがあるので使わない。
 */
export function matchesFigure(figure: NativeGuide["figures"][string], data: Uint8Array | undefined): boolean {
  if (!data) return false;
  const size = webpSize(data);
  return size?.width === figure.width && size.height === figure.height && sha256(data) === figure.sha256;
}
