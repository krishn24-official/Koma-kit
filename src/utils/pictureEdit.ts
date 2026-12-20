/**
 * Simple edits to a picture before it's used (the Wallpaper tool): turn and flip it,
 * crop it, and change its brightness, contrast and color, or invert it (a white manga
 * page becomes black, nice for a dark desktop). Applied in that order: the crop is
 * chosen on the turned picture, as it's seen.
 */
import type { Size } from '@/types';

export type Turn = 0 | 90 | 180 | 270;

/** A crop in shares of the (turned) picture: x, y, w, h, 0–1. */
export interface CropShare {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PictureEdits {
  turn: Turn;
  /** Mirrored left to right. */
  flip: boolean;
  crop: CropShare | null;
  /** 1 = as it is. */
  brightness: number;
  contrast: number;
  saturation: number;
  invert: boolean;
}

export const NO_EDITS: PictureEdits = {
  turn: 0,
  flip: false,
  crop: null,
  brightness: 1,
  contrast: 1,
  saturation: 1,
  invert: false,
};

export const FULL_CROP: CropShare = { x: 0, y: 0, w: 1, h: 1 };

export const isUnedited = (e: PictureEdits) =>
  e.turn === 0 &&
  !e.flip &&
  (!e.crop || isFullCrop(e.crop)) &&
  e.brightness === 1 &&
  e.contrast === 1 &&
  e.saturation === 1 &&
  !e.invert;

const isFullCrop = (c: CropShare) => c.x <= 0 && c.y <= 0 && c.w >= 1 && c.h >= 1;

/** The next quarter turn, to the right (clockwise) or left. */
export const turnBy = (turn: Turn, right: boolean): Turn =>
  ((turn + (right ? 90 : 270)) % 360) as Turn;

/** The picture's size once turned. */
export const turnedSize = (size: Size, turn: Turn): Size =>
  turn === 90 || turn === 270 ? { width: size.height, height: size.width } : size;

/** The crop in whole pixels of a picture `size` (the turned one), at least 1 × 1. */
export function cropPixels(size: Size, crop: CropShare | null) {
  const c = crop ?? FULL_CROP;
  const x = Math.round(Math.min(1, Math.max(0, c.x)) * size.width);
  const y = Math.round(Math.min(1, Math.max(0, c.y)) * size.height);
  const w = Math.max(1, Math.min(size.width - x, Math.round(c.w * size.width)));
  const h = Math.max(1, Math.min(size.height - y, Math.round(c.h * size.height)));
  return { x, y, width: w, height: h };
}

/** The canvas filter for the color edits ('none' when there are none). */
export function filterOf(e: PictureEdits): string {
  const parts: string[] = [];
  if (e.brightness !== 1) parts.push(`brightness(${e.brightness})`);
  if (e.contrast !== 1) parts.push(`contrast(${e.contrast})`);
  if (e.saturation !== 1) parts.push(`saturate(${e.saturation})`);
  if (e.invert) parts.push('invert(1)');
  return parts.length ? parts.join(' ') : 'none';
}

/** The picture turned and flipped (no crop, no color edits): what the crop is chosen on. */
export function turnPicture(
  source: CanvasImageSource,
  size: Size,
  edits: Pick<PictureEdits, 'turn' | 'flip'>,
  colors?: PictureEdits,
): HTMLCanvasElement {
  const out = turnedSize(size, edits.turn);
  const canvas = document.createElement('canvas');
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (colors) ctx.filter = filterOf(colors);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((edits.turn * Math.PI) / 180);
  if (edits.flip) ctx.scale(-1, 1);
  ctx.drawImage(source, -size.width / 2, -size.height / 2, size.width, size.height);
  return canvas;
}

/** The picture with every edit applied. */
export function editPicture(
  source: CanvasImageSource,
  size: Size,
  edits: PictureEdits,
): HTMLCanvasElement {
  const turned = turnPicture(source, size, edits);
  const crop = cropPixels({ width: turned.width, height: turned.height }, edits.crop);
  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = filterOf(edits);
  ctx.drawImage(turned, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  turned.width = 0; // frees its memory right away
  return canvas;
}
