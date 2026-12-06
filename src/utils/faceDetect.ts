/**
 * Finds anime faces in a picture, on the device (see constants/faceModel.ts), with
 * onnxruntime-web. Loaded on demand, like the other picture models.
 *
 * Follows the model author's own code (deepghs imgutils): the picture is stretched to
 * at most 640 px on its longest side, rounded up to multiples of 32, RGB 0–1, NCHW,
 * input "images". The output "output0" is [1, 5, N]: centre x, centre y, width, height
 * (in input pixels) and a score for each candidate; overlapping ones are merged.
 */
import * as ort from 'onnxruntime-web/webgpu';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { FACE_MODEL_BYTES, FACE_MODEL_CACHE, FACE_MODEL_URL } from '@/constants/faceModel';
import { downloadModel } from './modelDownload';

ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, window.location.href).href };

const MAX_SIDE = 640;
const ALIGN = 32;
/** The model author's best threshold for this version (highest F1). */
const MIN_SCORE = 0.278;
/** Candidates overlapping more than this are the same face. */
const SAME_FACE_IOU = 0.7;

/** A face, as fractions of the picture. */
export interface Face {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
}

let session: Promise<ort.InferenceSession> | null = null;
let processorOnly = !('gpu' in navigator);

function loadSession(onProgress: (fraction: number) => void): Promise<ort.InferenceSession> {
  session ??= (async () => {
    const bytes = await downloadModel(
      FACE_MODEL_URL,
      FACE_MODEL_CACHE,
      FACE_MODEL_BYTES,
      onProgress,
    );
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

/** Downloads (first time) and starts the model. */
export const loadFaceModel = (onProgress: (fraction: number) => void) =>
  loadSession(onProgress).then(() => undefined);

/** Forgets the loaded model (after the saved copy is deleted). */
export function unloadFaceModel(): void {
  session = null;
}

const iou = (a: Face, b: Face) => {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const both = x * y;
  return both / (a.w * a.h + b.w * b.h - both || 1);
};

/** The faces in `image`, best first. */
export async function findFaces(
  image: CanvasImageSource,
  width: number,
  height: number,
  onProgress: (fraction: number) => void = () => undefined,
): Promise<Face[]> {
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  const w = Math.max(ALIGN, Math.ceil((width * k) / ALIGN) * ALIGN);
  const h = Math.max(ALIGN, Math.ceil((height * k) / ALIGN) * ALIGN);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const plane = w * h;
  const input = new Float32Array(plane * 3);
  for (let p = 0; p < plane; p++) {
    input[p] = rgba[p * 4]! / 255;
    input[plane + p] = rgba[p * 4 + 1]! / 255;
    input[plane * 2 + p] = rgba[p * 4 + 2]! / 255;
  }

  const run = async () => {
    const s = await loadSession(onProgress);
    const out = await s.run({ images: new ort.Tensor('float32', input, [1, 3, h, w]) });
    const result = out.output0!;
    const data = (await result.getData()) as Float32Array;
    const n = result.dims[2]!;
    Object.values(out).forEach((t) => t.dispose());
    return { data, n };
  };
  let found: { data: Float32Array; n: number };
  try {
    found = await run();
  } catch (error) {
    if (processorOnly) throw error;
    processorOnly = true;
    session = null;
    found = await run();
  }

  const { data, n } = found;
  const candidates: Face[] = [];
  for (let i = 0; i < n; i++) {
    const score = data[4 * n + i]!;
    if (score < MIN_SCORE) continue;
    const bw = data[2 * n + i]! / w;
    const bh = data[3 * n + i]! / h;
    candidates.push({
      x: data[i]! / w - bw / 2,
      y: data[n + i]! / h - bh / 2,
      w: bw,
      h: bh,
      score,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const faces: Face[] = [];
  for (const c of candidates) {
    if (faces.every((f) => iou(f, c) < SAME_FACE_IOU)) faces.push(c);
  }
  return faces;
}
