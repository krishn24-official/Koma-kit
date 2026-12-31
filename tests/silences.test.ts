import { describe, expect, it } from 'vitest';
import type { CanvasElement, CellMedia, Sound } from '@/types';
import { getCaptionLook, makeCaptions } from '@/utils/captions';
import { createText } from '@/constants/elements';
import {
  cutElements,
  cutItems,
  cutLength,
  cutSounds,
  findSilences,
  keptParts,
  mapTime,
  type TimeRange,
} from '@/utils/silences';

const RATE = 1000;
/** Sound from a pattern, one character per 0.1 s: 's' speech, '-' near silence. */
function sound(pattern: string, quiet = 0.001): Float32Array {
  const step = RATE / 10;
  const out = new Float32Array(pattern.length * step);
  for (let i = 0; i < out.length; i++) {
    const loud = pattern[Math.floor(i / step)] === 's';
    out[i] = Math.sin(i * 0.7) * (loud ? 0.4 : quiet);
  }
  return out;
}

let ids = 0;
const helpers = { newId: () => `new${++ids}`, newSrc: () => 'blob:piece' };

const video = (patch: Partial<CellMedia> = {}): CellMedia =>
  ({
    id: 'v',
    kind: 'video',
    src: 'blob:v',
    file: new Blob() as File,
    fileName: 'talk.mp4',
    naturalWidth: 1080,
    naturalHeight: 1920,
    duration: 10,
    delay: 0,
    muted: false,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    trimStart: 0,
    trimEnd: 10,
    start: 0,
    transform: {},
    ...patch,
  }) as CellMedia;

describe('findSilences', () => {
  it('cuts pauses longer than the setting, keeping a little next to the words', () => {
    // 1 s speech, 1 s pause, 1 s speech, 0.3 s pause, 1 s speech.
    const cuts = findSilences(sound('ssssssssss----------ssssssssss---ssssssssss'), RATE, {
      minPause: 0.5,
      keep: 0.1,
    });
    expect(cuts).toHaveLength(1);
    expect(cuts[0]!.from).toBeCloseTo(1.1, 1);
    expect(cuts[0]!.to).toBeCloseTo(1.9, 1);
  });

  it('cuts silence at the start and end right up to the words', () => {
    const cuts = findSilences(sound('------ssssssssss------'), RATE, { minPause: 0.5, keep: 0.1 });
    expect(cuts).toHaveLength(2);
    expect(cuts[0]!.from).toBe(0);
    expect(cuts[0]!.to).toBeCloseTo(0.5, 1);
    expect(cuts[1]!.to).toBeCloseTo(2.2, 5);
  });

  it('finds nothing in sound without pauses, or in silence', () => {
    expect(findSilences(sound('ssssssssssssssss'), RATE, { minPause: 0.3, keep: 0.1 })).toEqual([]);
    expect(findSilences(sound('----------------'), RATE, { minPause: 0.3, keep: 0.1 })).toEqual([]);
  });

  it('works on quiet recordings with background hiss', () => {
    const cuts = findSilences(sound('ssssssssss----------ssssssssss', 0.02), RATE, {
      minPause: 0.5,
      keep: 0.1,
    });
    expect(cuts).toHaveLength(1);
  });

  it('a click inside a pause does not break it', () => {
    const samples = sound('ssssssssss----------ssssssssss');
    // A 40 ms click in the middle of the pause.
    for (let i = 1500; i < 1540; i++) samples[i] = 0.4;
    const cuts = findSilences(samples, RATE, { minPause: 0.8, keep: 0.1 });
    expect(cuts).toHaveLength(1);
  });
});

describe('mapTime and keptParts', () => {
  const cuts: TimeRange[] = [
    { from: 2, to: 3 },
    { from: 5, to: 7 },
  ];

  it('moves times earlier by what was cut before them', () => {
    expect(mapTime(cuts, 1)).toBe(1);
    expect(mapTime(cuts, 2.5)).toBe(2);
    expect(mapTime(cuts, 4)).toBe(3);
    expect(mapTime(cuts, 8)).toBe(5);
    expect(cutLength(cuts)).toBe(3);
  });

  it('gives the parts between cuts', () => {
    expect(keptParts(cuts, { from: 0, to: 10 })).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: 5 },
      { from: 7, to: 10 },
    ]);
    expect(keptParts(cuts, { from: 2.5, to: 6 })).toEqual([{ from: 3, to: 5 }]);
  });
});

