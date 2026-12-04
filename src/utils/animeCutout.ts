/**
 * Automatic background removal for anime characters, on the device.
 *
 * Uses skytnt's anime-segmentation model (ISNet, Apache-2.0,
 * https://huggingface.co/skytnt/anime-seg) with onnxruntime-web: WebGPU when the
 * browser has it, WebAssembly otherwise. Loaded on demand (dynamic import), so neither
 * the runtime nor the model is downloaded until someone uses it. The model (176 MB) is
 * downloaded once and kept in the browser's Cache Storage.
 *
 * Input and output follow the model author's own code: the picture is fitted into
 * 1024 × 1024 (centred, black padding), RGB scaled to 0–1, NCHW, input "img"; the output
 * is a 1024 × 1024 mask (0–1) used as the picture's transparency.
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { CUTOUT_MODEL_BYTES, CUTOUT_MODEL_CACHE, CUTOUT_MODEL_URL } from '@/constants/cutoutModel';

const MODEL_URL = CUTOUT_MODEL_URL;
const SIZE = 1024;

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };

let session: Promise<ort.InferenceSession> | null = null;

/** Forgets the started model (after the saved copy is deleted). */
export function unloadModel(): void {
  session = null;
}

async function downloadModel(onProgress: (fraction: number) => void): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CUTOUT_MODEL_CACHE);
    const saved = await cache.match(MODEL_URL);
    if (saved) {
      onProgress(1);
      return await saved.arrayBuffer();
    }
  } catch {
    // No Cache Storage (e.g. private mode): download every time.
  }

  const response = await fetch(MODEL_URL);
  if (!response.ok || !response.body) throw new Error("Couldn't download the cut-out model");
  const total = Number(response.headers.get('content-length')) || CUTOUT_MODEL_BYTES;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(Math.min(1, received / total));
  }
  const blob = new Blob(chunks as BlobPart[]);
  if (cache) {
    await cache
      .put(
        MODEL_URL,
        new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }),
      )
      .catch(() => undefined); // out of space: works now, downloads again next time
  }
  return blob.arrayBuffer();
}

/** Downloads (first time) and starts the model; later calls reuse it. */
export function loadModel(onProgress: (fraction: number) => void): Promise<ort.InferenceSession> {
  session ??= (async () => {
    const model = await downloadModel(onProgress);
    const webgpu = 'gpu' in navigator;
    try {
      return await ort.InferenceSession.create(model, {
        executionProviders: webgpu ? ['webgpu', 'wasm'] : ['wasm'],
        graphOptimizationLevel: 'all',
      });
    } catch (error) {
      if (!webgpu) throw error;
      // A GPU that can't run it: fall back to the processor.
      return ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
    }
  })().catch((error: unknown) => {
    session = null; // let a later try start over
    throw error;
  });
  return session;
}

/**
 * Cuts the character out of `image`: returns a canvas (at most `maxSide` on its longest
 * side) with everything but the character transparent.
 */
export async function cutOutCharacter(
  image: HTMLImageElement,
  maxSide: number,
  onProgress: (fraction: number) => void,
): Promise<HTMLCanvasElement> {
  const model = await loadModel(onProgress);

  // Fit into SIZE × SIZE, centred on black (as the model was trained).
  const w0 = image.naturalWidth;
  const h0 = image.naturalHeight;
  const h = h0 > w0 ? SIZE : Math.round((SIZE * h0) / w0);
  const w = h0 > w0 ? Math.round((SIZE * w0) / h0) : SIZE;
  const left = Math.floor((SIZE - w) / 2);
  const top = Math.floor((SIZE - h) / 2);
  const square = document.createElement('canvas');
  square.width = SIZE;
  square.height = SIZE;
  const sq = square.getContext('2d', { willReadFrequently: true })!;
  sq.fillStyle = '#000';
  sq.fillRect(0, 0, SIZE, SIZE);
  sq.drawImage(image, left, top, w, h);
  const rgba = sq.getImageData(0, 0, SIZE, SIZE).data;

  const plane = SIZE * SIZE;
  const input = new Float32Array(plane * 3);
  for (let p = 0; p < plane; p++) {
    input[p] = rgba[p * 4]! / 255;
    input[plane + p] = rgba[p * 4 + 1]! / 255;
    input[plane * 2 + p] = rgba[p * 4 + 2]! / 255;
  }

  const outputs = await model.run({ img: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const mask = outputs[model.outputNames[0]!]!.data as Float32Array;

  // The mask of the picture's area, as a canvas (transparency = mask).
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskData = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = mask[(top + y) * SIZE + left + x]!;
      maskData.data[(y * w + x) * 4 + 3] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  maskCanvas.getContext('2d')!.putImageData(maskData, 0, 0);
  Object.values(outputs).forEach((t) => t.dispose());

  // The picture at output size, keeping only where the mask is (smoothly scaled up).
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(w0 * k));
  out.height = Math.max(1, Math.round(h0 * k));
  const ctx = out.getContext('2d')!;
  ctx.drawImage(image, 0, 0, out.width, out.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(maskCanvas, 0, 0, out.width, out.height);
  ctx.globalCompositeOperation = 'source-over';
  return out;
}
