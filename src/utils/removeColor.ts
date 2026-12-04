/**
 * "Tap a color to remove it": makes pixels close to a picked color transparent, either
 * only the area connected to where you tapped (flood fill) or everywhere in the picture.
 * Pixels just past the tolerance fade out instead of stopping hard, so edges stay smooth.
 */

export interface ColorPick {
  /** Pixel the user tapped, in the picture's pixels. */
  x: number;
  y: number;
}

export interface RemoveColorOptions {
  /** 0–100: how different a color may be and still be removed. */
  tolerance: number;
  /** Only the area connected to each tap, instead of that color everywhere. */
  connected: boolean;
}

/** Color distance (weighted RGB), 0 up to about 440. */
const distance = (data: Uint8ClampedArray, i: number, r: number, g: number, b: number) => {
  const dr = data[i]! - r;
  const dg = data[i + 1]! - g;
  const db = data[i + 2]! - b;
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
};

/**
 * Returns a copy of `source` with the picked colors made transparent.
 * `source` isn't changed.
 */
export function removeColors(
  source: ImageData,
  picks: ColorPick[],
  { tolerance, connected }: RemoveColorOptions,
): ImageData {
  const { width, height, data } = source;
  const out = new ImageData(new Uint8ClampedArray(data), width, height);
  if (picks.length === 0) return out;

  // Fully removed within `hard`, fading out until `soft`.
  const hard = tolerance * 1.1;
  const soft = hard + 8 + tolerance * 0.4;
  const pixels = width * height;
  // Smallest kept share of each pixel's alpha (1 = untouched).
  const keep = new Float32Array(pixels).fill(1);

  const keepFor = (d: number) => (d <= hard ? 0 : d >= soft ? 1 : (d - hard) / (soft - hard));

  for (const pick of picks) {
    const px = Math.min(width - 1, Math.max(0, Math.round(pick.x)));
    const py = Math.min(height - 1, Math.max(0, Math.round(pick.y)));
    const seed = (py * width + px) * 4;
    const r = data[seed]!;
    const g = data[seed + 1]!;
    const b = data[seed + 2]!;

    if (!connected) {
      for (let p = 0; p < pixels; p++) {
        const k = keepFor(distance(data, p * 4, r, g, b));
        if (k < keep[p]!) keep[p] = k;
      }
      continue;
    }

    // Flood fill through pixels within the soft range (the fading edge is included, but
    // the fill doesn't pass through it to areas beyond).
    const seen = new Uint8Array(pixels);
    const stack = [py * width + px];
    seen[py * width + px] = 1;
    while (stack.length > 0) {
      const p = stack.pop()!;
      const d = distance(data, p * 4, r, g, b);
      const k = keepFor(d);
      if (k < keep[p]!) keep[p] = k;
      if (d > hard) continue; // edge pixel: fade it, but don't spread from it
      const x = p % width;
      const neighbors = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        p >= width ? p - width : -1,
        p < pixels - width ? p + width : -1,
      ];
      for (const q of neighbors) {
        if (q >= 0 && !seen[q]) {
          seen[q] = 1;
          if (distance(data, q * 4, r, g, b) < soft) stack.push(q);
        }
      }
    }
  }

  for (let p = 0; p < pixels; p++) {
    if (keep[p]! < 1) out.data[p * 4 + 3] = Math.round(out.data[p * 4 + 3]! * keep[p]!);
  }
  return out;
}
