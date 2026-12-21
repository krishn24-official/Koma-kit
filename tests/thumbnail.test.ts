import { describe, expect, it } from 'vitest';
import { stickerHeight } from '@/utils/elements';
import {
  THUMBNAIL_LOOKS,
  thumbnailLayout,
  titleLines,
  titleSize,
  type ThumbnailOptions,
} from '@/utils/thumbnail';

const options = (patch: Partial<ThumbnailOptions> = {}): ThumbnailOptions => ({
  shape: 'wide',
  look: 'yellow',
  title: 'I tried it for 30 days',
  tag: 'new',
  cutout: { aspect: 0.7 },
  ...patch,
});

/** The sticker as it will be once its picture (of that shape) is set. */
const placed = (layout: ReturnType<typeof thumbnailLayout>, aspect: number) => {
  const s = layout.subject!;
  const sticker = { ...s, src: 'x', naturalWidth: aspect * 1000, naturalHeight: 1000 };
  return { sticker, height: stickerHeight(sticker) };
};

describe('titleLines', () => {
  it('breaks a title into short lines without splitting words', () => {
    expect(titleLines('I TRIED IT FOR 30 DAYS', 12)).toEqual(['I TRIED IT', 'FOR 30 DAYS']);
  });

  it('keeps at most 3 lines', () => {
    expect(titleLines('one two three four five six seven eight', 5)).toHaveLength(3);
  });

  it('is empty for an empty title', () => {
    expect(titleLines('   ', 12)).toEqual([]);
  });
});

describe('titleSize', () => {
  it('is bigger for shorter lines, within the limits', () => {
    expect(titleSize(['WOW'], 500, 170, 70)).toBe(170);
    expect(titleSize(['A VERY LONG LINE HERE'], 500, 170, 70)).toBeLessThan(170);
    expect(titleSize(['X'.repeat(80)], 500, 170, 70)).toBe(70);
  });
});

describe('thumbnailLayout', () => {
  it('a YouTube thumbnail: 16:9, the cut-out standing on the bottom right, the title left', () => {
    const layout = thumbnailLayout(options());
    expect(layout.height).toBeCloseTo(607.5);
    const { sticker, height } = placed(layout, 0.7);
    // Its bottom on the canvas's bottom edge.
    expect(sticker.y * layout.height + height / 2).toBeCloseTo(layout.height);
    // Its right edge inside the canvas, on the right half.
    const right = sticker.x * 1080 + sticker.width / 2;
    expect(right).toBeLessThanOrEqual(1080);
    expect(sticker.x).toBeGreaterThan(0.5);
    expect(sticker.stroke?.width).toBeGreaterThan(0);

    const [tag, title] = layout.texts;
    expect(tag!.text).toBe('NEW');
    expect(title!.text).toBe('I TRIED IT\nFOR 30 DAYS');
    expect(title!.align).toBe('left');
    expect(title!.x).toBeLessThan(0.1);
    // The tag sits above the title.
    expect(tag!.y).toBeLessThan(title!.y);
    // The picture behind is blurred and darkened.
    expect(layout.effects.adjust.blur).toBeGreaterThan(0);
    expect(layout.effects.adjust.brightness).toBeLessThan(1);
  });

  it('a wide cut-out is made smaller so the title keeps its half', () => {
    const layout = thumbnailLayout(options({ cutout: { aspect: 3 } }));
    expect(layout.subject!.width).toBeLessThanOrEqual(1080 * 0.56 + 1e-6);
  });

  it('a Reels cover: 9:16, the cut-out at the bottom in the middle, the title above it', () => {
    const layout = thumbnailLayout(options({ shape: 'tall' }));
    expect(layout.height).toBeCloseTo(1920);
    const { sticker, height } = placed(layout, 0.7);
    expect(sticker.x).toBe(0.5);
    expect(sticker.y * layout.height + height / 2).toBeCloseTo(1920);
    const title = layout.texts[layout.texts.length - 1]!;
    expect(title.align).toBe('center');
    const subjectTop = sticker.y * 1920 - height / 2;
    expect(title.y * 1920).toBeLessThan(subjectTop);
  });

  it('without a cut-out the picture stays sharp, darkened on the title side', () => {
    const layout = thumbnailLayout(options({ cutout: null }));
    expect(layout.subject).toBeNull();
    expect(layout.effects.adjust.blur).toBe(0);
    expect(layout.fade).toMatchObject({ from: 'left' });
    expect(thumbnailLayout(options({ cutout: null, shape: 'tall' })).fade).toMatchObject({
      from: 'top',
    });
  });

  it("the tag's box clears the title's outline, wide and tall", () => {
    for (const shape of ['wide', 'tall'] as const) {
      const layout = thumbnailLayout(options({ shape }));
      const [tag, title] = layout.texts;
      const H = layout.height;
      // Box: letters plus padding (a share of the size) above and below.
      const tagBottom = tag!.y * H + (tag!.fontSize * (1.1 + 2 * tag!.box!.padding)) / 2;
      const lines = title!.text.split('\n').length;
      const outline = (title!.fontSize * title!.strokeWidth) / 100;
      const titleTop = title!.y * H - (lines * title!.fontSize * 1.1) / 2 - outline;
      expect(tagBottom).toBeLessThan(titleTop);
    }
  });

  it('every look gives a title and a picture behind it', () => {
    for (const look of THUMBNAIL_LOOKS) {
      const layout = thumbnailLayout(options({ look: look.id, tag: '' }));
      expect(layout.texts).toHaveLength(1);
      expect(layout.texts[0]!.fontId).toBe(look.fontId);
      if (look.tint) expect(layout.fade).toMatchObject({ from: 'full', color: look.tint.color });
    }
  });
});
