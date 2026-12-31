/**
 * Cutting the character out of every frame of a reaction (a GIF, clip or picture): the
 * cut-out model runs once per frame, a dozen or so frames a second, and every mask goes
 * side by side into one picture saved with the design. Preview and download pick the
 * mask for the moment they show (see maskTile), so the clip plays with no background.
 */
import type { CutoutKind } from '@/constants/cutoutModel';
import type { ScreenMask, ScreenMedia } from '@/types';

/** Masks per second at most; fewer for long clips (see MAX_FRAMES). */
export const MASK_FPS = 12;
/** At most this many frames are cut out (a 15-second clip at 12 a second). */
export const MAX_FRAMES = 180;
/** The picture holding every mask stays within this on each side (phones can draw it). */
const ATLAS_MAX = 4096;

/** How many masks a clip gets, and how many a second. */
export function maskPlan(duration: number): { fps: number; count: number } {
  if (duration <= 0) return { fps: 0, count: 1 };
  const fps = Math.min(MASK_FPS, MAX_FRAMES / duration);
  return { fps, count: Math.max(1, Math.min(MAX_FRAMES, Math.ceil(duration * fps))) };
}

/**
 * The size of one mask (keeping the clip's shape, `aspect` = width / height) and the
 * number of columns, so `count` masks fit in one picture: as sharp as that allows, up to
 * 512 pixels on the longer side.
 */
export function atlasLayout(count: number, aspect: number) {
  for (let side = 512; side >= 48; side -= 16) {
    const width = Math.max(1, Math.round(aspect >= 1 ? side : side * aspect));
    const height = Math.max(1, Math.round(aspect >= 1 ? side / aspect : side));
    const cols = Math.max(1, Math.min(count, Math.floor(ATLAS_MAX / width)));
    const rows = Math.ceil(count / cols);
    if (rows * height <= ATLAS_MAX) return { width, height, cols };
  }
  return { width: 48, height: 48, cols: Math.floor(ATLAS_MAX / 48) };
}

/** Which mask shows `fileTime` seconds into the clip, and where it is in the picture. */
export function maskTile(mask: Omit<ScreenMask, 'src' | 'file'>, fileTime: number) {
  const index =
    mask.fps > 0 ? Math.max(0, Math.min(mask.count - 1, Math.round(fileTime * mask.fps))) : 0;
  return {
    x: (index % mask.cols) * mask.width,
    y: Math.floor(index / mask.cols) * mask.height,
    w: mask.width,
    h: mask.height,
  };
}

/**
 * Makes a mask surer of itself: where the model was barely sure (faint, below about a
 * fifth) it becomes clear, where it was nearly sure it becomes solid, with a smooth step
 * between, so no ghost of the background shows and edges stay soft. Works on RGBA data.
 */
export function firmUp(data: Uint8ClampedArray): void {
  for (let i = 3; i < data.length; i += 4) {
    const t = Math.min(1, Math.max(0, (data[i]! / 255 - 0.2) / 0.6));
    data[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
}

export interface MaskProgress {
  /** 'model' while the model downloads or starts, 'frames' while cutting out. */
  step: 'model' | 'frames';
  /** 0–1 */
  fraction: number;
}

/** Below this share of the picture kept, the model found nobody (see makeReactionMask). */
export const NOTHING_FOUND = 0.004;

/** How much of a mask tile is kept (0–1), from its RGBA data. */
export function keptShare(data: Uint8ClampedArray): number {
  let sum = 0;
  for (let i = 3; i < data.length; i += 4) sum += data[i]!;
  return data.length > 0 ? sum / (255 * (data.length / 4)) : 0;
}

/**
 * Cuts the character out of every frame of `media`, and says how much of the picture
 * it kept on average (under NOTHING_FOUND: the model found nobody, the other model may).
 * Throws an AbortError when stopped.
 */
export async function makeReactionMask(
  media: Pick<ScreenMedia, 'kind' | 'src' | 'file' | 'width' | 'height' | 'duration'>,
  kind: CutoutKind,
  onProgress: (progress: MaskProgress) => void,
  signal: AbortSignal,
): Promise<{ mask: ScreenMask; kept: number }> {
  const { findMask, loadModel } = await import('./autoCutout');
  await loadModel(kind, (fraction) => onProgress({ step: 'model', fraction }));
  const stop = () => {
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
  };
  stop();

  const plan = maskPlan(media.kind === 'video' ? media.duration : 0);
  const layout = atlasLayout(plan.count, media.width / Math.max(1, media.height));
  const atlas = document.createElement('canvas');
  atlas.width = layout.cols * layout.width;
  atlas.height = Math.ceil(plan.count / layout.cols) * layout.height;
  const ctx = atlas.getContext('2d', { willReadFrequently: true })!;
  let kept = 0;
  let done = 0;
  ctx.imageSmoothingQuality = 'high';

  const place = async (frame: CanvasImageSource, w: number, h: number, index: number) => {
    const mask = await findMask(kind, frame, w, h, () => undefined);
    const x = (index % layout.cols) * layout.width;
    const y = Math.floor(index / layout.cols) * layout.height;
    ctx.drawImage(mask, x, y, layout.width, layout.height);
    const tile = ctx.getImageData(x, y, layout.width, layout.height);
    firmUp(tile.data);
    ctx.putImageData(tile, x, y);
    kept += keptShare(tile.data);
    done++;
    onProgress({ step: 'frames', fraction: (index + 1) / plan.count });
  };

  if (media.kind === 'image') {
    const image = new Image();
    image.src = media.src;
    await image.decode();
    await place(image, image.naturalWidth, image.naturalHeight, 0);
  } else {
    const { ALL_FORMATS, BlobSource, CanvasSink, Input } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(media.file), formats: ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode())) {
        throw new Error("This browser can't read that clip's picture");
      }
      const first = await track.getFirstTimestamp();
      const times = Array.from({ length: plan.count }, (_, i) =>
        Math.max(first, Math.min(media.duration - 0.04, i / plan.fps)),
      );
      // Frames no bigger than the model looks at.
      const k = Math.min(1, 1024 / Math.max(track.displayWidth, track.displayHeight));
      const sink = new CanvasSink(track, {
        width: Math.max(2, Math.round(track.displayWidth * k)),
        height: Math.max(2, Math.round(track.displayHeight * k)),
        fit: 'fill',
        poolSize: 2,
      });
      let index = 0;
      for await (const frame of sink.canvasesAtTimestamps(times)) {
        stop();
        if (frame) {
          const canvas = frame.canvas;
          await place(canvas, canvas.width, canvas.height, index);
        }
        index++;
      }
    } finally {
      input.dispose();
    }
  }
  stop();

  const file = await new Promise<Blob>((resolve, reject) =>
    atlas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Saving failed'))),
      'image/png',
    ),
  );
  atlas.width = atlas.height = 0;
  return {
    mask: {
      src: URL.createObjectURL(file),
      file,
      fps: plan.fps,
      count: plan.count,
      cols: layout.cols,
      width: layout.width,
      height: layout.height,
    },
    kept: done > 0 ? kept / done : 0,
  };
}
