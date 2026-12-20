import { describe, expect, it } from 'vitest';
import { getBackgroundImageRect, getWholeImageRect } from '@/utils/background';

describe('background picture fit', () => {
  const canvas = { width: 1080, height: 1350 };

  it('shows a wide picture whole: full width, centred top to bottom', () => {
    const rect = getWholeImageRect({ width: 1231, height: 1107 }, canvas);
    expect(rect.x).toBe(0);
    expect(rect.width).toBe(1080);
    expect(rect.height).toBeCloseTo((1107 * 1080) / 1231);
    expect(rect.y).toBeCloseTo((1350 - rect.height) / 2);
  });

  it('shows a tall picture whole: full height, centred side to side', () => {
    const rect = getWholeImageRect({ width: 500, height: 2000 }, canvas);
    expect(rect.y).toBe(0);
    expect(rect.height).toBe(1350);
    expect(rect.x).toBeCloseTo((1080 - rect.width) / 2);
  });

  it('fill still covers the canvas (cutting edges off)', () => {
    const rect = getBackgroundImageRect({ width: 1231, height: 1107 }, canvas, 0);
    expect(rect.height).toBe(1350);
    expect(rect.width).toBeGreaterThan(1080);
  });
});
