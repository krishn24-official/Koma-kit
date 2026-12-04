/**
 * Finds the panels on a manga or comic page, and puts them in reading order.
 *
 * How it works:
 * 1. The page is shrunk (about 700 px tall) and made grayscale. The gutter color is read
 *    from the page's outer edge: white unless the edge is almost all dark (pages with
 *    black gutters). Dark art running off the page doesn't count.
 * 2. The page is cut along gutters, again and again, top to bottom and side to side,
 *    until a piece has none. A gutter is a band of gutter-colored lines with a straight
 *    panel frame along it. The frame is what tells a gutter from a white sky inside a
 *    panel. Panels that run off the page or are open on a side are fine: only the
 *    gutters matter, not whether a panel is closed.
 * 3. A speech bubble or sound effect drawn across a gutter blocks part of it, so a thin
 *    band that is at least half gutter, framed on both sides, still counts.
 * 4. Each piece left is a panel if frames (or the page edge) run along at least two of
 *    its sides. Titles or sound effects alone on the white space don't have frames, so
 *    they're left out.
 *
 * Panels are rectangles as fractions of the page (0–1), so they don't depend on the
 * picture's size.
 */

export interface PanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ReadingDirection = 'rtl' | 'ltr';

const WORK_SIZE = 700;
/** Pixels this close to the gutter color count as gutter. */
const LIGHT = 48;
/** Pixels this far from the gutter color count as ink (frame lines, art). */
const INK = 70;
/**
 * A line is a panel frame when this share of it is ink: a frame runs (almost) the whole
 * way, while a dark coat or thick lettering beside a white strip covers only part.
 */
/** The same, beside a gutter a bubble crosses (it covers part of the frames too). */
const LOOSE_FRAME = 0.7;
const FRAME = 0.6;
/** Panels smaller than this share of the page are left out. */
const MIN_AREA = 0.012;

interface Box {
  x0: number;
  y0: number;
  x1: number; // exclusive
  y1: number;
}

/** Finds the panels on a page picture (any size), in reading order. */
export async function detectPanels(
  source: Blob | ImageBitmap,
  direction: ReadingDirection,
): Promise<PanelRect[]> {
  const full = source instanceof Blob ? await createImageBitmap(source) : source;
  const k = Math.min(1, WORK_SIZE / Math.max(full.width, full.height));
  const w = Math.max(8, Math.round(full.width * k));
  const h = Math.max(8, Math.round(full.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(full, 0, 0, w, h);
  if (source instanceof Blob) full.close();
  const rgba = ctx.getImageData(0, 0, w, h).data;
  canvas.width = canvas.height = 0;

  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    gray[i] = (rgba[i * 4]! * 299 + rgba[i * 4 + 1]! * 587 + rgba[i * 4 + 2]! * 114) / 1000;
  }
  const boxes = findPanelBoxes(gray, w, h);
  const rects = boxes.map((b) => ({
    x: b.x0 / w,
    y: b.y0 / h,
    w: (b.x1 - b.x0) / w,
    h: (b.y1 - b.y0) / h,
  }));
  return orderPanels(rects, direction);
}

/** A page as gutter and ink masks, with helpers to measure lines in a box. */
class Page {
  light: Uint8Array;
  ink: Uint8Array;
  constructor(
    gray: Uint8Array,
    readonly w: number,
    readonly h: number,
  ) {
    const gutter = gutterLevel(gray, w, h);
    this.light = new Uint8Array(w * h);
    this.ink = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++) {
      const d = Math.abs(gray[i]! - gutter);
      this.light[i] = d <= LIGHT ? 1 : 0;
      this.ink[i] = d >= INK ? 1 : 0;
    }
  }

  /** Share of row y (from x0 to x1) set in `mask`. */
  row(mask: Uint8Array, y: number, x0: number, x1: number) {
    let n = 0;
    for (let x = x0; x < x1; x++) n += mask[y * this.w + x]!;
    return n / Math.max(1, x1 - x0);
  }

  col(mask: Uint8Array, x: number, y0: number, y1: number) {
    let n = 0;
    for (let y = y0; y < y1; y++) n += mask[y * this.w + x]!;
    return n / Math.max(1, y1 - y0);
  }
}

/** Lines of a box in one direction: rows (`'y'`) or columns (`'x'`). */
interface Lines {
  count: number;
  start: number;
  /** Share of gutter on line i. */
  light: (i: number) => number;
  /** Share of ink on line i. */
  ink: (i: number) => number;
}

