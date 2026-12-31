/**
 * Text letter by letter: each letter placed on an arc, turned to follow it (curved
 * text), or on straight lines (animated text, whose letters move one by one). The
 * preview (an SVG) and the download (canvas) both draw from this layout, so they match.
 *
 * `curve` is the share of a full circle the text bends around, −100 to 100:
 * positive arches up (∩, letters on the outside of a circle below), negative bends down
 * (∪, letters on the inside of a circle above). Several lines sit on circles around the
 * same centre, one line height apart, sized so that no line bends further than `curve`. Letters are measured on a canvas (kerning
 * included: each letter's advance is the width it adds to the line), so the screen and
 * the download place them the same.
 */
import type { TextElement } from '@/types';
import { anchorFraction } from './elements';
import type { TextRenderStyle } from './textStyle';
import { hasSpokenWords } from './textMotion';

/** Below this (in %), the text is drawn straight. */
const MIN_CURVE = 1;

export const hasCurve = (text: Pick<TextElement, 'curve'>): boolean =>
  Math.abs(text.curve ?? 0) >= MIN_CURVE;

export interface CurvedLetter {
  ch: string;
  /** Centre of the letter, relative to the element's anchor point. */
  x: number;
  y: number;
  /** Turn in radians (clockwise). */
  angle: number;
  /** Which word it belongs to, counted across all lines (for word-by-word animation). */
  word: number;
}

export interface CurvedLayout {
  letters: CurvedLetter[];
  /** The box around all letters (box padding included), relative to the anchor point. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** The letters' own area inside it (where a gradient is spread). */
  inner: { left: number; top: number; width: number; height: number };
}

let measureCtx: CanvasRenderingContext2D | null = null;
function measurer(cssFont: string): CanvasRenderingContext2D {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  measureCtx.font = cssFont;
  if ('letterSpacing' in measureCtx) measureCtx.letterSpacing = '0px';
  return measureCtx;
}

/**
 * Each letter of `line` with the space it takes (letter spacing added after it), or each
 * whole word and space when `byWord` (a caption from speech: its words light up one by
 * one, and a whole word keeps its shaping, e.g. Hindi's joined letters).
 */
function advances(
  ctx: CanvasRenderingContext2D,
  line: string,
  spacing: number,
  byWord = false,
) {
  const chars = byWord ? line.split(/( )/).filter(Boolean) : Array.from(line);
  const out: { ch: string; advance: number }[] = [];
  let before = 0;
  let prefix = '';
  for (const ch of chars) {
    prefix += ch;
    const after = ctx.measureText(prefix).width;
    out.push({ ch, advance: after - before + spacing });
    before = after;
  }
  return out;
}

