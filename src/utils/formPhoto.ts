/**
 * Photos and signatures for online forms (job and exam applications): a JPG of an exact
 * printed size (e.g. 3.6 × 5 cm) whose file size lands in a range (e.g. 10–15 KB).
 *
 * The picture is framed (moved and zoomed by the user), drawn at the pixel size the
 * centimetres need at the chosen DPI, then saved at the best JPG quality that stays
 * under the largest size allowed. The DPI is written into the file, so it prints and
 * reads as the right size in centimetres.
 */
import { canvasToBlob } from './download';

export type FormKind = 'photo' | 'signature' | 'custom';
export type SizeUnit = 'cm' | 'px';

export interface FormSpec {
  /** Width and height in `unit`. */
  width: number;
  height: number;
  unit: SizeUnit;
  /** Dots per inch: pixels for centimetres, and written into the file. */
  dpi: number;
  minKb: number;
  maxKb: number;
}

export const FORM_PRESETS: Record<Exclude<FormKind, 'custom'>, FormSpec> = {
  photo: { width: 3.6, height: 5, unit: 'cm', dpi: 200, minKb: 10, maxKb: 15 },
  signature: { width: 7.5, height: 2.5, unit: 'cm', dpi: 200, minKb: 10, maxKb: 15 },
};

/** How the picture sits in the frame: zoom (1 = just fills it) and a move, in frame widths/heights. */
export interface Framing {
  zoom: number;
  x: number;
  y: number;
}

export const START_FRAMING: Framing = { zoom: 1, x: 0, y: 0 };

const CM_PER_INCH = 2.54;
/** Biggest side drawn, in pixels: forms never need more, and it keeps saving quick. */
const MOST_PX = 2400;

/** Pixel size for a spec. */
export function pixelSize(spec: FormSpec): { width: number; height: number } {
  const px = (v: number) => (spec.unit === 'px' ? v : (v / CM_PER_INCH) * spec.dpi);
  return {
    width: Math.max(16, Math.min(MOST_PX, Math.round(px(spec.width)))),
    height: Math.max(16, Math.min(MOST_PX, Math.round(px(spec.height)))),
  };
}

/** The picture, ready to draw: for a signature, also the part with ink on it. */
export interface FormSource {
  image: ImageBitmap;
  /** Part of the picture to fit in the frame (the whole picture for a photo). */
  area: { x: number; y: number; w: number; h: number };
}

/** Lightness (0–255) of every pixel of a small copy, with the copy's size. */
function lightness(image: ImageBitmap, most = 400) {
  const scale = Math.min(1, most / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale));
  const h = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const light = new Uint8Array(w * h);
  for (let i = 0; i < light.length; i++) {
    light[i] = (data[i * 4]! * 0.299 + data[i * 4 + 1]! * 0.587 + data[i * 4 + 2]! * 0.114) | 0;
  }
  return { light, w, h, scale };
}

/** The lightness `share` of the way up the sorted values (e.g. 0.5 = the middle one). */
function percentile(values: Uint8Array, share: number): number {
  const counts = new Uint32Array(256);
  for (const v of values) counts[v]!++;
  const target = values.length * share;
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += counts[v]!;
    if (seen >= target) return v;
  }
  return 255;
}

/** Paper and ink lightness of a scanned signature. */
function paperAndInk(light: Uint8Array) {
  const paper = Math.max(percentile(light, 0.6), 60);
  const ink = Math.min(percentile(light, 0.01), paper - 40);
  return { paper, ink };
}

/**
 * Opens a picture. For a signature, `area` is the signed part with a little margin, so
 * the signature fills the frame however much paper is around it.
 */