function lines(page: Page, box: Box, axis: 'x' | 'y'): Lines {
  const { x0, y0, x1, y1 } = box;
  const across = axis === 'y' ? x1 - x0 : y1 - y0;
  const count = axis === 'y' ? y1 - y0 : x1 - x0;
  const at = (i: number, j: number) =>
    axis === 'y' ? (y0 + i) * page.w + x0 + j : (y0 + j) * page.w + x0 + i;
  const light = new Float32Array(count);
  const ink = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let l = 0;
    let k = 0;
    for (let j = 0; j < across; j++) {
      l += page.light[at(i, j)]!;
      k += page.ink[at(i, j)]!;
    }
    light[i] = l / Math.max(1, across);
    ink[i] = k / Math.max(1, across);
  }
  return {
    count,
    start: axis === 'y' ? y0 : x0,
    light: (i) => light[i] ?? 1,
    ink: (i) => ink[i] ?? 0,
  };
}

/**
 * Whether a frame (a line at least `frame` ink) runs within `reach` lines before `from`
 * (step -1) or after it (step 1).
 */
function framedNear(l: Lines, from: number, step: -1 | 1, reach: number, frame = FRAME) {
  for (let d = 0; d < reach; d++) {
    const i = from + step * d;
    if (i < 0 || i >= l.count) return false;
    if (l.ink(i) >= frame) return true;
  }
  return false;
}

/** The panels of a grayscale page, as pixel boxes. Exported for tests. */
export function findPanelBoxes(gray: Uint8Array, w: number, h: number): Box[] {
  const page = new Page(gray, w, h);
  const whole = [{ x0: 0, y0: 0, x1: w, y1: h }];
  // A page with (almost) no gutter at all, one full-bleed picture, is one panel.
  if (page.light.reduce((n, v) => n + v, 0) < w * h * 0.03) return whole;

  const reach = Math.max(3, Math.round(Math.min(w, h) * 0.008));
  const thin = Math.max(6, Math.round(Math.max(w, h) * 0.055));
  const leaves: Box[] = [];
  const visit = (box: Box, depth: number) => {
    const tight = trim(page, box);
    if (!tight) return;
    const pieces = depth < 14 ? cut(page, tight, reach, thin) : null;
    if (pieces) pieces.forEach((p) => visit(p, depth + 1));
    else leaves.push(tight);
  };
  visit(whole[0]!, 0);

  const minArea = MIN_AREA * w * h;
  const minSide = Math.max(w, h) * 0.05;
  const panels = leaves.filter(
    (b) =>
      (b.x1 - b.x0) * (b.y1 - b.y0) >= minArea &&
      b.x1 - b.x0 >= minSide &&
      b.y1 - b.y0 >= minSide &&
      framedSides(page, b, reach) >= 2,
  );
  return panels.length ? panels : whole;
}

/** The box shrunk past its outer gutter lines, or null when it's all gutter. */
function trim(page: Page, box: Box): Box | null {
  let { x0, y0, x1, y1 } = box;
  const blank = 0.985;
  while (y0 < y1 && page.row(page.light, y0, x0, x1) >= blank) y0++;
  while (y1 > y0 && page.row(page.light, y1 - 1, x0, x1) >= blank) y1--;
  while (x0 < x1 && page.col(page.light, x0, y0, y1) >= blank) x0++;
  while (x1 > x0 && page.col(page.light, x1 - 1, y0, y1) >= blank) x1--;
  return x1 - x0 > 4 && y1 - y0 > 4 ? { x0, y0, x1, y1 } : null;
}

/**
 * Splits the box along gutters. Tries, in order: clean gutter bands framed on both
 * sides; thin clean bands framed on one side (a panel open on the other); then the
 * strongest thin band that is at least half gutter and framed on both sides (a bubble or
 * sound effect across it). Rows before columns each time. Null if there are none.
 */
function cut(page: Page, box: Box, reach: number, thin: number): Box[] | null {
  const rows = lines(page, box, 'y');
  const cols = lines(page, box, 'x');
  const tries = [
    { share: 0.95, sides: 2, maxBand: Infinity, best: false, frame: FRAME },
    { share: 0.95, sides: 1, maxBand: thin, best: false, frame: FRAME },
    // A bubble across the gutter covers part of the frames along it too.
    { share: 0.55, sides: 2, maxBand: thin, best: true, frame: LOOSE_FRAME },
  ];
  for (const t of tries) {
    for (const axis of ['y', 'x'] as const) {
      const l = axis === 'y' ? rows : cols;
      const bands = gutterBands(l, t.share, reach).filter(
        (b) =>
          b.end - b.start <= t.maxBand &&
          (framedNear(l, b.start - 1, -1, reach, t.frame) ? 1 : 0) +
            (framedNear(l, b.end, 1, reach, t.frame) ? 1 : 0) >=
            t.sides,
      );
      if (!bands.length) continue;
      const use = t.best ? [bands.reduce((a, b) => (b.mean > a.mean ? b : a))] : bands;
      const parts: [number, number][] = [];
      let from = 0;
      for (const b of use) {
        parts.push([from, b.start]);
        from = b.end;
      }
      parts.push([from, l.count]);
      const kept = parts.filter(([a, b]) => b - a > 2);
      if (kept.length < 2) continue;
      return kept.map(([a, b]) =>
        axis === 'y'
          ? { x0: box.x0, x1: box.x1, y0: box.y0 + a, y1: box.y0 + b }
          : { y0: box.y0, y1: box.y1, x0: box.x0 + a, x1: box.x0 + b },
      );
    }
  }
  return null;
}

