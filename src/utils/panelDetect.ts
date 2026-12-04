/**
 * Finds the panels on a manga or comic page, and puts them in reading order.
 *
 * How it works:
 * 1. The page is shrunk (about 700 px tall) and made grayscale.
 * 2. The gutter color is read from the page's outer edge: white unless the edge is almost
 *    all dark (pages with black gutters). Dark art running off the page doesn't count.
 * 3. Starting from the edge, every gutter-colored pixel that touches it is filled in, like
 *    a paint bucket. Panel borders stop the fill, so what is left unfilled is the panels.
 * 4. The page is cut along lines that are (almost) all gutter, top to bottom and side to
 *    side, again and again, until a piece has no such line. A speech bubble that crosses
 *    a gutter only blocks part of the line, so the cut still happens.
 * 5. In each piece, the unfilled areas are panel candidates. Tiny ones are dropped, and so
 *    are ones that aren't panel-shaped: big sound effects or titles drawn on the gutter
 *    are loose shapes (gutter reaches in between the letters) that barely touch the edges
 *    of their box, while a panel is solid and framed.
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
const TOLERANCE = 48;
/** A line is a gutter when this share of it is gutter… */
const CUT_SHARE = 0.8;
/**
 * …or, in a second try, this share, when the gutter is a thin band (a bubble or sound
 * effect drawn across it blocks part of the line).
 */
const LOOSE_SHARE = 0.5;
const LOOSE_BAND = 0.08;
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

/** The panels of a grayscale page, as pixel boxes. Exported for tests. */
export function findPanelBoxes(gray: Uint8Array, w: number, h: number): Box[] {
  const gutter = gutterLevel(gray, w, h);
  const isGutter = (v: number) => Math.abs(v - gutter) <= TOLERANCE;

  // 3. Paint-bucket fill from the edge.
  const outside = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!outside[i] && isGutter(gray[i]!)) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }

  // A page with no gutter at all (one full-bleed picture) is one panel.
  const filled = outside.reduce((n, v) => n + v, 0);
  if (filled < w * h * 0.01) return [{ x0: 0, y0: 0, x1: w, y1: h }];

  // 4. Cut along gutter lines, 5. collect the panels in each piece.
  const panels: Box[] = [];
  const minArea = MIN_AREA * w * h;
  const minSide = Math.min(w, h) * 0.05;
  const visit = (box: Box, depth: number) => {
    const tight = trim(box, outside, w);
    if (!tight) return;
    const pieces = depth < 12 ? cut(tight, outside, w) : null;
    if (pieces) {
      pieces.forEach((p) => visit(p, depth + 1));
      return;
    }
    for (const { box: c, count } of components(tight, outside, w)) {
      const bw = c.x1 - c.x0;
      const bh = c.y1 - c.y0;
      if (bw * bh < minArea || bw < minSide || bh < minSide) continue;
      if (looksLikePanel(c, count, outside, w)) panels.push(c);
    }
  };
  visit({ x0: 0, y0: 0, x1: w, y1: h }, 0);
  if (panels.length === 0) return [{ x0: 0, y0: 0, x1: w, y1: h }];
  return absorbInner(panels);
}

/**
 * A panel is a near-solid area, mostly framed along the edges of its box. Big sound
 * effects or title lettering drawn on the gutter aren't: gutter reaches in between the
 * letters, and the lettering only touches its box here and there.
 */
