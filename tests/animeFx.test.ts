import { describe, expect, it } from 'vitest';
import type { CanvasElement, CellMedia } from '@/types';
import { applyBuildUp, DEFAULT_BUILD, removeBuildUp } from '@/utils/buildUp';
import {
  AT_EASE,
  FINISH_DELAY,
  glitchGaps,
  inkPolygon,
  lookFilter,
  lookPolygon,
  posterLook,
  posterMoments,
  STARS,
  starScale,
  FLASH_TIME,
  impactLandings,
  posterShake,
  SHAKE_TIME,
  slashEdge,
  slashLineAlpha,
  slashPolygon,
  STILL,
} from '@/utils/animeFx';
import { boxAppearance, getAppearance, TRANSITIONS } from '@/utils/elementTiming';

const item = (start: number, kind: 'impact' | 'slash' | 'dash', duration = 0.6) =>
  ({ id: `i${start}`, start, enter: { kind, duration } }) as unknown as CellMedia;

const timed = (from: number, enter: 'impact' | 'slash' | 'dash'): CanvasElement =>
  ({
    id: `e${from}`,
    hidden: false,
    timing: { from, until: null, enter, exit: 'none', duration: 0.5, slowZoom: false },
  }) as unknown as CanvasElement;

/** Is (x, y) on the shown side of the cut? */
const shown = (wipe: number, x: number, y: number) => {
  const [[x0], [x1]] = slashEdge(wipe);
  return x <= x0 + (x1 - x0) * y;
};

describe('anime entrances', () => {
  it('are offered as transitions', () => {
    const ids = TRANSITIONS.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(['impact', 'slash', 'dash']));
  });

  it('end exactly at rest', () => {
    for (const kind of ['impact', 'slash', 'dash'] as const) {
      const look = boxAppearance(item(1, kind), 1.6);
      expect(look).toMatchObject({ opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0 });
      expect(look.wipe ?? 1).toBe(1);
      expect(look.streak ?? 0).toBe(0);
    }
  });

  it('impact starts big and speeds up into the landing', () => {
    const at = (t: number) => boxAppearance(item(0, 'impact'), t).scale;
    expect(at(0)).toBeGreaterThan(1.5);
    // It shrinks more in the last fifth than in the first.
    expect(at(0.48) - at(0.59)).toBeGreaterThan(at(0) - at(0.12));
  });

  it('slash cuts across the box from left to right', () => {
    const look = (t: number) => boxAppearance(item(0, 'slash'), t).wipe ?? 1;
    expect(look(0)).toBe(0);
    expect(shown(look(0), 0, 0)).toBe(true); // the corner is the edge itself
    expect(shown(look(0), 0.01, 0.5)).toBe(false);
    const mid = look(0.25);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(1);
    expect(shown(mid, 0.05, 0.9)).toBe(true);
    expect(shown(mid, 0.95, 0.1)).toBe(false);
    // At the end the whole box is inside the shown side.
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      expect(shown(1, x, y)).toBe(true);
    }
    expect(slashLineAlpha(mid)).toBe(1);
    expect(slashLineAlpha(1)).toBe(0);
    expect(slashPolygon(0.5)).toHaveLength(4);
  });

  it('speed dash comes from the right with speed lines that die out', () => {
    const at = (t: number) => boxAppearance(item(0, 'dash'), t);
    expect(at(0).dx).toBeCloseTo(0.9);
    expect(at(0).streak).toBe(1);
    // Most of the way is covered quickly; then it stops hard.
    expect(at(0.15).dx).toBeLessThan(0.25);
    expect(at(0.3).streak ?? 0).toBeLessThan(at(0.1).streak ?? 0);
  });

  it('elements use the same looks', () => {
    const el = timed(2, 'dash');
    expect(getAppearance(el, 2, 10).dx).toBeCloseTo(0.9);
    expect(getAppearance(el, 2.5, 10).dx).toBe(0);
  });
});

describe('impact shake', () => {
  it('finds when impact parts land', () => {
    const cells = { 0: [item(1, 'impact')], 1: [item(2, 'slash')], 5: [item(3, 'impact')] };
    const elements = [timed(4, 'impact'), { ...timed(5, 'impact'), hidden: true } as CanvasElement];
    const landings = impactLandings({ cells, elements }, 2);
    expect(landings).toHaveLength(2);
    expect(landings[0]).toBeCloseTo(1.6);
    expect(landings[1]).toBeCloseTo(4.5);
  });

  it('flashes and shakes right after landing, then is still', () => {
    expect(posterShake([1.6], 1.5)).toBe(STILL);
    const hit = posterShake([1.6], 1.6);
    expect(hit.flash).toBeGreaterThan(0.7);
    const later = posterShake([1.6], 1.6 + FLASH_TIME + 0.02);
    expect(later.flash).toBe(0);
    expect(later.zoom).toBeGreaterThan(1);
    expect(posterShake([1.6], 1.6 + SHAKE_TIME)).toBe(STILL);
  });

  it('never shows the poster edges', () => {
    for (let t = 0; t < SHAKE_TIME; t += 0.005) {
      const s = posterShake([0], t);
      // Zoomed around the middle, the edge moves in by (zoom - 1) / 2 of the poster.
      expect(Math.abs(s.dx) * s.zoom).toBeLessThanOrEqual((s.zoom - 1) / 2 + 1e-9);
      expect(Math.abs(s.dy) * s.zoom).toBeLessThanOrEqual((s.zoom - 1) / 2 + 1e-9);
    }
  });

  it('is the same every time (no randomness)', () => {
    expect(posterShake([0.4, 1], 1.1)).toEqual(posterShake([0.4, 1], 1.1));
  });
});

