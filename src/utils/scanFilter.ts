/**
 * Makes a photo of a page look scanned: the paper's shading (a shadow, uneven light) is
 * taken out by dividing each pixel by a blurred copy of the page, so paper turns white
 * and ink stays dark. "Black & white" then makes every pixel one or the other.
 */

export type ScanLook = 'original' | 'clean' | 'bw';

/**
 * Grey levels of the page with the shading taken out. `gray` and `background` (the
 * blurred page, same size) are 0–255; the result stretches ink to black and paper to white.
 */
export function evenOut(gray: Uint8ClampedArray, background: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const ratio = gray[i]! / Math.max(1, background[i]!);
    // Paper is ~1; text well under. Near-paper counts as paper (no grey streaks where the
    // shading guess is a little off); a curve keeps faint pencil readable.
    const v = Math.min(1, ratio * 1.08);
    out[i] = Math.round(255 * Math.pow(v, 2.2));
  }
  return out;
}

/**
 * The paper's brightness under each pixel: the page cut into blocks, each block's bright
 * level (its 95th percentile, so ink doesn't darken it and a speck of glare doesn't
 * brighten it), blended smoothly between block centres.
 */
export function pageShading(
  gray: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const block = Math.max(8, Math.round(Math.max(width, height) / 24));
  const cols = Math.ceil(width / block);
  const rows = Math.ceil(height / block);
  const level = new Float32Array(cols * rows);
  const histogram = new Uint32Array(256);
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      histogram.fill(0);
      let count = 0;
      const y1 = Math.min(height, (by + 1) * block);
      const x1 = Math.min(width, (bx + 1) * block);
      for (let y = by * block; y < y1; y++) {
        for (let x = bx * block; x < x1; x++) {
          histogram[gray[y * width + x]!]!++;
          count++;
        }
      }
      let seen = 0;
      let v = 255;
      for (; v > 0; v--) {
        seen += histogram[v]!;
        if (seen >= count * 0.05) break;
      }
      level[by * cols + bx] = v;
    }
  }
  const out = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const fy = Math.min(rows - 1, Math.max(0, (y + 0.5) / block - 0.5));
    const r0 = Math.floor(fy);
    const r1 = Math.min(rows - 1, r0 + 1);
    const ty = fy - r0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(cols - 1, Math.max(0, (x + 0.5) / block - 0.5));
      const c0 = Math.floor(fx);
      const c1 = Math.min(cols - 1, c0 + 1);
      const tx = fx - c0;
      const top = level[r0 * cols + c0]! * (1 - tx) + level[r0 * cols + c1]! * tx;
      const bottom = level[r1 * cols + c0]! * (1 - tx) + level[r1 * cols + c1]! * tx;
      out[y * width + x] = Math.round(top * (1 - ty) + bottom * ty);
    }
  }
  return out;
}

/** Black or white for each grey (paper white, ink black). */
export function blackAndWhite(gray: Uint8ClampedArray, threshold = 170): Uint8ClampedArray {
  return gray.map((v) => (v >= threshold ? 255 : 0));
}

/** Applies the look to a canvas (in place). */
export function applyScanLook(canvas: HTMLCanvasElement, look: ScanLook): void {
  if (look === 'original') return;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.getImageData(0, 0, width, height);
  const px = image.data;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = Math.round(0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!);
  }
  const background = pageShading(gray, width, height);
  let result = evenOut(gray, background);
  if (look === 'bw') result = blackAndWhite(result);
  for (let i = 0; i < result.length; i++) {
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = result[i]!;
  }
  ctx.putImageData(image, 0, 0);
}
