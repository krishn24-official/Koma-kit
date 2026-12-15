/**
 * "Animate the poster": the poster starts with only its background, then each part comes
 * in one after another (each box's picture, then text and stickers, or everything from
 * top to bottom), with the same entrance, until the whole poster is there.
 *
 * It only sets when each part appears and how it comes in: box pictures get a start
 * time and an `enter`; elements get a timing marked `build`. Removing it takes exactly
 * that away again. Elements that already have a time of their own are left as they are.
 */
import type {
  CanvasElement,
  CellMedia,
  CellRect,
  ElementTiming,
  ElementTransition,
  PosterFinish,
} from '@/types';
import { DEFAULT_TIMING } from './elementTiming';

export type BuildOrder = 'boxes-first' | 'top-to-bottom';

export interface BuildOptions {
  /** How each part comes in. */
  style: ElementTransition;
  order: BuildOrder;
  /** Seconds between one part starting and the next. */
  gap: number;
  /** Seconds each part takes to come in. */
  duration: number;
  /** Seconds of empty poster (background only) before the first part. */
  lead: number;
  /** Each part lands on a beat of the music (instead of every `gap` seconds). */
  onBeat: boolean;
  /** On the beat: a part on every beat, every 2nd or every 4th. */
  every: BeatStep;
  /** What happens once the last part has landed. */
  finish: PosterFinish | 'none';
}

export type BeatStep = 1 | 2 | 4;

export const DEFAULT_BUILD: BuildOptions = {
  style: 'drop',
  order: 'boxes-first',
  gap: 0.5,
  duration: 0.6,
  lead: 0.4,
  onBeat: false,
  every: 1,
  finish: 'none',
};

/** A part that comes in: a box with pictures, or an element. */
export type BuildPart = { kind: 'box'; index: number } | { kind: 'element'; id: string };

interface Design {
  cells: Record<number, CellMedia[]>;
  elements: CanvasElement[];
}

/** Rows closer than this (fraction of the canvas) count as one row, read left to right. */
const ROW = 0.04;

/** Parts are ordered by their middles (an element's anchor is its middle). */
const elementTop = (el: CanvasElement) => el.y;

/**
 * The parts of the poster in the order they come in: boxes with pictures in reading
 * order, then elements bottom layer first; or everything sorted top to bottom.
 */
export function buildParts(
  design: Design,
  boxes: readonly CellRect[],
  order: BuildOrder,
): BuildPart[] {
  const boxParts = boxes
    .map((rect, index) => ({ rect, index }))
    .filter(({ index }) => (design.cells[index]?.length ?? 0) > 0)
    .map(({ rect, index }) => ({
      part: { kind: 'box', index } as BuildPart,
      top: rect.y + rect.h / 2,
      left: rect.x + rect.w / 2,
    }));
  // Elements the user timed themselves keep their own time.
  const elementParts = design.elements
    .filter((el) => !el.hidden && !el.timing)
    .map((el, layer) => ({
      part: { kind: 'element', id: el.id } as BuildPart,
      top: elementTop(el),
      left: el.x,
      layer,
    }));
  const byPosition = (a: { top: number; left: number }, b: { top: number; left: number }) =>
    Math.abs(a.top - b.top) < ROW ? a.left - b.left : a.top - b.top;

  if (order === 'top-to-bottom') {
    return [...boxParts, ...elementParts].sort(byPosition).map((p) => p.part);
  }
  return [...boxParts.sort(byPosition), ...elementParts].map((p) => p.part);
}

/** When each part comes in, in seconds (one after another, `gap` apart). */
export const partStart = (k: number, options: BuildOptions) =>
  Math.max(0, options.lead) + k * Math.max(0, options.gap);

/**
 * When each of `count` parts comes in, in seconds. On the beat (and with `beats`, the
 * music's beats on the timeline), each part finishes coming in exactly on a beat: the
 * first beat after the empty start, then every `every` beats. Past the last beat found,
 * the beat carries on at the same pace.
 */
