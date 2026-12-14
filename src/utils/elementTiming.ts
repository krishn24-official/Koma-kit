/**
 * Timed elements: when a picture/text shows on the timeline and how it appears and
 * disappears (fade, slide, zoom, pop, blur) plus an optional slow zoom. One function
 * works out the look at any moment; the preview (CSS) and the downloads (canvas) both
 * use it, so they match frame for frame.
 */
import type { CanvasElement, CellMedia, ElementTiming, ElementTransition } from '@/types';
import { clamp } from './math';

export const TRANSITIONS: ReadonlyArray<{ id: ElementTransition; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade' },
  { id: 'slide-up', label: 'Slide up' },
  { id: 'slide-down', label: 'Slide down' },
  { id: 'slide-left', label: 'Slide left' },
  { id: 'slide-right', label: 'Slide right' },
  { id: 'zoom', label: 'Zoom' },
  { id: 'pop', label: 'Pop' },
  { id: 'blur', label: 'Blur' },
  { id: 'drop', label: 'Drop' },
  { id: 'stamp', label: 'Stamp' },
  { id: 'impact', label: 'Impact' },
  { id: 'slash', label: 'Slash' },
  { id: 'dash', label: 'Speed dash' },
  { id: 'manga', label: 'Manga to colour' },
  { id: 'sparkle', label: 'Sparkle' },
  { id: 'glitch', label: 'Glitch in' },
  { id: 'ink', label: 'Ink brush' },
];

export const DEFAULT_TIMING: ElementTiming = {
  from: 0,
  until: null,
  enter: 'fade',
  exit: 'fade',
  duration: 0.5,
  slowZoom: false,
};

/** How an element looks at one moment. Offsets are fractions of the canvas size. */
export interface Appearance {
  visible: boolean;
  /** 0–1, multiplied with the element's own opacity. */
  opacity: number;
  dx: number;
  dy: number;
  scale: number;
  /** Blur radius in design units. */
  blur: number;
  /**
   * Slash cut-in: how far a slanted cut has opened across the part (0 = nothing shown,
   * 1 or missing = all of it). See utils/animeFx.
   */
  wipe?: number;
  /** Speed dash: how strong the speed lines behind the part are (0 or missing = none). */
  streak?: number;
  /** Manga to colour: 1 = black-and-white manga, 0 or missing = its own colours. */
  mono?: number;
  /** Sparkle: how far the twinkling stars around the part have got (0 to 1). */
  sparkle?: number;
  /** Glitch in: how broken up the part is (0 or missing = whole), and which pattern. */
  glitch?: number;
  glitchStep?: number;
  /** Ink brush: how much of the part the brush has painted (1 or missing = all). */
  ink?: number;
}

const SHOWN: Appearance = { visible: true, opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0 };
const HIDDEN: Appearance = { visible: false, opacity: 0, dx: 0, dy: 0, scale: 1, blur: 0 };

/** How far slides travel (fraction of the canvas). */
const SLIDE = 0.08;
/** Slow zoom grows to this much bigger by the time the element leaves. */
const SLOW_ZOOM = 0.08;

const easeOut = (p: number) => 1 - (1 - p) ** 3;
/** How far "speed dash" comes from (fraction of the canvas, from the right). */
const DASH = 0.9;
/** Smooth start and end (0 → 1). */
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** A fixed "random" number from 0 to 1 for each whole number (same every time). */
export const hash01 = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Glitch in changes its broken pattern this many times while it comes in. */
const GLITCH_STEPS = 14;
/** How much bigger "impact" starts. */
const IMPACT = 0.7;
/** How far "drop" falls from (fraction of the canvas). */
const DROP = 0.22;
/** Falls, lands with a small bounce (0 → 1). */
const easeOutBounce = (p: number) => {
  if (p < 0.72) return (p / 0.72) ** 2;
  const q = (p - 0.86) / 0.14;
  return 1 - 0.06 * (1 - q * q);
};
/** Overshoots a little, then settles (for "pop"). */
const easeOutBack = (p: number) => {
  const c = 1.7;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};

