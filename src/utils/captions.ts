/**
 * Auto captions: words heard in the design's sound (with when each is said) turned into
 * short caption lines on the timeline, each word lighting up as it's said.
 *
 * Kept apart from the speech model (utils/speech) so it can be tested without it.
 */
import { createSubtitle } from '@/constants/elements';
import type { TextElement } from '@/types';

/** A word heard, with when it's said (timeline seconds). */
export interface HeardWord {
  text: string;
  start: number;
  end: number;
}

/** A caption line: its words, and when it shows. */
export interface CaptionLine {
  words: HeardWord[];
  from: number;
  until: number;
}

export type CaptionLookId = 'bold' | 'clean' | 'comic' | 'one-word';

export interface CaptionLook {
  id: CaptionLookId;
  label: string;
  fontId: string;
  fontSize: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  /** The word being said. */
  highlight: string;
  pop: number;
  upperCase: boolean;
  /** A dark box behind the line, or none. */
  box: boolean;
  /** Most words on a line (0 = up to the "words per line" setting). */
  words: number;
}

export const CAPTION_LOOKS: readonly CaptionLook[] = [
  {
    id: 'bold',
    label: 'Bold',
    fontId: 'montserrat-black',
    fontSize: 64,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 18,
    highlight: '#ffe600',
    pop: 1.12,
    upperCase: true,
    box: false,
    words: 0,
  },
  {
    id: 'clean',
    label: 'Clean',
    fontId: 'inter',
    fontSize: 52,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 0,
    highlight: '#4ade80',
    pop: 1,
    upperCase: false,
    box: true,
    words: 0,
  },
  {
    id: 'comic',
    label: 'Comic',
    fontId: 'bangers',
    fontSize: 72,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 20,
    highlight: '#ff3b5c',
    pop: 1.18,
    upperCase: false,
    box: false,
    words: 0,
  },
  {
    id: 'one-word',
    label: 'One word',
    fontId: 'anton',
    fontSize: 96,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 18,
    highlight: '#ffffff',
    pop: 1,
    upperCase: true,
    box: false,
    words: 1,
  },
];

export const getCaptionLook = (id: CaptionLookId): CaptionLook =>
  CAPTION_LOOKS.find((look) => look.id === id) ?? CAPTION_LOOKS[0]!;

/** A pause longer than this (seconds) starts a new line. */
const PAUSE = 0.6;
/** A line stays this long (seconds) after its last word ends, if nothing follows. */
const LINGER = 0.5;
/** Shortest time a line shows. */
const MIN_SHOW = 0.4;
/** Longer lines go on two lines. */
const LINE_CHARS = 18;
/** Hindi (and other Devanagari) letters. */
const DEVANAGARI = /[\u0900-\u097F]/;
const HINDI_FONT = 'baloo';
/** Ends a sentence (also the Hindi danda). */
const SENTENCE_END = /[.!?।]$/;

/**
 * Tidies the words the model heard: trims them, joins stray punctuation onto the word
 * before it, drops empty ones and ones without a usable time, and keeps times in order.
 */
export function cleanWords(words: readonly HeardWord[]): HeardWord[] {
  const out: HeardWord[] = [];
  for (const word of words) {
    const text = word.text.trim();
    if (!text) continue;
    if (!Number.isFinite(word.start)) continue;
    const last = out[out.length - 1];
    // Punctuation on its own ("," "?" "...") belongs to the word before it.
    if (last && /^[\p{P}]+$/u.test(text)) {
      last.text += text;
      last.end = Math.max(last.end, Number.isFinite(word.end) ? word.end : last.end);
      continue;
    }
    const start = Math.max(word.start, last ? last.start : 0);
    const end = Number.isFinite(word.end) && word.end > start ? word.end : start + 0.3;
    out.push({ text, start, end });
  }
  return out;
}

/**
 * Groups words into caption lines: at most `maxWords` each, a new line after a pause
 * or the end of a sentence. Each line shows from its first word until the next line
 * starts (or a little after its last word, if there's a gap).
 */
export function groupWords(words: readonly HeardWord[], maxWords: number): CaptionLine[] {
  const most = Math.max(1, Math.round(maxWords));
  const groups: HeardWord[][] = [];
  let current: HeardWord[] = [];
  for (const word of words) {
    const last = current[current.length - 1];
    const breakHere =
      current.length >= most ||
      (last !== undefined && (word.start - last.end > PAUSE || SENTENCE_END.test(last.text)));
    if (breakHere && current.length > 0) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) groups.push(current);

  return groups.map((group, i) => {
    const first = group[0]!;
    const last = group[group.length - 1]!;
    const next = groups[i + 1]?.[0];
    const from = first.start;
    let until = last.end + LINGER;
    if (next) until = Math.min(until, next.start);
    until = Math.max(until, from + MIN_SHOW, last.start + 0.2);
    // Never over the next line.
    if (next) until = Math.min(until, Math.max(next.start, from + 0.05));
    return { words: group, from, until };
  });
}

/** A line's text: its words, on two lines when it's long. */
export function lineText(words: readonly string[]): string {
  const joined = words.join(' ');
  if (words.length < 2 || joined.length <= LINE_CHARS) return joined;
  // Break where the two halves are closest in length.
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return `${words.slice(0, best).join(' ')}\n${words.slice(best).join(' ')}`;
}

