import { describe, expect, it } from 'vitest';
import {
  cropPixels,
  filterOf,
  isUnedited,
  NO_EDITS,
  turnBy,
  turnedSize,
} from '@/utils/pictureEdit';

describe('picture edits', () => {
  it('turns a quarter at a time, both ways', () => {
    expect(turnBy(0, true)).toBe(90);
    expect(turnBy(270, true)).toBe(0);
    expect(turnBy(0, false)).toBe(270);
    expect(turnedSize({ width: 1231, height: 1107 }, 90)).toEqual({ width: 1107, height: 1231 });
    expect(turnedSize({ width: 1231, height: 1107 }, 180)).toEqual({ width: 1231, height: 1107 });
  });

  it('crops in whole pixels inside the picture', () => {
    const size = { width: 1000, height: 500 };
    expect(cropPixels(size, null)).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
    expect(cropPixels(size, { x: 0.1, y: 0.2, w: 0.5, h: 0.5 })).toEqual({
      x: 100,
      y: 100,
      width: 500,
      height: 250,
    });
    // Past the edge: kept inside, never empty.
    expect(cropPixels(size, { x: 0.9, y: 0, w: 0.5, h: 1 }).width).toBe(100);
    expect(cropPixels(size, { x: 1, y: 1, w: 0, h: 0 }).width).toBe(1);
  });

  it('turns the color edits into a canvas filter', () => {
    expect(filterOf(NO_EDITS)).toBe('none');
    expect(filterOf({ ...NO_EDITS, brightness: 1.2, invert: true })).toBe(
      'brightness(1.2) invert(1)',
    );
  });

  it('knows when nothing was changed', () => {
    expect(isUnedited(NO_EDITS)).toBe(true);
    expect(isUnedited({ ...NO_EDITS, crop: { x: 0, y: 0, w: 1, h: 1 } })).toBe(true);
    expect(isUnedited({ ...NO_EDITS, flip: true })).toBe(false);
  });
});
