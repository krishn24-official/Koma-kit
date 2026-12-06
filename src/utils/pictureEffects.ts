/**
 * Picture effects (edge fades, glow, shadow, color) for pictures on the canvas and for
 * grid boxes. The preview uses CSS
 * (mask + filters); the download draws the same thing on a canvas. Both follow the same
 * rules, so they match:
 *  - colors are adjusted first, then the edges fade out,
 *  - the glow follows the faded outline,
 *  - the shadow is cast by the picture together with its glow.
 * Fades, glow and shadow follow a picture's rotation.
 */
import type { CSSProperties } from 'react';
import type {
  PictureEffects,
  PictureStroke,
  StickerAdjust,
  StickerElement,
  StickerFade,
} from '@/types';
import { hexToRgba } from './background';
import { stickerHeight } from './elements';
import { clipToShape, shapePath, strokeShapeBorder } from './stickerShape';

const SIDES = ['top', 'bottom', 'left', 'right'] as const;
/** CSS gradient direction that starts at each side. */
const CSS_DIRECTION: Record<(typeof SIDES)[number], string> = {
  top: 'to bottom',
  bottom: 'to top',
  left: 'to right',
  right: 'to left',
};

export const hasFade = (fade: StickerFade): boolean => SIDES.some((side) => fade[side] > 0);

/** The adjustments with the newer ones (missing in older designs) filled in. */
export const fullAdjust = (a: StickerAdjust): Required<StickerAdjust> => ({
  brightness: a.brightness,
  contrast: a.contrast,
  saturation: a.saturation,
  temperature: a.temperature ?? 0,
  tint: a.tint ?? 0,
  fade: a.fade ?? 0,
  blur: a.blur ?? 0,
  sharpen: a.sharpen ?? 0,
});

/** Blur and sharpness (an SVG filter on screen, a canvas blur in the download). */
const hasDetail = (a: StickerAdjust): boolean => (a.blur ?? 0) > 0 || (a.sharpen ?? 0) > 0;

/** Sharpening looks at edges this wide (design units). */
export const SHARPEN_RADIUS = 1.6;
/** Sharpness 1 adds this much of the difference from the blurred picture. */
export const SHARPEN_MAX = 1.5;

/** Temperature, tint and fade: one color matrix (an SVG filter on screen). */
const hasTone = (a: StickerAdjust): boolean =>
  (a.temperature ?? 0) !== 0 || (a.tint ?? 0) !== 0 || (a.fade ?? 0) !== 0;

const hasColor = (a: StickerAdjust): boolean =>
  a.brightness !== 1 || a.contrast !== 1 || a.saturation !== 1 || hasTone(a);

export const hasAdjust = (a: StickerAdjust): boolean => hasColor(a) || hasDetail(a);

/**
 * Temperature, tint and fade as per-channel gains plus a lift, all 0–1 values:
 * out = in × gain × (1 − lift) + lift. Warm adds red and takes blue; tint takes green
 * (magenta) or adds it; fade lifts the blacks.
 */
export function toneMatrix(a: StickerAdjust): { gain: [number, number, number]; lift: number } {
  const t = a.temperature ?? 0;
  const m = a.tint ?? 0;
  return {
    gain: [1 + 0.22 * t, 1 - 0.16 * m, 1 - 0.22 * t],
    lift: 0.3 * (a.fade ?? 0),
  };
}

/** feColorMatrix values for the tone matrix (rows R, G, B, A). */
export function toneMatrixValues(a: StickerAdjust): string {
  const { gain, lift } = toneMatrix(a);
  const k = 1 - lift;
  return [
    [gain[0] * k, 0, 0, 0, lift],
    [0, gain[1] * k, 0, 0, lift],
    [0, 0, gain[2] * k, 0, lift],
    [0, 0, 0, 1, 0],
  ]
    .map((row) => row.map((v) => +v.toFixed(4)).join(' '))
    .join(' ');
}

const shadowColor = (strength: number) => `rgba(0, 0, 0, ${strength})`;

/** Mask for the edge fades (on the picture's clipping box), or nothing. */
export function fadeMaskStyle(fade: StickerFade): CSSProperties {
  const layers = SIDES.filter((side) => fade[side] > 0).map(
    (side) => `linear-gradient(${CSS_DIRECTION[side]}, transparent 0%, #000 ${fade[side] * 100}%)`,
  );
  if (layers.length === 0) return {};
  const image = layers.join(', ');
  // Several masks multiply (intersect), like the canvas version.
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskComposite: 'intersect',
    WebkitMaskComposite: 'source-in',
  };
}