/** Nonzero winding (how CSS polygon() and canvas clip() fill): is (x, y) inside? */
function inside(points: Array<[number, number]>, x: number, y: number): boolean {
  let winding = 0;
  for (let i = 0; i < points.length; i++) {
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[(i + 1) % points.length]!;
    if (y0 <= y && y1 > y && (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0) > 0) winding++;
    else if (y0 > y && y1 <= y && (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0) < 0) winding--;
  }
  return winding !== 0;
}

describe('more anime entrances', () => {
  it('all end exactly at rest', () => {
    for (const kind of ['manga', 'sparkle', 'glitch', 'ink'] as const) {
      const look = boxAppearance({ ...item(1, 'impact'), enter: { kind, duration: 0.6 } }, 1.6);
      expect(lookPolygon(look)).toBeNull();
      expect(lookFilter(look, 1)).toBe('');
    }
  });

  it('manga to colour starts black-and-white and the colour floods in', () => {
    const at = (t: number) =>
      boxAppearance({ ...item(0, 'impact'), enter: { kind: 'manga', duration: 1 } }, t);
    expect(at(0.2).mono).toBe(1);
    expect(at(0.7).mono).toBeGreaterThan(0);
    expect(at(0.7).mono).toBeLessThan(1);
    expect(lookFilter(at(0.2), 1)).toContain('grayscale(1');
  });

  it('glitch in leaves slices out and splits the colours', () => {
    const look = boxAppearance(
      { ...item(0, 'impact'), enter: { kind: 'glitch', duration: 1 } },
      0.1,
    );
    const outline = lookPolygon(look)!;
    const gaps = glitchGaps(look.glitch!, look.glitchStep!);
    expect(gaps.length).toBeGreaterThan(0);
    for (const [top, bottom] of gaps) expect(inside(outline, 0.5, (top + bottom) / 2)).toBe(false);
    // A point in no gap is kept.
    const kept = [0.001, 0.25, 0.5, 0.75, 0.999].find((y) =>
      gaps.every(([a, b]) => y < a || y > b),
    )!;
    expect(inside(outline, 0.5, kept)).toBe(true);
    expect(lookFilter(look, 1)).toContain('drop-shadow');
  });

  it('ink brush paints the rows one after another', () => {
    expect(inside(inkPolygon(0), 0.5, 0.1)).toBe(false);
    // A third of the way: the top row is painted, the bottom isn't.
    expect(inside(inkPolygon(0.34), 0.5, 0.1)).toBe(true);
    expect(inside(inkPolygon(0.34), 0.5, 0.9)).toBe(false);
    // Mid-row: left of the brush painted, right of it not yet.
    expect(inside(inkPolygon(0.5), 0.1, 0.5)).toBe(true);
    expect(inside(inkPolygon(0.45), 0.95, 0.5)).toBe(false);
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0.5, 0.5],
    ] as const) {
      expect(inside(inkPolygon(1), x, y)).toBe(true);
    }
  });

  it('sparkle stars twinkle in turn and are gone at the end', () => {
    const shining = (p: number) => STARS.filter((s) => starScale(s.at, p) > 0).length;
    expect(shining(0.3)).toBeGreaterThan(1);
    expect(shining(1)).toBe(0);
  });
});

describe('finisher', () => {
  const box = (finish?: 'hit' | 'zoom') =>
    ({
      id: 'i',
      start: 1,
      enter: { kind: 'drop', duration: 0.5, ...(finish ? { finish } : {}) },
    }) as unknown as CellMedia;

  it('is found on the last part', () => {
    expect(posterMoments({ cells: { 0: [box('hit')] }, elements: [] }, 1).finish).toEqual({
      kind: 'hit',
      at: 1.5 + FINISH_DELAY,
    });
    expect(posterMoments({ cells: { 0: [box()] }, elements: [] }, 1).finish).toBeNull();
  });

  it('big hit: a strong flash, shake and focus lines rushing in, then calm', () => {
    const moments = { impacts: [], finish: { kind: 'hit' as const, at: 2 } };
    expect(posterLook(moments, 1.9)).toBe(AT_EASE);
    const hit = posterLook(moments, 2);
    expect(hit.flash).toBeGreaterThan(0.9);
    expect(hit.focus?.rush).toBe(0);
    expect(posterLook(moments, 2.3).focus).toEqual({ rush: 1, alpha: 1 });
    expect(posterLook(moments, 4)).toBe(AT_EASE);
  });

  it('slow zoom pushes in and holds', () => {
    const moments = { impacts: [], finish: { kind: 'zoom' as const, at: 2 } };
    expect(posterLook(moments, 3).zoom).toBeGreaterThan(1);
    expect(posterLook(moments, 6).zoom).toBeCloseTo(1.07);
    expect(posterLook(moments, 6).flash).toBe(0);
  });

  it('animate the poster puts it on the last part only, and removing takes it away', () => {
    const cells = { 0: [box()], 1: [{ ...box(), id: 'j' }] };
    const rects = [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ];
    const built = applyBuildUp({ cells, elements: [] }, rects, { ...DEFAULT_BUILD, finish: 'hit' });
    expect(built.cells[0]![0]!.enter?.finish).toBeUndefined();
    expect(built.cells[1]![0]!.enter?.finish).toBe('hit');
    expect(removeBuildUp(built).cells[1]![0]!.enter).toBeUndefined();
  });
});
