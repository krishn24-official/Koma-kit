/**
 * Small edits on top of the timeline: snap a cut to the beat, and the centre crop
 * that turns the canvas into a 9:16 story.
 */
import type { CellRect } from '@/types';

/** Nearest beat to `time` that still sits inside [min, max]. Stays put when none does. */
export function nearestBeat(
  beats: readonly number[],
  time: number,
  min: number,
  max: number,
): number {
  let best = time;
  let dist = Infinity;
  for (const beat of beats) {
    if (beat < min - 1e-3 || beat > max + 1e-3) continue;
    const d = Math.abs(beat - time);
    if (d < dist) {
      dist = d;
      best = beat;
    }
  }
  return best;
}

/**
 * Moves both ends of a range onto beats, keeping them at least `minLength` apart and
 * inside the file. Null when the sound has no beat to land on.
 */
export function snapRange(
  beats: readonly number[],
  from: number,
  to: number,
  minLength: number,
  limit: number,
): { from: number; to: number } | null {
  if (beats.length < 2) return null;
  // Only a nearby beat, so a quiet stretch isn't dragged across the whole file.
  const close = (time: number, min: number, max: number) => {
    const beat = nearestBeat(beats, time, min, max);
    return Math.abs(beat - time) <= 1.5 ? beat : time;
  };
  const start = close(from, 0, limit);
  const end = close(to, Math.min(limit, start + minLength), limit);
  if (end - start < minLength - 1e-3) return null;
  if (Math.abs(start - from) < 0.02 && Math.abs(end - to) < 0.02) return null;
  return { from: start, to: end };
}

const STORY = 9 / 16;

/**
 * The centre 9:16 of a canvas, as fractions of it. Null when the canvas is already
 * a story (nothing to cut).
 */
export function reelsCrop(width: number, height: number): CellRect | null {
  if (width <= 0 || height <= 0) return null;
  const ratio = width / height;
  if (Math.abs(ratio - STORY) / STORY < 0.02) return null;
  if (ratio > STORY) {
    const w = STORY / ratio;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = ratio / STORY;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}
