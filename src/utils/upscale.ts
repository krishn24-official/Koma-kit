/**
 * Upscale on the device: makes a picture larger and sharper with Real-ESRGAN
 * animevideov3 (see constants/upscaleModel.ts) and onnxruntime-web. Loaded on demand,
 * so neither the runtime nor the model is downloaded until someone uses it.
 *
 * The model takes float RGB 0–1 (NCHW, input "input") at any size and returns it 4×
 * larger ("output"). The picture is worked on in tiles with some overlap, so phones
 * don't run out of memory and there are no seams; 2× is the 4× result made smaller,
 * which looks better than running at 2× directly.
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import {
  UPSCALE_MODEL_BYTES,
  UPSCALE_MODEL_CACHE,
  UPSCALE_MODEL_URL,
} from '@/constants/upscaleModel';
import { MAX_UPSCALE_INPUT_SIDE, upscaledSize } from './upscaleSize';
import { downloadModel } from './modelDownload';

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };

/**
 * Tile size (before upscaling) and how much is added around it for context. On the
 * processor each tile runs on the page's own thread, so they're smaller there: a big
 * one takes seconds and the browser would call the page unresponsive.
 */
const TILE = 192;
const PROCESSOR_TILE = 64;
const PAD = 12;
const MODEL_SCALE = 4;

let model: Promise<ArrayBuffer> | null = null;
let session: Promise<ort.InferenceSession> | null = null;
/** Set when the GPU couldn't run it: the processor is used from then on. */
let processorOnly = !('gpu' in navigator);

function loadSession(onProgress: (fraction: number) => void): Promise<ort.InferenceSession> {
  model ??= downloadModel(
    UPSCALE_MODEL_URL,
    UPSCALE_MODEL_CACHE,
    UPSCALE_MODEL_BYTES,
    onProgress,
  ).catch((error: unknown) => {
    model = null;
    throw error;
  });
  session ??= (async () => {
    const bytes = await model!;
    if (!processorOnly) {
      try {
        return await ort.InferenceSession.create(bytes, {
          executionProviders: ['webgpu', 'wasm'],
          graphOptimizationLevel: 'all',
        });
      } catch {
        processorOnly = true;
      }
    }
    return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
  })().catch((error: unknown) => {
    session = null;
    throw error;
  });
  return session;
}

/** Forgets the loaded model (after the saved copy is deleted). */
export function unloadUpscaleModel(): void {
  model = null;
  session = null;
}

/**
 * Fully transparent pixels read back as black, which the model would smear into the
 * edges of a cut-out as a dark fringe. This spreads the nearby colors into them first
 * (only a few pixels deep, which is all the model looks at).
 */
function bleedIntoTransparent(rgba: Uint8ClampedArray, w: number, h: number): boolean {
  const filled = new Uint8Array(w * h);
  let anyTransparent = false;
  for (let p = 0; p < w * h; p++) {
    if (rgba[p * 4 + 3]! > 0) filled[p] = 1;
    if (rgba[p * 4 + 3]! < 255) anyTransparent = true;
  }
  if (!anyTransparent) return false;
  for (let pass = 0; pass < 8; pass++) {
    const next: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (filled[p]) continue;
        const from =
          x > 0 && filled[p - 1]
            ? p - 1
            : x < w - 1 && filled[p + 1]
              ? p + 1
              : y > 0 && filled[p - w]
                ? p - w
                : y < h - 1 && filled[p + w]
                  ? p + w
                  : -1;
        if (from < 0) continue;
        rgba[p * 4] = rgba[from * 4]!;
        rgba[p * 4 + 1] = rgba[from * 4 + 1]!;
        rgba[p * 4 + 2] = rgba[from * 4 + 2]!;
        next.push(p);
      }
    }
    if (next.length === 0) break;
    for (const p of next) filled[p] = 1;
  }
  return true;
}

/** Waits for the browser's next turn (a resolved promise alone doesn't let it draw). */
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export type UpscaleProgress =
  { step: 'download'; progress: number } | { step: 'run'; progress: number };

/**
 * Returns `picture` (`w`×`h`) `scale` times larger, sharpened by the model; at most
 * MAX_UPSCALE_SIDE on its longest side (see upscaledSize). Transparency is kept.
 */