export function layoutCurvedText(text: TextElement, style: TextRenderStyle): CurvedLayout {
  const ctx = measurer(style.cssFont);
  const spacing = style.letterSpacing;
  const lines = style.lines.map((line) => {
    const letters = advances(ctx, line, spacing, hasSpokenWords(text));
    // The last letter's spacing isn't part of the line (as in straight text's centring).
    const width = Math.max(0, letters.reduce((sum, l) => sum + l.advance, 0) - spacing);
    return { letters, width };
  });
  const letters: CurvedLetter[] = [];
  // Word numbers: a new word starts after a space or a line break.
  let word = -1;
  let inWord = false;
  const nextWord = (ch: string) => {
    if (ch === ' ') {
      inWord = false;
      return;
    }
    if (!inWord) word += 1;
    inWord = true;
  };

  if (!hasCurve(text)) {
    // Straight lines (animated text is drawn letter by letter too), aligned as usual.
    const widest = Math.max(0, ...lines.map((l) => l.width));
    lines.forEach((line, i) => {
      inWord = false;
      let along =
        text.align === 'left'
          ? 0
          : text.align === 'right'
            ? widest - line.width
            : (widest - line.width) / 2;
      for (const { ch, advance } of line.letters) {
        nextWord(ch);
        const glyph = advance - spacing;
        const x = along + glyph / 2;
        along += advance;
        if (ch === ' ') continue;
        letters.push({ ch, x, y: i * style.lineHeight, angle: 0, word });
      }
    });
    return place(letters, text, style, ctx);
  }

  const sign = Math.sign(text.curve ?? 0) || 1;
  const sweep = (Math.min(100, Math.abs(text.curve ?? 0)) / 100) * Math.PI * 2;
  const lh = style.lineHeight;
  const n = lines.length;
  /** Lines from the circle's centre outwards: the last line is innermost on an arch,
   * the first on a smile. */
  const steps = lines.map((_, i) => (sign > 0 ? n - 1 - i : i));
  // The smallest circle on which no line bends further than `sweep`: the line that
  // limits it bends exactly that much, the others (on bigger circles) a bit less.
  const inner = Math.max(
    lh / 2,
    ...lines.map((line, i) => line.width / Math.max(sweep, 1e-6) - steps[i]! * lh),
  );

  lines.forEach((line, i) => {
    inWord = false;
    const radius = inner + steps[i]! * lh;
    // Where the line starts, as an angle (same alignment as straight text).
    const start =
      text.align === 'left'
        ? -sweep / 2
        : text.align === 'right'
          ? sweep / 2 - line.width / radius
          : -line.width / 2 / radius;
    let along = 0;
    for (const { ch, advance } of line.letters) {
      nextWord(ch);
      const glyph = advance - spacing;
      const phi = start + (along + glyph / 2) / radius;
      along += advance;
      if (ch === ' ') continue;
      // Around a centre at (0, 0): above it for an arch, below it for a smile.
      letters.push(
        sign > 0
          ? { ch, x: radius * Math.sin(phi), y: -radius * Math.cos(phi), angle: phi, word }
          : { ch, x: radius * Math.sin(phi), y: radius * Math.cos(phi), angle: -phi, word },
      );
    }
  });

  return place(letters, text, style, ctx);
}

/** Measures the letters' area and places it like straight text (anchor, box padding). */
function place(
  letters: CurvedLetter[],
  text: TextElement,
  style: TextRenderStyle,
  ctx: CanvasRenderingContext2D,
): CurvedLayout {
  const lh = style.lineHeight;
  // The area all letters cover: each letter's box (its width × a line height, plus the
  // outline), turned with it.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const halfH = lh / 2 + style.outline;
  const widths = new Map<string, number>();
  for (const l of letters) {
    let w = widths.get(l.ch);
    if (w === undefined) {
      w = ctx.measureText(l.ch).width;
      widths.set(l.ch, w);
    }
    const halfW = w / 2 + style.outline;
    const cos = Math.cos(l.angle);
    const sin = Math.sin(l.angle);
    for (const [px, py] of [
      [-halfW, -halfH],
      [halfW, -halfH],
      [halfW, halfH],
      [-halfW, halfH],
    ] as const) {
      const x = l.x + px * cos - py * sin;
      const y = l.y + px * sin + py * cos;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  if (letters.length === 0) {
    minX = -lh / 4;
    maxX = lh / 4;
    minY = -lh / 2;
    maxY = lh / 2;
  }

  // Place it like straight text: the anchor is the middle, or the left/right edge.
  const pad = style.boxPadding;
  const innerW = maxX - minX;
  const innerH = maxY - minY;
  const width = innerW + pad * 2;
  const height = innerH + pad * 2;
  const left = -anchorFraction(text) * width;
  const top = -height / 2;
  const shiftX = left + pad - minX;
  const shiftY = top + pad - minY;
  return {
    letters: letters.map((l) => ({ ...l, x: l.x + shiftX, y: l.y + shiftY })),
    left,
    top,
    width,
    height,
    inner: { left: left + pad, top: top + pad, width: innerW, height: innerH },
  };
}
