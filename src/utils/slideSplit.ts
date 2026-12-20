/**
 * One wide design cut into slides: an Instagram carousel (pictures side by side that
 * join up as people swipe) or the pictures of a post on X. X shows 2–4 as a grid in the
 * timeline and in order when tapped; since November 2026 a post takes up to 20, which
 * are made here as a row of slides like a carousel.
 */
import type { CanvasElement, CanvasSize, LayoutNode, SlideShape, SlideSplit } from '@/types';
import { scaleElement } from './elements';
import { cell, split as splitNode } from './layoutTree';

/** Instagram (since 2024) and X (since November 2026) both take 20 pictures in one post. */
export const MAX_SLIDES = 20;
/** X's timeline grid stops at 4; more are made as a row of slides. */
export const X_GRID_MAX = 4;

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

/** How many pictures X's grid has (2–4). */
const gridPictures = (split: SlideSplit): number =>
  split.platform === 'x' ? Math.min(X_GRID_MAX, split.pictures) : X_GRID_MAX;

const clampCount = (n: number) => Math.min(MAX_SLIDES, Math.max(2, Math.round(n) || 2));

/**
 * A row of slides side by side, cut straight down: an Instagram carousel, or an X post of
 * 5 or more pictures. Null for X's 2–4 grid.
 */
export function slideRow(split: SlideSplit): { slides: number; shape: SlideShape } | null {
  if (split.platform === 'instagram') return { slides: split.slides, shape: split.shape };
  return split.pictures > X_GRID_MAX
    ? { slides: split.pictures, shape: split.shape ?? '1:1' }
    : null;
}

/** The split kept inside its limits (a count from an old save or a typed number). */
export function normalSplit(split: SlideSplit): SlideSplit {
  if (split.platform === 'instagram') return { ...split, slides: clampCount(split.slides) };
  const pictures = clampCount(split.pictures);
  return pictures > X_GRID_MAX
    ? { platform: 'x', pictures, shape: split.shape ?? '1:1' }
    : { platform: 'x', pictures };
}

/** The canvas size for a split, in pixels. */
export function splitCanvasSize(split: SlideSplit): CanvasSize {
  const kept = normalSplit(split);
  const row = slideRow(kept);
  if (row) {
    const slide = SLIDE_SIZES[row.shape];
    return {
      presetId: 'split',
      width: slide.width * row.slides,
      height: slide.height,
      exact: true,
      split: kept,
    };
  }
  const grid = X_SIZES[gridPictures(kept) as 2 | 3 | 4];
  return { presetId: 'split', ...grid, exact: true, split: kept };
}

/** The pieces, in the order they're posted. */
export function splitPieces(split: SlideSplit): SplitPiece[] {
  const row = slideRow(split);
  if (row) {
    const n = row.slides;
    return Array.from({ length: n }, (_, i) => ({ x: i / n, y: 0, w: 1 / n, h: 1 }));
  }
  const pictures = gridPictures(split);
  if (pictures === 2) {
    return [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ];
  }
  if (pictures === 3) {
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
export const splitColumns = (split: SlideSplit): number => slideRow(split)?.slides ?? 2;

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
  const row = slideRow(split);
  if (row) {
    return splitNode(
      'horizontal',
      Array.from({ length: row.slides }, (_, i) => cell(i)),
    );
  }
  const pictures = gridPictures(split);
  if (pictures === 2) return splitNode('horizontal', [cell(0), cell(1)]);
  if (pictures === 3) {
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
