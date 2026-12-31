/**
 * Hook text and progress bar for short videos: a big line in the first seconds that
 * makes people stay, and a bar along an edge that fills as the video plays.
 */
import { createShape, createText } from '@/constants/elements';
import type { CanvasElement, ElementTransition, ShapeElement, TextElement } from '@/types';
import { titleLines, titleSize } from './thumbnail';

export type HookLookId = 'bold' | 'yellow' | 'red' | 'comic';

export interface HookLook {
  id: HookLookId;
  label: string;
  fontId: string;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  /** A box behind the text, or null. */
  box: string | null;
  enter: ElementTransition;
}

export const HOOK_LOOKS: readonly HookLook[] = [
  {
    id: 'bold',
    label: 'Bold',
    fontId: 'montserrat-black',
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 20,
    box: null,
    enter: 'pop',
  },
  {
    id: 'yellow',
    label: 'Yellow',
    fontId: 'anton',
    color: '#111111',
    strokeColor: '#000000',
    strokeWidth: 0,
    box: '#ffe600',
    enter: 'stamp',
  },
  {
    id: 'red',
    label: 'Red',
    fontId: 'anton',
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 0,
    box: '#e11d48',
    enter: 'slide-down',
  },
  {
    id: 'comic',
    label: 'Comic',
    fontId: 'bangers',
    color: '#ffe600',
    strokeColor: '#000000',
    strokeWidth: 22,
    box: null,
    enter: 'impact',
  },
];

export const getHookLook = (id: HookLookId): HookLook =>
  HOOK_LOOKS.find((look) => look.id === id) ?? HOOK_LOOKS[0]!;

/** Seconds the hook can show. */
export const HOOK_SECONDS = [2, 3, 5] as const;

/** Most letters on a hook line. */
const LINE_CHARS = 14;
/** Width the hook may fill (design units, of 1080). */
const HOOK_WIDTH = 940;

/** True for the hook (adding a hook again replaces it). */
export const isHook = (el: CanvasElement): boolean => el.type === 'text' && !!el.hook;

/**
 * The hook: `text` in big letters near the top, from the start for `seconds`.
 * `height` is the canvas height in design units.
 */
export function createHook(
  text: string,
  lookId: HookLookId,
  seconds: number,
  height: number,
): TextElement {
  const look = getHookLook(lookId);
  const lines = titleLines(text.toLocaleUpperCase(), LINE_CHARS);
  const fontSize = titleSize(lines, HOOK_WIDTH, 120, 64);
  // Tall videos: below the top bar of Reels and Shorts (about 14%); square and wide: near the top.
  const tall = height > 1400;
  const top = (tall ? 0.16 : 0.08) * height;
  const half = (lines.length * fontSize * 1.15) / 2 + (look.box ? fontSize * 0.3 : 0);
  return {
    ...createText({
      text: lines.join('\n'),
      x: 0.5,
      y: Math.min(0.5, (top + half) / height),
      fontId: look.fontId,
      fontSize,
      align: 'center',
      letterSpacing: 0,
      color: look.color,
      strokeColor: look.strokeColor,
      strokeWidth: look.strokeWidth,
      shadow: look.strokeWidth > 0,
      box: look.box ? { color: look.box, opacity: 1, padding: 0.3, roundness: 0.15 } : null,
      timing: {
        from: 0,
        until: seconds,
        enter: look.enter,
        exit: 'fade',
        duration: 0.3,
        slowZoom: false,
      },
    }),
    hook: true,
  };
}

export type BarEdge = 'top' | 'bottom';

export const BAR_COLORS = ['#ef4444', '#ffe600', '#ffffff', '#22c55e', '#3b82f6'] as const;

/** Bar thickness in design units. */
const BAR_HEIGHT = 14;

/** True for a progress bar (adding one again replaces it). */
export const isProgressBar = (el: CanvasElement): el is ShapeElement =>
  el.type === 'shape' && !!el.progress;

/**
 * A progress bar across the whole width, along the `edge` of a canvas `size` (design
 * units): `color` fills it over a see-through dark track as the video plays.
 */
export function createProgressBar(
  edge: BarEdge,
  color: string,
  size: { width: number; height: number },
): ShapeElement {
  const half = BAR_HEIGHT / 2 / size.height;
  return createShape('rect', {
    progress: true,
    width: size.width,
    height: BAR_HEIGHT,
    x: 0.5,
    y: edge === 'top' ? half : 1 - half,
    color,
    fill: '#000000',
    opacity: 1,
    strokeWidth: 0,
    roundness: 0,
  });
}