export async function openFormPicture(file: File, kind: FormKind): Promise<FormSource> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const whole = { x: 0, y: 0, w: image.width, h: image.height };
  if (kind !== 'signature') return { image, area: whole };

  const { light, w, h, scale } = lightness(image);
  const { paper, ink } = paperAndInk(light);
  const cut = ink + (paper - ink) * 0.5;
  let left = w;
  let right = -1;
  let top = h;
  let bottom = -1;
  // Ignore a thin border (scanner edges and shadows).
  const edge = Math.round(Math.min(w, h) * 0.02);
  for (let y = edge; y < h - edge; y++) {
    for (let x = edge; x < w - edge; x++) {
      if (light[y * w + x]! < cut) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < left || bottom < top) return { image, area: whole };
  const marginX = (right - left) * 0.08 + 2;
  const marginY = (bottom - top) * 0.15 + 2;
  const x0 = Math.max(0, left - marginX) / scale;
  const y0 = Math.max(0, top - marginY) / scale;
  const x1 = Math.min(w, right + 1 + marginX) / scale;
  const y1 = Math.min(h, bottom + 1 + marginY) / scale;
  return { image, area: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } };
}

/** Largest move (in frame widths/heights, each way) that leaves no gaps in a filled frame. */
export function moveRoom(
  source: FormSource,
  kind: FormKind,
  frame: { width: number; height: number },
  zoom: number,
) {
  const { w, h } = source.area;
  const fill = kind === 'signature' ? Math.min : Math.max;
  const scale = fill(frame.width / w, frame.height / h) * zoom;
  const overX = (w * scale - frame.width) / frame.width;
  const overY = (h * scale - frame.height) / frame.height;
  // A picture smaller than the frame can move anywhere inside it.
  return { x: Math.abs(overX) / 2, y: Math.abs(overY) / 2 };
}

/**
 * Draws the framed picture at `width` × `height` pixels on white. A photo fills the
 * frame; a signature fits inside it. `clean` turns a signature's paper white and its
 * ink darker.
 */
export function drawFormPicture(
  source: FormSource,
  kind: FormKind,
  framing: Framing,
  width: number,
  height: number,
  clean: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: clean })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';

  const { area } = source;
  const fill = kind === 'signature' ? Math.min : Math.max;
  const scale = fill(width / area.w, height / area.h) * framing.zoom;
  const drawW = area.w * scale;
  const drawH = area.h * scale;
  const left = (width - drawW) / 2 + framing.x * width;
  const top = (height - drawH) / 2 + framing.y * height;
  ctx.drawImage(source.image, area.x, area.y, area.w, area.h, left, top, drawW, drawH);

  if (clean && kind === 'signature') cleanPaper(ctx, width, height);
  return canvas;
}

