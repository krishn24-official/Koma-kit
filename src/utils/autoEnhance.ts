/**
 * Auto enhance: looks at a picture and picks gentle settings for the existing color
 * and sharpness sliders (so the result can be tuned after, and the preview and the
 * download match exactly, as with any slider change).
 *
 * - Brightness + contrast stretch the picture's tones so its darkest and lightest parts
 *   (ignoring a few stray pixels) reach close to black and white.
 * - Temperature + tint take away a color cast, judged only from the near-gray parts
 *   (anime art is often warm or blue on purpose, and only grays should be neutral).
 * - Saturation lifts dull colors a little; black-and-white pictures stay that way.
 * - Sharpness is added more to soft pictures than to crisp ones.
 * Everything is kept within mild limits, since drawn pictures usually look right already.
 */
import type { StickerAdjust } from '@/types';
import { loadImage } from './media';

/** The settings Auto enhance sets (fade is cleared, blur is left alone). */
export type AutoSettings = Required<Omit<StickerAdjust, 'blur'>>;

/** The picture is looked at this small: plenty for its overall tones and colors. */
const SAMPLE_SIDE = 256;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Rounded to the sliders' steps, so the sliders show tidy numbers. */
const step = (v: number) => Math.round(v * 20) / 20;
/** Moves `v` part of the way from `none` (no change), to keep it gentle. */
const soften = (v: number, none: number, strength: number) => none + (v - none) * strength;

function percentile(histogram: Uint32Array, total: number, fraction: number): number {
  const goal = total * fraction;
  let seen = 0;
  for (let i = 0; i < histogram.length; i++) {
    seen += histogram[i]!;
    if (seen >= goal) return i / 255;
  }
  return 1;
}

/** Settings for the picture's pixels (RGBA; transparent pixels are skipped). */
export function analyze(data: Uint8ClampedArray, w: number, h: number): AutoSettings {
  const histogram = new Uint32Array(256);
  let count = 0;
  let chromaSum = 0;
  let grayCount = 0;
  let grayR = 0;
  let grayG = 0;
  let grayB = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 128) continue;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    histogram[Math.round(luma)]!++;
    count++;
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    chromaSum += chroma;
    // Near-gray mid tones: they show a color cast (pure white and black don't).
    if (chroma < 0.12 && luma > 40 && luma < 235) {
      grayCount++;
      grayR += r;
      grayG += g;
      grayB += b;
    }
  }
  const none: AutoSettings = {
    brightness: 1,
    contrast: 1,
    saturation: 1,
    temperature: 0,
    tint: 0,
    fade: 0,
    sharpen: 0,
  };
  if (count < 16) return none;

  // Tones: map [lo, hi] to [0.02, 0.98]. brightness b then contrast c is
  // y = b·c·x + 0.5·(1 − c), so c comes from the offset and b from the slope.
  const lo = percentile(histogram, count, 0.005);
  const hi = Math.max(lo + 0.2, percentile(histogram, count, 0.995));
  const slope = 0.96 / (hi - lo);
  const offset = 0.02 - slope * lo;
  let contrast = clamp(soften(1 - 2 * offset, 1, 0.7), 0.9, 1.35);
  let brightness = clamp(soften(slope / contrast, 1, 0.7), 0.85, 1.3);
  // A dark picture overall gets a little more light.
  const mid = percentile(histogram, count, 0.5);
  const midAfter = brightness * contrast * mid + 0.5 * (1 - contrast);
  if (midAfter < 0.38)
    brightness = clamp(brightness * (0.38 / Math.max(0.05, midAfter)) ** 0.5, 0.85, 1.3);
  contrast = step(contrast);
  brightness = step(brightness);

  // Colors: dull pictures get a lift; black and white ones are left alone.
  const meanChroma = chromaSum / count;
  const saturation = meanChroma < 0.04 ? 1 : step(clamp(1 + (0.32 - meanChroma) * 0.9, 1, 1.25));

  // Cast: needs enough gray to judge by. With gains r·(1 + 0.22t), b·(1 − 0.22t) and
  // g·(1 − 0.16m), these t and m make the average gray neutral; half of that is used.
  let temperature = 0;
  let tint = 0;
  if (grayCount > count * 0.04 && meanChroma >= 0.04) {
    const r = grayR / grayCount;
    const g = grayG / grayCount;
    const b = grayB / grayCount;
    temperature = step(clamp(((b - r) / (0.22 * (r + b))) * 0.5, -0.3, 0.3));
    tint = step(clamp(((1 - (r + b) / (2 * g)) / 0.16) * 0.5, -0.3, 0.3));
  }

  // Sharpness: how much neighboring pixels differ, on average (soft pictures differ less).
  let edge = 0;
  let edges = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 128) continue;
      const c = data[i + 1]!;
      edge += Math.abs(
        4 * c - data[i - 3]! - data[i + 5]! - data[i - w * 4 + 1]! - data[i + w * 4 + 1]!,
      );
      edges++;
    }
  }
  const crispness = edges ? edge / edges : 0;
  const sharpen = step(clamp(0.45 - crispness / 60, 0.1, 0.4));

  return { brightness, contrast, saturation, temperature, tint, fade: 0, sharpen };
}

/** Auto enhance settings for the picture at `src`. */
export async function autoEnhance(src: string): Promise<AutoSettings> {
  const image = await loadImage(src);
  const k = Math.min(1, SAMPLE_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const w = Math.max(1, Math.round(image.naturalWidth * k));
  const h = Math.max(1, Math.round(image.naturalHeight * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  return analyze(ctx.getImageData(0, 0, w, h).data, w, h);
}
