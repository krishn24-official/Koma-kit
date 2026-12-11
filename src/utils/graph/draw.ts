/** Chart maker: drawing helpers shared by the chart types. */
import {
  type GraphLook,
  type Prepared,
  type Theme,
  clamp,
  formatValue,
  parseValue,
  unitScale,
} from './core';

// ── Drawing helpers ────────────────────────────────────────────────────────

const SANS = 'Inter, "Noto Sans JP", system-ui, sans-serif';
export const sans = (weight: number, size: number) => `${weight} ${size}px ${SANS}`;
export const easeOut = (x: number) => 1 - (1 - x) ** 3;
export const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * How far item `i` of `n` has grown when the chart is `g` (0–1) of the way in: each starts
 * a little after the one before.
 */
export function growOf(g: number, i: number, n: number, oneByOne = false): number {
  if (g >= 1) return 1;
  // One by one: each item has its own slice of the time, starting when the one before ends.
  if (oneByOne) return easeOut(clamp(g * n - i, 0, 1));
  const lag = Math.min(0.08, 0.5 / Math.max(1, n));
  return easeOut(clamp((g - lag * i) / (1 - lag * (n - 1)), 0, 1));
}

/** Text that appears at the end of the growing: 0 until 80% in, then fades in. */
export const fadeIn = (g: number) => clamp((g - 0.8) / 0.2, 0, 1);

/** Shortens text with "…" to fit `maxWidth`. */
export function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + '…' : '';
}

/** Breaks text into at most `maxLines` lines (the last shortened with "…"). */
export function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
      continue;
    }
    if (lines.length === maxLines - 1) {
      line = `${line} ${words.slice(i).join(' ')}`;
      break;
    }
    lines.push(line);
    line = words[i]!;
  }
  if (line) lines.push(line);
  return lines.map((l, i) =>
    i === lines.length - 1 || ctx.measureText(l).width > maxWidth ? fit(ctx, l, maxWidth) : l,
  );
}

/**
 * A bar: square where it starts (the baseline), rounded at the data end.
 * `horizontal`: grows along x from x0 to x1; otherwise along y from y0 (baseline) to y1.
 */
export function bar(
  ctx: CanvasRenderingContext2D,
  horizontal: boolean,
  base: number,
  end: number,
  across: number,
  thickness: number,
  round = true,
) {
  const length = Math.abs(end - base);
  if (length < 0.5) return;
  const r = round ? Math.min(8, thickness / 2, length) : 0;
  const dir = end >= base ? 1 : -1;
  ctx.beginPath();
  if (horizontal) {
    const y0 = across;
    const y1 = across + thickness;
    ctx.moveTo(base, y0);
    ctx.lineTo(end - dir * r, y0);
    ctx.arcTo(end, y0, end, y0 + r, r);
    ctx.lineTo(end, y1 - r);
    ctx.arcTo(end, y1, end - dir * r, y1, r);
    ctx.lineTo(base, y1);
  } else {
    const x0 = across;
    const x1 = across + thickness;
    ctx.moveTo(x0, base);
    ctx.lineTo(x0, end - dir * r);
    ctx.arcTo(x0, end, x0 + r, end, r);
    ctx.lineTo(x1 - r, end);
    ctx.arcTo(x1, end, x1, end - dir * r, r);
    ctx.lineTo(x1, base);
  }
  ctx.closePath();
  ctx.fill();
}

/** A rounded rectangle path. */
export function rounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A 20 × 20 color key with rounded corners. */
export function swatch(ctx: CanvasRenderingContext2D, x: number, y: number) {
  rounded(ctx, x, y, 20, 20, 4);
  ctx.fill();
}

/** A picture filling the box (cropped to it), with rounded corners. */
export function picture(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || w < 4 || h < 4) return;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  ctx.save();
  rounded(ctx, x, y, w, h, Math.min(10, w * 0.12));
  ctx.clip();
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

const PILL_SIZE = 22;
export const PILL_H = 40;

export const pillWidth = (ctx: CanvasRenderingContext2D, text: string) => {
  ctx.font = sans(600, PILL_SIZE);
  return ctx.measureText(text).width + 28;
};

/** A note in a dark (light) pill, so it reads on any color. `x` is its left edge. */
export function pill(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  text: string,
  x: number,
  cy: number,
  maxW: number,
) {
  ctx.font = sans(600, PILL_SIZE);
  const shown = fit(ctx, text, maxW - 28);
  const w = ctx.measureText(shown).width + 28;
  ctx.fillStyle = t.ink;
  rounded(ctx, x, cy - PILL_H / 2, w, PILL_H, PILL_H / 2);
  ctx.fill();
  ctx.fillStyle = t.surface;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shown, x + 14, cy + 1);
}