/** The look of one transition at progress p (0 = fully away, 1 = fully shown). */
function transitionLook(kind: ElementTransition, p: number): Omit<Appearance, 'visible'> {
  const e = easeOut(p);
  switch (kind) {
    case 'fade':
      return { opacity: e, dx: 0, dy: 0, scale: 1, blur: 0 };
    case 'slide-up':
      return { opacity: e, dx: 0, dy: (1 - e) * SLIDE, scale: 1, blur: 0 };
    case 'slide-down':
      return { opacity: e, dx: 0, dy: -(1 - e) * SLIDE, scale: 1, blur: 0 };
    case 'slide-left':
      return { opacity: e, dx: (1 - e) * SLIDE, dy: 0, scale: 1, blur: 0 };
    case 'slide-right':
      return { opacity: e, dx: -(1 - e) * SLIDE, dy: 0, scale: 1, blur: 0 };
    case 'zoom':
      return { opacity: e, dx: 0, dy: 0, scale: 0.8 + 0.2 * e, blur: 0 };
    case 'pop':
      return {
        opacity: Math.min(1, p * 2),
        dx: 0,
        dy: 0,
        scale: 0.5 + 0.5 * easeOutBack(p),
        blur: 0,
      };
    case 'blur':
      return { opacity: e, dx: 0, dy: 0, scale: 1, blur: (1 - e) * 24 };
    case 'drop':
      return {
        opacity: Math.min(1, p * 3),
        dx: 0,
        dy: -(1 - easeOutBounce(p)) * DROP,
        scale: 1,
        blur: 0,
      };
    case 'stamp':
      // Comes down big and lands with a thump.
      return { opacity: Math.min(1, p * 2.5), dx: 0, dy: 0, scale: 1 + 0.6 * (1 - e), blur: 0 };
    case 'impact':
      // Speeds up as it comes down and hits (the whole poster shakes: utils/animeFx).
      return {
        opacity: Math.min(1, p * 2.5),
        dx: 0,
        dy: 0,
        scale: 1 + IMPACT * (1 - p * p),
        blur: (1 - p) * 6,
      };
    case 'slash':
      return { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0, wipe: 1 - (1 - p) ** 2 };
    case 'dash':
      // Zips in from the side and stops hard, speed lines trailing behind.
      return {
        opacity: Math.min(1, p * 4),
        dx: (1 - p) ** 5 * DASH,
        dy: 0,
        scale: 1,
        blur: 0,
        streak: p < 1 ? (1 - p) ** 1.5 : 0,
      };
    case 'manga':
      // Lands as black-and-white manga, then the colour floods in.
      return {
        opacity: Math.min(1, p * 3),
        dx: 0,
        dy: 0,
        scale: 1,
        blur: 0,
        mono: p < 0.4 ? 1 : 1 - easeInOut((p - 0.4) / 0.6),
      };
    case 'sparkle':
      return { opacity: e, dx: 0, dy: 0, scale: 0.9 + 0.1 * e, blur: 0, sparkle: p };
    case 'glitch': {
      // Flickers in broken slices that jump about, then snaps together.
      const step = Math.min(GLITCH_STEPS - 1, Math.floor(p * GLITCH_STEPS));
      const amount = p < 1 ? (1 - p) ** 0.7 : 0;
      const flicker = p > 0.85 || hash01(step + 7) > 0.3;
      return {
        opacity: flicker ? 1 : 0.35,
        dx: (hash01(step + 50) - 0.5) * 0.08 * amount,
        dy: 0,
        scale: 1,
        blur: 0,
        glitch: amount,
        glitchStep: step,
      };
    }
    case 'ink':
      return { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0, ink: p };
    default:
      return { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0 };
  }
}

/**
 * The element's look at timeline time `t`. `timelineEnd` is the timeline length, used
 * for "until the end" with the slow zoom.
 */
export function getAppearance(el: CanvasElement, t: number, timelineEnd: number): Appearance {
  const timing = el.timing;
  if (!timing) return SHOWN;
  const until = timing.until ?? Infinity;
  if (t < timing.from - 1e-6 || t >= until - 1e-6) return HIDDEN;

  const length = Math.max(0, until - timing.from);
  // Transitions never take more than half the time it's shown.
  const d = Math.min(timing.duration, length / 2);
  const sinceStart = t - timing.from;
  const untilEnd = until - t;

  let look: Omit<Appearance, 'visible'> = { opacity: 1, dx: 0, dy: 0, scale: 1, blur: 0 };
  if (d > 0 && timing.enter !== 'none' && sinceStart < d) {
    look = transitionLook(timing.enter, sinceStart / d);
  } else if (d > 0 && timing.exit !== 'none' && untilEnd < d) {
    look = transitionLook(timing.exit, untilEnd / d);
  }

  if (timing.slowZoom) {
    const end = Number.isFinite(until) ? until : Math.max(timing.from + 1, timelineEnd);
    look.scale *= 1 + SLOW_ZOOM * clamp((t - timing.from) / (end - timing.from), 0, 1);
  }
  return { visible: true, ...look };
}

/** Latest moment any timed element is still showing (for the timeline length). */
export const elementsEnd = (elements: readonly CanvasElement[]): number =>
  elements.reduce((end, el) => {
    if (!el.timing || el.hidden) return end;
    return Math.max(end, el.timing.until ?? el.timing.from);
  }, 0);

/** True if any element is shown only part of the time. */
export const hasTimedElements = (elements: readonly CanvasElement[]): boolean =>
  elements.some((el) => el.timing && !el.hidden);

/** No change: how a box's picture looks once it has come in. */
export const AT_REST: Appearance = SHOWN;

/**
 * How far a box's picture has come in at timeline time `t`: 0 to 1 while it comes in,
 * 1 once it's in (or if it has no entrance). A plain number, so the preview can follow
 * it without redrawing the box on every frame.
 */
export function boxEnterProgress(item: CellMedia | null, t: number): number {
  if (!item?.enter || item.enter.kind === 'none' || item.enter.duration <= 0) return 1;
  const since = t - item.start;
  if (since < 0 || since >= item.enter.duration) return 1;
  return since / item.enter.duration;
}

/** How a box's picture looks at progress `p` (see boxEnterProgress), or AT_REST. */
export function boxLookAt(item: CellMedia | null, p: number): Appearance {
  if (p >= 1 || !item?.enter) return SHOWN;
  return { visible: true, ...transitionLook(item.enter.kind, p) };
}

/**
 * How a box's picture looks at timeline time `t`, while it comes in (its `enter`), or
 * AT_REST. Offsets are fractions of the canvas, like elements'.
 */
export function boxAppearance(item: CellMedia | null, t: number): Appearance {
  return boxLookAt(item, boxEnterProgress(item, t));
}