export function partStarts(
  count: number,
  options: BuildOptions,
  beats?: readonly number[],
): number[] {
  const duration = Math.max(0, options.duration);
  if (!options.onBeat || !beats || beats.length === 0) {
    return Array.from({ length: count }, (_, k) => partStart(k, options));
  }
  const earliest = Math.max(0, options.lead) + duration - 1e-6;
  const first = beats.findIndex((b) => b >= earliest);
  const last = beats.length - 1;
  const pace = Math.max(0.2, last > 0 ? ((beats[last] ?? 0) - (beats[0] ?? 0)) / last : 0.5);
  const beatAt = (i: number) =>
    i <= last ? (beats[i] ?? 0) : (beats[last] ?? 0) + (i - last) * pace;
  // No beat late enough: carry the last one on.
  const start =
    first >= 0 ? first : last + Math.max(1, Math.ceil((earliest - (beats[last] ?? 0)) / pace));
  return Array.from({ length: count }, (_, k) => beatAt(start + k * options.every) - duration);
}

/** Seconds from the start until the last part has fully come in. */
export function buildLength(
  parts: number,
  options: BuildOptions,
  beats?: readonly number[],
): number {
  if (parts === 0) return 0;
  const starts = partStarts(parts, options, beats);
  return (starts[parts - 1] ?? 0) + Math.max(0, options.duration);
}

/** The design with the build-up animation set (an earlier one is replaced). */
export function applyBuildUp(
  design: Design,
  boxes: readonly CellRect[],
  options: BuildOptions,
  /** The music's beats on the timeline, for `onBeat`. */
  beats?: readonly number[],
): Design {
  const clean = removeBuildUp(design);
  const parts = buildParts(clean, boxes, options.order);
  const starts = partStarts(parts.length, options, beats);
  const finish = options.finish === 'none' ? undefined : options.finish;
  const last = parts.length - 1;
  const cells = { ...clean.cells };
  const timings = new Map<string, number>();
  const finishes = new Map<string, PosterFinish>();
  parts.forEach((part, k) => {
    const at = starts[k] ?? 0;
    if (part.kind === 'element') {
      timings.set(part.id, at);
      if (k === last && finish) finishes.set(part.id, finish);
      return;
    }
    const items = cells[part.index]!;
    // The box's pictures keep their own timeline, moved so the first comes in now.
    const shift = at - items[0]!.start;
    cells[part.index] = items.map((item, i) => ({
      ...item,
      start: item.start + shift,
      ...(i === 0
        ? {
            enter: {
              kind: options.style,
              duration: options.duration,
              ...(k === last && finish ? { finish } : {}),
            },
          }
        : {}),
    }));
  });
  const elements = clean.elements.map((el) => {
    const at = timings.get(el.id);
    if (at === undefined) return el;
    const timing: ElementTiming = {
      ...DEFAULT_TIMING,
      exit: 'none',
      ...el.timing,
      from: at,
      enter: options.style,
      duration: options.duration,
      build: true,
    };
    const ending = finishes.get(el.id);
    if (ending) timing.finish = ending;
    else delete timing.finish;
    // A time it leaves that's now before it comes in is dropped.
    if (timing.until !== null && timing.until <= at) timing.until = null;
    return { ...el, timing };
  });
  return { cells, elements };
}

/** The design without the build-up animation: every part shows from the start again. */
export function removeBuildUp(design: Design): Design {
  const cells: Record<number, CellMedia[]> = {};
  for (const [key, items] of Object.entries(design.cells)) {
    const first = items[0];
    if (!first?.enter) {
      cells[Number(key)] = items;
      continue;
    }
    const shift = -first.start;
    cells[Number(key)] = items.map((item) => {
      const copy = { ...item, start: Math.max(0, item.start + shift) };
      delete copy.enter;
      return copy;
    });
  }
  const elements = design.elements.map((el) => {
    if (!el.timing?.build) return el;
    const copy = { ...el };
    delete copy.timing;
    return copy;
  });
  return { cells, elements };
}

/** True if the design has a build-up animation. */
export const hasBuildUp = (design: Design): boolean =>
  Object.values(design.cells).some((items) => items[0]?.enter) ||
  design.elements.some((el) => el.timing?.build);

/**
 * When the poster is complete (every part that comes in has arrived), or 0 without a
 * build-up. Still pictures made "at the start" use this moment, not the empty poster.
 */
export function buildEnd(design: Design): number {
  let end = 0;
  for (const items of Object.values(design.cells)) {
    const first = items[0];
    if (first?.enter) end = Math.max(end, first.start + first.enter.duration);
  }
  for (const el of design.elements) {
    if (el.timing?.build) end = Math.max(end, el.timing.from + el.timing.duration);
  }
  return end;
}
