import { describe, expect, it } from 'vitest';
import { stickerHeight } from '@/utils/elements';
import {
  compareLayout,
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
  arrangement: 'single',
  cutouts: [{ aspect: 0.7 }],
  ...patch,
});

/** The sticker as it will be once its picture (of that shape) is set. */
const placed = (layout: ReturnType<typeof thumbnailLayout>, aspect: number) => {
  const s = layout.subjects[0]!;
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
    const layout = thumbnailLayout(options({ cutouts: [{ aspect: 3 }] }));
    expect(layout.subjects[0]!.width).toBeLessThanOrEqual(1080 * 0.56 + 1e-6);
  });

  it('the title stays clear of the cut-out in every look', () => {
    for (const look of THUMBNAIL_LOOKS) {
      const layout = thumbnailLayout(options({ look: look.id, cutouts: [{ aspect: 1 }] }));
      const title = layout.texts.at(-1)!;
      const longest = Math.max(...title.text.split('\n').map((l) => l.length));
      const right = title.x * 1080 + longest * title.fontSize * look.letter;
      const subject = layout.subjects[0]!;
      expect(right).toBeLessThanOrEqual(subject.x * 1080 - subject.width / 2);
    }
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
    const layout = thumbnailLayout(options({ cutouts: [] }));
    expect(layout.subjects).toEqual([]);
    expect(layout.effects.adjust.blur).toBe(0);
    expect(layout.fade).toMatchObject({ from: 'left' });
    expect(thumbnailLayout(options({ cutouts: [], shape: 'tall' })).fade).toMatchObject({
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

  it('a background of its own is blurred and tinted less', () => {
    const same = thumbnailLayout(options({ look: 'red' }));
    const own = thumbnailLayout(options({ look: 'red', arrangement: 'backdrop' }));
    expect(own.subjects).toHaveLength(1);
    expect(own.effects.adjust.blur).toBeLessThan(same.effects.adjust.blur!);
    expect(own.fade!.opacity).toBeLessThan(same.fade!.opacity!);
  });

  const LONG = 'A really long title about everything that happened last week';

  it('people stand side by side, inside the canvas, clear of the title', () => {
    for (const shape of ['wide', 'tall'] as const)
      for (const look of THUMBNAIL_LOOKS)
        for (const title of ['Who wins', 'I tried it for 30 days', LONG])
          for (const tag of ['', 'new'])
            for (const aspects of [
              [0.6, 0.6],
              [0.5, 2],
              [0.6, 0.8, 0.5],
            ]) {
              const layout = thumbnailLayout(
                options({
                  shape,
                  look: look.id,
                  title,
                  tag,
                  arrangement: 'people',
                  cutouts: aspects.map((aspect) => ({ aspect })),
                }),
              );
              const H = layout.height;
              const boxes = layout.subjects.map((s, i) => {
                const h = s.width / aspects[i]!;
                expect(s.y * H + h / 2).toBeCloseTo(H);
                return { l: s.x * 1080 - s.width / 2, r: s.x * 1080 + s.width / 2, t: H - h };
              });
              expect(boxes).toHaveLength(aspects.length);
              expect(boxes[0]!.l).toBeGreaterThanOrEqual(-1e-6);
              expect(boxes.at(-1)!.r).toBeLessThanOrEqual(1080 + 1e-6);
              for (let i = 1; i < boxes.length; i++) {
                expect(boxes[i]!.l).toBeGreaterThanOrEqual(boxes[i - 1]!.r - 1e-6);
              }

              const text = layout.texts.at(-1)!;
              const lines = text.text.split('\n');
              const half =
                (Math.max(...lines.map((l) => l.length)) * text.fontSize * look.letter) / 2;
              const bottom = text.y * H + (lines.length * text.fontSize * 1.1) / 2;
              const above = boxes.every((b) => bottom <= b.t);
              const between = 540 - half >= boxes[0]!.r && 540 + half <= boxes.at(-1)!.l;
              expect(above || between).toBe(true);
              expect(layout.texts[0]!.y).toBeGreaterThan(0);
            }
  });

  it('a short title goes between two people, a long one above them', () => {
    const people = { arrangement: 'people', cutouts: [{ aspect: 0.6 }, { aspect: 0.6 }] } as const;
    const short = thumbnailLayout(options({ ...people, title: 'Who wins', tag: '' }));
    const long = thumbnailLayout(options({ ...people, title: LONG, tag: '' }));
    expect(short.texts[0]!.y).toBeCloseTo(0.5);
    expect(long.texts[0]!.y).toBeLessThan(0.3);
    expect(short.subjects[0]!.width).toBeGreaterThan(long.subjects[0]!.width);
  });
});

describe('compareLayout', () => {
  const make = (patch: Partial<Parameters<typeof compareLayout>[0]> = {}) =>
    compareLayout({
      shape: 'wide',
      look: 'yellow',
      title: 'I tried it for 30 days',
      tag: '',
      labels: ['Before', 'After'],
      ...patch,
    });
  const texts = (layout: ReturnType<typeof compareLayout>) =>
    layout.elements.flatMap((el) => (el.type === 'text' ? [el] : []));
  const kinds = (layout: ReturnType<typeof compareLayout>) =>
    layout.elements.flatMap((el) => (el.type === 'shape' ? [el.kind] : []));

  it('16:9: halves side by side, a label in each outer corner, the title at the bottom', () => {
    const layout = make();
    expect(layout.layoutId).toBe('cols-2');
    const [before, after, title] = texts(layout);
    expect([before!.text, after!.text]).toEqual(['BEFORE', 'AFTER']);
    expect(before!.x).toBeLessThan(0.1);
    expect(after!.x).toBeGreaterThan(0.9);
    expect(after!.align).toBe('right');
    expect(title!.y).toBeGreaterThan(0.7);
    expect(kinds(layout)).toEqual(['rect', 'ellipse', 'arrow']);
    expect(layout.fades!.map((f) => f.from)).toEqual(['bottom', 'bottom']);
  });

  it('9:16: one above the other, the title over the line instead of the arrow', () => {
    const layout = make({ shape: 'tall' });
    expect(layout.layoutId).toBe('rows-2');
    const [before, after, title] = texts(layout);
    expect(before!.y).toBeLessThan(0.5);
    expect(title!.y).toBeCloseTo(0.5);
    expect(after!.y).toBeGreaterThan(title!.y);
    expect(kinds(layout)).toEqual(['rect']);
    expect(layout.fades!.map((f) => f.from)).toEqual(['bottom', 'top']);
  });

  it('without words the pictures stay as they are, with only the arrow', () => {
    for (const shape of ['wide', 'tall'] as const) {
      const layout = make({ shape, title: ' ', labels: ['', ''] });
      expect(layout.fades).toBeNull();
      expect(texts(layout)).toEqual([]);
      expect(kinds(layout)).toContain('arrow');
    }
  });

  it('nothing overlaps or leaves the canvas, even with long words', () => {
    const long = 'A really long title about everything that happened last week';
    for (const shape of ['wide', 'tall'] as const)
      for (const look of THUMBNAIL_LOOKS)
        for (const title of ['Wow', long])
          for (const tag of ['', 'new']) {
            const labels = ['Fourteen chars', 'After'] as const;
            const layout = make({ shape, look: look.id, title, tag, labels });
            const H = layout.height;
            const boxes = layout.elements.flatMap((el) => {
              if (el.type === 'shape' && el.kind === 'ellipse') {
                const [w, h] = [el.width / 2, el.height / 2];
                return [{ l: 540 - w, r: 540 + w, t: el.y * H - h, b: el.y * H + h }];
              }
              if (el.type !== 'text') return [];
              const lines = el.text.split('\n');
              const letter = el.fontId === look.fontId && !el.box ? look.letter : 0.8;
              const pad = el.box ? el.box.padding * el.fontSize : 0;
              const w = Math.max(...lines.map((l) => l.length)) * el.fontSize * letter;
              const h = (lines.length * el.fontSize * 1.1) / 2 + pad;
              const x = el.x * 1080;
              const l = el.align === 'left' ? x : el.align === 'right' ? x - w : x - w / 2;
              return [{ l: l - pad, r: l + w + pad, t: el.y * H - h, b: el.y * H + h }];
            });
            boxes.forEach((a, i) => {
              expect(a.l).toBeGreaterThanOrEqual(0);
              expect(a.r).toBeLessThanOrEqual(1080);
              expect(a.t).toBeGreaterThanOrEqual(0);
              expect(a.b).toBeLessThanOrEqual(H);
              for (const b of boxes.slice(i + 1)) {
                expect(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t).toBe(true);
              }
            });
          }
  });
});
