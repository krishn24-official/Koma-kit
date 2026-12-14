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
