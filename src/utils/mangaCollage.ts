import type { CellRect, LayoutNode, SplitDirection } from '@/types';
import { clampTilts, resolveLayout, split } from './layoutTree';

/** Most panels the generator makes (more gets too small to see on a phone). */
export const MAX_COLLAGE_PANELS = 16;

type Random = () => number;

const between = (random: Random, lo: number, hi: number) => lo + random() * (hi - lo);

/** Random slant for a divider: a clear manga-style tilt, either way. */
const slant = (random: Random) => between(random, 0.1, 0.26) * (random() < 0.5 ? -1 : 1);

/** Sizes for `counts` panels: proportional to how many panels each part holds, jittered. */
function sizesFor(counts: number[], random: Random): number[] {
  const raw = counts.map((c) => c * between(random, 0.85, 1.15));
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((r) => r / total);
}

/** Splits `k` panels into `parts` groups as evenly as possible, extras placed at random. */
function spread(k: number, parts: number, random: Random): number[] {
  const counts = Array.from({ length: parts }, () => Math.floor(k / parts));
  let extra = k - counts.reduce((a, b) => a + b, 0);
  while (extra > 0) {
    const i = Math.floor(random() * parts);
    if (counts[i]! < Math.ceil(k / parts)) {
      counts[i]!++;
      extra--;
    }
  }
  return counts;
}

/**
 * `k` panels in an area of `w` × `h` (real proportions, so strips run along the long
 * side). Cells are numbered later.
 */
function panels(k: number, w: number, h: number, random: Random): LayoutNode {
  if (k <= 1) return { type: 'cell', cell: -1 };
  // Wide areas get side-by-side strips, tall ones stacked strips.
  const direction: SplitDirection = w >= h ? 'horizontal' : 'vertical';
  const parts = k <= 3 ? k : k <= 6 ? 2 : k <= 10 ? 3 : 4;
  const counts = spread(k, parts, random);
  const sizes = sizesFor(counts, random);
  const children = counts.map((c, i) =>
    direction === 'horizontal'
      ? panels(c, w * sizes[i]!, h, random)
      : panels(c, w, h * sizes[i]!, random),
  );
  const node = split(direction, children, sizes);
  if (node.type !== 'split') return node;
  return clampTilts({ ...node, tilts: children.slice(1).map(() => slant(random)) });
}

/** Numbers the boxes 0…n-1 in tree order (the layout's invariant). */
function number(node: LayoutNode, next = { n: 0 }): LayoutNode {
  if (node.type === 'cell') return { type: 'cell', cell: next.n++ };
  return { ...node, children: node.children.map((c) => number(c, next)) };
}

/**
 * A random manga-style collage of `count` slanted panels for a canvas of the given
 * proportions (width / height): one big "hero" panel and the rest in slanted strips.
 * Every line stays draggable and tiltable like any layout.
 */
export function generateMangaCollage(
  count: number,
  aspect: number,
  random: Random = Math.random,
): LayoutNode {
  const n = Math.max(1, Math.min(MAX_COLLAGE_PANELS, Math.round(count)));
  if (n === 1) return { type: 'cell', cell: 0 };
  if (n === 2) {
    const direction: SplitDirection = aspect >= 1 ? 'horizontal' : 'vertical';
    const node = split(direction, [panels(1, 1, 1, random), panels(1, 1, 1, random)]);
    return number(
      node.type === 'split' ? clampTilts({ ...node, tilts: [slant(random) * 1.6] }) : node,
    );
  }

  // The hero panel takes a side (along the long side of the canvas), the rest share the
  // other part.
  const direction: SplitDirection = aspect >= 1 ? 'horizontal' : 'vertical';
  const heroShare = between(random, 0.36, 0.5);
  const heroFirst = random() < 0.5;
  const restW = direction === 'horizontal' ? aspect * (1 - heroShare) : aspect;
  const restH = direction === 'horizontal' ? 1 : 1 - heroShare;
  const rest = panels(n - 1, restW, restH, random);
  const hero: LayoutNode = { type: 'cell', cell: -1 };
  const node = split(
    direction,
    heroFirst ? [hero, rest] : [rest, hero],
    heroFirst ? [heroShare, 1 - heroShare] : [1 - heroShare, heroShare],
  );
  return number(node.type === 'split' ? clampTilts({ ...node, tilts: [slant(random)] }) : node);
}

/** Area of a box (its slanted outline when it has one), as a fraction of the canvas. */
function boxArea(rect: CellRect, polygon: Array<[number, number]> | null): number {
  if (!polygon) return rect.w * rect.h;
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % polygon.length]!;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/** Box numbers from the biggest to the smallest (the first is the hero panel). */
export function boxesBySize(root: LayoutNode): number[] {
  const { cells, polygons } = resolveLayout(root);
  return cells
    .map((rect, i) => ({ i, area: boxArea(rect, polygons[i] ?? null) }))
    .sort((a, b) => b.area - a.area)
    .map(({ i }) => i);
}
