/**
 * Arrows, lines, boxes and circles as SVG path data. The editor draws the paths with SVG
 * and the download with Path2D, so both look the same.
 */
import type { ShapeElement, ShapeKind } from '@/types';

/** Arrow head length and width, as multiples of the line thickness. */
const HEAD_LENGTH = 3.2;
const HEAD_WIDTH = 3.4;

export const isLineKind = (kind: ShapeKind): boolean => kind === 'arrow' || kind === 'line';

/** The element's box in design units: lines are as tall as their thickness (arrows as their head). */
export function shapeBox(el: ShapeElement): { width: number; height: number } {
  if (el.kind === 'arrow') return { width: el.width, height: el.strokeWidth * HEAD_WIDTH };
  if (el.kind === 'line') return { width: el.width, height: el.strokeWidth };
  return { width: el.width, height: el.height };
}

export interface ShapePaths {
  /** Stroked with the line color. */
  stroke: string;
  /** Filled with the fill color (boxes and circles), or null. */
  fill: string | null;
  /** Filled with the line color (the arrow head), or null. */
  head: string | null;
  /** Round ends (lines and arrows). */
  roundCaps: boolean;
}

const n = (v: number) => +v.toFixed(2);

/** Paths in pixels for a shape `w × h` pixels with lines `s` pixels thick, top-left at 0,0. */
export function shapePaths(el: ShapeElement, w: number, h: number, s: number): ShapePaths {
  if (el.kind === 'line') {
    const y = h / 2;
    const r = s / 2;
    return {
      stroke: `M${n(r)} ${n(y)}L${n(w - r)} ${n(y)}`,
      fill: null,
      head: null,
      roundCaps: true,
    };
  }
  if (el.kind === 'arrow') {
    const y = h / 2;
    const headLength = Math.min(s * HEAD_LENGTH, w * 0.6);
    const base = w - headLength;
    const half = h / 2;
    return {
      // The shaft goes a little under the head so no gap shows.
      stroke: `M${n(s / 2)} ${n(y)}L${n(base + s / 2)} ${n(y)}`,
      fill: null,
      head: `M${n(w)} ${n(y)}L${n(base)} ${n(y - half)}L${n(base)} ${n(y + half)}Z`,
      roundCaps: true,
    };
  }
  // Boxes and circles: the line sits just inside the edge.
  const i = s / 2;
  const x0 = i;
  const y0 = i;
  const x1 = Math.max(x0, w - i);
  const y1 = Math.max(y0, h - i);
  let d: string;
  if (el.kind === 'ellipse') {
    const rx = (x1 - x0) / 2;
    const ry = (y1 - y0) / 2;
    const cy = y0 + ry;
    d = `M${n(x0)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(x1)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(x0)} ${n(cy)}Z`;
  } else {
    const r = Math.max(0, Math.min(x1 - x0, y1 - y0) / 2) * el.roundness;
    d =
      r > 0
        ? `M${n(x0 + r)} ${n(y0)}H${n(x1 - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x1)} ${n(y0 + r)}` +
          `V${n(y1 - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x1 - r)} ${n(y1)}H${n(x0 + r)}` +
          `A${n(r)} ${n(r)} 0 0 1 ${n(x0)} ${n(y1 - r)}V${n(y0 + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x0 + r)} ${n(y0)}Z`
        : `M${n(x0)} ${n(y0)}H${n(x1)}V${n(y1)}H${n(x0)}Z`;
  }
  return { stroke: d, fill: el.fill || el.progress ? d : null, head: null, roundCaps: false };
}

/** Dash and gap lengths for dashed lines, `s` pixels thick. */
export const dashPattern = (s: number): [number, number] => [s * 2.2, s * 1.6];

/** Draws a shape centred on the current origin (the element's anchor). */
/**
 * How far a progress bar is filled at timeline time `time` (0–1), on a timeline
 * `end` seconds long. Without a timeline it shows full, so it can be seen and styled.
 */
/** A progress bar's track shows see-through, so the video shows under it. */
export const TRACK_OPACITY = 0.45;

export function progressAt(time: number, end: number): number {
  if (end <= 0) return 1;
  return Math.max(0, Math.min(1, time / end));
}

export function drawShape(
  ctx: CanvasRenderingContext2D,
  el: ShapeElement,
  unit: number,
  /** For a progress bar: how far it's filled (0–1). */
  filled = 1,
): void {
  const box = shapeBox(el);
  const w = box.width * unit;
  const h = box.height * unit;
  const s = el.strokeWidth * unit;
  const paths = shapePaths(el, w, h, s);
  ctx.save();
  ctx.translate(-w / 2, -h / 2);
  if (paths.fill && el.fill) {
    ctx.save();
    if (el.progress) ctx.globalAlpha *= TRACK_OPACITY;
    ctx.fillStyle = el.fill;
    ctx.fill(new Path2D(paths.fill));
    ctx.restore();
  }
  if (el.progress && paths.fill) {
    // The filled part: from the left, inside the bar's rounded shape.
    ctx.save();
    ctx.clip(new Path2D(paths.fill));
    ctx.fillStyle = el.color;
    ctx.fillRect(0, 0, w * filled, h);
    ctx.restore();
  }
  if (s > 0) {
    ctx.strokeStyle = el.color;
    ctx.lineWidth = s;
    ctx.lineCap = paths.roundCaps ? 'round' : 'butt';
    ctx.lineJoin = 'round';
    if (el.dashed) ctx.setLineDash(dashPattern(s));
    ctx.stroke(new Path2D(paths.stroke));
    ctx.setLineDash([]);
  }
  if (paths.head) {
    ctx.fillStyle = el.color;
    ctx.fill(new Path2D(paths.head));
  }
  ctx.restore();
}
