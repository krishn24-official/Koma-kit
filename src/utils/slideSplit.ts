/**
 * One wide design cut into slides: an Instagram carousel (pictures side by side that
 * join up as people swipe) or the 2–4 pictures of a post on X, which X shows as a grid
 * in the timeline and in order when tapped.
 */
import type { CanvasElement, CanvasSize, LayoutNode, SlideShape, SlideSplit } from '@/types';
import { canvasToBlob } from './download';
import { scaleElement } from './elements';
import { cell, split as splitNode } from './layoutTree';

export const MAX_SLIDES = 10;

/** Pixel size of one Instagram slide of each shape (Instagram's own upload sizes). */
export const SLIDE_SIZES: Record<SlideShape, { width: number; height: number }> = {
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
  '3:4': { width: 1080, height: 1440 },
};

/**
 * X's timeline grid: two pictures are shown side by side at 7:8 each; three as one tall
 * 7:8 on the left and two 7:4 on the right; four as a 2 × 2 grid of 16:9.
 */
const X_SIZES = {
  2: { width: 2160, height: 1234 },
  3: { width: 2160, height: 1234 },
  4: { width: 2400, height: 1350 },
} as const;

/** A piece of the canvas, as fractions of its width and height. */
export interface SplitPiece {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The canvas size for a split, in pixels. */
export function splitCanvasSize(split: SlideSplit): CanvasSize {
  if (split.platform === 'instagram') {
    const slide = SLIDE_SIZES[split.shape];
    const slides = Math.min(MAX_SLIDES, Math.max(2, Math.round(split.slides)));
    return {
      presetId: 'split',
      width: slide.width * slides,
      height: slide.height,
      exact: true,
      split: { ...split, slides },
    };
  }
  return { presetId: 'split', ...X_SIZES[split.pictures], exact: true, split };
}

/** The pieces, in the order they're posted. */
export function splitPieces(split: SlideSplit): SplitPiece[] {
  if (split.platform === 'instagram') {
    const n = split.slides;
    return Array.from({ length: n }, (_, i) => ({ x: i / n, y: 0, w: 1 / n, h: 1 }));
  }
  if (split.pictures === 2) {
    return [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ];
  }
  if (split.pictures === 3) {
    return [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ];
  }
  return [
    { x: 0, y: 0, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ];
}

/** How many pieces fit across the canvas (new elements are sized to one piece). */
export const splitColumns = (split: SlideSplit): number =>
  split.platform === 'instagram' ? split.slides : 2;

/**
 * A new element sized for one slide (sizes are in units of the whole canvas's width, so
 * on a wide carousel it would otherwise cover several slides). One added in the middle of
 * the canvas goes to the middle of the first slide instead of onto a cut.
 */
export function fitElementToSlide(element: CanvasElement, split: SlideSplit): CanvasElement {
  const scaled = { ...element, ...scaleElement(element, 1 / splitColumns(split)) } as CanvasElement;
  const centered = Math.abs(element.x - 0.5) < 1e-6 && Math.abs(element.y - 0.5) < 1e-6;
  if (!centered) return scaled;
  const first = splitPieces(split)[0]!;
  return { ...scaled, x: first.x + first.w / 2, y: first.y + first.h / 2 };
}

/** Boxes that match the pieces, numbered in posting order. */
export function splitLayout(split: SlideSplit): LayoutNode {
  if (split.platform === 'instagram') {
    return splitNode(
      'horizontal',
      Array.from({ length: split.slides }, (_, i) => cell(i)),
    );
  }
  if (split.pictures === 2) return splitNode('horizontal', [cell(0), cell(1)]);
  if (split.pictures === 3) {
    return splitNode('horizontal', [cell(0), splitNode('vertical', [cell(1), cell(2)])]);
  }
  return splitNode('vertical', [
    splitNode('horizontal', [cell(0), cell(1)]),
    splitNode('horizontal', [cell(2), cell(3)]),
  ]);
}

/** "3 Instagram slides" / "4 pictures for X". */
export function describeSplit(split: SlideSplit): string {
  return split.platform === 'instagram'
    ? `${split.slides} Instagram slides`
    : `${split.pictures} pictures for X`;
}

/** Cuts a rendered design into its pieces, as image files in posting order. */
export async function cutIntoPieces(
  canvas: HTMLCanvasElement,
  split: SlideSplit,
  mime: string,
  quality: number | undefined,
): Promise<Blob[]> {
  const blobs: Blob[] = [];
  for (const piece of splitPieces(split)) {
    // Whole pixels, with each edge rounded the same way so neighbors meet exactly.
    const left = Math.round(piece.x * canvas.width);
    const top = Math.round(piece.y * canvas.height);
    const right = Math.round((piece.x + piece.w) * canvas.width);
    const bottom = Math.round((piece.y + piece.h) * canvas.height);
    const out = document.createElement('canvas');
    out.width = right - left;
    out.height = bottom - top;
    out
      .getContext('2d')!
      .drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
    blobs.push(await canvasToBlob(out, mime, quality));
    out.width = out.height = 0; // free the memory right away (phones)
  }
  return blobs;
}
