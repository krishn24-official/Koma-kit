/**
 * Posters made by a tool can be edited again: each of their pieces carries what the
 * poster was made from, and an update makes only those pieces again (things the user
 * added stay where they are).
 */
import type { CanvasElement, PosterInfo } from '@/types';

export type PosterTool = PosterInfo['tool'];
export type PosterOf<T extends PosterTool> = Extract<PosterInfo, { tool: T }>;

/** What the design's poster from `tool` was made from, or null if it has none. */
export function posterInfo<T extends PosterTool>(
  elements: CanvasElement[],
  tool: T,
): PosterOf<T> | null {
  const found = elements.find((e) => e.poster?.tool === tool)?.poster;
  return (found as PosterOf<T> | undefined) ?? null;
}

/** The pieces, marked as made by the tool from `info`. */
export const tagPoster = <E extends CanvasElement>(elements: E[], info: PosterInfo): E[] =>
  elements.map((e) => ({ ...e, poster: info }));

/** True for the pieces of a poster from `tool`. */
export const pieceOf =
  (tool: PosterTool) =>
  (e: CanvasElement): boolean =>
    e.poster?.tool === tool;

/**
 * `fresh` in place of the old pieces (`own`), where the first of them was in the
 * stacking order. Everything else stays, in the same order.
 */
export function replacePieces(
  elements: CanvasElement[],
  fresh: CanvasElement[],
  own: (e: CanvasElement) => boolean,
): CanvasElement[] {
  const at = elements.findIndex(own);
  const kept = elements.filter((e) => !own(e));
  if (at < 0) return [...fresh, ...kept];
  const before = elements.slice(0, at).filter((e) => !own(e)).length;
  return [...kept.slice(0, before), ...fresh, ...kept.slice(before)];
}