/**
 * Color filter for the picture itself. Temperature, tint and fade need the SVG filter
 * `toneFilterId` (see ToneFilter), drawn next to the picture.
 */
export const adjustFilter = (a: StickerAdjust, toneFilterId: string): string | undefined => {
  if (!hasAdjust(a)) return undefined;
  const base = `brightness(${a.brightness}) contrast(${a.contrast}) saturate(${a.saturation})`;
  return hasTone(a) || hasDetail(a) ? `${base} url(#${toneFilterId})` : base;
};

export { hasDetail, hasTone };

// ─── Sticker outline ─────────────────────────────────────────────────────────
//
// The picture's transparency is blurred and then cut off at a low level, which grows
// its shape outward by the outline's width (with rounded corners, like a die-cut
// sticker); that band is filled with the color and the picture goes on top. Same steps
// on screen (StrokeFilter, an SVG filter) and in the download (addStroke).

/** Where the blurred shape is cut off, and how far out (in blur sigmas) that is. */
const STROKE_LEVEL = 0.06;
const STROKE_SIGMAS = 1.555; // the 94th percentile of a normal distribution
/** How many pixels the outline's own edge takes to go from clear to solid. */
const STROKE_EDGE = 1.2;

export const hasStroke = (stroke: PictureStroke | undefined): stroke is PictureStroke =>
  !!stroke && stroke.width > 0;

/**
 * The blur and cut-off for an outline `width` pixels wide: alpha becomes
 * slope × blurred alpha + intercept (0.5 right at the cut-off). `pad` is the room it
 * needs around the picture.
 */
export function strokeParams(width: number) {
  const sigma = width / STROKE_SIGMAS;
  // Steepness that makes the outline's edge about STROKE_EDGE pixels soft (the blurred
  // edge falls by 0.12 / sigma per pixel at the cut-off).
  const slope = Math.max(2, sigma / (0.119 * STROKE_EDGE));
  return { sigma, slope, intercept: 0.5 - slope * STROKE_LEVEL, pad: Math.ceil(width + 2) };
}

/**
 * The sticker outline as a CSS filter (the SVG filter `id`, see StrokeFilter), for a
 * layer just inside the one with outlineFilter, so the glow and shadow go around the
 * outline too (the same order as addOutline).
 */
export const strokeFilter = (stroke: PictureStroke | undefined, id: string): string | undefined =>
  hasStroke(stroke) ? `url(#${id})` : undefined;

/** Glow and shadow as CSS drop-shadows (blur radius = canvas shadowBlur). */
export function outlineFilter(
  { glow, shadow }: Pick<PictureEffects, 'glow' | 'shadow'>,
  unit: number,
): string | undefined {
  const parts: string[] = [];
  if (glow.strength > 0) {
    parts.push(`drop-shadow(0 0 ${glow.size * unit}px ${hexToRgba(glow.color, glow.strength)})`);
  }
  if (shadow.strength > 0) {
    const d = shadow.distance * unit;
    parts.push(
      `drop-shadow(${d}px ${d}px ${shadow.blur * unit}px ${shadowColor(shadow.strength)})`,
    );
  }
  return parts.length ? parts.join(' ') : undefined;
}

// ─── Canvas ──────────────────────────────────────────────────────────────────

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/**
 * Same math as CSS brightness() → contrast() → saturate() → the tone matrix (temperature,
 * tint, fade), clamped after each step.
 */
