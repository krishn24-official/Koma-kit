import { describe, expect, it } from 'vitest';
import type { CanvasElement, CellMedia, CellRect } from '@/types';
import {
  applyBuildUp,
  buildEnd,
  buildLength,
  buildParts,
  DEFAULT_BUILD,
  hasBuildUp,
  removeBuildUp,
} from '@/utils/buildUp';
import { boxAppearance, getAppearance } from '@/utils/elementTiming';
import { getActiveItem, getTimelineDuration } from '@/utils/timeline';

const picture = (id: string, start = 0): CellMedia =>
  ({ id, kind: 'image', start, delay: 0, trimStart: 0, trimEnd: 0, duration: 0 }) as CellMedia;
const text = (id: string, y: number, timing?: CanvasElement['timing']): CanvasElement =>
  ({ id, type: 'text', x: 0.5, y, hidden: false, timing }) as CanvasElement;

// Two boxes side by side on top, one wide box below.
const boxes: CellRect[] = [
  { x: 0, y: 0, w: 0.5, h: 0.5 },
  { x: 0.5, y: 0, w: 0.5, h: 0.5 },
  { x: 0, y: 0.5, w: 1, h: 0.5 },
];
const design = () => ({
  cells: { 0: [picture('a')], 1: [picture('b')], 2: [picture('c')] },
  elements: [text('title', 0.05)],
});
const options = { ...DEFAULT_BUILD, lead: 0.4, gap: 0.5, duration: 0.6 };

describe('poster build-up order', () => {
  it('pictures in reading order, then text', () => {
    expect(buildParts(design(), boxes, 'boxes-first')).toEqual([
      { kind: 'box', index: 0 },
      { kind: 'box', index: 1 },
      { kind: 'box', index: 2 },
      { kind: 'element', id: 'title' },
    ]);
  });

  it('top to bottom puts a title at the top first', () => {
    expect(buildParts(design(), boxes, 'top-to-bottom')[0]).toEqual({
      kind: 'element',
      id: 'title',
    });
  });

  it('leaves out empty boxes and items the user timed', () => {
    const d = { cells: { 2: [picture('c')] }, elements: [text('t', 0.1, { from: 3 } as never)] };
    expect(buildParts(d, boxes, 'boxes-first')).toEqual([{ kind: 'box', index: 2 }]);
  });
});

describe('poster build-up timing', () => {
  it('starts empty and brings each part in one after another', () => {
    const built = applyBuildUp(design(), boxes, options);
    expect(built.cells[0]![0]!.start).toBeCloseTo(0.4);
    expect(built.cells[1]![0]!.start).toBeCloseTo(0.9);
    expect(built.cells[2]![0]!.start).toBeCloseTo(1.4);
    expect(built.elements[0]!.timing).toMatchObject({ from: 1.9, enter: 'drop', build: true });
    // At the start nothing is there; at the end everything is, at rest.
    expect(getActiveItem(built.cells[0], 0)).toBeNull();
    expect(getAppearance(built.elements[0]!, 0, 10).visible).toBe(false);
    const end = buildEnd(built);
    expect(end).toBeCloseTo(2.5);
    expect(boxAppearance(getActiveItem(built.cells[2], end), end).dy).toBe(0);
    expect(getAppearance(built.elements[0]!, end, 10).opacity).toBe(1);
    // The poster stays a moment after the last part.
    expect(getTimelineDuration(built.cells, 3, built.elements)).toBeGreaterThan(end);
    expect(buildLength(4, options)).toBeCloseTo(2.5);
  });

  it('a dropping picture starts above its place and lands', () => {
    const built = applyBuildUp(design(), boxes, options);
    const item = built.cells[0]![0]!;
    const early = boxAppearance(item, item.start + 0.05);
    expect(early.dy).toBeLessThan(-0.1);
    expect(boxAppearance(item, item.start + 0.6).dy).toBe(0);
  });

  it('keeps the timeline inside a box with several pictures', () => {
    const d = { ...design(), cells: { 0: [picture('a'), picture('a2', 3)] } };
    const built = applyBuildUp(d, boxes, options);
    expect(built.cells[0]!.map((i) => i.start)).toEqual([0.4, 3.4]);
  });

  it('can be applied again and removed, back to the poster it was', () => {
    const once = applyBuildUp(design(), boxes, options);
    const twice = applyBuildUp(once, boxes, { ...options, gap: 1 });
    expect(twice.cells[2]![0]!.start).toBeCloseTo(2.4);
    const removed = removeBuildUp(twice);
    expect(hasBuildUp(removed)).toBe(false);
    expect(removed.cells[2]![0]!.start).toBe(0);
    expect(removed.cells[2]![0]!.enter).toBeUndefined();
    expect(removed.elements[0]!.timing).toBeUndefined();
    expect(buildEnd(removed)).toBe(0);
  });
});
