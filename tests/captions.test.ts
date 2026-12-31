import { describe, expect, it } from 'vitest';
import {
  cleanWords,
  editCaptionText,
  getCaptionLook,
  groupWords,
  isAutoCaption,
  lineText,
  makeCaptions,
  splitSound,
  spreadTimes,
  wordsFromCaptions,
  type HeardWord,
} from '@/utils/captions';
import { addSpokenPop, spokenWordAt, textMotions } from '@/utils/textMotion';
import type { CurvedLetter } from '@/utils/curvedText';

const w = (text: string, start: number, end = start + 0.3): HeardWord => ({ text, start, end });

describe('cleanWords', () => {
  it('trims words, drops empty ones and joins stray punctuation onto the word before', () => {
    const out = cleanWords([
      w(' Hello', 0),
      w(',', 0.3),
      w(' ', 0.4),
      w(' world', 0.5),
      w('!', 0.8),
    ]);
    expect(out.map((x) => x.text)).toEqual(['Hello,', 'world!']);
  });

  it('keeps times in order and gives a word without an end a short length', () => {
    const out = cleanWords([w('a', 1, 1.2), w('b', 0.9, NaN), w('c', NaN, 2)]);
    expect(out).toHaveLength(2);
    expect(out[1]!.start).toBe(1);
    expect(out[1]!.end).toBeCloseTo(1.3);
  });
});

describe('groupWords', () => {
  it('puts at most N words on a line', () => {
    const words = ['one', 'two', 'three', 'four', 'five'].map((t, i) => w(t, i * 0.3));
    const lines = groupWords(words, 2);
    expect(lines.map((l) => l.words.map((x) => x.text))).toEqual([
      ['one', 'two'],
      ['three', 'four'],
      ['five'],
    ]);
  });

  it('starts a new line after a pause or the end of a sentence', () => {
    const lines = groupWords([w('Hi.', 0), w('I', 0.35), w('am', 0.65), w('back', 2)], 5);
    expect(lines.map((l) => l.words.length)).toEqual([1, 2, 1]);
  });

  it('shows a line until the next one starts, never over it', () => {
    const lines = groupWords([w('a', 0, 0.2), w('b', 0.25, 0.4), w('c', 0.5, 0.7)], 1);
    expect(lines[0]!.until).toBeCloseTo(0.25);
    expect(lines[1]!.until).toBeCloseTo(0.5);
    // The last one stays a little after its word.
    expect(lines[2]!.until).toBeCloseTo(1.2);
    for (let i = 1; i < lines.length; i++) {
      expect(lines[i - 1]!.until).toBeLessThanOrEqual(lines[i]!.from + 1e-9);
    }
  });

  it('shows a line long enough to read when nothing comes right after', () => {
    const [line] = groupWords([w('hey', 3, 3.05)], 3);
    expect(line!.until - line!.from).toBeGreaterThanOrEqual(0.4);
  });
});

describe('lineText', () => {
  it('keeps short lines on one line and breaks long ones in the middle', () => {
    expect(lineText(['short', 'one'])).toBe('short one');
    expect(lineText(['this', 'is', 'a', 'longer', 'caption'])).toBe('this is a\nlonger caption');
  });
});

describe('makeCaptions', () => {
  const words = [w('this', 0), w('is', 0.3), w('great', 0.6), w('really', 0.9)];

  it('makes timed subtitle texts with each word timed', () => {
    const captions = makeCaptions(words, getCaptionLook('bold'), 3, 0.66);
    expect(captions).toHaveLength(2);
    const [first] = captions;
    expect(first!.text).toBe('THIS IS GREAT');
    expect(first!.subtitle).toBe(true);
    expect(first!.y).toBe(0.66);
    expect(first!.timing).toMatchObject({ from: 0, until: 0.9, enter: 'none', exit: 'none' });
    expect(first!.spoken?.times).toEqual([0, 0.3, 0.6]);
    expect(first!.spoken?.said).toEqual(['this', 'is', 'great']);
    expect(captions.every(isAutoCaption)).toBe(true);
  });

  it('one word at a time for the One word look', () => {
    const captions = makeCaptions(words, getCaptionLook('one-word'), 5, 0.5);
    expect(captions.map((c) => c.text)).toEqual(['THIS', 'IS', 'GREAT', 'REALLY']);
  });

  it('a dark box for the Clean look, in the words own case', () => {
    const [caption] = makeCaptions(words, getCaptionLook('clean'), 5, 0.5);
    expect(caption!.text).toBe('this is\ngreat really');
    expect(caption!.box).not.toBeNull();
  });
});

describe('Hindi captions', () => {
  it('use the Hindi font, whatever the look', () => {
    const [caption] = makeCaptions([w('नमस्ते', 0), w('दोस्तों', 0.4)], getCaptionLook('bold'), 3, 0.5);
    expect(caption!.fontId).toBe('baloo');
    expect(caption!.text).toBe('नमस्ते दोस्तों');
  });
});

