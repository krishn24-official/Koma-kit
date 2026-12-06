/**
 * Poster looks for a picture, made on the device (no download):
 * - Duotone: the picture's light and dark mapped onto two colors.
 * - Glitch: red and blue pulled apart sideways, and horizontal slices shifted.
 * - Pixel: big square pixels and fewer colors (retro games).
 * Every size is a share of the picture's long side, so a small preview and the
 * full-size result look the same. Transparency is kept.
 */

export type PosterLook = 'duotone' | 'glitch' | 'pixel';

export interface PosterSettings {
  look: PosterLook;
  /** Duotone: color for the darks and for the lights. */
  dark: string;
  light: string;
  /** Duotone: −0.5 (softer) to 0.5 (punchier). */
  contrast: number;
  /** Glitch: 0–1. */
  strength: number;
  /** Glitch: which random pattern of slices. */
  seed: number;
  /** Pixel: pixel size as a share of the long side (about 0.005–0.05). */
  block: number;
  /** Pixel: shades per color channel (2–16). */
  levels: number;
}

export const DEFAULT_POSTER: PosterSettings = {
  look: 'duotone',
  dark: '#1e1b4b',
  light: '#f472b6',
  contrast: 0.15,
  strength: 0.5,
  seed: 1,
  block: 0.015,
  levels: 6,
};

export const DUOTONE_PRESETS: ReadonlyArray<{ dark: string; light: string; label: string }> = [
  { dark: '#1e1b4b', light: '#f472b6', label: 'Night pink' },
  { dark: '#0c1445', light: '#facc15', label: 'Navy gold' },
  { dark: '#7f1d1d', light: '#fde68a', label: 'Red cream' },
  { dark: '#134e4a', light: '#fb923c', label: 'Teal orange' },
  { dark: '#111111', light: '#ef4444', label: 'Black red' },
  { dark: '#3b0764', light: '#67e8f9', label: 'Purple cyan' },
];

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function readPixels(source: CanvasImageSource, w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  return { canvas, ctx, image: ctx.getImageData(0, 0, w, h) };
}

function duotone(source: CanvasImageSource, w: number, h: number, s: PosterSettings) {
  const { canvas, ctx, image } = readPixels(source, w, h);
  const px = image.data;
  const dark = hexRgb(s.dark);
  const light = hexRgb(s.light);
  const k = 1 + s.contrast * 2;
  for (let i = 0; i < px.length; i += 4) {
    const lum = (0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!) / 255;
    const t = Math.min(1, Math.max(0, (lum - 0.5) * k + 0.5));
    px[i] = dark[0] + (light[0] - dark[0]) * t;
    px[i + 1] = dark[1] + (light[1] - dark[1]) * t;
    px[i + 2] = dark[2] + (light[2] - dark[2]) * t;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Repeatable random numbers 0–1 from a seed (the same slices in preview and result). */
function random(seed: number) {
  let a = Math.floor(seed * 2654435761) >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 4294967296;
  };
}

function glitch(source: CanvasImageSource, w: number, h: number, s: PosterSettings) {
  const { canvas, ctx, image } = readPixels(source, w, h);
  const src = image.data;
  const out = ctx.createImageData(w, h);
  const px = out.data;
  const long = Math.max(w, h);
  const split = Math.round(long * 0.012 * s.strength);

  // Slices: bands of the picture's height (shares, so they match at any size), some
  // shifted sideways.
  const rand = random(s.seed);
  const shift = new Int32Array(h);
  let y = 0;
  while (y < h) {
    const band = Math.max(1, Math.round(h * (0.01 + rand() * 0.07)));
    const moved = rand() < 0.35 * (0.4 + s.strength);
    const dx = moved ? Math.round((rand() * 2 - 1) * long * 0.06 * s.strength) : 0;
    for (let i = y; i < Math.min(h, y + band); i++) shift[i] = dx;
    y += band;
  }

  const at = (x: number, row: number) => (row * w + Math.min(w - 1, Math.max(0, x))) * 4;
  for (let row = 0; row < h; row++) {
    const dx = shift[row]!;
    for (let x = 0; x < w; x++) {
      const o = (row * w + x) * 4;
      const r = at(x - dx - split, row);
      const g = at(x - dx, row);
      const b = at(x - dx + split, row);
      px[o] = src[r]!;
      px[o + 1] = src[g + 1]!;
      px[o + 2] = src[b + 2]!;
      px[o + 3] = Math.max(src[r + 3]!, src[g + 3]!, src[b + 3]!);
    }
  }
  ctx.putImageData(out, 0, 0);
  return canvas;
}

function pixel(source: CanvasImageSource, w: number, h: number, s: PosterSettings) {
  const size = Math.max(2, Math.round(Math.max(w, h) * s.block));
  const sw = Math.max(1, Math.round(w / size));
  const sh = Math.max(1, Math.round(h / size));
  // Each big pixel is the average of its area.
  const small = readPixels(source, sw, sh);
  const px = small.image.data;
  const steps = Math.max(1, s.levels - 1);
  for (let i = 0; i < px.length; i += 4) {
    for (let c = 0; c < 3; c++) px[i + c] = Math.round((px[i + c]! / 255) * steps) * (255 / steps);
    px[i + 3] = px[i + 3]! < 128 ? 0 : 255;
  }
  small.ctx.putImageData(small.image, 0, 0);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small.canvas, 0, 0, w, h);
  return canvas;
}

/** `source` (w × h) with the chosen poster look, as a new canvas of the same size. */
export function posterLook(
  source: CanvasImageSource,
  w: number,
  h: number,
  settings: PosterSettings,
): HTMLCanvasElement {
  if (settings.look === 'glitch') return glitch(source, w, h, settings);
  if (settings.look === 'pixel') return pixel(source, w, h, settings);
  return duotone(source, w, h, settings);
}
