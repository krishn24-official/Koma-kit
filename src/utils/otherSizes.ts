/** The open design in other platform sizes (see the Download window's "Other sizes"). */
import { fromPreset, PLATFORM_PRESETS, toDesignSize } from '@/constants/canvasSizes';
import type { AspectRatio, CanvasElement, CanvasPreset } from '@/types';
import { elementBox } from './animeFx';
import { sanitizeFileName } from './download';
import { scaleElement } from './elements';
import { loadElementFonts, type TemplateSnapshot } from './renderToCanvas';

/** The design drawn in another size (same boxes, texts and stickers). */
export const inSize = (
  snapshot: TemplateSnapshot,
  preset: CanvasPreset,
): Promise<TemplateSnapshot> => reshaped(snapshot, toDesignSize(fromPreset(preset)));

/** "my-design-x-header.png" */
export const sizeFileName = (base: string, preset: CanvasPreset, ext: 'png' | 'jpg') =>
  `${sanitizeFileName(base)}-${preset.id}.${ext}`;

/** Sizes that differ from the open design's. */
export function otherPresets(width: number, height: number): CanvasPreset[] {
  const seen = new Set([`${width}x${height}`]);
  return PLATFORM_PRESETS.filter((p) => {
    const key = `${p.width}x${p.height}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Gap kept between a moved element and the edge (design units). */
const EDGE = 24;

type Measure = Parameters<typeof elementBox>[0];

/** An element's box around its anchor, turned with it (design units). */
function turnedBox(measure: Measure, el: CanvasElement) {
  const b = elementBox(measure, el, 1);
  const a = (el.rotation * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x, b.y + b.h],
    [b.x + b.w, b.y + b.h],
  ] as const) {
    xs.push(x * cos - y * sin);
    ys.push(x * sin + y * cos);
  }
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

/** True when the box around the anchor (px, py) fits in a width × height frame. */
const fits = (box: ReturnType<typeof turnedBox>, px: number, py: number, w: number, h: number) =>
  px + box.left >= -1 && px + box.right <= w + 1 && py + box.top >= -1 && py + box.bottom <= h + 1;

/**
 * Texts, stickers and the rest that were fully inside the design but would be cut off in
 * another shape are shrunk (if too big) and moved in, so a title near the bottom of a tall
 * post stays readable in a short header. Ones that already ran off the edge on purpose
 * are left alone.
 */
export function keepInside<T extends CanvasElement>(
  elements: T[],
  from: AspectRatio,
  to: AspectRatio,
  measure: Measure,
): T[] {
  const each = eachKeptInside(elements, from, to, measure);
  // Moving each one on its own can stack them (a title above a post card lands on the
  // card in a square): then the layout moves as one group instead.
  return newOverlap(elements, each, from, to, measure)
    ? asGroup(elements, from, to, measure)
    : each;
}

/** Shares of the frame an element must cover in both directions to count as a backdrop. */
const BACKDROP = 0.9;

type Box = ReturnType<typeof turnedBox>;

/** The element's box in frame units, or null when hidden. */
function placedBox(measure: Measure, el: CanvasElement, frame: AspectRatio): Box | null {
  if (el.hidden) return null;
  const b = turnedBox(measure, el);
  const px = el.x * frame.width;
  const py = el.y * frame.height;
  return { left: px + b.left, right: px + b.right, top: py + b.top, bottom: py + b.bottom };
}

/** Overlap allowed before two boxes count as stacked (design units). */
const TOUCH = 4;
const overlaps = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > TOUCH &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > TOUCH;

/** Elements laid on the design (fully inside, not a frame-filling backdrop). */
function laidOn(box: Box | null, frame: AspectRatio): box is Box {
  if (!box) return false;
  const inside =
    box.left >= -1 &&
    box.top >= -1 &&
    box.right <= frame.width + 1 &&
    box.bottom <= frame.height + 1;
  const backdrop =
    box.right - box.left >= frame.width * BACKDROP &&
    box.bottom - box.top >= frame.height * BACKDROP;
  return inside && !backdrop;
}

/** True when two laid-on elements apart in the design overlap after `after`. */
function newOverlap(
  before: CanvasElement[],
  after: CanvasElement[],
  from: AspectRatio,
  to: AspectRatio,
  measure: Measure,
): boolean {
  const pairs: Array<[Box, Box]> = [];
  before.forEach((el, i) => {
    const box = placedBox(measure, el, from);
    if (laidOn(box, from)) pairs.push([box, placedBox(measure, after[i]!, to)!]);
  });
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      if (!overlaps(pairs[i]![0], pairs[j]![0]) && overlaps(pairs[i]![1], pairs[j]![1])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * The laid-on elements moved together: shrunk evenly (if too big) so the group fits with
 * a margin, kept where it sat in the frame. Backdrops and ones off the edge use the
 * one-by-one rules.
 */
function asGroup<T extends CanvasElement>(
  elements: T[],
  from: AspectRatio,
  to: AspectRatio,
  measure: Measure,
): T[] {
  const boxes = elements.map((el) => placedBox(measure, el, from));
  const group = boxes.map((box) => laidOn(box, from));
  const inGroup = boxes.filter((_, i) => group[i]) as Box[];
  const left = Math.min(...inGroup.map((b) => b.left));
  const right = Math.max(...inGroup.map((b) => b.right));
  const top = Math.min(...inGroup.map((b) => b.top));
  const bottom = Math.max(...inGroup.map((b) => b.bottom));
  const s = Math.min(
    1,
    (to.width - EDGE * 2) / (right - left),
    (to.height - EDGE * 2) / (bottom - top),
  );
  const w = (right - left) * s;
  const h = (bottom - top) * s;
  // The group's middle keeps its place in the frame, then slides in to fit.
  const place = (size: number, lo: number, hi: number, fromSize: number, span: number) => {
    const mid = ((lo + hi) / 2 / fromSize) * size;
    const gap = Math.min(EDGE, Math.max(0, (size - span) / 2));
    return Math.min(Math.max(mid, gap + span / 2), size - gap - span / 2);
  };
  const cx = place(to.width, left, right, from.width, w);
  const cy = place(to.height, top, bottom, from.height, h);
  const ox = (left + right) / 2;
  const oy = (top + bottom) / 2;
  const others = eachKeptInside(elements, from, to, measure);
  return elements.map((el, i) => {
    if (!group[i]) return others[i]!;
    const next = s < 1 ? ({ ...el, ...scaleElement(el, s) } as T) : el;
    return {
      ...next,
      x: (cx + (el.x * from.width - ox) * s) / to.width,
      y: (cy + (el.y * from.height - oy) * s) / to.height,
    };
  });
}

/** Each element shrunk and moved in on its own. */
function eachKeptInside<T extends CanvasElement>(
  elements: T[],
  from: AspectRatio,
  to: AspectRatio,
  measure: Measure,
): T[] {
  return elements.map((el) => {
    if (el.hidden) return el;
    const before = turnedBox(measure, el);
    if (!fits(before, el.x * from.width, el.y * from.height, from.width, from.height)) return el;
    if (fits(before, el.x * to.width, el.y * to.height, to.width, to.height)) return el;
    // Shrink to fit with a margin, then slide in.
    const room = Math.min(
      (to.width - EDGE * 2) / (before.right - before.left),
      (to.height - EDGE * 2) / (before.bottom - before.top),
    );
    const next = room < 1 ? ({ ...el, ...scaleElement(el, room) } as T) : el;
    const box = room < 1 ? turnedBox(measure, next) : before;
    const edge = (size: number, lo: number, hi: number, at: number) => {
      const gap = Math.min(EDGE, Math.max(0, (size - (hi - lo)) / 2));
      return Math.min(Math.max(at, gap - lo), size - gap - hi);
    };
    return {
      ...next,
      x: edge(to.width, box.left, box.right, el.x * to.width) / to.width,
      y: edge(to.height, box.top, box.bottom, el.y * to.height) / to.height,
    };
  });
}

let measureCtx: Measure | null = null;
/** A canvas for measuring texts (none where canvases can't draw). */
function measurer(): Measure | null {
  if (measureCtx) return measureCtx;
  if (typeof document === 'undefined') return null;
  try {
    measureCtx = document.createElement('canvas').getContext('2d');
  } catch {
    measureCtx = null;
  }
  return measureCtx;
}

/** The design drawn as `to`, with its elements kept inside. */
export async function reshaped(
  snapshot: TemplateSnapshot,
  to: AspectRatio,
): Promise<TemplateSnapshot> {
  // Texts are measured in their own fonts.
  await loadElementFonts(snapshot.elements);
  const measure = measurer();
  return {
    ...snapshot,
    aspectRatio: to,
    elements: measure
      ? keepInside(snapshot.elements, snapshot.aspectRatio, to, measure)
      : snapshot.elements,
  };
}