export async function upscalePicture(
  picture: CanvasImageSource,
  w: number,
  h: number,
  scale: number,
  onProgress: (progress: UpscaleProgress) => void,
): Promise<HTMLCanvasElement> {
  const out = upscaledSize(w, h, scale);

  // What the model works on: the picture, made smaller first if it's very large.
  const k = Math.min(1, MAX_UPSCALE_INPUT_SIDE / Math.max(w, h));
  const iw = Math.max(1, Math.round(w * k));
  const ih = Math.max(1, Math.round(h * k));
  const input = document.createElement('canvas');
  input.width = iw;
  input.height = ih;
  const inputCtx = input.getContext('2d', { willReadFrequently: true })!;
  inputCtx.imageSmoothingQuality = 'high';
  inputCtx.drawImage(picture, 0, 0, iw, ih);
  const rgba = inputCtx.getImageData(0, 0, iw, ih).data;
  const transparent = bleedIntoTransparent(rgba, iw, ih);

  const s = await loadSession((progress) => onProgress({ step: 'download', progress }));
  onProgress({ step: 'run', progress: 0 });
  await nextTask();
  const tile = processorOnly ? PROCESSOR_TILE : TILE;

  const big = document.createElement('canvas');
  big.width = iw * MODEL_SCALE;
  big.height = ih * MODEL_SCALE;
  const bigCtx = big.getContext('2d')!;

  // Every tile is the same size (moved inward at the edges), so the GPU doesn't have
  // to prepare the model again for each new shape.
  const winW = Math.min(tile + PAD * 2, iw);
  const winH = Math.min(tile + PAD * 2, ih);
  const tiles: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let y0 = 0; y0 < ih; y0 += tile) {
    for (let x0 = 0; x0 < iw; x0 += tile) {
      tiles.push({ x0, y0, x1: Math.min(iw, x0 + tile), y1: Math.min(ih, y0 + tile) });
    }
  }
  const plane = winW * winH;
  const data = new Float32Array(plane * 3);

  for (let t = 0; t < tiles.length; t++) {
    const { x0, y0, x1, y1 } = tiles[t]!;
    const sx = Math.max(0, Math.min(x0 - PAD, iw - winW));
    const sy = Math.max(0, Math.min(y0 - PAD, ih - winH));
    for (let y = 0; y < winH; y++) {
      for (let x = 0; x < winW; x++) {
        const from = ((sy + y) * iw + sx + x) * 4;
        const p = y * winW + x;
        data[p] = rgba[from]! / 255;
        data[plane + p] = rgba[from + 1]! / 255;
        data[plane * 2 + p] = rgba[from + 2]! / 255;
      }
    }

    const run = async () => {
      const result = await s.run({
        input: new ort.Tensor('float32', data, [1, 3, winH, winW]),
      });
      const values = (await result.output!.getData()) as Float32Array;
      Object.values(result).forEach((tensor) => tensor.dispose());
      return values;
    };
    let values: Float32Array;
    try {
      values = await run();
    } catch (error) {
      if (processorOnly) throw error;
      // The GPU started it but couldn't run it: again from the start on the processor,
      // in its smaller tiles.
      processorOnly = true;
      session = null;
      big.width = 0; // frees its memory right away
      return upscalePicture(picture, w, h, scale, onProgress);
    }

    // Keep only this tile's part of the result (the padding was just for context).
    const ow = winW * MODEL_SCALE;
    const outPlane = ow * winH * MODEL_SCALE;
    const tw = (x1 - x0) * MODEL_SCALE;
    const th = (y1 - y0) * MODEL_SCALE;
    const ox = (x0 - sx) * MODEL_SCALE;
    const oy = (y0 - sy) * MODEL_SCALE;
    const part = bigCtx.createImageData(tw, th);
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        const from = (oy + y) * ow + ox + x;
        const to = (y * tw + x) * 4;
        part.data[to] = values[from]! * 255;
        part.data[to + 1] = values[outPlane + from]! * 255;
        part.data[to + 2] = values[outPlane * 2 + from]! * 255;
        part.data[to + 3] = 255;
      }
    }
    bigCtx.putImageData(part, x0 * MODEL_SCALE, y0 * MODEL_SCALE);
    onProgress({ step: 'run', progress: (t + 1) / tiles.length });
    // Lets the page draw the progress and answer taps between tiles.
    await nextTask();
  }

  let result = big;
  if (big.width !== out.w || big.height !== out.h) {
    result = document.createElement('canvas');
    result.width = out.w;
    result.height = out.h;
    const ctx = result.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(big, 0, 0, out.w, out.h);
    big.width = 0; // frees its memory right away
  }
  if (transparent) {
    // The same see-through parts as the original, smoothly enlarged.
    const ctx = result.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(picture, 0, 0, out.w, out.h);
    ctx.globalCompositeOperation = 'source-over';
  }
  return result;
}
