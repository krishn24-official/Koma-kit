import { describe, expect, it } from 'vitest';
import type { CellMedia } from '@/types';
import { makePath, pathAt, sampleTimes, spotFromPeople, transformAt, type Spot } from '@/utils/reframe';
import { getImageRect, getImageSize } from '@/utils/imageTransform';

const person = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1, score: 0.9 });

const clip = (patch: Partial<CellMedia> = {}): CellMedia => ({
  id: 'c',
  kind: 'video',
  src: '',
  file: new File([], 'v.mp4'),
  fileName: 'v.mp4',
  naturalWidth: 1920,
  naturalHeight: 1080,
  duration: 10,
  delay: 0,
  muted: false,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  trimStart: 0,
  trimEnd: 10,
  start: 0,
  transform: { scale: 1, offsetX: 0, offsetY: 0 },
  ...patch,
});

describe('spotFromPeople', () => {
  it('looks at the face of a person on the right', () => {
    const spot = spotFromPeople([person(0.6, 0.1, 0.9, 1)])!;
    expect(spot.x).toBeCloseTo(0.75);
    expect(spot.y).toBeCloseTo(0.1 + 0.9 * 0.15);
  });

  it('follows the main person, not someone small in the background', () => {
    const spot = spotFromPeople([person(0.8, 0.4, 0.85, 0.6), person(0.1, 0.1, 0.5, 1)])!;
    expect(spot.x).toBeCloseTo(0.3);
  });

  it('stays with the same one of two people about as big', () => {
    const two = [person(0.1, 0.1, 0.4, 1), person(0.6, 0.1, 0.95, 1)];
    expect(spotFromPeople(two)!.x).toBeCloseTo(0.775); // the bigger one first
    expect(spotFromPeople(two, { x: 0.25, y: 0.2 })!.x).toBeCloseTo(0.25);
  });

  it('finds no one when there are no people', () => {
    expect(spotFromPeople([])).toBeNull();
  });
});

describe('makePath', () => {
  const times = [0, 0.5, 1, 1.5, 2, 2.5, 3];

  it('is null when no one was found', () => {
    expect(makePath(times, times.map(() => null))).toBeNull();
  });

  it('holds still through small moves and one wrong frame', () => {
    const spots: Spot[] = [0.5, 0.52, 0.49, 0.9, 0.51, 0.5, 0.52].map((x) => ({ x, y: 0.3 }));
    const path = makePath(times, spots)!;
    expect(new Set(path.xs).size).toBe(1);
    expect(path.xs[0]).toBe(0.5);
  });

  it('moves when the person walks across, and fills frames with no one', () => {
    const spots: Spot[] = [0.2, 0.2, null, 0.2, 0.8, 0.8, 0.8].map((x) =>
      x === null ? null : { x, y: 0.3 },
    );
    const path = makePath(times, spots)!;
    expect(path.xs[0]).toBeCloseTo(0.2, 2);
    expect(path.xs[6]).toBeGreaterThan(0.7);
    // Never jumps backwards.
    for (let i = 1; i < path.xs.length; i++) expect(path.xs[i]).toBeGreaterThanOrEqual(path.xs[i - 1]!);
  });
});

describe('pathAt', () => {
  const path = { times: [1, 2], xs: [0.2, 0.6], ys: [0.3, 0.3] };

  it('eases between points and holds at the ends', () => {
    expect(pathAt(path, 0).x).toBe(0.2);
    expect(pathAt(path, 1.5).x).toBeCloseTo(0.4);
    expect(pathAt(path, 1.1).x).toBeLessThan(0.24); // eases in
    expect(pathAt(path, 5).x).toBe(0.6);
  });
});

describe('sampleTimes', () => {
  it('looks about twice a second within the trim, at most 90 times', () => {
    const short = sampleTimes({ trimStart: 2, trimEnd: 6 });
    expect(short.length).toBe(8);
    expect(short[0]).toBeGreaterThanOrEqual(2);
    expect(short.at(-1)).toBeLessThan(6);
    expect(sampleTimes({ trimStart: 0, trimEnd: 600 }).length).toBeLessThanOrEqual(90);
  });
});

describe('transformAt', () => {
  const story = { width: 1080, height: 1920 };

  it('puts the person in the middle of a tall box as the clip plays', () => {
    const item = clip({ reframe: { times: [0, 4], xs: [0.25, 0.75], ys: [0.4, 0.4] } });
    for (const [time, x] of [
      [0, 0.25],
      [4, 0.75],
    ] as const) {
      const rect = getImageRect(getImageSize(item), story, transformAt(item, story, time));
      const shownAt = rect.x + x * rect.width;
      expect(shownAt).toBeCloseTo(story.width / 2, 0);
    }
  });

  it('follows the clip\'s own time (trim and start)', () => {
    const item = clip({
      trimStart: 3,
      start: 2,
      reframe: { times: [3, 5], xs: [0.25, 0.75], ys: [0.4, 0.4] },
    });
    const at = (time: number) => transformAt(item, story, time).offsetX;
    expect(at(2)).toBeCloseTo(at(0)); // not started: its first frame
    expect(at(4)).toBeLessThan(at(2)); // moved toward the right of the clip
  });

  it('leaves clips that aren\'t reframed as placed', () => {
    const item = clip({ transform: { scale: 1.2, offsetX: 0.1, offsetY: 0 } });
    expect(transformAt(item, story, 3)).toBe(item.transform);
  });
});
