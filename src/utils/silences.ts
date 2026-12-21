/**
 * Remove silences (jump cuts): finds the pauses in the design's speech and cuts them out
 * of the whole timeline, as if the video was edited without them. Everything after a
 * cut moves earlier by the time cut: clips in boxes and voice notes are cut into pieces
 * that play back to back, and timed texts, stickers and captions (each word's time too)
 * move with them, so they stay in step with what's said.
 *
 * Music that repeats keeps playing under the cuts, as do clips that repeat and clips on
 * screens and post cards (they only move).
 */
import type { CanvasElement, CellMedia, Sound } from '@/types';
import { isAutoCaption } from './captions';

/** A stretch of the timeline, in seconds. */
export interface TimeRange {
  from: number;
  to: number;
}

export interface SilenceOptions {
  /** Pauses at least this long (seconds) are cut. */
  minPause: number;
  /** Seconds of each pause kept next to the words, so they don't sound clipped. */
  keep: number;
}

/** Loudness is measured every 20 ms. */
const FRAME = 0.02;
/** A sound shorter than this inside a pause (a click, a breath) doesn't break it. */
const BLIP = 0.08;
/** Below this (dB) is always quiet. */
const QUIET_DB = -50;

/**
 * The pauses to cut out of `samples` (mono, `rate` per second, from the start of the
 * timeline): quiet stretches at least `minPause` long, less `keep` on each side next to
 * speech. Quiet means well below the speech's own level, so it works for quiet and loud
 * recordings, with or without background hiss. Empty when there's no clear speech.
 */
export function findSilences(
  samples: Float32Array,
  rate: number,
  { minPause, keep }: SilenceOptions,
): TimeRange[] {
  const hop = Math.max(1, Math.round(rate * FRAME));
  const frames = Math.floor(samples.length / hop);
  if (frames < 2) return [];
  const db = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) sum += samples[i]! * samples[i]!;
    db[f] = 10 * Math.log10(sum / hop + 1e-12);
  }

  const sorted = Float32Array.from(db).sort();
  const floor = sorted[Math.floor(frames * 0.1)]!;
  const loud = sorted[Math.floor(frames * 0.95)]!;
  // No clear difference between speech and pauses: nothing to cut.
  if (loud - floor < 12 || loud < QUIET_DB) return [];
  const threshold = Math.max(floor + (loud - floor) * 0.35, Math.min(QUIET_DB, loud - 30));

  const quiet = Array.from(db, (v) => v < threshold);
  // Short sounds inside quiet stretches count as quiet.
  const blip = Math.round(BLIP / FRAME);
  for (let f = 0; f < frames;) {
    if (quiet[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end < frames && !quiet[end]) end++;
    if (end - f <= blip && f > 0 && end < frames) quiet.fill(true, f, end);
    f = end;
  }

  const total = samples.length / rate;
  const cuts: TimeRange[] = [];
  for (let f = 0; f < frames;) {
    if (!quiet[f]) {
      f++;
      continue;
    }
    let end = f;
    while (end < frames && quiet[end]) end++;
    const from = f * FRAME;
    const to = end >= frames ? total : end * FRAME;
    if (to - from >= minPause) {
      // Keep a little of the pause next to speech (none before the first word or after the last).
      const cutFrom = f === 0 ? 0 : from + keep;
      const cutTo = end >= frames ? total : to - keep;
      if (cutTo - cutFrom >= 0.1) cuts.push({ from: cutFrom, to: cutTo });
    }
    f = end;
  }
  return cuts;
}

/** Seconds cut in all. */
export const cutLength = (cuts: readonly TimeRange[]): number =>
  cuts.reduce((sum, c) => sum + (c.to - c.from), 0);

/**
 * Where timeline time `t` lands once `cuts` (in order, not overlapping) are taken out:
 * earlier by the time cut before it; a time inside a cut lands where the cut was.
 */
export function mapTime(cuts: readonly TimeRange[], t: number): number {
  let removed = 0;
  for (const cut of cuts) {
    if (t <= cut.from) break;
    removed += Math.min(t, cut.to) - cut.from;
  }
  return t - removed;
}

/** The parts of `range` outside the cuts. */
export function keptParts(cuts: readonly TimeRange[], range: TimeRange): TimeRange[] {
  const parts: TimeRange[] = [];
  let at = range.from;
  for (const cut of cuts) {
    if (cut.to <= at) continue;
    if (cut.from >= range.to) break;
    if (cut.from > at) parts.push({ from: at, to: cut.from });
    at = Math.max(at, cut.to);
  }
  if (at < range.to) parts.push({ from: at, to: range.to });
  return parts;
}