function applyColors(ctx: CanvasRenderingContext2D, w: number, h: number, a: StickerAdjust) {
  const tone = hasTone(a);
  const { gain, lift: lift01 } = toneMatrix(a);
  const k = 1 - lift01;
  const [gr, gg, gb] = [gain[0] * k, gain[1] * k, gain[2] * k];
  const lift = lift01 * 255;
  const image = ctx.getImageData(0, 0, w, h);
  const d = image.data;
  const s = a.saturation;
  const m = [
    0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
    0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
  ] as const; // prettier-ignore
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i]!;
    let g = d[i + 1]!;
    let b = d[i + 2]!;
    r = clampByte(r * a.brightness);
    g = clampByte(g * a.brightness);
    b = clampByte(b * a.brightness);
    r = clampByte((r - 127.5) * a.contrast + 127.5);
    g = clampByte((g - 127.5) * a.contrast + 127.5);
    b = clampByte((b - 127.5) * a.contrast + 127.5);
    const sr = clampByte(m[0] * r + m[1] * g + m[2] * b);
    const sg = clampByte(m[3] * r + m[4] * g + m[5] * b);
    const sb = clampByte(m[6] * r + m[7] * g + m[8] * b);
    if (tone) {
      d[i] = clampByte(sr * gr + lift);
      d[i + 1] = clampByte(sg * gg + lift);
      d[i + 2] = clampByte(sb * gb + lift);
    } else {
      d[i] = sr;
      d[i + 1] = sg;
      d[i + 2] = sb;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/**
 * A blurred copy of what `ctx` holds, as pixels. The canvas blur fades into the
 * transparent outside; reading the pixels back divides that out, so the edge colors
 * stay true (the SVG filter does the same by making the blur opaque).
 */
function blurredPixels(ctx: CanvasRenderingContext2D, w: number, h: number, radius: number) {
  const copy = makeCanvas(w, h);
  copy.ctx.filter = `blur(${radius}px)`;
  copy.ctx.drawImage(ctx.canvas, 0, 0);
  return copy.ctx.getImageData(0, 0, w, h).data;
}

/** Blur, then sharpen (unsharp mask); each keeps the picture's own transparency. */
function applyDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  a: StickerAdjust,
  unit: number,
) {
  // Browsers without canvas filters (older Safari) leave the picture as it is.
  if (!('filter' in ctx)) return;
  const blur = (a.blur ?? 0) * unit;
  if (blur > 0) {
    const image = ctx.getImageData(0, 0, w, h);
    const soft = blurredPixels(ctx, w, h, blur);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = soft[i]!;
      d[i + 1] = soft[i + 1]!;
      d[i + 2] = soft[i + 2]!;
    }
    ctx.putImageData(image, 0, 0);
  }
  const amount = (a.sharpen ?? 0) * SHARPEN_MAX;
  if (amount > 0) {
    const image = ctx.getImageData(0, 0, w, h);
    const soft = blurredPixels(ctx, w, h, SHARPEN_RADIUS * unit);
    const d = image.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = clampByte((1 + amount) * d[i]! - amount * soft[i]!);
      d[i + 1] = clampByte((1 + amount) * d[i + 1]! - amount * soft[i + 1]!);
      d[i + 2] = clampByte((1 + amount) * d[i + 2]! - amount * soft[i + 2]!);
    }
    ctx.putImageData(image, 0, 0);
  }
}

/** Colors, then blur and sharpness: the same steps as the editor's filters. */
export function applyAdjust(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  a: StickerAdjust,
  unit: number,
) {
  if (hasColor(a)) applyColors(ctx, w, h, a);
  if (hasDetail(a)) applyDetail(ctx, w, h, a, unit);
}

