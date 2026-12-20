import { describe, expect, it } from 'vitest';
import { photoTiles } from '@/utils/post';

describe('photoTiles', () => {
  const area = (t: { w: number; h: number }) => t.w * t.h;

  it('lays out 2, 3 and 4 photos like X, inside the grid with gaps', () => {
    const two = photoTiles(2, 0, 0, 100, 50, 2);
    expect(two).toEqual([
      { x: 0, y: 0, w: 49, h: 50 },
      { x: 51, y: 0, w: 49, h: 50 },
    ]);
    const three = photoTiles(3, 0, 0, 100, 50, 2);
    // One tall on the left, two stacked on the right.
    expect(three[0]!.h).toBe(50);
    expect(three[1]!.h).toBe(24);
    expect(three[2]!.y).toBe(26);
    const four = photoTiles(4, 10, 20, 100, 50, 2);
    expect(four.map(area)).toEqual([49 * 24, 49 * 24, 49 * 24, 49 * 24]);
    for (const t of four) {
      expect(t.x).toBeGreaterThanOrEqual(10);
      expect(t.x + t.w).toBeLessThanOrEqual(110);
      expect(t.y + t.h).toBeLessThanOrEqual(70);
    }
  });
});
