import { IMAGE_TAIL_SECONDS } from '@/constants/editor';
import type { CanvasElement, CellMedia, PostElement, Sound } from '@/types';
import { chatLength } from './chatTiming';
import { animationLength, hasAnimation } from './textMotion';
import { clamp } from './math';
import { screenClipTiming } from './screen';

const EPSILON = 1e-6;
/** Videos stop slightly before their end, so the last frame is always decodable. */
const END_MARGIN = 0.04;

/** Index of the item showing at `time` (the last one that has started), or -1. */
export function getActiveItemIndex(items: readonly CellMedia[] | undefined, time: number): number {
  if (!items) return -1;
  let active = -1;
  for (let i = 0; i < items.length; i++) {
    if (items[i]!.start <= time + EPSILON) active = i;
    else break;
  }
  return active;
}

export function getActiveItem(
  items: readonly CellMedia[] | undefined,
  time: number,
): CellMedia | null {
  const index = getActiveItemIndex(items, time);
  return index >= 0 ? items![index]! : null;
}

/**
 * Total timeline length. It is 0 (no timeline) until the template has a video, an
 * image scheduled after the start, or a sound.
 *
 * A sound that plays once makes the video at least as long as it. A repeating sound
 * (music) fills the video and doesn't make it longer; with nothing else to set the
 * length, the video lasts one pass of it.
 */
export function getTimelineDuration(
  cells: Record<number, CellMedia[]>,
  cellCount: number,
  elements: readonly CanvasElement[] = [],
  sounds: readonly Sound[] = [],
): number {
  let duration = 0;
  let timed = false;
  let repeating = 0;
  for (const sound of sounds) {
    const end = sound.start + Math.max(0, sound.trimEnd - sound.trimStart);
    timed = true;
    if (sound.loop) repeating = Math.max(repeating, end);
    else duration = Math.max(duration, end);
  }

  // Pictures/text shown at certain times also make a timeline.
  for (const el of elements) {
    if (el.type === 'post' && el.clip && !el.hidden) {
      // A clip in a post card plays like a video in a box.
      timed = true;
      const clip = postClipTiming(el);
      if (clip) duration = Math.max(duration, getPlayStart(clip) + getPlayLength(clip));
    }
    if (el.type === 'post' && el.chat?.popUp && !el.hidden) {
      // Messages popping up make a video: long enough for all of them.
      const length = chatLength(el.chat);
      if (length > 0) {
        timed = true;
        duration = Math.max(duration, el.timing?.until ?? (el.timing?.from ?? 0) + length);
      }
    }
    if (el.type === 'screen' && !el.hidden && el.media?.kind === 'video') {
      // A clip on a screen plays like a video in a box.
      timed = true;
      const clip = screenClipTiming(el);
      if (clip) duration = Math.max(duration, getPlayStart(clip) + getPlayLength(clip));
    }
    if (el.type === 'text' && !el.hidden && hasAnimation(el)) {
      // Moving letters make a video: long enough to see the animation.
      timed = true;
      duration = Math.max(duration, el.timing?.until ?? animationLength(el));
    }
    if (!el.timing || el.hidden) continue;
    timed = true;
    duration = Math.max(duration, el.timing.until ?? el.timing.from + IMAGE_TAIL_SECONDS);
  }

  for (let i = 0; i < cellCount; i++) {
    for (const item of cells[i] ?? []) {
      if (item.kind === 'video') {
        timed = true;
        duration = Math.max(duration, getPlayStart(item) + getPlayLength(item));
      } else if (item.start > 0) {
        timed = true;
        duration = Math.max(duration, item.start + IMAGE_TAIL_SECONDS);
      }
    }
  }

  if (duration <= 0) duration = repeating;
  return timed ? duration : 0;
}

export type Timing = Pick<CellMedia, 'start' | 'delay' | 'trimStart' | 'trimEnd' | 'loop' | 'speed'>;

/** How fast a clip plays. Missing, 0 or negative means normal speed. */
export const clipSpeed = (item: { speed?: number }): number =>
  item.speed && item.speed > 0 ? item.speed : 1;

/** How long a clip fades in over the one before it. */
export const fadeInOf = (item: { fadeIn?: number } | undefined): number =>
  Math.max(0, item?.fadeIn ?? 0);