describe('cutItems', () => {
  const cuts: TimeRange[] = [
    { from: 2, to: 3 },
    { from: 5, to: 7 },
  ];

  it('cuts a clip into pieces that play back to back', () => {
    const out = cutItems([video()], cuts, helpers);
    expect(out.map((i) => [i.start, i.trimStart, i.trimEnd])).toEqual([
      [0, 0, 2],
      [2, 3, 5],
      [4, 7, 10],
    ]);
    expect(out[0]!.id).toBe('v');
    expect(new Set(out.map((i) => i.id)).size).toBe(3);
  });

  it('follows the clip speed and trim', () => {
    // Plays file 4–10 s at double speed: timeline 0–3 s.
    const [first, second] = cutItems(
      [video({ trimStart: 4, speed: 2 })],
      [{ from: 1, to: 2 }],
      helpers,
    );
    expect([first!.start, first!.trimStart, first!.trimEnd]).toEqual([0, 4, 6]);
    expect([second!.start, second!.trimStart, second!.trimEnd]).toEqual([1, 8, 10]);
  });

  it('moves pictures and later clips earlier', () => {
    const picture = video({ id: 'p', kind: 'image', start: 8, trimEnd: 0, duration: 0 });
    const out = cutItems([video({ trimEnd: 8 }), picture], cuts, helpers);
    expect(out[out.length - 1]!.id).toBe('p');
    expect(out[out.length - 1]!.start).toBe(5);
  });
});

describe('cutSounds', () => {
  const voice = (patch: Partial<Sound> = {}): Sound =>
    ({
      id: 's',
      file: new Blob() as File,
      src: 'blob:s',
      name: 'voice',
      duration: 6,
      start: 0,
      trimStart: 0,
      trimEnd: 6,
      volume: 1,
      fadeIn: 0.5,
      fadeOut: 0.5,
      loop: false,
      kind: 'voice',
      ...patch,
    }) as Sound;

  it('cuts a voice note into pieces, fading only at its ends', () => {
    const out = cutSounds([voice()], [{ from: 2, to: 3 }], helpers);
    expect(out.map((s) => [s.start, s.trimStart, s.trimEnd, s.fadeIn, s.fadeOut])).toEqual([
      [0, 0, 2, 0.5, 0],
      [2, 3, 6, 0, 0.5],
    ]);
  });

  it('keeps repeating music playing, moving only its start', () => {
    const out = cutSounds(
      [voice({ loop: true, kind: 'music', start: 4 })],
      [{ from: 1, to: 2 }],
      helpers,
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.start).toBe(3);
    expect(out[0]!.trimEnd).toBe(6);
  });
});

describe('cutElements', () => {
  it('moves timed texts and every caption word, and drops captions said only in a cut', () => {
    const w = (text: string, start: number) => ({ text, start, end: start + 0.3 });
    const captions = makeCaptions(
      [w('hello', 0), w('there', 0.4), w('ghost', 2.2), w('again', 4), w('friend', 4.4)],
      getCaptionLook('clean'),
      2,
      0.5,
    );
    const title = createText({ text: 'Title' });
    const timed = {
      ...createText({ text: 'Later' }),
      timing: { ...captions[0]!.timing!, from: 5, until: 6 },
    };
    const out = cutElements([title, timed, ...captions] as CanvasElement[], [{ from: 2, to: 3 }]);
    expect(out).toContain(title);
    const texts = out
      .filter((el) => el.type === 'text')
      .map((el) => (el.type === 'text' ? el.text : ''));
    expect(texts).not.toContain('ghost');
    const later = out.find((el) => el.type === 'text' && el.text === 'Later')!;
    expect(later.timing).toMatchObject({ from: 4, until: 5 });
    const again = out.find((el) => el.type === 'text' && el.text === 'again friend');
    const times = again?.type === 'text' ? (again.spoken?.times ?? []) : [];
    expect(times).toHaveLength(2);
    expect(times[0]).toBeCloseTo(3);
    expect(times[1]).toBeCloseTo(3.4);
  });
});
