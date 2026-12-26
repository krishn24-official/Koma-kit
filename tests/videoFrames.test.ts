import { describe, expect, it } from 'vitest';
import { seekTarget } from '@/utils/videoFrames';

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