export interface CellLayer {
  item: CellMedia;
  /** 0 is invisible, 1 is solid. */
  opacity: number;
}

/**
 * What a box shows at `time`: the item that has started, and the one before it while
 * the new one is still fading in.
 */
export function cellLayers(items: readonly CellMedia[] | undefined, time: number): CellLayer[] {
  const index = getActiveItemIndex(items, time);
  if (index < 0 || !items) return [];
  const item = items[index]!;
  const fade = fadeInOf(item);
  if (index > 0 && fade > 0) {
    const mix = clamp((time - item.start) / fade, 0, 1);
    if (mix < 1) return [{ item: items[index - 1]!, opacity: 1 }, { item, opacity: mix }];
  }
  return [{ item, opacity: 1 }];
}

/**
 * When a post card's clip plays, as video timing: from when the card appears, whole
 * (not trimmed). Null for a card without a clip.
 */
export function postClipTiming(post: PostElement): Timing | null {
  if (!post.clip) return null;
  return {
    start: post.timing?.from ?? 0,
    delay: 0,
    trimStart: 0,
    trimEnd: post.clip.duration,
    loop: post.clip.loop,
  };
}

/** When a video actually starts playing (it shows its first frame from `start`). */
export const getPlayStart = (item: Timing): number => item.start + item.delay;

/** How long the trimmed part is in the file, before speed. */
const fileLength = (item: Timing): number => Math.max(0, item.trimEnd - item.trimStart);

/** How long a video plays on the timeline after trimming. Half speed lasts twice as long. */
export const getPlayLength = (item: Timing): number => fileLength(item) / clipSpeed(item);

/**
 * Position in the video file (seconds) for a timeline time, respecting the trim and speed.
 * It holds the last kept frame after the trimmed clip ends, or starts over if it loops.
 */
export const getVideoLocalTime = (item: Timing, time: number): number => {
  const span = fileLength(item);
  const speed = clipSpeed(item);
  const elapsed = (time - getPlayStart(item)) * speed;
  if (item.loop && elapsed > 0 && span > END_MARGIN * 2) {
    return item.trimStart + Math.min(elapsed % span, span - END_MARGIN);
  }
  return item.trimStart + clamp(elapsed, 0, Math.max(0, span - END_MARGIN));
};

/**
 * Timeline time at which the video file is at `fileTime` (inverse of getVideoLocalTime).
 * A looping clip is at that point once per repeat: the repeat closest to `near` (the
 * current timeline time) is used.
 */
export const getTimelineTimeOf = (item: Timing, fileTime: number, near?: number): number => {
  const first = getPlayStart(item) + (fileTime - item.trimStart) / clipSpeed(item);
  const length = getPlayLength(item);
  if (!item.loop || near === undefined || length <= 0) return first;
  return first + Math.max(0, Math.round((near - first) / length)) * length;
};

/** True while a video should actually be playing (not before its start or after its end). */
export const isVideoRunning = (item: Timing, time: number): boolean => {
  const local = time - getPlayStart(item);
  if (item.loop) return local >= 0;
  return local >= 0 && local < getPlayLength(item) - END_MARGIN;
};

/** 75.3 → "1:15.3" */
export function formatTime(seconds: number): string {
  const tenths = Math.floor(Math.max(0, seconds) * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = ((tenths % 600) / 10).toFixed(1).padStart(4, '0');
  return `${minutes}:${rest}`;
}

/** 1.375 → "0:01.38": hundredths, so frames next to each other read differently. */
export function formatFrameTime(seconds: number): string {
  const cs = Math.round(Math.max(0, seconds) * 100);
  const m = Math.floor(cs / 6000);
  const rest = ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
  return `${m}:${rest}`;
}

/**
 * Reads a typed time: "5", "5.5", "1:05", "1:05.3" (minutes:seconds) or "1:02:03"
 * (hours:minutes:seconds). Returns seconds, or null if it isn't a time.
 */
export function parseTime(text: string): number | null {
  const parts = text.trim().replace(',', '.').split(':');
  if (parts.length === 0 || parts.length > 3 || parts.some((p) => p.trim() === '')) return null;
  let seconds = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isFinite(n) || n < 0) return null;
    seconds = seconds * 60 + n;
  }
  return seconds;
}