/** White paper, darker ink (keeps the ink's colour, e.g. blue). */
function cleanPaper(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const light = new Uint8Array(width * height);
  for (let i = 0; i < light.length; i++) {
    light[i] = (data[i * 4]! * 0.299 + data[i * 4 + 1]! * 0.587 + data[i * 4 + 2]! * 0.114) | 0;
  }
  const { paper, ink } = paperAndInk(light);
  const span = Math.max(1, paper - ink);
  for (let i = 0; i < light.length; i++) {
    const t = Math.min(1, Math.max(0, (light[i]! - ink) / span));
    // 0 = ink, 1 = paper; a smooth step between keeps the strokes' edges soft.
    const s = t < 0.45 ? 0 : t > 0.8 ? 1 : ((t - 0.45) / 0.35) ** 2 * (3 - 2 * ((t - 0.45) / 0.35));
    for (let c = 0; c < 3; c++) {
      const v = data[i * 4 + c]!;
      data[i * 4 + c] = Math.round(255 * s + v * 0.75 * (1 - s));
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Writes the DPI into a JPG's JFIF header (adding the header if the file has none). */
function withDpi(bytes: Uint8Array, dpiX: number, dpiY: number): Uint8Array {
  const hasJfif =
    bytes[2] === 0xff &&
    bytes[3] === 0xe0 &&
    String.fromCharCode(...bytes.slice(6, 11)) === 'JFIF\0';
  if (hasJfif) {
    const out = bytes.slice();
    out[13] = 1; // dots per inch
    out[14] = dpiX >> 8;
    out[15] = dpiX & 0xff;
    out[16] = dpiY >> 8;
    out[17] = dpiY & 0xff;
    return out;
  }
  const app0 = [
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x01,
    dpiX >> 8,
    dpiX & 0xff,
    dpiY >> 8,
    dpiY & 0xff,
    0x00,
    0x00,
  ];
  const out = new Uint8Array(bytes.length + app0.length);
  out.set(bytes.subarray(0, 2));
  out.set(app0, 2);
  out.set(bytes.subarray(2), 2 + app0.length);
  return out;
}

/**
 * Makes a JPG at least `bytes` long by adding a comment block after its header (a
 * valid part of a JPG that viewers ignore). Only used when even the best quality of a
 * plain picture (e.g. a signature on white) is smaller than a form's minimum.
 */
function paddedTo(jpg: Uint8Array, bytes: number): Uint8Array {
  let missing = bytes - jpg.length;
  if (missing <= 0) return jpg;
  // After the JFIF header (FFD8 + APP0) if there is one.
  const at = jpg[3] === 0xe0 ? 4 + ((jpg[4]! << 8) | jpg[5]!) : 2;
  const blocks: number[] = [];
  while (missing > 0) {
    const body = Math.min(65533, Math.max(1, missing - 4));
    blocks.push(body);
    missing -= body + 4;
  }
  const extra = blocks.reduce((sum, b) => sum + b + 4, 0);
  const out = new Uint8Array(jpg.length + extra);
  out.set(jpg.subarray(0, at));
  let p = at;
  for (const body of blocks) {
    const length = body + 2;
    out[p++] = 0xff;
    out[p++] = 0xfe;
    out[p++] = length >> 8;
    out[p++] = length & 0xff;
    out.fill(0x20, p, p + body);
    p += body;
  }
  out.set(jpg.subarray(at), p);
  return out;
}

export interface FormResult {
  blob: Blob;
  width: number;
  height: number;
  /** JPG quality used, 0–1. */
  quality: number;
  /** DPI written into the file. */
  dpi: number;
  /** Size in centimetres at that DPI. */
  widthCm: number;
  heightCm: number;
  /** Fewer pixels than asked for: even the lowest quality was over the largest size. */
  shrunk: boolean;
  /** Filler was added to reach the smallest size. */
  padded: boolean;
}

const LOW_Q = 0.25;
const HIGH_Q = 0.95;

/**
 * Saves the framed picture as a JPG between `spec.minKb` and `spec.maxKb` (best quality
 * that fits). Too big even at low quality: fewer pixels. Too small even at top quality
 * (very plain pictures): filler, so the form accepts it.
 */
export async function makeFormJpg(
  draw: (width: number, height: number) => HTMLCanvasElement,
  spec: FormSpec,
): Promise<FormResult> {
  const target = pixelSize(spec);
  const maxBytes = Math.max(1, spec.maxKb) * 1024;
  const minBytes = Math.min(spec.minKb, spec.maxKb) * 1024;
  const widthCm = spec.unit === 'cm' ? spec.width : (target.width / spec.dpi) * CM_PER_INCH;
  const heightCm = spec.unit === 'cm' ? spec.height : (target.height / spec.dpi) * CM_PER_INCH;

  let scale = 1;
  for (let attempt = 0; attempt < 12; attempt++) {
    const width = Math.max(16, Math.round(target.width * scale));
    const height = Math.max(16, Math.round(target.height * scale));
    const canvas = draw(width, height);
    const encode = async (q: number) =>
      new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', q)).arrayBuffer());

    let best: Uint8Array | null = null;
    let quality = HIGH_Q;
    const top = await encode(HIGH_Q);
    if (top.length <= maxBytes) best = top;
    else {
      let lo = LOW_Q;
      let hi = HIGH_Q;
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

    if (!best) {
      // Too big even at low quality: fewer pixels.
      scale *= 0.85;
      continue;
    }
    const dpiX = Math.round((width / widthCm) * CM_PER_INCH);
    const dpiY = Math.round((height / heightCm) * CM_PER_INCH);
    let bytes = withDpi(best, dpiX, dpiY);
    const padded = bytes.length < minBytes;
    if (padded) bytes = paddedTo(bytes, minBytes + 64);
    return {
      blob: new Blob([bytes], { type: 'image/jpeg' }),
      width,
      height,
      quality,
      dpi: dpiX,
      widthCm,
      heightCm,
      shrunk: scale < 1,
      padded,
    };
  }
  throw new Error('Could not make the picture small enough');
}