/** "▲ 12%" from the item before, or null for the first, a gap or a zero before. */
export function changeOf(
  values: (number | null)[],
  i: number,
): { text: string; dir: number } | null {
  const v = values[i];
  const prev = values[i - 1];
  if (
    i === 0 ||
    v === null ||
    v === undefined ||
    prev === null ||
    prev === undefined ||
    prev === 0
  ) {
    return null;
  }
  const pct = ((v - prev) / Math.abs(prev)) * 100;
  const abs = Math.abs(pct);
  const num = abs.toFixed(abs < 10 ? 1 : 0).replace(/\.0$/, '');
  if (num === '0') return { text: '0%', dir: 0 };
  return { text: `${pct > 0 ? '▲' : '▼'} ${num}%`, dir: pct > 0 ? 1 : -1 };
}

export const changeColor = (t: Theme, dir: number) => (dir > 0 ? t.up : dir < 0 ? t.down : t.ink2);

/** The target line's number, or null. */
export const targetOf = (look: GraphLook): number | null =>
  look.target.trim() ? parseValue(look.target, unitScale(look)) : null;

export const TARGET_ROOM = 34;

/** A dashed target line from (x0, y0) to (x1, y1). */
export function dashed(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  ctx.save();
  ctx.strokeStyle = t.ink2;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

/** The target line's name on a patch of background, so it reads over bars. */
export function targetName(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  look: GraphLook,
  value: number,
  x: number,
  cy: number,
  align: 'left' | 'right' | 'center',
) {
  const text = look.targetLabel.trim() || formatValue(value, look);
  ctx.font = sans(600, 20);
  const w = ctx.measureText(text).width + 16;
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  ctx.fillStyle = t.surface;
  rounded(ctx, left, cy - 14, w, 28, 6);
  ctx.fill();
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 8, cy + 1);
}

interface PinSpot {
  i: number;
  x: number;
  text: string;
  left: number;
  w: number;
  level: number;
}

const PIN_LEVELS = 3;
const PIN_ROW = PILL_H + 8;

/** Notes pinned to items, set in rows above the plot so they don't cover each other. */
export function placePins(
  ctx: CanvasRenderingContext2D,
  look: GraphLook,
  labels: string[],
  xOf: (i: number) => number,
  box: Box,
): PinSpot[] {
  const spots: PinSpot[] = [];
  const ends = new Array<number>(PIN_LEVELS).fill(-Infinity);
  labels.forEach((label, i) => {
    const text = look.pins[label.trim()]?.trim();
    if (!text) return;
    const w = Math.min(pillWidth(ctx, text), box.w);
    const x = xOf(i);
    const left = clamp(x - w / 2, box.x, box.x + box.w - w);
    const level = ends.findIndex((end) => end + 8 <= left);
    if (level < 0) return;
    ends[level] = left + w;
    spots.push({ i, x, text, left, w, level });
  });
  return spots;
}

export const pinsHeight = (spots: PinSpot[]) =>
  spots.length ? (Math.max(...spots.map((s) => s.level)) + 1) * PIN_ROW + 6 : 0;

/** The pinned notes, each with a line down to its item (`markTop`). */
export function drawPins(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  spots: PinSpot[],
  top: number,
  markTop: (i: number) => number,
  alphaOf: (i: number) => number,
) {
  for (const s of spots) {
    const a = alphaOf(s.i);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    const cy = top + s.level * PIN_ROW + PILL_H / 2;
    ctx.fillStyle = t.ink2;
    const y1 = markTop(s.i) - 6;
    if (y1 > cy + PILL_H / 2) vline(ctx, s.x, cy + PILL_H / 2, y1, 2);
    pill(ctx, t, s.text, s.left, cy, s.w);
    ctx.globalAlpha = 1;
  }
}

/** A mark's color: gray when another item is highlighted. */
export const markColor = (p: Prepared, i: number, color: string, t: Theme) =>
  p.focus >= 0 && i !== p.focus ? t.muted : color;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function hline(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, width = 1) {
  ctx.fillRect(x0, Math.round(y) - width / 2, x1 - x0, width);
}
export function vline(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, width = 1) {
  ctx.fillRect(Math.round(x) - width / 2, y0, width, y1 - y0);
}

export function domainOf(values: (number | null)[]): [number, number] {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return [0, 1];
  return [Math.min(0, ...nums), Math.max(0, ...nums)];
}