/** Runs of lines that are at least `share` gutter, away from the box's edges. */
function gutterBands(l: Lines, share: number, margin: number) {
  const bands: { start: number; end: number; mean: number }[] = [];
  for (let i = 0; i < l.count;) {
    if (l.light(i) < share) {
      i++;
      continue;
    }
    let j = i;
    let sum = 0;
    while (j < l.count && l.light(j) >= share) sum += l.light(j++);
    if (i > margin && j < l.count - margin) bands.push({ start: i, end: j, mean: sum / (j - i) });
    i = j;
  }
  return bands;
}

/** How many sides of the box have a frame (or the page edge) along them. */
function framedSides(page: Page, b: Box, reach: number): number {
  const edge = 3;
  const rows = lines(page, b, 'y');
  const cols = lines(page, b, 'x');
  return (
    (b.y0 <= edge || framedNear(rows, 0, 1, reach) ? 1 : 0) +
    (b.y1 >= page.h - edge || framedNear(rows, rows.count - 1, -1, reach) ? 1 : 0) +
    (b.x0 <= edge || framedNear(cols, 0, 1, reach) ? 1 : 0) +
    (b.x1 >= page.w - edge || framedNear(cols, cols.count - 1, -1, reach) ? 1 : 0)
  );
}

/**
 * The gutter color, read from the page's outer edge. Light gutters win unless the edge is
 * almost all dark (a page with black gutters): dark art that runs off the page (a night
 * scene, a loud sound effect) shouldn't turn the gutters black.
 */
function gutterLevel(gray: Uint8Array, w: number, h: number): number {
  const counts = new Uint32Array(256);
  const ring = Math.max(1, Math.round(Math.min(w, h) * 0.015));
  let total = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < ring || y < ring || x >= w - ring || y >= h - ring) {
        counts[gray[y * w + x]!]! += 1;
        total++;
      }
    }
  }
  let light = 0;
  for (let v = 170; v < 256; v++) light += counts[v]!;
  const from = light >= total * 0.2 ? 160 : 0;
  // Counted in bands of 16, so slightly uneven scans still agree.
  let best = 0;
  let bestCount = -1;
  for (let v = from; v < 256; v += 8) {
    let n = 0;
    for (let d = 0; d < 16 && v + d < 256; d++) n += counts[v + d]!;
    if (n > bestCount) {
      bestCount = n;
      best = v + 8;
    }
  }
  return Math.min(255, best);
}

/**
 * Puts panels in reading order: rows top to bottom; in a row, right to left for manga
 * ('rtl') or left to right ('ltr'). A tall panel beside two stacked ones comes before
 * (manga) or after them, like on paper. Works for boxes drawn by hand too.
 */
export function orderPanels(rects: PanelRect[], direction: ReadingDirection): PanelRect[] {
  if (rects.length <= 1) return [...rects];
  const tolerance = 0.025;
  const groups = (start: (r: PanelRect) => number, size: (r: PanelRect) => number) => {
    const sorted = [...rects].sort((a, b) => start(a) - start(b));
    const out: PanelRect[][] = [];
    let end = -Infinity;
    for (const r of sorted) {
      if (out.length && start(r) < end - tolerance) {
        out[out.length - 1]!.push(r);
        end = Math.max(end, start(r) + size(r));
      } else {
        out.push([r]);
        end = start(r) + size(r);
      }
    }
    return out;
  };
  const rows = groups(
    (r) => r.y,
    (r) => r.h,
  );
  if (rows.length > 1) return rows.flatMap((g) => orderPanels(g, direction));
  const cols = groups(
    (r) => r.x,
    (r) => r.w,
  );
  if (cols.length > 1) {
    if (direction === 'rtl') cols.reverse();
    return cols.flatMap((g) => orderPanels(g, direction));
  }
  // Overlapping every way: top first, then by side.
  return [...rects].sort((a, b) =>
    Math.abs(a.y - b.y) > tolerance
      ? a.y - b.y
      : direction === 'rtl'
        ? b.x + b.w - (a.x + a.w)
        : a.x - b.x,
  );
}
