/**
 * Auto-reframe: a clip in a box that's narrower (or wider) than it follows the person in
 * it, like a camera operator would. People are found in frames along the clip (see
 * store/reframeActions.ts and utils/people); here, where they are is turned into a calm camera path and
 * the clip's place in its box at any moment.
 *
 * Kept apart from the model so it can be tested without it.
 */
import type { CellMedia, ReframePath, Size } from '@/types';
import { transformToShow } from './faceFocus';
import type { PersonBox } from './people/findPeople';
import { getVideoLocalTime } from './timeline';

/** Where the person is in one frame (fractions of the whole frame), or null if no one. */
export type Spot = { x: number; y: number } | null;

/** A person this much smaller than the biggest one is in the background. */
const BACKGROUND = 0.5;
/** The face sits this far down a person's box (people are mostly seen from the chest up). */
const FACE_DOWN = 0.15;

/**
 * Where to look in a frame with these `people` found in it: the face of the main
 * person (the biggest; among people about as big, the one nearest `previous`, so the
 * camera doesn't jump between two people talking). Null when there's no one.
 */
export function spotFromPeople(people: readonly PersonBox[], previous: Spot = null): Spot {
  if (people.length === 0) return null;
  const area = (p: PersonBox) => (p.x1 - p.x0) * (p.y1 - p.y0);
  const biggest = Math.max(...people.map(area));
  const main = people.filter((p) => area(p) >= biggest * BACKGROUND);
  const face = (p: PersonBox) => ({
    x: (p.x0 + p.x1) / 2,
    y: p.y0 + (p.y1 - p.y0) * FACE_DOWN,
  });
  const spots = main.map(face);
  if (!previous) return spots[main.findIndex((p) => area(p) === biggest)] ?? spots[0]!;
  const distance = (s: { x: number; y: number }) => Math.hypot(s.x - previous.x, s.y - previous.y);
  return spots.reduce((best, s) => (distance(s) < distance(best) ? s : best));
}

/** Moves smaller than this (share of the frame) don't move the camera: it stays calm. */
const DEAD_ZONE = 0.05;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
};

/** Fills frames where no one was found with the nearest frame that has someone. */
function fillGaps(spots: readonly Spot[]): { x: number; y: number }[] | null {
  const first = spots.findIndex((s) => s !== null);
  if (first < 0) return null;
  const out: { x: number; y: number }[] = [];
  let last = spots[first]!;
  for (const spot of spots) {
    if (spot) last = spot;
    out.push(last);
  }
  return out;
}

/** Smooths one coordinate: no single-frame jumps, no jitter, eases between holds. */
function calm(values: number[]): number[] {
  // 1. A median of 5 drops single wrong frames (a hand, someone walking past).
  const steady = values.map((_, i) => median(values.slice(Math.max(0, i - 2), i + 3)));
  // 2. The camera holds until the person moves out of the dead zone around it, then
  //    goes to them (pathAt eases the move).
  const held: number[] = [];
  let camera = steady[0]!;
  for (const v of steady) {
    if (Math.abs(v - camera) > DEAD_ZONE) camera = v;
    held.push(camera);
  }
  // 3. An average of 3 rounds off the starts and stops.
  return held.map((_, i) => {
    const near = held.slice(Math.max(0, i - 1), i + 2);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
}

/**
 * The camera path for a clip from where the person was at file `times` (seconds). Null
 * when no one was found in any frame.
 */
export function makePath(times: readonly number[], spots: readonly Spot[]): ReframePath | null {
  if (times.length === 0 || times.length !== spots.length) return null;
  const filled = fillGaps(spots);
  if (!filled) return null;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return {
    times: times.map(round),
    xs: calm(filled.map((s) => s.x)).map(round),
    ys: calm(filled.map((s) => s.y)).map(round),
  };
}

/** Where the camera looks at file time `t` (fractions of the whole frame), eased between points. */
export function pathAt(path: ReframePath, t: number): { x: number; y: number } {
  const { times, xs, ys } = path;
  const n = times.length;
  if (n === 0) return { x: 0.5, y: 0.5 };
  if (t <= times[0]! || n === 1) return { x: xs[0]!, y: ys[0]! };
  if (t >= times[n - 1]!) return { x: xs[n - 1]!, y: ys[n - 1]! };
  let i = 1;
  while (times[i]! < t) i++;
  const a = times[i - 1]!;
  const span = times[i]! - a;
  const k = span > 0 ? (t - a) / span : 1;
  // Smoothstep: the camera eases in and out of each move.
  const e = k * k * (3 - 2 * k);
  return {
    x: xs[i - 1]! + (xs[i]! - xs[i - 1]!) * e,
    y: ys[i - 1]! + (ys[i]! - ys[i - 1]!) * e,
  };
}

/** File times (seconds) to look at in a clip: about 2 a second, at most `most`. */
export function sampleTimes(item: Pick<CellMedia, 'trimStart' | 'trimEnd'>, most = 90): number[] {
  const span = Math.max(0, item.trimEnd - item.trimStart);
  const step = Math.max(0.5, span / most);
  const times: number[] = [];
  for (let t = item.trimStart + Math.min(0.05, span / 2); t < item.trimEnd; t += step) {
    times.push(t);
  }
  if (times.length === 0) times.push(item.trimStart);
  return times;
}

/**
 * The clip's place in a box `cell` at timeline `time`: following its person when it's
 * reframed, otherwise as placed. The zoom stays as set.
 */
export function transformAt(item: CellMedia, cell: Size, time: number): CellMedia['transform'] {
  if (!item.reframe || item.kind !== 'video' || cell.width <= 0 || cell.height <= 0) {
    return item.transform;
  }
  return transformToShow(item, cell, pathAt(item.reframe, getVideoLocalTime(item, time)));
}
