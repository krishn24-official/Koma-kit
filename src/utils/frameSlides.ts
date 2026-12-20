/**
 * Frames from a video as ready-to-post carousels: the picked frames in groups (up to 20
 * a carousel, what Instagram and X take in one post), each frame drawn as a slide of
 * the chosen shape, either cropped to fill it or whole on a blurred copy of itself.
 */
import type { SlideShape } from '@/types';
import { canvasToBlob } from './download';
import { MAX_SLIDES, SLIDE_SIZES } from './slideSplit';

/** The frame's own shape (kept inside what Instagram takes), or one of the slide shapes. */
export type FrameSlideShape = 'frame' | SlideShape;
/** Crop to fill the slide, or the whole frame on a blurred copy of itself. */
export type FrameFit = 'crop' | 'whole';

/** Instagram's widest (1.91:1) and tallest (4:5) pictures. */
const WIDEST = 1.91;
const TALLEST = 0.8;

/** Pixel size of a slide. A wide 16:9 frame in its own shape: 1080 × 608. */
export function frameSlideSize(
  shape: FrameSlideShape,
  frameWidth: number,
  frameHeight: number,
): { width: number; height: number } {
  if (shape !== 'frame') return SLIDE_SIZES[shape];
  const ratio = Math.min(WIDEST, Math.max(TALLEST, frameWidth / Math.max(1, frameHeight)));
  return { width: 1080, height: Math.round(1080 / ratio) };
}

/**
 * The frames in carousels of `perCarousel` (2–20), in order: 45 at 20 make 20, 20 and 5.
 * A single frame left at the end joins the carousel before it when there's room, else it
 * stays on its own (posted as one picture).
 */
export function carouselGroups<T>(items: readonly T[], perCarousel: number): T[][] {
  const per = Math.min(MAX_SLIDES, Math.max(2, Math.round(perCarousel) || 2));
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += per) groups.push(items.slice(i, i + per));
  const last = groups[groups.length - 1];
  const before = groups[groups.length - 2];
  if (last && before && last.length === 1 && before.length < MAX_SLIDES) {
    before.push(last[0]!);
    groups.pop();
  }
  return groups;
}

/** Where a picture goes to cover (crop) or fit inside (whole) a box. */
export function placeIn(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number,
  fit: 'cover' | 'contain',
): { x: number; y: number; width: number; height: number } {
  const scale =
    fit === 'cover'
      ? Math.max(boxWidth / imageWidth, boxHeight / imageHeight)
      : Math.min(boxWidth / imageWidth, boxHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return { x: (boxWidth - width) / 2, y: (boxHeight - height) / 2, width, height };
}

/** One frame as a slide picture. */
export async function frameSlide(
  file: Blob,
  size: { width: number; height: number },
  fit: FrameFit,
  mime: string,
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    const cover = placeIn(bitmap.width, bitmap.height, size.width, size.height, 'cover');
    if (fit === 'whole') {
      // The frame blurred and darkened behind, a little larger so the blur's edge is hidden.
      ctx.filter = `blur(${Math.round(size.width / 30)}px) brightness(0.55)`;
      const grow = 0.08;
      ctx.drawImage(
        bitmap,
        cover.x - (cover.width * grow) / 2,
        cover.y - (cover.height * grow) / 2,
        cover.width * (1 + grow),
        cover.height * (1 + grow),
      );
      ctx.filter = 'none';
      const inside = placeIn(bitmap.width, bitmap.height, size.width, size.height, 'contain');
      ctx.drawImage(bitmap, inside.x, inside.y, inside.width, inside.height);
    } else {
      ctx.drawImage(bitmap, cover.x, cover.y, cover.width, cover.height);
    }
    return await canvasToBlob(canvas, mime, mime === 'image/jpeg' ? 0.92 : undefined);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0; // free the memory right away (phones)
  }
}