function looksLikePanel(box: Box, count: number, outside: Uint8Array, w: number): boolean {
  const { x0, y0, x1, y1 } = box;
  const fill = count / ((x1 - x0) * (y1 - y0));
  if (fill >= 0.9) return true;
  // Share of each edge (3 px deep) that isn't gutter: a frame line makes it close to 1.
  const depth = 3;
  const covered = (n: number, at: (i: number, d: number) => number) => {
    let hit = 0;
    for (let i = 0; i < n; i++) {
      for (let d = 0; d < depth; d++) {
        if (!outside[at(i, d)]) {
          hit++;
          break;
        }
      }
    }
    return hit / n;
  };
  const bw = x1 - x0;
  const bh = y1 - y0;
  const frame =
    (covered(bw, (i, d) => (y0 + d) * w + x0 + i) +
      covered(bw, (i, d) => (y1 - 1 - d) * w + x0 + i) +
      covered(bh, (i, d) => (y0 + i) * w + x0 + d) +
      covered(bh, (i, d) => (y0 + i) * w + x1 - 1 - d)) /
    4;
  // Slanted panels fill less of their box but still touch most of its edges.
  return fill >= 0.5 && frame >= 0.6;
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

/** The box shrunk to what isn't gutter, or null when it's all gutter. */
function trim(box: Box, outside: Uint8Array, w: number): Box | null {
  let { x0, y0, x1, y1 } = box;
  const rowEmpty = (y: number) => {
    for (let x = x0; x < x1; x++) if (!outside[y * w + x]) return false;
    return true;
  };
  const colEmpty = (x: number) => {
    for (let y = y0; y < y1; y++) if (!outside[y * w + x]) return false;
    return true;
  };
  while (y0 < y1 && rowEmpty(y0)) y0++;
  while (y1 > y0 && rowEmpty(y1 - 1)) y1--;
  while (x0 < x1 && colEmpty(x0)) x0++;
  while (x1 > x0 && colEmpty(x1 - 1)) x1--;
  return x1 - x0 > 2 && y1 - y0 > 2 ? { x0, y0, x1, y1 } : null;
}

/**
 * Splits the box along gutter lines: rows first, then columns; clean gutters first, then
 * thin bands that are mostly gutter. Null if there are none.
 */
function cut(box: Box, outside: Uint8Array, w: number): Box[] | null {
  const { x0, y0, x1, y1 } = box;
  const rows = Array.from({ length: y1 - y0 }, (_, i) => {
    let n = 0;
    for (let x = x0; x < x1; x++) n += outside[(y0 + i) * w + x]!;
    return n / (x1 - x0);
  });
  const cols = Array.from({ length: x1 - x0 }, (_, i) => {
    let n = 0;
    for (let y = y0; y < y1; y++) n += outside[y * w + x0 + i]!;
    return n / (y1 - y0);
  });
  for (const [threshold, band] of [
    [CUT_SHARE, 1],
    [LOOSE_SHARE, LOOSE_BAND],
  ] as const) {
    const byRows = splitRuns(rows, y0, threshold, band);
    if (byRows) return byRows.map(([a, b]) => ({ x0, y0: a, x1, y1: b }));
    const byCols = splitRuns(cols, x0, threshold, band);
    if (byCols) return byCols.map(([a, b]) => ({ x0: a, y0, x1: b, y1 }));
  }
  return null;
}

/**
 * Ranges between gutter lines: lines where `threshold` of the line is gutter. With
 * `maxBand` below 1 (the loose try), only the strongest band no thicker than `maxBand` of
 * the length is used: the pieces then get the strict try again, so a half-gutter line
 * beside a tall panel doesn't cut that panel in two.
 */
function splitRuns(
  share: number[],
  offset: number,
  threshold: number,
  maxBand: number,
): [number, number][] | null {
  const gutter = share.map((s) => s >= threshold);
  if (maxBand < 1) {
    const limit = share.length * maxBand;
    let best: [number, number] | null = null;
    let bestShare = 0;
    for (let i = 0; i < gutter.length;) {
      if (!gutter[i]) {
        i++;
        continue;
      }
      let j = i;
      let sum = 0;
      while (j < gutter.length && gutter[j]) sum += share[j++]!;
      const inner = i > 0 && j < gutter.length;
      if (inner && j - i <= limit && sum / (j - i) > bestShare) {
        bestShare = sum / (j - i);
        best = [i, j];
      }
      i = j;
    }
    if (!best) return null;
    gutter.fill(false);
    gutter.fill(true, best[0], best[1]);
  }
  const parts: [number, number][] = [];
  let start = -1;
  gutter.forEach((isGutter, i) => {
    if (!isGutter) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      parts.push([start + offset, i + offset]);
      start = -1;
    }
  });
  if (start >= 0) parts.push([start + offset, share.length + offset]);
  // Thin slivers (a bubble's tail, a line of text) aren't parts of their own.
  const minLength = Math.max(4, share.length * 0.04);
  const kept = parts.filter(([a, b]) => b - a >= minLength);
  return kept.length > 1 ? kept : null;
}

/** The separate not-gutter areas in the box: their bounds and size in pixels. */
function components(box: Box, outside: Uint8Array, w: number): { box: Box; count: number }[] {
  const { x0, y0, x1, y1 } = box;
  const bw = x1 - x0;
  const seen = new Uint8Array(bw * (y1 - y0));
  const found: { box: Box; count: number }[] = [];
  const stack: number[] = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const local = (y - y0) * bw + (x - x0);
      if (seen[local] || outside[y * w + x]) continue;
      const c = { x0: x, y0: y, x1: x + 1, y1: y + 1 };
      let count = 0;
      seen[local] = 1;
      stack.push(local);
      while (stack.length) {
        const l = stack.pop()!;
        count++;
        const lx = (l % bw) + x0;
        const ly = Math.floor(l / bw) + y0;
        if (lx < c.x0) c.x0 = lx;
        if (lx + 1 > c.x1) c.x1 = lx + 1;
        if (ly < c.y0) c.y0 = ly;
        if (ly + 1 > c.y1) c.y1 = ly + 1;
        const step = (nx: number, ny: number) => {
          if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) return;
          const nl = (ny - y0) * bw + (nx - x0);
          if (!seen[nl] && !outside[ny * w + nx]) {
            seen[nl] = 1;
            stack.push(nl);
          }
        };
        step(lx - 1, ly);
        step(lx + 1, ly);
        step(lx, ly - 1);
        step(lx, ly + 1);
      }
      found.push({ box: c, count });
    }
  }
  return found;
}

/** Drops boxes that sit mostly inside a bigger one (a bubble or effect over a panel). */
function absorbInner(boxes: Box[]): Box[] {
  const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
  const sorted = [...boxes].sort((a, b) => area(b) - area(a));
  const kept: Box[] = [];
  for (const b of sorted) {
    const host = kept.find((k) => {
      const ix = Math.max(0, Math.min(k.x1, b.x1) - Math.max(k.x0, b.x0));
      const iy = Math.max(0, Math.min(k.y1, b.y1) - Math.max(k.y0, b.y0));
      return ix * iy >= area(b) * 0.6;
    });
    if (host) {
      host.x0 = Math.min(host.x0, b.x0);
      host.y0 = Math.min(host.y0, b.y0);
      host.x1 = Math.max(host.x1, b.x1);
      host.y1 = Math.max(host.y1, b.y1);
    } else kept.push({ ...b });
  }
  return kept;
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
