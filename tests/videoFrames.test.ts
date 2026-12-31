import { describe, expect, it } from 'vitest';
import { seekTarget, startAt, startsBetween } from '@/utils/videoFrames';

describe('seekTarget', () => {
  it('lands inside the frame that starts then', () => {
    for (let i = 0; i < 30; i++) {
      const at = seekTarget(i / 30, 10);
      expect(at).toBeGreaterThan(i / 30);
      expect(at).toBeLessThan((i + 1) / 30);
    }
  });

  it('stays before the end, where there is no frame', () => {
    expect(seekTarget(10, 10)).toBeLessThan(10);
    expect(seekTarget(99, 10)).toBeLessThan(10);
    expect(seekTarget(0, 0)).toBe(0);
  });

  it('works for a recording that does not know its length', () => {
    expect(seekTarget(3, Infinity)).toBeCloseTo(3.001);
    expect(seekTarget(-1, NaN)).toBeCloseTo(0.001);
  });
});

describe('startsBetween', () => {
  const starts = [0, 0.1, 0.2, 0.3, 0.4];

  it('starts with the frame on screen then, and leaves out the end', () => {
    expect(startsBetween(starts, 0.15, 0.3)).toEqual([0.1, 0.2]);
    expect(startsBetween(starts, 0.2, 0.35)).toEqual([0.2, 0.3]);
    expect(startsBetween(starts, 0, 9)).toEqual(starts);
  });

  it('is empty when nothing is known', () => {
    expect(startsBetween([], 0, 1)).toEqual([]);
  });
});

describe('startAt', () => {
  it('is the start of the frame on screen then', () => {
    expect(startAt([0, 0.2, 0.4], 0.3)).toBe(0.2);
    expect(startAt([0, 0.2, 0.4], 0.4)).toBe(0.4);
    expect(startAt([0, 0.2, 0.4], 9)).toBe(0.4);
  });

  it('is the time asked for when the frames are not known', () => {
    expect(startAt([], 0.3)).toBe(0.3);
  });
});