describe('wordsFromCaptions', () => {
  const words = [w('Hello', 0), w('there', 0.3), w('friend', 0.6), w('again', 0.9)];

  it('gives back the words as heard, so another look gets their own case', () => {
    const bold = makeCaptions(words, getCaptionLook('bold'), 2, 0.66);
    const back = wordsFromCaptions(bold);
    expect(back.map((x) => x.text)).toEqual(['Hello', 'there', 'friend', 'again']);
    expect(back.map((x) => x.start)).toEqual([0, 0.3, 0.6, 0.9]);
    const clean = makeCaptions(back, getCaptionLook('clean'), 5, 0.5);
    expect(clean[0]!.text).toBe('Hello there\nfriend again');
  });

  it('keeps an edited word', () => {
    const [caption] = makeCaptions(words.slice(0, 2), getCaptionLook('clean'), 5, 0.5);
    const edited = { ...caption!, ...editCaptionText(caption!, 'Hello their') };
    expect(wordsFromCaptions([edited]).map((x) => x.text)).toEqual(['Hello', 'their']);
  });

  it('spreads the times when an edit changes the number of words', () => {
    const [caption] = makeCaptions(words.slice(0, 2), getCaptionLook('clean'), 5, 0.5);
    const patch = editCaptionText(caption!, 'Hello over there');
    expect(patch.spoken?.times).toHaveLength(3);
    const same = editCaptionText(caption!, 'Hi there');
    expect(same.spoken).toBeUndefined();
  });
});

describe('spreadTimes', () => {
  it('spreads word starts evenly', () => {
    expect(spreadTimes(4, 1, 3)).toEqual([1, 1.5, 2, 2.5]);
  });
});

describe('spokenWordAt', () => {
  const text = { spoken: { times: [1, 1.5, 2], color: '#ff0', pop: 1.1 } };
  it('is the last word that has started', () => {
    expect(spokenWordAt(text, 0.5)).toBe(-1);
    expect(spokenWordAt(text, 1)).toBe(0);
    expect(spokenWordAt(text, 1.7)).toBe(1);
    expect(spokenWordAt(text, 9)).toBe(2);
  });
});

describe('the word being said pops', () => {
  const letters: CurvedLetter[] = [
    { ch: 'HI', x: 0, y: 0, angle: 0, word: 0 },
    { ch: 'YOU', x: 100, y: 0, angle: 0, word: 1 },
  ];
  const [caption] = makeCaptions([w('hi', 0), w('you', 0.4)], getCaptionLook('bold'), 3, 0.5);

  it('grows only the word being said', () => {
    const { moves, active } = textMotions(caption!, letters, 0.5, 50, true);
    expect(active).toBe(1);
    expect(moves![0]!.scale).toBe(1);
    expect(moves![1]!.scale).toBeCloseTo(getCaptionLook('bold').pop);
  });

  it('rests when not moving (a still picture)', () => {
    expect(textMotions(caption!, letters, 0.5, 50, false)).toEqual({ moves: null, active: -1 });
  });

  it('spreads a word of several pieces out from its middle', () => {
    const pieces: CurvedLetter[] = [
      { ch: 'a', x: 0, y: 0, angle: 0, word: 0 },
      { ch: 'b', x: 20, y: 0, angle: 0, word: 0 },
    ];
    const moves = pieces.map(() => ({ opacity: 1, dx: 0, dy: 0, scale: 1, rotate: 0 }));
    addSpokenPop({ ...caption!, spoken: { ...caption!.spoken!, pop: 1.5 } }, pieces, moves, 0);
    expect(moves[0]!.dx).toBeCloseTo(-5);
    expect(moves[1]!.dx).toBeCloseTo(5);
  });
});

describe('splitSound', () => {
  const RATE = 1000;
  /** Seconds of noise ('s') or silence ('-'), one character per second. */
  const sound = (pattern: string) => {
    const out = new Float32Array(pattern.length * RATE);
    for (let i = 0; i < out.length; i++) {
      if (pattern[Math.floor(i / RATE)] === 's') out[i] = Math.sin(i) * 0.5;
    }
    return out;
  };

  it('keeps short sound in one piece', () => {
    expect(splitSound(sound('ssss'), RATE)).toEqual([{ start: 0, end: 4 }]);
  });

  it('leaves out silence', () => {
    expect(splitSound(sound('----'), RATE)).toEqual([]);
  });

  it('cuts long sound at its quietest moment, every piece short enough', () => {
    // 40 s of sound with a pause around 20 s.
    const pattern = 's'.repeat(20) + '-' + 's'.repeat(19);
    const pieces = splitSound(sound(pattern), RATE);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]!.end).toBeGreaterThan(20);
    expect(pieces[0]!.end).toBeLessThan(21);
    expect(pieces[1]!.start).toBe(pieces[0]!.end);
    expect(pieces[1]!.end).toBeCloseTo(40);
    for (const p of pieces) expect(p.end - p.start).toBeLessThanOrEqual(28);
  });
});
