import { describe, expect, it } from 'vitest';
import { PLATFORM_PRESETS, getCanvasPreset } from '@/constants/canvasSizes';
import { inSize, otherPresets, sizeFileName } from '@/utils/otherSizes';
import type { TemplateSnapshot } from '@/utils/renderToCanvas';

describe('otherPresets', () => {
  it('leaves out the open size and sizes that repeat another', () => {
    const list = otherPresets(1080, 1350); // X tall and Instagram post are both 1080 × 1350
    expect(list.some((p) => p.width === 1080 && p.height === 1350)).toBe(false);
    const keys = list.map((p) => `${p.width}x${p.height}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(list.length).toBeLessThan(PLATFORM_PRESETS.length);
  });
});

describe('inSize', () => {
  it('only changes the shape (1080 design units wide)', () => {
    const snapshot = {
      aspectRatio: { width: 1080, height: 1350 },
      elements: [],
    } as unknown as TemplateSnapshot;
    const header = getCanvasPreset('x-header')!; // 1500 × 500
    const result = inSize(snapshot, header);
    expect(result.aspectRatio).toEqual({ width: 1080, height: 360 });
    expect(result.elements).toBe(snapshot.elements);
  });
});

describe('sizeFileName', () => {
  it('adds the size to the file name', () => {
    expect(sizeFileName('My Design', getCanvasPreset('story')!, 'png')).toMatch(/-story\.png$/);
  });
});
