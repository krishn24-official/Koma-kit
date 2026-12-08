/**
 * "Character in front" copies: where a copy goes so it covers its picture exactly.
 *
 * - On a picture in a box: the copy shows the part of the picture visible in the box
 *   (same crop, size and place), with the box's color settings.
 * - On a picture on the canvas: the same place, size, turn, crop, shape and colors.
 */
import { toDesignSize } from '@/constants/canvasSizes';
import { NO_ADJUST } from '@/constants/elements';
import type { CanvasElement, FollowLink, StickerElement } from '@/types';
import type { EditorState } from '@/store/useEditorStore';
import { getImageRect, getImageSize } from './imageTransform';
import { getCellRects } from './layoutMath';
import { resolveLayout } from './layoutTree';

type Place = Partial<StickerElement>;

/** Where the copy should be now, or null when its picture is gone. */
function placeFor(
  s: EditorState,
  link: FollowLink,
  rects: () => ReturnType<typeof getCellRects>,
): Place | null {
  if (link.kind === 'element') {
    const leader = s.elements.find((e) => e.id === link.id);
    if (leader?.type !== 'sticker' || !leader.src) return null;
    return {
      x: leader.x,
      y: leader.y,
      rotation: leader.rotation,
      width: leader.width,
      crop: leader.crop,
      flipX: leader.flipX,
      shape: leader.shape,
      points: leader.points,
      opacity: leader.opacity,
      hidden: leader.hidden,
      fade: leader.fade,
      adjust: leader.adjust,
    };
  }
  // The picture may have moved to another box (boxes swapped): follow it there.
  let index = link.index;
  if (!s.cells[index]?.some((i) => i.id === link.itemId)) {
    const found = Object.entries(s.cells).find(([, items]) =>
      items?.some((i) => i.id === link.itemId),
    );
    if (!found) return null;
    index = Number(found[0]);
  }
  const item = s.cells[index]?.find((i) => i.id === link.itemId);
  const cell = rects()[index];
  if (item?.kind !== 'image' || !cell || cell.width <= 0 || cell.height <= 0) return null;
  const shown = getImageRect(getImageSize(item), cell, item.transform);
  // The visible part: the picture's place, cut to the box.
  const left = Math.max(0, shown.x);
  const top = Math.max(0, shown.y);
  const right = Math.min(cell.width, shown.x + shown.width);
  const bottom = Math.min(cell.height, shown.y + shown.height);
  if (right - left < 1 || bottom - top < 1) return null;
  const design = toDesignSize(s.canvasSize);
  const fx = (v: number) => (v - shown.x) / shown.width;
  const fy = (v: number) => (v - shown.y) / shown.height;
  return {
    x: (cell.x + (left + right) / 2) / design.width,
    y: (cell.y + (top + bottom) / 2) / design.height,
    rotation: 0,
    width: right - left,
    crop: {
      x: item.crop.x + fx(left) * item.crop.w,
      y: item.crop.y + fy(top) * item.crop.h,
      w: (fx(right) - fx(left)) * item.crop.w,
      h: (fy(bottom) - fy(top)) * item.crop.h,
    },
    adjust: s.boxEffects[index]?.adjust ?? NO_ADJUST,
    follows: index === link.index ? link : { ...link, index },
  };
}

const same = (a: unknown, b: unknown): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) =>
      same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    );
  }
  return a === b;
};

/**
 * The elements with every copy moved onto its picture (and copies whose picture is
 * gone taken out), or null when nothing needs to change.
 */
export function syncFollowers(s: EditorState): CanvasElement[] | null {
  if (!s.elements.some((e) => e.type === 'sticker' && e.follows)) return null;
  let cached: ReturnType<typeof getCellRects> | null = null;
  const rects = () =>
    (cached ??= getCellRects(
      resolveLayout(s.layoutRoot).cells,
      toDesignSize(s.canvasSize),
      s.style,
      1,
    ));
  let changed = false;
  const next: CanvasElement[] = [];
  for (const el of s.elements) {
    if (el.type !== 'sticker' || !el.follows) {
      next.push(el);
      continue;
    }
    const place = placeFor(s, el.follows, rects);
    if (!place) {
      changed = true;
      continue;
    }
    const patch = Object.fromEntries(
      Object.entries(place).filter(
        ([key, value]) => value !== undefined && !same(el[key as keyof StickerElement], value),
      ),
    );
    if (Object.keys(patch).length > 0) {
      changed = true;
      next.push({ ...el, ...patch });
    } else {
      next.push(el);
    }
  }
  return changed ? next : null;
}

/** Where a new copy goes (its first place), or null if the picture can't be found. */
export function firstPlace(s: EditorState, link: FollowLink): Place | null {
  return placeFor(s, link, () =>
    getCellRects(resolveLayout(s.layoutRoot).cells, toDesignSize(s.canvasSize), s.style, 1),
  );
}

export const sameLink = (a: FollowLink | undefined, b: FollowLink): boolean =>
  !!a &&
  (a.kind === 'element'
    ? b.kind === 'element' && a.id === b.id
    : b.kind === 'cell' && a.itemId === b.itemId); // the picture, wherever its box is
