/**
 * Automatic background removal on the device, with one of two ISNet models (see
 * constants/cutoutModel.ts): "anime" for anime and drawn characters, "general" for
 * photos (people, pets, objects).
 *
 * Runs with onnxruntime-web: WebGPU when the browser has it, WebAssembly otherwise.
 * Loaded on demand (dynamic import), so neither the runtime nor a model is downloaded
 * until someone uses it. Each model is downloaded once and kept in Cache Storage.
 *
 * Input and output follow each model's own reference code:
 * - anime (skytnt): the picture fitted into 1024 × 1024 (centred, black padding), RGB
 *   0–1, NCHW, input "img"; the output is a 1024 × 1024 mask (0–1).
 * - general (rembg): the picture stretched to 1024 × 1024, RGB divided by its brightest
 *   value, minus the ImageNet means (0.485, 0.456, 0.406), input "input_image"; the
 *   output "output_image" is stretched to 0–1 (its lowest to its highest value).
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { CUTOUT_MODELS, type CutoutKind } from '@/constants/cutoutModel';
import { downloadModel } from './modelDownload';

const SIZE = 1024;
const MEANS = [0.485, 0.456, 0.406] as const;

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };

const sessions: Partial<Record<CutoutKind, Promise<ort.InferenceSession>>> = {};

/** Forgets the started model (after the saved copy is deleted). */
export function unloadModel(kind: CutoutKind): void {
  delete sessions[kind];
}

/** Downloads (first time) and starts the model; later calls reuse it. */
export function loadModel(
  kind: CutoutKind,
  onProgress: (fraction: number) => void,
): Promise<ort.InferenceSession> {
  const { url, cache, bytes } = CUTOUT_MODELS[kind];
  sessions[kind] ??= (async () => {
    const model = await downloadModel(url, cache, bytes, onProgress);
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
    delete sessions[kind]; // let a later try start over
    throw error;
  });
  return sessions[kind];
}

/** Where the picture goes in the model's square, and the model's input for it. */
function prepare(kind: CutoutKind, image: CanvasImageSource, w0: number, h0: number) {
  // Anime: fitted and centred on black. General: stretched to fill the square.
  const fit = kind === 'anime';
  const w = !fit ? SIZE : h0 > w0 ? Math.round((SIZE * w0) / h0) : SIZE;
  const h = !fit ? SIZE : h0 > w0 ? SIZE : Math.round((SIZE * h0) / w0);
  const left = Math.floor((SIZE - w) / 2);
  const top = Math.floor((SIZE - h) / 2);
  const square = document.createElement('canvas');
  square.width = SIZE;
  square.height = SIZE;
  const sq = square.getContext('2d', { willReadFrequently: true })!;
  sq.fillStyle = '#000';
  sq.fillRect(0, 0, SIZE, SIZE);
  sq.imageSmoothingQuality = 'high';
  sq.drawImage(image, left, top, w, h);
  const rgba = sq.getImageData(0, 0, SIZE, SIZE).data;

  const plane = SIZE * SIZE;
  const input = new Float32Array(plane * 3);
  let brightest = 1;
  if (!fit) {
    for (let i = 0; i < rgba.length; i += 4) {
      brightest = Math.max(brightest, rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    }
  }
  const scale = fit ? 255 : brightest;
  const means = fit ? [0, 0, 0] : MEANS;
  for (let p = 0; p < plane; p++) {
    input[p] = rgba[p * 4]! / scale - means[0]!;
    input[plane + p] = rgba[p * 4 + 1]! / scale - means[1]!;
    input[plane * 2 + p] = rgba[p * 4 + 2]! / scale - means[2]!;
  }
  return { input, left, top, w, h };
}

/**
 * Removes the background of `image` with the `kind` model: returns a canvas (at most
 * `maxSide` on its longest side) with everything but the subject transparent.
 */
export async function cutOut(
  kind: CutoutKind,
  image: HTMLImageElement,
  maxSide: number,
  onProgress: (fraction: number) => void,
): Promise<HTMLCanvasElement> {
  const maskCanvas = await findMask(kind, image, image.naturalWidth, image.naturalHeight, onProgress);

  // The picture at output size, keeping only where the mask is (smoothly scaled up).
  const w0 = image.naturalWidth;
  const h0 = image.naturalHeight;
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

/**
 * Where the subject is in `image` (a picture, a video frame or a canvas, `w0` × `h0`
 * pixels): a canvas the model's size for it, see-through where there's no subject.
 * Scale it onto the picture to use it.
 */
export async function findMask(
  kind: CutoutKind,
  image: CanvasImageSource,
  w0: number,
  h0: number,
  onProgress: (fraction: number) => void,
): Promise<HTMLCanvasElement> {
  const model = await loadModel(kind, onProgress);
  const { input, left, top, w, h } = prepare(kind, image, w0, h0);
  const tensor = new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]);

  let mask: Float32Array;
  let low = 0;
  let range = 1;
  if (kind === 'anime') {
    const outputs = await model.run({ img: tensor });
    mask = (await outputs[model.outputNames[0]!]!.getData()) as Float32Array;
    Object.values(outputs).forEach((t) => t.dispose());
  } else {
    // Only the final mask (the model has several in-between outputs too).
    const outputs = await model.run({ input_image: tensor }, ['output_image']);
    mask = (await outputs.output_image!.getData()) as Float32Array;
    Object.values(outputs).forEach((t) => t.dispose());
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of mask) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    // A flat result means nothing was found: leave it (nearly) empty, not stretched.
    low = lo;
    range = hi - lo > 0.05 ? hi - lo : 1;
  }

  // The mask of the picture's area, as a canvas (transparency = mask).
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskData = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = (mask[(top + y) * SIZE + left + x]! - low) / range;
      maskData.data[(y * w + x) * 4 + 3] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
  }
  maskCanvas.getContext('2d')!.putImageData(maskData, 0, 0);
  return maskCanvas;
}

/** How much of the picture a cut-out keeps (0–1): almost nothing means nothing was found. */
export function keptShare(cutout: HTMLCanvasElement): number {
  const side = 64;
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(cutout, 0, 0, side, side);
  const data = ctx.getImageData(0, 0, side, side).data;
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! > 128) solid++;
  return solid / (side * side);
}
