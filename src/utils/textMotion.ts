/**
 * Text animation: how each letter looks at a moment (shown or not, moved, scaled), for
 * a reveal (typewriter, word by word, letters popping or dropping in) and a motion
 * while shown (wave, bounce, shake, pulse). The preview and the downloads both use
 * it on the same letter layout (utils/curvedText), so they match frame for frame.
 *
 * Times count from when the text appears (its timing's start, or 0). Distances are in
 * font sizes ("em"), so they scale with the text.
 */
import type { TextAnimation, TextElement, TextLoop, TextReveal } from '@/types';
import type { CurvedLetter } from './curvedText';

export const TEXT_REVEALS: ReadonlyArray<{ id: TextReveal; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'words', label: 'Word by word' },
  { id: 'pop', label: 'Letters pop' },
  { id: 'drop', label: 'Letters drop' },
];

export const TEXT_LOOPS: ReadonlyArray<{ id: TextLoop; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'wave', label: 'Wave' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'shake', label: 'Shake' },
  { id: 'pulse', label: 'Pulse' },
];

export const NO_ANIMATION: TextAnimation = { reveal: 'none', loop: 'none', speed: 1 };

export const hasAnimation = (text: Pick<TextElement, 'animation'>): boolean =>
  !!text.animation && (text.animation.reveal !== 'none' || text.animation.loop !== 'none');

/** One letter's change from its resting place. dx/dy in px; rotate in radians. */
export interface LetterMotion {
  opacity: number;
  dx: number;
  dy: number;
  scale: number;
  rotate: number;
}

const REST: LetterMotion = { opacity: 1, dx: 0, dy: 0, scale: 1, rotate: 0 };

