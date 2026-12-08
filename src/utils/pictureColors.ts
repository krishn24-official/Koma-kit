/**
 * Colors from a picture: its main colors, for My colors and the style kit.
 *
 * The picture is looked at small, then its pixels are grouped (k-means in Lab, where
 * distances follow how different colors look). Groups that look alike are merged, and
 * the biggest ones are kept, with a bonus for vivid colors: a small red accent in a
 * mostly gray picture is usually the color people want. Transparent parts are skipped.
 */
import { loadImage } from './media';

const SAMPLE_SIDE = 96;
const GROUPS = 10;
const ROUNDS = 12;
/** Groups closer than this (Lab distance) look like one color. */
const SAME = 14;

type Lab = [number, number, number];

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, c)) * 255);
};
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fInv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);

export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const y = f(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function labToHex([L, a, bb]: Lab): string {
  const y = (L + 16) / 116;
  const X = fInv(a / 500 + y) * 0.95047;
  const Y = fInv(y);
  const Z = fInv(y - bb / 200) * 1.08883;
  const r = fromLinear(X * 3.2406 - Y * 1.5372 - Z * 0.4986);
  const g = fromLinear(-X * 0.9689 + Y * 1.8758 + Z * 0.0415);
  const b = fromLinear(X * 0.0557 - Y * 0.204 + Z * 1.057);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const dist = (p: Lab, q: Lab) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const chroma = (p: Lab) => Math.hypot(p[1], p[2]);

export interface PictureColor {
  hex: string;
  /** Share of the picture (0–1). */
  share: number;
  /** How colorful it is (Lab chroma, about 0–130). */
  chroma: number;
  /** Lightness, 0–100. */
  lightness: number;
}

/** The main colors of RGBA pixels, most important first. */
export function mainColors(data: Uint8ClampedArray, count = 6): PictureColor[] {
  const pixels: Lab[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    pixels.push(rgbToLab(data[i]!, data[i + 1]!, data[i + 2]!));
  }
  if (pixels.length === 0) return [];

  // Start from colors far apart (always the same result for the same picture).
  const centers: Lab[] = [pixels[0]!];
  const nearest = pixels.map((p) => dist(p, centers[0]!));
  while (centers.length < Math.min(GROUPS, pixels.length)) {
    let best = 0;
    for (let i = 1; i < pixels.length; i++) if (nearest[i]! > nearest[best]!) best = i;
    if (nearest[best]! < 1) break; // fewer colors than groups
    centers.push(pixels[best]!);
    for (let i = 0; i < pixels.length; i++) {
      nearest[i] = Math.min(nearest[i]!, dist(pixels[i]!, pixels[best]!));
    }
  }

  const owner = new Int32Array(pixels.length);
  let sizes: number[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const sums = centers.map(() => [0, 0, 0]);
    sizes = centers.map(() => 0);
    pixels.forEach((p, i) => {
      let best = 0;
      let bestD = Infinity;
      centers.forEach((c, j) => {
        const d = dist(p, c);
        if (d < bestD) {
          bestD = d;
          best = j;
        }
      });
      owner[i] = best;
      sizes[best]! += 1;
      sums[best]![0]! += p[0];
      sums[best]![1]! += p[1];
      sums[best]![2]! += p[2];
    });
    centers.forEach((c, j) => {
      const n = sizes[j]!;
      if (n > 0) centers[j] = [sums[j]![0]! / n, sums[j]![1]! / n, sums[j]![2]! / n];
      else centers[j] = c;
    });
  }

  // Merge look-alikes (bigger group first, so it keeps its color).
  let groups = centers
    .map((c, j) => ({ lab: c, size: sizes[j]! }))
    .filter((g) => g.size > 0)
    .sort((a, b) => b.size - a.size);
  const merged: { lab: Lab; size: number }[] = [];
  for (const g of groups) {
    const into = merged.find((m) => dist(m.lab, g.lab) < SAME);
    if (into) into.size += g.size;
    else merged.push({ ...g });
  }
  groups = merged;

  const total = pixels.length;
  return groups
    .filter((g) => g.size / total >= 0.005)
    .map((g) => ({ g, score: (g.size / total) * (1 + chroma(g.lab) / 25) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ g }) => ({
      hex: labToHex(g.lab),
      share: g.size / total,
      chroma: chroma(g.lab),
      lightness: g.lab[0],
    }))
    .sort((a, b) => b.share - a.share);
}

/** The main colors of the picture at `src`. */
export async function pictureColors(src: string, count = 6): Promise<PictureColor[]> {
  const image = await loadImage(src);
  const k = Math.min(1, SAMPLE_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(1, Math.round(image.naturalWidth * k));
  const h = Math.max(1, Math.round(image.naturalHeight * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  return mainColors(ctx.getImageData(0, 0, w, h).data, count);
}

/**
 * Kit colors that suit the picture: the most vivid color as the accent, and an outline
 * from its darkest color (if it's dark enough to read under light text).
 */
export function kitColorsFrom(colors: PictureColor[]): { accent?: string; outlineColor?: string } {
  // The most colorful one (tiny specks were already left out).
  const vivid = [...colors].sort((a, b) => b.chroma - a.chroma)[0];
  const dark = [...colors].sort((a, b) => a.lightness - b.lightness)[0];
  const patch: { accent?: string; outlineColor?: string } = {};
  if (vivid && vivid.chroma >= 20) patch.accent = vivid.hex;
  if (dark && dark.lightness <= 30) patch.outlineColor = dark.hex;
  return patch;
}
