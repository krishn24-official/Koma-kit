// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findTools } from '@/utils/findTools';
import { carouselGroups, frameSlideSize, placeIn } from '@/utils/frameSlides';
import { DEFAULT_LOOK, THEMES, prepare, type GraphData } from '@/utils/graph/core';
import { chartSlides, slideItemCount, slideWindows } from '@/utils/graph/slides';
import { tableItems, tableShown } from '@/utils/graph/table';
import {
  normalSplit,
  splitCanvasSize,
  splitColumns,
  splitLayout,
  splitPieces,
} from '@/utils/slideSplit';

const row = (label: string, values: string[]) => ({ id: label, label, values });

/** A top 25: Movie 1 has 25, Movie 25 has 1. */
const top25: GraphData = {
  series: ['Crore'],
  rows: Array.from({ length: 25 }, (_, i) => row(`Movie ${i + 1}`, [String(25 - i)])),
};

describe('editor carousel splits', () => {
  it('takes up to 20 Instagram slides', () => {
    const size = splitCanvasSize({ platform: 'instagram', slides: 25, shape: '4:5' });
    expect(size.split).toEqual({ platform: 'instagram', slides: 20, shape: '4:5' });
    expect(size.width).toBe(1080 * 20);
    expect(size.height).toBe(1350);
  });

  it("keeps X's grid for 2–4 pictures", () => {
    const four = splitCanvasSize({ platform: 'x', pictures: 4 });
    expect(four.width).toBe(2400);
    expect(splitPieces(four.split!)).toHaveLength(4);
    expect(splitColumns(four.split!)).toBe(2);
  });

  it('makes 5–20 X pictures a row of slides', () => {
    const split = normalSplit({ platform: 'x', pictures: 12 });
    expect(split).toEqual({ platform: 'x', pictures: 12, shape: '1:1' });
    const size = splitCanvasSize({ platform: 'x', pictures: 12, shape: '4:5' });
    expect(size.width).toBe(1080 * 12);
    expect(size.height).toBe(1350);
    const pieces = splitPieces(size.split!);
    expect(pieces).toHaveLength(12);
    expect(pieces[11]!.x).toBeCloseTo(11 / 12);
    expect(splitColumns(size.split!)).toBe(12);
    expect(splitLayout(size.split!)).toMatchObject({ direction: 'horizontal' });
    expect(normalSplit({ platform: 'x', pictures: 50 })).toMatchObject({ pictures: 20 });
    // Back to 3: the grid again, no shape.
    expect(normalSplit({ platform: 'x', pictures: 3, shape: '4:5' })).toEqual({
      platform: 'x',
      pictures: 3,
    });
  });
});

describe('chart carousel', () => {
  it('shares items out evenly, at most 20 slides', () => {
    expect(slideWindows(25, 10)).toEqual([
      { from: 0, to: 9 },
      { from: 9, to: 17 },
      { from: 17, to: 25 },
    ]);
    expect(slideWindows(20, 10)).toHaveLength(2);
    expect(slideWindows(40, 1)).toHaveLength(20);
    expect(slideWindows(0, 5)).toEqual([]);
  });

  it('keeps the whole chart order and scale on each slide', () => {
    const look = { ...DEFAULT_LOOK, type: 'bar' as const, sort: 'asc' as const, subtitle: '' };
    expect(slideItemCount(top25, look)).toBe(25);
    const slides = chartSlides(top25, look, 10, true);
    expect(slides).toHaveLength(3);
    const second = prepare(slides[1]!.data, slides[1]!.look, THEMES.dark);
    // Sorted smallest first over the whole chart: slide 2 carries on from slide 1.
    expect(second.labels[0]).toBe('Movie 16');
    expect(second.labels).toHaveLength(8);
    // The whole chart is kept for the scale, and totals are the whole chart's.
    expect(second.whole?.labels).toHaveLength(25);
    expect(second.series[0]!.total).toBe(325);
    expect(slides[1]!.look.subtitle).toBe('2/3');
    expect(chartSlides(top25, look, 10, false)[0]!.look.subtitle).toBe('');
  });

  it('carries the places on in a top table', () => {
    const look = { ...DEFAULT_LOOK, type: 'table' as const, sort: 'desc' as const, barsShown: 5 };
    // All rows go over the slides, not only the first barsShown.
    expect(slideItemCount(top25, look)).toBe(25);
    const [, second] = chartSlides(top25, look, 10, true);
    const rows = tableShown(tableItems(second!.data, look), look, second!.data.slide);
    expect(rows[0]!.label).toBe('Movie 10');
  });

  it('only splits charts with items along the bottom', () => {
    expect(slideItemCount(top25, { ...DEFAULT_LOOK, type: 'pie' })).toBe(0);
  });
});

describe('frame carousels', () => {
  it('makes groups of up to 20, joining a lone last frame', () => {
    const frames = Array.from({ length: 45 }, (_, i) => i);
    expect(carouselGroups(frames, 20).map((g) => g.length)).toEqual([20, 20, 5]);
    expect(carouselGroups(frames, 50).map((g) => g.length)).toEqual([20, 20, 5]);
    expect(carouselGroups(frames.slice(0, 11), 10).map((g) => g.length)).toEqual([11]);
    expect(carouselGroups(frames.slice(0, 41), 20).map((g) => g.length)).toEqual([20, 20, 1]);
    expect(carouselGroups(frames.slice(0, 7), 3)).toEqual([
      [0, 1, 2],
      [3, 4, 5, 6],
    ]);
  });

  it("sizes a slide in the frame's own shape within Instagram's limits", () => {
    expect(frameSlideSize('frame', 1920, 1080)).toEqual({ width: 1080, height: 608 });
    expect(frameSlideSize('frame', 1080, 1920)).toEqual({ width: 1080, height: 1350 });
    expect(frameSlideSize('frame', 3000, 1000)).toEqual({ width: 1080, height: 565 });
    expect(frameSlideSize('1:1', 1920, 1080)).toEqual({ width: 1080, height: 1080 });
  });

  it('crops to fill or fits whole', () => {
    expect(placeIn(1920, 1080, 1080, 1080, 'cover')).toEqual({
      x: -420,
      y: 0,
      width: 1920,
      height: 1080,
    });
    const whole = placeIn(1920, 1080, 1080, 1080, 'contain');
    expect(whole.width).toBe(1080);
    expect(whole.y).toBeCloseTo((1080 - 607.5) / 2);
  });
});

describe('found by search', () => {
  const ids = (query: string) => findTools(query).map((tool) => tool.id);
  it('finds the carousel tools and the tools that were only in the editor', () => {
    expect(ids('carousel')).toEqual(
      expect.arrayContaining(['carousel', 'chart-carousel', 'video-frames']),
    );
    expect(ids('blur')).toContain('blur-bg');
    expect(ids('line art')).toContain('line-art');
    expect(ids('music')).toContain('sound');
    expect(ids('subtitles')).toContain('subtitles');
    expect(ids('speech bubble')).toContain('manga-bubbles');
    expect(ids('thumbnail')).toContain('character-front');
  });
});