/** Seconds between letters (or words) starting, at normal speed. */
const STEP: Record<TextReveal, number> = {
  none: 0,
  typewriter: 0.06,
  words: 0.28,
  pop: 0.05,
  drop: 0.06,
};
/** Seconds each letter (or word) takes to arrive, at normal speed. */
const ARRIVE: Record<TextReveal, number> = {
  none: 0,
  typewriter: 0,
  words: 0.25,
  pop: 0.3,
  drop: 0.45,
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutBack = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
/** Falls and bounces once (0 → 1). */
const easeOutBounce = (p: number) => {
  if (p < 0.7) return (p / 0.7) ** 2;
  const q = (p - 0.85) / 0.15;
  return 1 - 0.08 * (1 - q * q);
};
/** Repeatable pseudo-random −1…1 (shake). */
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/** Seconds from the text appearing until the reveal is done. */
export function revealLength(text: TextElement, letterCount: number, wordCount: number): number {
  const a = text.animation;
  if (!a || a.reveal === 'none') return 0;
  const units = a.reveal === 'words' ? wordCount : letterCount;
  return (Math.max(0, units - 1) * STEP[a.reveal] + ARRIVE[a.reveal]) / a.speed;
}

/** Rough reveal length without a layout (for the timeline length). */
export function revealLengthOf(text: TextElement): number {
  const letters = Array.from(text.text.replace(/\s/g, '')).length;
  const words = text.text.split(/\s+/).filter(Boolean).length;
  return revealLength(text, letters, words);
}

/**
 * Each letter's motion at `t` seconds after the text appears, for the letters of a
 * layout. `fontSize` (px) turns em distances into px.
 */
export function letterMotions(
  text: TextElement,
  letters: readonly CurvedLetter[],
  t: number,
  fontSize: number,
): LetterMotion[] {
  const a = text.animation;
  if (!a || !hasAnimation(text)) return letters.map(() => REST);
  const speed = a.speed;
  const time = t * speed;

  return letters.map((l, i) => {
    const m: LetterMotion = { ...REST };
    // The reveal.
    const unit = a.reveal === 'words' ? l.word : i;
    const p = ARRIVE[a.reveal] > 0 ? (time - unit * STEP[a.reveal]) / ARRIVE[a.reveal] : 0;
    switch (a.reveal) {
      case 'typewriter':
        m.opacity = time >= unit * STEP.typewriter - 1e-9 ? 1 : 0;
        break;
      case 'words':
      case 'pop': {
        const q = clamp01(p);
        m.opacity = clamp01(p * 3);
        m.scale = p <= 0 ? 0 : 0.3 + 0.7 * easeOutBack(q);
        break;
      }
      case 'drop': {
        const q = clamp01(p);
        m.opacity = clamp01(p * 4);
        m.dy = -(1 - easeOutBounce(q)) * 1.2 * fontSize;
        break;
      }
      default:
        break;
    }
    // The motion while shown.
    switch (a.loop) {
      case 'wave':
        m.dy += Math.sin(time * Math.PI * 2 * 0.8 - i * 0.55) * 0.12 * fontSize;
        break;
      case 'bounce':
        m.dy -= Math.abs(Math.sin(time * Math.PI * 1.4)) * 0.15 * fontSize;
        break;
      case 'shake': {
        // A new jolt 15 times a second, the same for all letters (the word shakes).
        const step = Math.floor(time * 15);
        m.dx += noise(step) * 0.035 * fontSize;
        m.dy += noise(step + 0.5) * 0.035 * fontSize;
        m.rotate += noise(step + 0.25) * 0.02;
        break;
      }
      case 'pulse':
        m.scale *= 1 + 0.08 * Math.sin(time * Math.PI * 2 * 0.9);
        break;
      default:
        break;
    }
    return m;
  });
}

/** True for a caption made from speech (its words light up as they're said). */
export const hasSpokenWords = (text: Pick<TextElement, 'spoken'>): boolean =>
  !!text.spoken && text.spoken.times.length > 0;

/**
 * The word being said at timeline time `time`: the last word that has started, or −1
 * before the first one.
 */
export function spokenWordAt(text: Pick<TextElement, 'spoken'>, time: number): number {
  const times = text.spoken?.times ?? [];
  let found = -1;
  for (let i = 0; i < times.length; i++) {
    if (times[i]! <= time + 1e-6) found = i;
    else break;
  }
  return found;
}

/**
 * Adds the pop of the word being said (word `active`) to `moves`: its pieces grow by
 * the caption's pop, spreading out from the word's middle so it grows as one.
 */
export function addSpokenPop(
  text: TextElement,
  letters: readonly CurvedLetter[],
  moves: LetterMotion[],
  active: number,
): void {
  const pop = text.spoken?.pop ?? 1;
  if (active < 0 || pop === 1) return;
  const own = letters.filter((l) => l.word === active);
  if (own.length === 0) return;
  const cx = own.reduce((sum, l) => sum + l.x, 0) / own.length;
  const cy = own.reduce((sum, l) => sum + l.y, 0) / own.length;
  letters.forEach((l, i) => {
    if (l.word !== active) return;
    const m = moves[i]!;
    m.scale *= pop;
    m.dx += (l.x - cx) * (pop - 1);
    m.dy += (l.y - cy) * (pop - 1);
  });
}

/**
 * How each piece of a text looks at timeline time `time`: its animation (when `motion`
 * is on) and, for a caption from speech, the word being said popping. Null when nothing
 * moves. `active` is the word being said (−1 for none).
 */
export function textMotions(
  text: TextElement,
  letters: readonly CurvedLetter[],
  time: number,
  fontSize: number,
  motion: boolean,
): { moves: LetterMotion[] | null; active: number } {
  const animated = motion && hasAnimation(text);
  const active = motion && hasSpokenWords(text) ? spokenWordAt(text, time) : -1;
  if (!animated && active < 0) return { moves: null, active };
  const moves = animated
    ? letterMotions(text, letters, time - (text.timing?.from ?? 0), fontSize)
    : letters.map(() => ({ ...REST }));
  addSpokenPop(text, letters, moves, active);
  return { moves, active };
}

/** Seconds a text's animation needs on the timeline (reveal, then time to see it). */
export function animationLength(text: TextElement): number {
  if (!hasAnimation(text)) return 0;
  const start = text.timing?.from ?? 0;
  const loops = text.animation!.loop !== 'none';
  return start + revealLengthOf(text) + (loops ? 3 : 1.5);
}