/** A caption on the canvas for `line`, in `look`, at height `y` (0 top – 1 bottom). */
export function createCaption(line: CaptionLine, look: CaptionLook, y: number): TextElement {
  const words = line.words.map((w) => (look.upperCase ? w.text.toLocaleUpperCase() : w.text));
  const caption = createSubtitle(lineText(words), line.from, line.until);
  return {
    ...caption,
    y,
    // The looks' fonts have no Hindi letters: Hindi gets the app's Hindi font.
    fontId: DEVANAGARI.test(caption.text) ? HINDI_FONT : look.fontId,
    fontSize: look.fontSize,
    color: look.color,
    strokeColor: look.strokeColor,
    strokeWidth: look.strokeWidth,
    shadow: look.strokeWidth > 0,
    box: look.box ? { color: '#000000', opacity: 0.6, padding: 0.35, roundness: 0.3 } : null,
    // Lines change quickly: no fade, they'd blink.
    timing: { ...caption.timing!, enter: 'none', exit: 'none', duration: 0 },
    spoken: {
      times: line.words.map((w) => w.start),
      color: look.highlight,
      pop: look.pop,
      said: line.words.map((w) => w.text),
    },
  };
}

/** The words of a text (spaces and line breaks between them). */
const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

/**
 * The words of captions already made, with when each is said, to make them again in
 * another look or length. A caption whose text was edited keeps the edit (its words
 * spread over its time when there are more or fewer of them now).
 */
export function wordsFromCaptions(captions: readonly TextElement[]): HeardWord[] {
  const sorted = captions
    .filter((c) => c.spoken && c.timing)
    .slice()
    .sort((a, b) => a.timing!.from - b.timing!.from);
  const out: HeardWord[] = [];
  for (const caption of sorted) {
    const spoken = caption.spoken!;
    const from = caption.timing!.from;
    const until = caption.timing!.until ?? from + 2;
    const now = wordsOf(caption.text);
    const said = spoken.said ?? [];
    // Unchanged (apart from capitals): the words as heard, in their own case.
    const unchanged =
      said.length === now.length &&
      said.every((w, i) => w.toLocaleUpperCase() === now[i]!.toLocaleUpperCase());
    const words = unchanged ? said : now;
    const times =
      spoken.times.length === words.length ? spoken.times : spreadTimes(words.length, from, until);
    words.forEach((text, i) => {
      out.push({ text, start: times[i]!, end: times[i + 1] ?? until });
    });
  }
  return out;
}

/** `count` word times spread evenly from `from` to `until`. */
export function spreadTimes(count: number, from: number, until: number): number[] {
  const step = (until - from) / Math.max(1, count);
  return Array.from({ length: count }, (_, i) => from + i * step);
}

/**
 * A caption's new text, with its word times kept, or spread over its time when the
 * number of words changed (so the light still moves through them).
 */
export function editCaptionText(caption: TextElement, text: string): Partial<TextElement> {
  const spoken = caption.spoken;
  if (!spoken || !caption.timing) return { text };
  const count = wordsOf(text).length;
  if (count === spoken.times.length) return { text };
  const from = caption.timing.from;
  const until = caption.timing.until ?? from + 2;
  return { text, spoken: { ...spoken, times: spreadTimes(count, from, until) } };
}

/** Caption lines for `words`, ready to add to the design. */
export function makeCaptions(
  words: readonly HeardWord[],
  look: CaptionLook,
  maxWords: number,
  y: number,
): TextElement[] {
  const lines = groupWords(cleanWords(words), look.words || maxWords);
  return lines.map((line) => createCaption(line, look, y));
}

/** True for a caption made from speech (so "Remove captions" takes only those). */
export const isAutoCaption = (el: { type: string; spoken?: unknown }): boolean =>
  el.type === 'text' && !!(el as TextElement).spoken;

/** A stretch of sound to listen to, in seconds. */
export interface SoundPiece {
  start: number;
  end: number;
}

/**
 * Cuts long sound into pieces the model can hear at once (it hears 30 seconds at a
 * time), each cut in the quietest moment between `shortest` and `longest` seconds in,
 * so words aren't cut in half. Almost silent pieces are left out (the model makes up
 * words in silence).
 */
export function splitSound(
  samples: Float32Array,
  rate: number,
  longest = 28,
  shortest = 15,
): SoundPiece[] {
  const hop = Math.round(rate * 0.05);
  const frames = Math.ceil(samples.length / hop);
  const loudness = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const end = Math.min(samples.length, (f + 1) * hop);
    for (let i = f * hop; i < end; i++) sum += samples[i]! * samples[i]!;
    loudness[f] = Math.sqrt(sum / Math.max(1, end - f * hop));
  }
  const total = samples.length / rate;
  const pieces: SoundPiece[] = [];
  let at = 0;
  while (at < total - 0.05) {
    let end = total;
    if (total - at > longest) {
      // The quietest 0.2 s (4 frames) between `shortest` and `longest` seconds in.
      const fromFrame = Math.floor(((at + shortest) * rate) / hop);
      const toFrame = Math.floor(((at + longest) * rate) / hop) - 4;
      let best = toFrame;
      let bestLoudness = Infinity;
      for (let f = fromFrame; f <= toFrame; f++) {
        const l = loudness[f]! + loudness[f + 1]! + loudness[f + 2]! + loudness[f + 3]!;
        if (l < bestLoudness) {
          bestLoudness = l;
          best = f;
        }
      }
      end = ((best + 2) * hop) / rate;
    }
    // Leave out silence.
    const first = Math.floor((at * rate) / hop);
    const last = Math.min(frames, Math.ceil((end * rate) / hop));
    let peak = 0;
    for (let f = first; f < last; f++) peak = Math.max(peak, loudness[f]!);
    if (peak > 0.01 && end - at > 0.3) pieces.push({ start: at, end });
    at = end;
  }
  return pieces;
}
