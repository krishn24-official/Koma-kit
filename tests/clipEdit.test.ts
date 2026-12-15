import { describe, expect, it } from 'vitest';
import { reelsCrop, snapRange } from '@/utils/clipEdit';
import { cellLayers, clipSpeed, getPlayLength, getVideoLocalTime } from '@/utils/timeline';
import type { CellMedia } from '@/types';

const clip = (patch: Partial<CellMedia>): CellMedia =>
  ({
    id: 'a',
    kind: 'video',
    src: '',
    file: new File([], 'a.mp4'),
    fileName: 'a.mp4',
    naturalWidth: 100,
    naturalHeight: 100,
    duration: 10,
    delay: 0,
    muted: false,
    loop: false,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    trimStart: 0,
    trimEnd: 4,
    start: 0,
    transform: { scale: 1, offsetX: 0, offsetY: 0 },
    ...patch,
  }) as CellMedia;

describe('clip speed', () => {
  it('makes half speed last twice as long and stay on the same file time', () => {
    const item = clip({ speed: 0.5 });
    expect(clipSpeed(item)).toBe(0.5);
    expect(getPlayLength(item)).toBe(8);
    expect(getVideoLocalTime(item, 2)).toBeCloseTo(1);
  });

  it('treats a missing speed as normal', () => {
    const item = clip({});
    expect(getPlayLength(item)).toBe(4);
    expect(getVideoLocalTime(item, 2)).toBeCloseTo(2);
  });
});

describe('fade in', () => {
  it('keeps the previous clip underneath while the next one fades in', () => {
    const first = clip({ id: 'a', trimEnd: 2 });
    const second = clip({ id: 'b', start: 2, fadeIn: 0.4 });
    const mid = cellLayers([first, second], 2.2);
    expect(mid.map((layer) => layer.item.id)).toEqual(['a', 'b']);
    expect(mid[1]!.opacity).toBeCloseTo(0.5);
    expect(cellLayers([first, second], 3)).toEqual([{ item: second, opacity: 1 }]);
  });
});

describe('snap and story crop', () => {
  it('moves a range onto beats', () => {
    expect(snapRange([0.4, 1.1, 1.8, 2.5], 0.2, 2.2, 0.3, 4)).toEqual({ from: 0.4, to: 2.5 });
  });

  it('returns null when there is no beat', () => {
    expect(snapRange([1], 0, 2, 0.3, 4)).toBeNull();
  });

  it('crops a feed canvas to the centre 9:16 and leaves a story alone', () => {
    const feed = reelsCrop(1080, 1350);
    expect(feed).not.toBeNull();
    expect(feed!.h).toBe(1);
    expect(feed!.w).toBeCloseTo((9 / 16) / (1080 / 1350));
    expect(reelsCrop(1080, 1920)).toBeNull();
  });
});