export function applyFade(ctx: CanvasRenderingContext2D, w: number, h: number, fade: StickerFade) {
  ctx.globalCompositeOperation = 'destination-in';
  for (const side of SIDES) {
    const reach = fade[side];
    if (reach <= 0) continue;
    const g =
      side === 'top'
        ? ctx.createLinearGradient(0, 0, 0, h * reach)
        : side === 'bottom'
          ? ctx.createLinearGradient(0, h, 0, h * (1 - reach))
          : side === 'left'
            ? ctx.createLinearGradient(0, 0, w * reach, 0)
            : ctx.createLinearGradient(w, 0, w * (1 - reach), 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = 'source-over';
}

export function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** The sticker outline around what `source` holds (see strokeParams). */
function addStroke(
  source: HTMLCanvasElement,
  stroke: PictureStroke,
  unit: number,
): { canvas: HTMLCanvasElement; offset: number } {
  const { sigma, slope, intercept, pad } = strokeParams(stroke.width * unit);
  const out = makeCanvas(source.width + 2 * pad, source.height + 2 * pad);
  const ctx = out.canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.filter = `blur(${sigma}px)`;
  ctx.drawImage(source, pad, pad);
  ctx.filter = 'none';
  const image = ctx.getImageData(0, 0, out.canvas.width, out.canvas.height);
  const d = image.data;
  const [r, g, b] = hexToRgb(stroke.color);
  for (let i = 0; i < d.length; i += 4) {
    const a = slope * (d[i + 3]! / 255) + intercept;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
  }
  ctx.putImageData(image, 0, 0);
  ctx.drawImage(source, pad, pad);
  return { canvas: out.canvas, offset: pad };
}

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [255, 255, 255] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/**
 * Adds the sticker outline, then the glow, then the shadow (cast by all of it), around
 * what `source` holds. Returns a bigger canvas when needed; `offset` is where the
 * source's top-left sits in it.
 */
export function addOutline(
  original: HTMLCanvasElement,
  { glow, shadow, stroke }: Pick<PictureEffects, 'glow' | 'shadow' | 'stroke'>,
  unit: number,
): { canvas: HTMLCanvasElement; offset: number } {
  const stroked = hasStroke(stroke) ? addStroke(original, stroke, unit) : null;
  const source = stroked?.canvas ?? original;
  const base = stroked?.offset ?? 0;
  const glowOn = glow.strength > 0;
  const shadowOn = shadow.strength > 0;
  if (!glowOn && !shadowOn) return { canvas: source, offset: base };

  // Room for the blur (3 sigma = 1.5 × blur radius) and the shadow offset.
  const m = Math.ceil(
    ((glowOn ? glow.size * 1.5 : 0) + (shadowOn ? shadow.blur * 1.5 + shadow.distance : 0)) * unit,
  );
  const w = source.width + 2 * m;
  const h = source.height + 2 * m;
  let current = source;
  let offset = 0; // where the source's top-left sits inside `current`

  if (glowOn) {
    const next = makeCanvas(w, h);
    next.ctx.shadowColor = hexToRgba(glow.color, glow.strength);
    next.ctx.shadowBlur = glow.size * unit;
    next.ctx.drawImage(current, m - offset, m - offset);
    current = next.canvas;
    offset = m;
  }
  if (shadowOn) {
    const next = makeCanvas(w, h);
    next.ctx.shadowColor = shadowColor(shadow.strength);
    next.ctx.shadowBlur = shadow.blur * unit;
    next.ctx.shadowOffsetX = shadow.distance * unit;
    next.ctx.shadowOffsetY = shadow.distance * unit;
    next.ctx.drawImage(current, m - offset, m - offset);
    current = next.canvas;
    offset = m;
  }
  return { canvas: current, offset: offset + base };
}

export const hasOutline = (e: Pick<PictureEffects, 'glow' | 'shadow' | 'stroke'>): boolean =>
  e.glow.strength > 0 || e.shadow.strength > 0 || hasStroke(e.stroke);

export const hasEffects = (e: PictureEffects): boolean =>
  e.border.width > 0 || hasFade(e.fade) || hasAdjust(e.adjust) || hasOutline(e);

/** A sticker drawn with all its effects, and where its top-left goes relative to its centre. */
export interface StickerLayer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
}

/** Rendered layers per sticker object (stickers don't change between video frames). */
const cache = new WeakMap<
  StickerElement,
  { unit: number; image: CanvasImageSource; layer: StickerLayer }
>();

/** Draws a sticker with its effects on its own canvas, in the sticker's own (unrotated) frame. */
export function renderStickerLayer(
  sticker: StickerElement,
  image: CanvasImageSource,
  unit: number,
): StickerLayer {
  const hit = cache.get(sticker);
  if (hit && hit.unit === unit && hit.image === image) return hit.layer;

  const w = Math.max(1, Math.round(sticker.width * unit));
  const h = Math.max(1, Math.round(stickerHeight(sticker) * unit));
  const { crop, naturalWidth: nw, naturalHeight: nh } = sticker;

  const base = makeCanvas(w, h);
  base.ctx.imageSmoothingQuality = 'high';
  clipToShape(base.ctx, sticker, w, h);
  if (sticker.flipX) {
    base.ctx.translate(w, 0);
    base.ctx.scale(-1, 1);
  }
  base.ctx.drawImage(image, crop.x * nw, crop.y * nh, crop.w * nw, crop.h * nh, 0, 0, w, h);
  base.ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (hasAdjust(sticker.adjust)) applyAdjust(base.ctx, w, h, sticker.adjust, unit);
  if (hasFade(sticker.fade)) applyFade(base.ctx, w, h, sticker.fade);
  // The border isn't faded: it's drawn after the fade, just inside the shape's edge.
  strokeShapeBorder(
    base.ctx,
    shapePath(sticker.shape, w, h, sticker.points),
    sticker.border.width * unit,
    sticker.border.color,
  );

  const outlined = addOutline(base.canvas, sticker, unit);
  const layer = {
    canvas: outlined.canvas,
    x: -w / 2 - outlined.offset,
    y: -h / 2 - outlined.offset,
  };

  cache.set(sticker, { unit, image, layer });
  return layer;
}
