/**
 * Saves a picture as small as asked: the best JPG/WebP quality whose file is at most
 * `maxBytes`, and fewer pixels only when even a low quality is too big.
 */
import { canvasToBlob } from './download';

export type LossyType = 'image/jpeg' | 'image/webp';

export interface FitResult {
  bytes: Uint8Array;
  width: number;
  height: number;
  /** Quality used, 0–1. */
  quality: number;
  /** Fewer pixels than asked, to get under the size. */
  shrunk: boolean;
}

const LOW_Q = 0.25;
const HIGH_Q = 0.95;

/** True if this browser can save WebP pictures (Safari can't: it gives PNG instead). */
export function canSaveWebp(): boolean {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  return canvas.toDataURL('image/webp').startsWith('data:image/webp');
}

/**
 * `draw(width, height)` gives the picture at that size; it's saved at the best quality
 * (up to `highest`) that fits in `maxBytes`. If even a low quality is too big, it's drawn
 * smaller (15% at a time) and tried again.
 */
export async function encodeToFit(
  draw: (width: number, height: number) => HTMLCanvasElement,
  size: { width: number; height: number },
  type: LossyType,
  maxBytes: number,
  highest = HIGH_Q,
): Promise<FitResult> {
  let scale = 1;
  for (let attempt = 0; attempt < 20; attempt++) {
    const width = Math.max(16, Math.round(size.width * scale));
    const height = Math.max(16, Math.round(size.height * scale));
    const canvas = draw(width, height);
    const encode = async (q: number) =>
      new Uint8Array(await (await canvasToBlob(canvas, type, q)).arrayBuffer());

    let best: Uint8Array | null = null;
    let quality = highest;
    const top = await encode(highest);
    if (top.length <= maxBytes) best = top;
    else {
      // The quality steps are searched by halves: about 8 tries.
      let lo = LOW_Q;
      let hi = highest;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        const bytes = await encode(mid);
        if (bytes.length <= maxBytes) {
          best = bytes;
          quality = mid;
          lo = mid;
        } else hi = mid;
      }
      if (!best) {
        const low = await encode(LOW_Q);
        if (low.length <= maxBytes) {
          best = low;
          quality = LOW_Q;
        }
      }
    }
    canvas.width = canvas.height = 0;
    if (best) return { bytes: best, width, height, quality, shrunk: scale < 1 };
    scale *= 0.85;
  }
  throw new Error('Could not make the picture small enough');
}
