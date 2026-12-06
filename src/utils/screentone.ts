/**
 * Manga screentone: turns a picture into black-and-white manga print. The darkest parts
 * become solid ink (keeping line art crisp), the lightest stay white paper, and the
 * tones in between become a printed tone: dots (or lines) on a 45° grid, bigger where
 * the picture is darker.
 *
 * The tone is measured on a slightly softened copy (so each dot is even), the solid
 * blacks on the sharp picture. Every size is a share of the picture's long side, so a
 * small preview and the full-size result look the same. Transparency is kept.
 */

export type ToneStyle = 'dots' | 'lines';

export interface ScreentoneSettings {
  style: ToneStyle;
  /** Dot spacing as a share of the long side (about 0.004–0.02). */
  size: number;
  /** −0.5 (darker) to 0.5 (lighter). */
  brightness: number;
  /** How much of the darkest part becomes solid black, 0–0.5. */
  blacks: number;
}

export const DEFAULT_SCREENTONE: ScreentoneSettings = {
  style: 'dots',
  size: 0.009,
  brightness: 0,
  blacks: 0.18,
};

/** Above this (after brightness), the picture is plain paper. */
const WHITE = 0.9;
const ANGLE = Math.PI / 4;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

/** `source` (w × h) in screentone, as a new canvas of the same size. */
export function screentone(
  source: CanvasImageSource,
  w: number,
  h: number,
  settings: ScreentoneSettings,
): HTMLCanvasElement {
  const cell = Math.max(2, Math.max(w, h) * settings.size);

  const read = (filter: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.filter = filter;
    ctx.drawImage(source, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const sharp = read('none');
  const soft = read(`blur(${(cell * 0.3).toFixed(2)}px)`);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d')!;
  const result = outCtx.createImageData(w, h);
  const px = result.data;

  const cos = Math.cos(ANGLE);
  const sin = Math.sin(ANGLE);
  const freq = (Math.PI * 2) / cell;
  // The tone pattern changes by about this much per pixel: edges are smoothed over it.
  const edge = Math.PI / (2 * cell) + 0.02;
  const blackPoint = settings.blacks;
  const lines = settings.style === 'lines';
  const lum = (d: Uint8ClampedArray, i: number) =>
    (0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!) / 255 + settings.brightness;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const alpha = sharp[i + 3]!;
      px[i + 3] = alpha;
      if (alpha === 0) continue;

      // How dark the printed tone is here (0 = paper, 1 = full ink).
      const darkness = clamp01((WHITE - lum(soft, i)) / Math.max(0.05, WHITE - blackPoint));
      const u = (x * cos + y * sin) * freq;
      const v = (-x * sin + y * cos) * freq;
      // Where the pattern prints first as the tone darkens (0) and last (1).
      const spot = lines ? (1 - Math.cos(v)) / 2 : (Math.cos(u) + Math.cos(v)) / 4 + 0.5;
      let ink = smooth((darkness - spot) / edge + 0.5);
      if (darkness <= 0) ink = 0;

      // Solid black where the sharp picture is darkest (line art, hair, shadows).
      if (blackPoint > 0) {
        ink = Math.max(ink, smooth((blackPoint - lum(sharp, i)) / 0.06 + 0.5));
      }
      const value = Math.round((1 - ink) * 255);
      px[i] = value;
      px[i + 1] = value;
      px[i + 2] = value;
    }
  }
  outCtx.putImageData(result, 0, 0);
  return out;
}
