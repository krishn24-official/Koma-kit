import { describe, expect, it } from 'vitest';
import { createBadge, createPost, createText } from '@/constants/elements';
import { DEFAULT_STYLE } from '@/constants/editor';
import type { CanvasElement, CellMedia } from '@/types';
import { ALT_TEXT_LIMIT, designAltTexts, designPostText, fitAltText } from '@/utils/designText';
import { seasonAltText, tierAltText, tierPostText } from '@/utils/listText';
import type { TemplateSnapshot } from '@/utils/renderToCanvas';
import type { TierItem, TierLook, TierRow } from '@/store/useTierStore';
import { DEFAULT_CHART_OPTIONS, type ChartModel } from '@/utils/seasonChart';
import type { ChartShow } from '@/utils/animeSeason';

const picture = (kind: 'image' | 'video' = 'image') => ({ kind }) as CellMedia;

/** Two boxes side by side on a 2160 × 1080 canvas (a two-slide carousel). */
function snapshot(elements: CanvasElement[], cells: Record<number, CellMedia[]> = {}) {
  return {
    layout: {
      cells: [
        { x: 0, y: 0, w: 0.5, h: 1 },
        { x: 0.5, y: 0, w: 0.5, h: 1 },
      ],
      polygons: [null, null],
    },
    aspectRatio: { width: 2160, height: 1080 },
    style: { ...DEFAULT_STYLE, gap: 0, padding: 0 },
    cells,
    boxFades: {},
    boxEffects: {},
    elements,
  } as unknown as TemplateSnapshot;
}

const halves = [
  { x: 0, y: 0, w: 0.5, h: 1 },
  { x: 0.5, y: 0, w: 0.5, h: 1 },
];

describe('designAltTexts', () => {
  it('counts the pictures and reads the texts top to bottom', () => {
    const s = snapshot(
      [
        createText({ text: 'Episode 12\nout now', x: 0.5, y: 0.8, fontSize: 40 }),
        createText({ text: 'ONE PIECE', x: 0.5, y: 0.1, fontSize: 120 }),
        createBadge({ text: 'NEW', x: 0.2, y: 0.1 }),
      ],
      { 0: [picture()], 1: [picture()] },
    );
    const [alt] = designAltTexts(s);
    expect(alt).toBe('2 pictures together. Texts: "NEW", "ONE PIECE", "Episode 12 out now".');
  });

  it('gives each slide what is on it', () => {
    const s = snapshot(
      [
        createText({ text: 'Left title', x: 0.25, y: 0.5 }),
        createText({ text: 'Right title', x: 0.75, y: 0.5 }),
      ],
      { 0: [picture()], 1: [picture('video')] },
    );
    expect(designAltTexts(s, halves)).toEqual([
      'A picture. Text: "Left title".',
      'A video clip. Text: "Right title".',
    ]);
  });

  it('leaves out hidden texts and ones timed to be off at that moment', () => {
    const s = snapshot([
      createText({ text: 'Hidden', hidden: true }),
      createText({
        text: 'Later',
        timing: {
          from: 5,
          until: null,
          enter: 'none',
          exit: 'none',
          duration: 0.4,
          slowZoom: false,
        },
      }),
      createText({ text: 'Always' }),
    ]);
    expect(designAltTexts(s, null, 1)[0]).toBe('Text: "Always".');
    expect(designAltTexts(s, null, null)[0]).toContain('"Later"');
  });

  it('describes a post card with its author, pictures and quoted post', () => {
    const s = snapshot([
      createPost({
        name: 'Anime News',
        handle: 'animenews',
        verified: 'blue',
        text: 'Season 2\nconfirmed!',
        date: 'Mar 22, 2026',
        views: '1.2M',
        showStats: false,
        quote: {
          name: 'Studio',
          handle: 'studio',
          verified: 'none',
          avatar: null,
          text: 'Teaser',
          media: null,
          date: '',
        },
      }),
    ]);
    expect(designAltTexts(s)[0]).toBe(
      'A post on X by Anime News (@animenews), verified: "Season 2 confirmed!". It quotes Studio (@studio): "Teaser". Posted Mar 22, 2026, 1.2M views.',
    );
  });

  it('describes a versus poster once, from what it was made of', () => {
    const versus = {
      left: 'Goku',
      right: 'Saitama',
      middle: null,
      stats: [{ label: 'Speed', left: 80, right: 95 }],
      animate: false,
    };
    const s = snapshot([
      createText({ text: 'GOKU', versus }),
      createText({ text: 'SAITAMA', versus }),
    ]);
    expect(designAltTexts(s)[0]).toBe(
      'Versus poster: Goku versus Saitama. Stats, Goku first: Speed 80 to 95.',
    );
  });

  it('keeps alt text within what X takes', () => {
    const long = Array.from({ length: 80 }, (_, i) => `Line number ${i}`).join('. ');
    const s = snapshot([createText({ text: long })]);
    const [alt] = designAltTexts(s);
    expect(alt!.length).toBeLessThanOrEqual(ALT_TEXT_LIMIT);
    expect(alt!.endsWith('…')).toBe(true);
    expect(fitAltText('short')).toBe('short');
  });
});

describe('designPostText', () => {
  it('uses the biggest text as the headline, then the next one', () => {
    const s = snapshot([
      createText({ text: 'small print', fontSize: 30 }),
      createText({ text: 'BIG NEWS', fontSize: 140 }),
    ]);
    expect(designPostText(s)).toBe('BIG NEWS\nsmall print');
  });

  it('credits a post card that came from X', () => {
    const s = snapshot([
      createPost({ text: 'Hello', handle: 'someone', sourceUrl: 'https://x.com/someone/status/1' }),
    ]);
    expect(designPostText(s)).toBe('Hello\nVia @someone https://x.com/someone/status/1');
  });
});

describe('tier list and season chart text', () => {
  const items: Record<string, TierItem> = {
    a: { id: 'a', name: 'Frieren', image: '' },
    b: { id: 'b', name: 'Dandadan', image: '' },
    c: { id: 'c', name: '', image: '' },
  };
  const rows: TierRow[] = [
    { id: 's', label: 'S', color: '#f00', items: ['a', 'c'] },
    { id: 'a', label: 'A', color: '#fa0', items: ['b'] },
    { id: 'b', label: 'B', color: '#ff0', items: [] },
  ];
  const look = { title: 'Fall 2026' } as TierLook;

  it('reads a tier list row by row', () => {
    expect(tierAltText(rows, items, look)).toBe(
      'Tier list: Fall 2026, from the top row down. S: Frieren, 1 more picture. A: Dandadan.',
    );
    expect(tierPostText(rows, items, look)).toBe(
      'Fall 2026\nS tier: Frieren\nWhere would you put them?',
    );
  });

  it('reads a season chart day by day', () => {
    const show = (id: number, english: string) =>
      ({ id, title: { english, romaji: english, native: null }, airingAt: null }) as ChartShow;
    const model: ChartModel = {
      heading: 'Winter 2027 Anime',
      subheading: '2 shows',
      sections: [{ label: null, shows: [show(1, 'Frieren'), show(2, 'Dandadan')] }],
      options: { ...DEFAULT_CHART_OPTIONS, view: 'grid' },
    };
    expect(seasonAltText(model)).toBe(
      'Anime chart: Winter 2027 Anime. 2 shows. Frieren, Dandadan.',
    );
  });
});
