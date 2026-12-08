/**
 * Object removal on the device: fills a painted area of a picture with background
 * that matches its surroundings, using MI-GAN (see constants/inpaintModel.ts) with
 * onnxruntime-web. Loaded on demand, so neither the runtime nor the model is downloaded
 * until someone uses it.
 *
 * The model's "pipeline" export takes the whole picture (uint8 RGB, NCHW, input
 * "image") and a mask (uint8, "mask": 255 = keep, 0 = fill) at any size, and returns
 * the filled picture ("result", same layout).
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import {
  INPAINT_MODEL_BYTES,
  INPAINT_MODEL_CACHE,
  INPAINT_MODEL_URL,
} from '@/constants/inpaintModel';
import { downloadModel } from './modelDownload';

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };

let model: Promise<ArrayBuffer> | null = null;
let session: Promise<ort.InferenceSession> | null = null;
/** Set when the GPU couldn't run it: the processor is used from then on. */
let processorOnly = !('gpu' in navigator);

function loadSession(onProgress: (fraction: number) => void): Promise<ort.InferenceSession> {
  model ??= downloadModel(
    INPAINT_MODEL_URL,
    INPAINT_MODEL_CACHE,
    INPAINT_MODEL_BYTES,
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
export function unloadInpaintModel(): void {
  model = null;
  session = null;
}

/**
 * Returns `picture` with the areas painted on `mask` (same size; any opaque pixel means
 * "remove this") filled in. The result is opaque and the same size as the picture.
 */
export async function fillPainted(
  picture: HTMLCanvasElement,
  mask: HTMLCanvasElement,
  onProgress: (fraction: number) => void,
): Promise<HTMLCanvasElement> {
  const w = picture.width;
  const h = picture.height;
  const plane = w * h;
  const rgba = picture
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(0, 0, w, h).data;
  const painted = mask
    .getContext('2d', { willReadFrequently: true })!
    .getImageData(0, 0, w, h).data;
  const image = new Uint8Array(plane * 3);
  const keep = new Uint8Array(plane);
  for (let p = 0; p < plane; p++) {
    image[p] = rgba[p * 4]!;
    image[plane + p] = rgba[p * 4 + 1]!;
    image[plane * 2 + p] = rgba[p * 4 + 2]!;
    keep[p] = painted[p * 4 + 3]! > 16 ? 0 : 255;
  }

  const run = async () => {
    const s = await loadSession(onProgress);
    const out = await s.run({
      image: new ort.Tensor('uint8', image, [1, 3, h, w]),
      mask: new ort.Tensor('uint8', keep, [1, 1, h, w]),
    });
    const result = out.result!;
    const data = (await result.getData()) as Uint8Array;
    Object.values(out).forEach((t) => t.dispose());
    return data;
  };

  let data: Uint8Array;
  try {
    data = await run();
  } catch (error) {
    if (processorOnly) throw error;
    // The GPU started it but couldn't run it: once more on the processor.
    processorOnly = true;
    session = null;
    data = await run();
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const filled = ctx.createImageData(w, h);
  for (let p = 0; p < plane; p++) {
    filled.data[p * 4] = data[p]!;
    filled.data[p * 4 + 1] = data[plane + p]!;
    filled.data[p * 4 + 2] = data[plane * 2 + p]!;
    filled.data[p * 4 + 3] = 255;
  }
  ctx.putImageData(filled, 0, 0);
  return canvas;
}
