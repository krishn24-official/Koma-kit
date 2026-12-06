/**
 * Smart layout: which ready layouts suit the pictures' shapes, so the least is cut
 * off. Each box shows the picture filling it, so a tall picture in a wide box loses
 * its top and bottom: it keeps (narrower shape ÷ wider shape) of itself. A layout's
 * score is the share kept, averaged over the pictures, with each picture put in the
 * box that suits it best (every order is tried for up to 7 pictures; more are matched
 * by shape, widest picture to widest box).
 */
import { LAYOUTS } from '@/constants/layouts';
import type { CanvasStyle, CellMedia, LayoutPreset, Size } from '@/types';
import { getCellRects } from './layoutMath';
import { cell, resolveLayout, split } from './layoutTree';

export interface LayoutFit {
  preset: LayoutPreset;
  /** Share of the pictures kept (0–1). */
  kept: number;
  /** order[box] = which picture group goes in that box. */
  order: number[];
}

/** How much of a picture shaped `a` (width ÷ height) a box shaped `b` keeps. */
const keeps = (a: number, b: number) => Math.min(a, b) / Math.max(a, b);

function permutations(n: number): number[][] {
  if (n <= 1) return [[0].slice(0, n)];
  const out: number[][] = [];
  for (const rest of permutations(n - 1)) {
    for (let i = 0; i <= rest.length; i++) out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
  }
  return out;
}

/** The best order of pictures (shapes) over boxes (shapes), and its share kept. */
function bestOrder(pictures: number[], boxes: number[]): { order: number[]; kept: number } {
  const n = pictures.length;
  if (n <= 7) {
    let best = { order: [] as number[], kept: -1 };
    for (const order of permutations(n)) {
      let sum = 0;
      for (let b = 0; b < n; b++) sum += keeps(pictures[order[b]!]!, boxes[b]!);
      if (sum > best.kept) best = { order, kept: sum };
    }
    return { order: best.order, kept: best.kept / n };
  }
  const byPicture = pictures.map((a, i) => [a, i] as const).sort((x, y) => x[0] - y[0]);
  const byBox = boxes.map((b, i) => [b, i] as const).sort((x, y) => x[0] - y[0]);
  const order = new Array<number>(n);
  let sum = 0;
  byBox.forEach(([b, box], k) => {
    const [a, picture] = byPicture[k]!;
    order[box] = picture;
    sum += keeps(a, b);
  });
  return { order, kept: sum / n };
}

/** Shape (width ÷ height) of a box's picture as shown (its crop). */
export const pictureShape = (item: CellMedia): number =>
  (item.naturalWidth * item.crop.w) / Math.max(1, item.naturalHeight * item.crop.h);

/**
 * Ready layouts with exactly one box per picture group, best first. `shapes` are the
 * groups' picture shapes (a group is everything in one box; its first item counts).
 */
export function rankLayouts(
  shapes: number[],
  design: Size,
  style: CanvasStyle,
  candidates: LayoutPreset[] = LAYOUTS,
): LayoutFit[] {
  if (shapes.length === 0) return [];
  return candidates
    .flatMap((preset) => {
      const cells = resolveLayout(preset.root).cells;
      if (cells.length !== shapes.length) return [];
      const boxes = getCellRects(cells, design, style, 1).map(
        (r) => r.width / Math.max(1, r.height),
      );
      const { order, kept } = bestOrder(shapes, boxes);
      return [{ preset, kept, order }];
    })
    .sort((a, b) => b.kept - a.kept);
}

/** Share kept by the design as it is now (pictures in their current boxes). */
export function currentKept(shapes: number[], boxes: number[]): number {
  if (shapes.length === 0) return 1;
  return shapes.reduce((sum, a, i) => sum + keeps(a, boxes[i] ?? a), 0) / shapes.length;
}

/**
 * Plain grids of `n` boxes: every number of rows, the boxes shared out evenly (rows with
 * one more box at the bottom). For counts no ready layout has, like 5 or 8.
 */
export function evenGrids(n: number): LayoutPreset[] {
  const out: LayoutPreset[] = [];
  for (let rowCount = 1; rowCount <= Math.min(n, 5); rowCount++) {
    const small = Math.floor(n / rowCount);
    const big = n % rowCount;
    const counts = Array.from({ length: rowCount }, (_, r) =>
      r >= rowCount - big ? small + 1 : small,
    );
    if (counts.some((c) => c > 5)) continue;
    let next = 0;
    const rows = counts.map((c) =>
      c === 1
        ? cell(next++)
        : split(
            'horizontal',
            Array.from({ length: c }, () => cell(next++)),
          ),
    );
    const root = rows.length === 1 ? rows[0]! : split('vertical', rows);
    out.push({ id: `even-${counts.join('-')}`, name: `Rows of ${counts.join(', ')}`, root });
  }
  return out;
}