/** Pieces shorter than this (seconds) are dropped. */
const MIN_PIECE = 0.1;

/** What cutting needs from the editor: new ids and preview URLs for pieces. */
export interface CutHelpers {
  newId: () => string;
  newSrc: (file: Blob) => string;
}

/**
 * A box's items with the cuts taken out: each video that plays across a cut becomes one
 * piece per stretch between cuts, back to back; pictures and repeating clips only move.
 */
export function cutItems(
  items: readonly CellMedia[],
  cuts: readonly TimeRange[],
  helpers: CutHelpers,
): CellMedia[] {
  const out: CellMedia[] = [];
  for (const item of items) {
    const start = mapTime(cuts, item.start);
    if (item.kind !== 'video' || item.loop) {
      out.push({ ...item, start });
      continue;
    }
    const speed = item.speed && item.speed > 0 ? item.speed : 1;
    const playStart = item.start + item.delay;
    const playEnd = playStart + (item.trimEnd - item.trimStart) / speed;
    const parts = keptParts(cuts, { from: playStart, to: playEnd }).filter(
      (p) => p.to - p.from >= MIN_PIECE,
    );
    if (parts.length === 0) {
      // All of it was in pauses: it holds its first frame where it was.
      out.push({ ...item, start, delay: 0, trimEnd: item.trimStart + MIN_PIECE });
      continue;
    }
    parts.forEach((part, i) => {
      const trimStart = item.trimStart + (part.from - playStart) * speed;
      const trimEnd = item.trimStart + (part.to - playStart) * speed;
      if (i === 0) {
        // The first piece keeps the item (its id, fade and wait before playing).
        out.push({
          ...item,
          start,
          delay: Math.max(0, mapTime(cuts, part.from) - start),
          trimStart,
          trimEnd,
        });
      } else {
        out.push({
          ...item,
          id: helpers.newId(),
          src: helpers.newSrc(item.file),
          start: mapTime(cuts, part.from),
          delay: 0,
          trimStart,
          trimEnd,
          fadeIn: undefined,
          enter: undefined,
        });
      }
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

/**
 * Sounds with the cuts taken out: a voice note (or any sound that plays once) becomes a
 * piece per stretch between cuts; repeating music only moves its start.
 */
export function cutSounds(
  sounds: readonly Sound[],
  cuts: readonly TimeRange[],
  helpers: CutHelpers,
): Sound[] {
  const out: Sound[] = [];
  for (const sound of sounds) {
    if (sound.loop) {
      out.push({ ...sound, start: mapTime(cuts, sound.start) });
      continue;
    }
    const end = sound.start + (sound.trimEnd - sound.trimStart);
    const parts = keptParts(cuts, { from: sound.start, to: end }).filter(
      (p) => p.to - p.from >= MIN_PIECE,
    );
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      out.push({
        ...sound,
        ...(i === 0 ? {} : { id: helpers.newId(), src: helpers.newSrc(sound.file) }),
        start: mapTime(cuts, part.from),
        trimStart: sound.trimStart + (part.from - sound.start),
        trimEnd: sound.trimStart + (part.to - sound.start),
        // Fades only at its real start and end.
        fadeIn: i === 0 ? sound.fadeIn : 0,
        fadeOut: last ? sound.fadeOut : 0,
      });
    });
  }
  return out;
}

/**
 * Elements with their times moved: when each shows and, for captions, when each word
 * is said. A caption said only in a cut pause goes.
 */
export function cutElements(
  elements: readonly CanvasElement[],
  cuts: readonly TimeRange[],
): CanvasElement[] {
  const out: CanvasElement[] = [];
  for (const el of elements) {
    if (!el.timing) {
      out.push(el);
      continue;
    }
    const from = mapTime(cuts, el.timing.from);
    const until = el.timing.until === null ? null : mapTime(cuts, el.timing.until);
    if (until !== null && until - from < 0.05 && isAutoCaption(el)) continue;
    const timing = {
      ...el.timing,
      from,
      until: until === null ? null : Math.max(until, from + 0.1),
    };
    if (el.type === 'text' && el.spoken) {
      out.push({
        ...el,
        timing,
        spoken: { ...el.spoken, times: el.spoken.times.map((t) => mapTime(cuts, t)) },
      });
    } else {
      out.push({ ...el, timing } as CanvasElement);
    }
  }
  return out;
}
