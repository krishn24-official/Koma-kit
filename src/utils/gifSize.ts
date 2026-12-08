/**
 * GIF size: estimating a GIF's file size from a few sample frames, and picking the best
 * size and speed that stay under X's limit. Used by the editor's GIF download and the
 * GIF maker. Loaded on demand (it pulls in the encoder).
 */
import { GifEncoder } from './gifEncoder';

/** X rejects bigger GIFs. */
export const X_GIF_LIMIT_BYTES = 15 * 1024 * 1024;
/** Fitting aims a little lower: the estimate isn't exact. */
const FIT_TARGET_BYTES = 13.5 * 1024 * 1024;

export interface GifQuality {
  /** The "p" number: the short side in pixels. */
  resolution: number;
  fps: number;
}

/** Sizes and speeds a GIF can be lowered to, to fit (best first). */
const FIT_RESOLUTIONS = [720, 600, 480, 400, 360, 300, 240];
const FIT_FPS = [25, 20, 15, 12, 10, 8];

/** Number of frames in `seconds` at `fps`. */
export const gifFrameCount = (seconds: number, fps: number): number =>
  Math.max(1, Math.ceil(seconds * fps));

/**
 * Hundredths of a second frame `index` is shown for. GIF delays are whole hundredths:
 * the rounding is spread so the total length stays right.
 */
export const gifDelay = (index: number, fps: number): number =>
  Math.round(((index + 1) * 100) / fps) - Math.round((index * 100) / fps);

/**
 * Estimated size of a GIF of `seconds` at `quality`, from sample frames. `frameAt` gives
 * the RGBA pixels of the GIF's frame at a time (seconds from the GIF's start), at the
 * size the GIF will be. A few short runs of consecutive frames are encoded: the first of
 * a run costs a whole frame, the others only what changed, as in the real GIF.
 */
const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Canceled', 'AbortError');
};

export async function estimateGifBytes(
  seconds: number,
  quality: GifQuality,
  size: { width: number; height: number },
  frameAt: (time: number) => Promise<Uint8ClampedArray>,
  signal?: AbortSignal,
): Promise<number> {
  const frames = gifFrameCount(seconds, quality.fps);
  const step = 1 / quality.fps;
  const runLength = Math.min(3, frames);
  const starts = (frames > 12 ? [0.15, 0.5, 0.8] : [0]).map((f) =>
    Math.min(f * seconds, Math.max(0, seconds - runLength * step)),
  );

  let firstTotal = 0;
  let changeTotal = 0;
  let changeCount = 0;
  let header = 0;
  for (const start of starts) {
    throwIfAborted(signal);
    const encoder = new GifEncoder(size.width, size.height);
    header = encoder.byteLength;
    let before = header;
    for (let i = 0; i < runLength; i++) {
      throwIfAborted(signal);
      const pixels = await frameAt(start + i * step);
      throwIfAborted(signal);
      encoder.addFrame(pixels, gifDelay(i, quality.fps));
      const cost = encoder.byteLength - before;
      before = encoder.byteLength;
      if (i === 0) firstTotal += cost;
      else {
        changeTotal += cost;
        changeCount++;
      }
    }
  }
  const first = firstTotal / starts.length;
  const change = changeCount > 0 ? changeTotal / changeCount : first;
  return header + first + (frames - 1) * change + 1;
}

/**
 * Roughly how the size changes with another size or speed: with the number of pixels,
 * and less than the number of frames (frames further apart change more).
 */
const scaleEstimate = (bytes: number, from: GifQuality, to: GifQuality) =>
  bytes * (to.resolution / from.resolution) ** 2 * (to.fps / from.fps) ** 0.7;

export interface GifFit extends GifQuality {
  /** Estimated bytes at this size and speed. */
  bytes: number;
  /** False if even the smallest size and slowest speed are estimated to be too big. */
  fits: boolean;
}

/**
 * The best size and speed, no better than `chosen`, estimated to stay under X's limit
 * (`bytes` is the estimate at `chosen`). It stays at 10 fps or more while it can.
 */
export function fitGif(bytes: number, chosen: GifQuality): GifFit {
  if (bytes <= FIT_TARGET_BYTES) return { ...chosen, bytes, fits: true };
  const candidates: GifQuality[] = [];
  for (const resolution of [chosen.resolution, ...FIT_RESOLUTIONS]) {
    for (const fps of [chosen.fps, ...FIT_FPS]) {
      if (resolution <= chosen.resolution && fps <= chosen.fps) {
        candidates.push({ resolution, fps });
      }
    }
  }
  // Best looking first: pixels count more than smoothness, but below 10 fps it looks
  // choppy, so that comes only after every size at 10 fps or more.
  const looks = (q: GifQuality) => (q.fps >= 10 ? 1e12 : 0) + q.resolution ** 2 * Math.sqrt(q.fps);
  candidates.sort((a, b) => looks(b) - looks(a));
  for (const candidate of candidates) {
    const estimate = scaleEstimate(bytes, chosen, candidate);
    if (estimate <= FIT_TARGET_BYTES) return { ...candidate, bytes: estimate, fits: true };
  }
  const smallest = candidates[candidates.length - 1] ?? chosen;
  return { ...smallest, bytes: scaleEstimate(bytes, chosen, smallest), fits: false };
}

/** 6_291_456 → "6.0 MB", 512_000 → "500 KB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
