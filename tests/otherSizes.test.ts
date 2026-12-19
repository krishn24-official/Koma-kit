import { describe, expect, it } from 'vitest';
import { PLATFORM_PRESETS, getCanvasPreset } from '@/constants/canvasSizes';
import { inSize, keepInside, otherPresets, sizeFileName } from '@/utils/otherSizes';
import { stickerHeight } from '@/utils/elements';
import { createFrame } from '@/utils/stickerShape';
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
  it('only changes the shape (1080 design units wide)', async () => {
    const snapshot = {
      aspectRatio: { width: 1080, height: 1350 },
      elements: [],
    } as unknown as TemplateSnapshot;
    const header = getCanvasPreset('x-header')!; // 1500 × 500
    const result = await inSize(snapshot, header);
    expect(result.aspectRatio).toEqual({ width: 1080, height: 360 });
    expect(result.elements).toBe(snapshot.elements);
  });
});

describe('sizeFileName', () => {
  it('adds the size to the file name', () => {
    expect(sizeFileName('My Design', getCanvasPreset('story')!, 'png')).toMatch(/-story\.png$/);
  });
});

describe('keepInside', () => {
  const tall = { width: 1080, height: 1920 };
  const header = { width: 1080, height: 360 };
  // Stickers are measured without a canvas.
  const measure = {} as Parameters<typeof keepInside>[3];

  it('moves a sticker near the bottom of a story up into a short header', () => {
    const el = createFrame({ width: 200, x: 0.5, y: 0.9, rotation: 0 });
    const [moved] = keepInside([el], tall, header, measure);
    const h = stickerHeight(moved!);
    expect(moved!.y * header.height + h / 2).toBeLessThanOrEqual(header.height);
    expect(moved!.x).toBe(0.5);
    expect(moved!.width).toBe(200);
  });

  it('shrinks one taller than the new shape', () => {
    const el = createFrame({ width: 700, x: 0.5, y: 0.5, rotation: 0 });
    const [moved] = keepInside([el], tall, header, measure);
    expect(moved!.width).toBeLessThan(700);
    expect(stickerHeight(moved!)).toBeLessThanOrEqual(header.height);
  });

  it('leaves ones that fit, and ones already running off the edge', () => {
    const fits = createFrame({ width: 100, x: 0.5, y: 0.5, rotation: 0 });
    const bleeds = createFrame({ width: 300, x: 0.98, y: 0.9, rotation: 0 });
    const out = keepInside([fits, bleeds], tall, header, measure);
    expect(out[0]).toBe(fits);
    expect(out[1]).toBe(bleeds);
  });
  it('moves a title and the card under it together, so they never stack', () => {
    // A story: a title at the top, a tall card filling most of the rest.
    const title = createFrame({ width: 200, x: 0.5, y: 0.08, rotation: 0 });
    const card = createFrame({ width: 1000, x: 0.5, y: 0.58, rotation: 0 });
    const tH = stickerHeight(title);
    const cH = stickerHeight(card);
    // Apart in the story.
    expect(0.08 * tall.height + tH / 2).toBeLessThan(0.58 * tall.height - cH / 2);
    for (const to of [
      { width: 1080, height: 1080 },
      { width: 1080, height: 1350 },
    ]) {
      const [t, c] = keepInside([title, card], tall, to, measure);
      const titleBottom = t!.y * to.height + stickerHeight(t!) / 2;
      const cardTop = c!.y * to.height - stickerHeight(c!) / 2;
      expect(titleBottom).toBeLessThanOrEqual(cardTop + 1);
      // Both shrink by the same amount and stay inside.
      expect(t!.width / title.width).toBeCloseTo(c!.width / card.width, 5);
      expect(c!.y * to.height + stickerHeight(c!) / 2).toBeLessThanOrEqual(to.height);
      expect(t!.y * to.height - stickerHeight(t!) / 2).toBeGreaterThanOrEqual(0);
    }
  });
});
