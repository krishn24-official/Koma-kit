/**
 * Turns grabbed frames into an Instagram carousel: one slide per frame, in order,
 * each frame filling its own box. Undo brings the previous design back.
 */
import { getExactScale } from '@/constants/canvasSizes';
import { afterPicturesAdded } from '@/store/faceActions';
import type { CellMedia, SlideShape, SlideSplit } from '@/types';
import { revokeMedia, readMediaFile } from '@/utils/media';
import { MAX_SLIDES, splitCanvasSize, splitLayout } from '@/utils/slideSplit';
import { useEditorStore } from './useEditorStore';
import { usePostSetStore } from './usePostSetStore';
import { useTemplatesStore } from './useTemplatesStore';

type InstagramSplit = Extract<SlideSplit, { platform: 'instagram' }>;

/**
 * Which Instagram slide shape crops a frame the least. Wide frames (anime is usually
 * 16:9) go in a square; tall ones go in 4:5 or 3:4.
 */
export function slideShapeFor(width: number, height: number): SlideShape {
  const ratio = width / Math.max(1, height);
  if (ratio >= 0.95) return '1:1';
  if (ratio >= 0.78) return '4:5';
  return '3:4';
}

/** The carousel for this many frames, or null when there aren't two yet. */
export function carouselSplit(
  count: number,
  width: number,
  height: number,
  shape: SlideShape = slideShapeFor(width, height),
): InstagramSplit | null {
  if (count < 2) return null;
  return { platform: 'instagram', slides: Math.min(MAX_SLIDES, Math.floor(count)), shape };
}

export interface CarouselMade {
  /** Frames placed, in order. */
  used: number;
  /** Frames past the 20 a carousel takes that were not used. */
  left: number;
  shape: SlideShape;
}

/** What to tell the person after the carousel is made. */
export function carouselNote(made: CarouselMade): string {
  const slides = `${made.used} slides`;
  return made.left > 0
    ? `Carousel of ${slides}. A carousel takes ${MAX_SLIDES}, so ${made.left} ${made.left === 1 ? 'frame was' : 'frames were'} left out`
    : `Carousel of ${slides}. Undo brings your design back`;
}

/**
 * Replaces the design with a carousel of `files` (the first 20). A frame that can't
 * be opened is skipped. Returns null when fewer than two frames could be opened, and
 * leaves the design as it was.
 */
export async function makeFrameCarousel(
  files: File[],
  pixels: { width: number; height: number },
  /** The slide shape; by default the one that crops the frames the least. */
  shape?: SlideShape,
): Promise<CarouselMade | null> {
  const planned = carouselSplit(files.length, pixels.width, pixels.height, shape);
  if (!planned) return null;
  const results = await Promise.allSettled(
    files.slice(0, planned.slides).map((file) => readMediaFile(file)),
  );
  const loaded = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  const split = carouselSplit(loaded.length, pixels.width, pixels.height, planned.shape);
  if (!split) {
    loaded.forEach(revokeMedia);
    return null;
  }
  const size = splitCanvasSize(split);
  const cells: Record<number, CellMedia[]> = {};
  loaded.forEach((media, index) => {
    cells[index] = [{ ...media, start: 0 }];
  });
  const editor = useEditorStore.getState();
  useEditorStore.setState({
    canvasSize: size,
    layoutRoot: splitLayout(split),
    presetId: null,
    cells,
    boxFades: {},
    boxEffects: {},
    selection: null,
    swapSource: null,
    // Full-bleed slides: a gap would show as a strip at the edge of every picture.
    style: { ...editor.style, gap: 0, padding: 0, radius: 0 },
    exportOptions: { ...editor.exportOptions, scale: getExactScale(size), keepWhole: false },
  });
  void afterPicturesAdded(loaded.map((media) => media.id));
  usePostSetStore.getState().leave();
  useTemplatesStore.getState().clearCurrent();
  return {
    used: loaded.length,
    left: Math.max(0, files.length - planned.slides),
    shape: split.shape,
  };
}
