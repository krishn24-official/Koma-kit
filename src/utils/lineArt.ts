/**
 * Line art / sketch: turns a picture into a drawing, on the device with no download.
 *
 * - Pencil: the classic "color dodge" sketch. Each pixel is divided by a blurred copy
 *   of the picture, so flat areas turn white paper and edges stay as soft graphite
 *   strokes, darker where the edge is stronger.
 * - Ink: clean lines from the difference of two blurs (XDoG): where the picture gets
 *   darker across an edge, a black line is drawn with a crisp but smooth edge.
 *
 * "Color" mixes the picture's own colors back under the lines (0 = black and white).
 * Every size is a share of the picture's long side, so a small preview and the
 * full-size result look the same. Transparency is kept.
 */

export type SketchStyle = 'pencil' | 'ink';

export interface LineArtSettings {
  style: SketchStyle;
  /** Line width as a share of the long side (about 0.0005–0.004). */
  detail: number;
  /** 0–1: lighter to darker lines. */
  strength: number;
  /** 0–1: how much of the picture's color shows under the lines. */
  color: number;
}

export const DEFAULT_LINE_ART: LineArtSettings = {
  style: 'ink',
  detail: 0.0015,
  strength: 0.5,
  color: 0,
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * The picture's gray (0–1), optionally blurred by `sigma` px, as an array. The blur
 * works on a copy with the edge pixels repeated outwards, so the picture's border
 * isn't mistaken for an edge.
 */
function grayPlane(source: CanvasImageSource, w: number, h: number, sigma: number) {
  const pad = sigma > 0.05 ? Math.ceil(sigma * 3) : 0;
  const canvas = document.createElement('canvas');
  canvas.width = w + pad * 2;
  canvas.height = h + pad * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // White under the picture, so transparent parts count as paper, not black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, pad, pad, w, h);
  if (pad > 0) {
    // Stretch the outermost row/column of pixels over the padding (corners too).
    const copy = (
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx: number,
      dy: number,
      dw: number,
      dh: number,
    ) => ctx.drawImage(canvas, sx, sy, sw, sh, dx, dy, dw, dh);
    copy(pad, pad, w, 1, pad, 0, w, pad);
    copy(pad, pad + h - 1, w, 1, pad, pad + h, w, pad);
    copy(pad, 0, 1, h + pad * 2, 0, 0, pad, h + pad * 2);
    copy(pad + w - 1, 0, 1, h + pad * 2, pad + w, 0, pad, h + pad * 2);
  }
  const plane = document.createElement('canvas');
  plane.width = canvas.width;
  plane.height = canvas.height;
  const pctx = plane.getContext('2d', { willReadFrequently: true })!;
  pctx.filter = pad > 0 ? `grayscale(1) blur(${sigma.toFixed(2)}px)` : 'grayscale(1)';
  pctx.drawImage(canvas, 0, 0);
  const data = pctx.getImageData(pad, pad, w, h).data;
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4]! / 255;
  return out;
}

/**
 * Clean ink lines along the picture's edges (XDoG): how light each pixel is, 1 = paper,
 * 0 = full black. `detail` is the line width as a share of the long side; `strength`
 * (0–1) turns fainter edges into lines too.
 */
export function inkLines(
  source: CanvasImageSource,
  w: number,
  h: number,
  detail: number,
  strength: number,
): Float32Array {
  const sigma = Math.max(0.3, Math.max(w, h) * detail);
  const fine = grayPlane(source, w, h, sigma);
  const wide = grayPlane(source, w, h, sigma * 1.6);
  // Smaller threshold = more (and fainter) edges become lines.
  const threshold = 0.035 - strength * 0.03;
  const sharpness = 60;
  const tone = new Float32Array(w * h);
  for (let i = 0; i < tone.length; i++) {
    // Negative where this side of an edge is darker than its surroundings.
    const edge = fine[i]! - wide[i]!;
    const d = -edge - threshold;
    tone[i] = d <= 0 ? 1 : 1 - Math.tanh(d * sharpness);
  }
  return tone;
}

/** `source` (w × h) as line art, as a new canvas of the same size. */
export function lineArt(
  source: CanvasImageSource,
  w: number,
  h: number,
  settings: LineArtSettings,
): HTMLCanvasElement {
  const sigma = Math.max(0.3, Math.max(w, h) * settings.detail);

  // The picture itself (colors and transparency).
  const original = document.createElement('canvas');
  original.width = w;
  original.height = h;
  const octx = original.getContext('2d', { willReadFrequently: true })!;
  octx.drawImage(source, 0, 0, w, h);
  const pixels = octx.getImageData(0, 0, w, h);
  const px = pixels.data;

  /** How light each pixel's drawing is (1 = paper, 0 = full black). */
  const tone = new Float32Array(w * h);
  if (settings.style === 'pencil') {
    // A touch soft, so faint banding and noise don't turn into pencil streaks.
    const sharp = grayPlane(source, w, h, sigma * 0.4);
    const soft = grayPlane(source, w, h, sigma * 2.5);
    // Darker lines: the dodge result raised to a power.
    const power = 1 + settings.strength * 5;
    for (let i = 0; i < tone.length; i++) {
      const dodge = soft[i]! > 0.004 ? Math.min(1, sharp[i]! / soft[i]!) : 1;
      tone[i] = dodge ** power;
    }
  } else {
    tone.set(inkLines(source, w, h, settings.detail, settings.strength));
  }

  const mix = settings.color;
  for (let i = 0; i < tone.length; i++) {
    const p = i * 4;
    if (px[p + 3] === 0) continue;
    const t = clamp01(tone[i]!);
    // Paper: white, or the picture's color lightened a little (like a watercolor wash).
    for (let c = 0; c < 3; c++) {
      const paper = 255 - (255 - px[p + c]!) * mix * 0.85;
      px[p + c] = Math.round(paper * t);
    }
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.putImageData(pixels, 0, 0);
  return out;
}
