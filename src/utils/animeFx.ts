/**
 * Anime-style entrances that reach past the part itself: the slanted cut of "slash", the
 * speed lines of "speed dash" and the poster shake and white flash of "impact". The
 * shapes are worked out here once; the download (canvas) and the preview (CSS/SVG) both
 * draw them from these numbers, so they match frame for frame.
 */
import type { CanvasElement, CellMedia, PosterFinish } from '@/types';
import { layoutCurvedText, hasCurve } from './curvedText';
import { hash01, type Appearance } from './elementTiming';
import { anchorFraction, stickerHeight } from './elements';
import { screenExtent } from './screen';
import { cachedPostLayout } from './post';
import { getBadgeRenderStyle, getTextRenderStyle } from './textStyle';

type Ctx = CanvasRenderingContext2D;

// ─── Slash ──────────────────────────────────────────────────────────────────

/** How slanted the cut is: across the part's height it moves this share of its width. */
export const SLASH_SLANT = 0.5;
/** Thickness of the bright line along the cut, in design units. */
export const SLASH_LINE = 7;

/** Points (fractions of the part's box) of the shown side of the cut, at `wipe`. */
export function slashPolygon(wipe: number): Array<[number, number]> {
  const k = SLASH_SLANT;
  const s = wipe * (1 + k);
  // Reaches past the box on every side, so only the cut's edge shows.
  return [
    [-1, -0.5],
    [s + 0.5 * k, -0.5],
    [s - 1.5 * k, 1.5],
    [-1, 1.5],
  ];
}

/** The cut line across the box (fractions of the box), from its top to its bottom. */
export function slashEdge(wipe: number): [[number, number], [number, number]] {
  const s = wipe * (1 + SLASH_SLANT);
  return [
    [s, 0],
    [s - SLASH_SLANT, 1],
  ];
}

/** How bright the cut line is: full while cutting, gone once the part is all there. */
export const slashLineAlpha = (wipe: number): number =>
  wipe >= 1 ? 0 : Math.min(1, (1 - wipe) * 6);

/** CSS clip-path for the shown side of the cut. */
export const slashClipCss = (wipe: number): string =>
  `polygon(${slashPolygon(wipe)
    .map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`)
    .join(', ')})`;

// ─── Speed dash ─────────────────────────────────────────────────────────────

/**
 * The speed lines behind a dashing part: where each sits across the part's height
 * (fraction), how long it is (fraction of the canvas width at full strength) and how
 * far behind the part it starts (fraction of the canvas width).
 */
export const STREAKS: ReadonlyArray<{ y: number; length: number; gap: number }> = [
  { y: 0.1, length: 0.35, gap: 0.01 },
  { y: 0.26, length: 0.6, gap: 0.03 },
  { y: 0.4, length: 0.28, gap: 0.0 },
  { y: 0.55, length: 0.75, gap: 0.02 },
  { y: 0.7, length: 0.4, gap: 0.04 },
  { y: 0.84, length: 0.55, gap: 0.01 },
  { y: 0.95, length: 0.3, gap: 0.03 },
];
/** Thickness of a speed line, in design units. */
export const STREAK_LINE = 5;

// ─── Impact ─────────────────────────────────────────────────────────────────

/** Seconds the poster shakes after a part lands. */
export const SHAKE_TIME = 0.35;
/** Seconds the white flash lasts. */
export const FLASH_TIME = 0.14;
/** Strongest shake (fraction of the canvas). */
const SHAKE = 0.014;
/** Brightest flash (opacity of white over the poster). */
const FLASH = 0.75;

interface Design {
  cells: Record<number, CellMedia[] | undefined>;
  elements: readonly CanvasElement[];
}

/** When each "impact" part lands (seconds), boxes in the first `boxCount` boxes only. */
export function impactLandings(design: Design, boxCount: number): number[] {
  const times: number[] = [];
  for (let i = 0; i < boxCount; i++) {
    for (const item of design.cells[i] ?? []) {
      if (item.enter?.kind === 'impact' && item.enter.duration > 0) {
        times.push(item.start + item.enter.duration);
      }
    }
  }
  for (const el of design.elements) {
    const t = el.timing;
    if (el.hidden || !t || t.enter !== 'impact') continue;
    const length = (t.until ?? Infinity) - t.from;
    const d = Math.min(t.duration, length / 2);
    if (d > 0) times.push(t.from + d);
  }
  return times;
}

export interface PosterShake {
  /** Offset, as a fraction of the canvas width / height. */
  dx: number;
  dy: number;
  /** Zoom that keeps the shaken poster's edges out of sight. */
  zoom: number;
  /** 0–1 white over the poster. */
  flash: number;
}

export const STILL: PosterShake = { dx: 0, dy: 0, zoom: 1, flash: 0 };

/**
 * How the whole poster shakes and flashes at time `t` (STILL when it doesn't); `strength`
 * scales the shake and the flash (the finishing hit is stronger).
 */
export function posterShake(landings: readonly number[], t: number, strength = 1): PosterShake {
  let dx = 0;
  let dy = 0;
  let strongest = 0;
  let flash = 0;
  for (const land of landings) {
    const since = t - land;
    if (since < 0 || since >= SHAKE_TIME) continue;
    const amp = SHAKE * strength * (1 - since / SHAKE_TIME) ** 2;
    // Fixed wobbles (no randomness), so every frame is the same each time.
    dx += amp * Math.sin(since * 95 + land * 7.1);
    dy += amp * Math.cos(since * 77 + land * 3.3);
    strongest = Math.max(strongest, amp);
    if (since < FLASH_TIME) {
      flash = Math.max(flash, Math.min(0.95, FLASH * strength) * (1 - since / FLASH_TIME));
    }
  }
  if (strongest === 0 && flash === 0) return STILL;
  return { dx, dy, zoom: 1 + 2.4 * Math.hypot(dx, dy) + strongest, flash };
}

// ─── Finisher ───────────────────────────────────────────────────────────────

/** Seconds after the last part lands that the finisher starts. */
export const FINISH_DELAY = 0.12;
/** The finishing hit shakes and flashes this much harder than an impact. */
const HIT_STRENGTH = 1.6;
/** Slow zoom: this much bigger, over this many seconds. */
const FINISH_ZOOM = 0.07;
const FINISH_ZOOM_TIME = 2.2;
/** Focus lines: rush in, hold, then fade by these times (seconds after the hit). */
const FOCUS_IN = 0.18;
const FOCUS_HOLD = 0.7;
const FOCUS_OUT = 1.3;

export interface PosterMoments {
  /** When each "impact" part lands. */
  impacts: number[];
  /** The finisher and when it starts, or null. */
  finish: { kind: PosterFinish; at: number } | null;
}

/** When the impacts and the finisher of a design happen (boxes in the first `boxCount`). */
export function posterMoments(design: Design, boxCount: number): PosterMoments {
  let finish: PosterMoments['finish'] = null;
  for (let i = 0; i < boxCount; i++) {
    const item = design.cells[i]?.[0];
    if (item?.enter?.finish) {
      finish = { kind: item.enter.finish, at: item.start + item.enter.duration + FINISH_DELAY };
    }
  }
  for (const el of design.elements) {
    const t = el.timing;
    if (el.hidden || !t?.finish) continue;
    const d = Math.min(t.duration, ((t.until ?? Infinity) - t.from) / 2);
    finish = { kind: t.finish, at: t.from + d + FINISH_DELAY };
  }
  return { impacts: impactLandings(design, boxCount), finish };
}

export interface PosterLook extends PosterShake {
  /** Focus lines: how far they've rushed in (0 to 1) and how strong they are; null for none. */
  focus: { rush: number; alpha: number } | null;
}

export const AT_EASE: PosterLook = { ...STILL, focus: null };

/** How the whole poster looks at time `t`: shaking, flashing, zooming, focus lines. */
export function posterLook(moments: PosterMoments, t: number): PosterLook {
  const { impacts, finish } = moments;
  const shake = impacts.length ? posterShake(impacts, t) : STILL;
  const hit = finish?.kind === 'hit' ? posterShake([finish.at], t, HIT_STRENGTH) : STILL;
  let zoom = 1;
  if (finish?.kind === 'zoom' && t > finish.at) {
    const q = Math.min(1, (t - finish.at) / FINISH_ZOOM_TIME);
    zoom = 1 + FINISH_ZOOM * (q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2);
  }
  let focus: PosterLook['focus'] = null;
  if (finish?.kind === 'hit') {
    const since = t - finish.at;
    if (since >= 0 && since < FOCUS_OUT) {
      const alpha = since < FOCUS_HOLD ? 1 : 1 - (since - FOCUS_HOLD) / (FOCUS_OUT - FOCUS_HOLD);
      focus = { rush: Math.min(1, since / FOCUS_IN), alpha };
    }
  }
  if (shake === STILL && hit === STILL && zoom === 1 && !focus) return AT_EASE;
  const dx = shake.dx + hit.dx;
  const dy = shake.dy + hit.dy;
  return {
    dx,
    dy,
    zoom: Math.max(shake.zoom, hit.zoom, 1 + 2.4 * Math.hypot(dx, dy)) * zoom,
    flash: Math.max(shake.flash, hit.flash),
    focus,
  };
}

/** Focus lines, as thin spikes pointing at the middle of a `w` × `h` poster (pixels). */
export function focusLines(w: number, h: number): Array<[Point, Point, Point]> {
  const cx = w / 2;
  const cy = h / 2;
  const reach = Math.hypot(w, h) / 2;
  const lines: Array<[Point, Point, Point]> = [];
  const COUNT = 64;
  for (let i = 0; i < COUNT; i++) {
    const angle = (i / COUNT) * Math.PI * 2 + (hash01(i + 200) - 0.5) * 0.08;
    const inner = reach * (0.5 + 0.22 * hash01(i + 300));
    const spread = 0.006 + 0.014 * hash01(i + 400);
    const outer = reach * 1.15;
    const at = (r: number, a: number): Point => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    lines.push([at(inner, angle), at(outer, angle - spread), at(outer, angle + spread)]);
  }
  return lines;
}

/** How much bigger the focus lines are drawn while they rush in (1 = in place). */
export const focusScale = (rush: number): number => 1 + 1.4 * (1 - rush) ** 3;

/** Colour of the focus lines. */
export const FOCUS_COLOR = 'rgba(255, 255, 255, 0.92)';

/** The focus lines over a `w` × `h` poster. */
export function drawFocusLines(
  ctx: Ctx,
  w: number,
  h: number,
  focus: NonNullable<PosterLook['focus']>,
): void {
  if (focus.alpha <= 0) return;
  const k = focusScale(focus.rush);
  ctx.save();
  ctx.globalAlpha *= focus.alpha;
  ctx.translate(w / 2, h / 2);
  ctx.scale(k, k);
  ctx.translate(-w / 2, -h / 2);
  ctx.fillStyle = FOCUS_COLOR;
  ctx.beginPath();
  for (const [a, b, c] of focusLines(w, h)) {
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.lineTo(c[0], c[1]);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

// ─── Canvas drawing ─────────────────────────────────────────────────────────

/** A box in the current drawing space (pixels). */
export interface PixelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * An element's box around its anchor (the drawing origin), in pixels, like the preview's
 * box. Text and badges are measured with `ctx`.
 */
export function elementBox(ctx: Ctx, el: CanvasElement, unit: number): PixelBox {
  switch (el.type) {
    case 'text': {
      const style = getTextRenderStyle(el, unit);
      // A curved title's box is the arc, not the straight line, so another canvas size
      // keeps the whole curve inside.
      if (hasCurve(el) && typeof document !== 'undefined') {
        try {
          const box = layoutCurvedText(el, style);
          return { x: box.left, y: box.top, w: box.width, h: box.height };
        } catch {
          // No canvas here: the straight measure below is the fallback.
        }
      }
      ctx.save();
      ctx.font = style.cssFont;
      const width = Math.max(1, ...style.lines.map((line) => ctx.measureText(line).width));
      ctx.restore();
      const pad = style.boxPadding;
      const w =
        width + pad * 2 + style.letterSpacing * Math.max(...style.lines.map((l) => l.length));
      const h = style.lineHeight * style.lines.length + pad * 2;
      return { x: -anchorFraction(el) * w, y: -h / 2, w, h };
    }
    case 'badge': {
      const s = getBadgeRenderStyle(el, unit);
      ctx.save();
      ctx.font = s.cssFont;
      const spacing = s.letterSpacing * Math.max(0, el.text.length - 1);
      const w = ctx.measureText(el.text).width + spacing + s.paddingX * 2 + s.borderWidth * 2;
      ctx.restore();
      return { x: -w / 2, y: -s.height / 2, w, h: s.height };
    }
    case 'sticker': {
      const w = el.width * unit;
      const h = stickerHeight(el) * unit;
      return { x: -w / 2, y: -h / 2, w, h };
    }
    case 'screen': {
      const b = screenExtent(el);
      return { x: b.left * unit, y: b.top * unit, w: b.width * unit, h: b.height * unit };
    }
    case 'post': {
      const layout = cachedPostLayout(el);
      const w = layout.width * unit;
      const h = layout.height * unit;
      return { x: -w / 2, y: -h / 2, w, h };
    }
    default: {
      const w = el.width * unit;
      const h = el.height * unit;
      return { x: -w / 2, y: -h / 2, w, h };
    }
  }
}

/** Cuts drawing to the shown side of the slash (call inside save / restore). */
export function clipSlash(ctx: Ctx, box: PixelBox, wipe: number): void {
  ctx.beginPath();
  slashPolygon(wipe).forEach(([x, y], i) => {
    const px = box.x + x * box.w;
    const py = box.y + y * box.h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.clip();
}

/** The bright line along the slash's cut. */
export function drawSlashLine(ctx: Ctx, box: PixelBox, wipe: number, unit: number): void {
  const alpha = slashLineAlpha(wipe);
  if (alpha <= 0) return;
  const [[x0, y0], [x1, y1]] = slashEdge(wipe);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineWidth = SLASH_LINE * unit;
  ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
  ctx.shadowBlur = SLASH_LINE * 2 * unit;
  ctx.beginPath();
  ctx.moveTo(box.x + x0 * box.w, box.y + y0 * box.h);
  ctx.lineTo(box.x + x1 * box.w, box.y + y1 * box.h);
  ctx.stroke();
  ctx.restore();
}

/** Speed lines trailing to the right of `box`. `canvasWidth` in pixels. */
export function drawStreaks(
  ctx: Ctx,
  box: PixelBox,
  streak: number,
  canvasWidth: number,
  unit: number,
): void {
  if (streak <= 0) return;
  const right = box.x + box.w;
  const thick = STREAK_LINE * unit;
  for (const line of STREAKS) {
    const start = right + line.gap * canvasWidth;
    const length = line.length * streak * canvasWidth;
    if (length < 1) continue;
    const y = box.y + line.y * box.h - thick / 2;
    const gradient = ctx.createLinearGradient(start, 0, start + length, 0);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${0.85 * Math.min(1, streak * 2)})`);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(start, y, length, thick);
  }
}

// ─── Shared by every entrance: the part's cut-out and filter ───────────────

type Point = [number, number];

/** Glitch in: horizontal slices of the part that are missing at this step (fractions). */
export function glitchGaps(amount: number, step: number): Array<[number, number]> {
  if (amount <= 0) return [];
  const gaps: Array<[number, number]> = [];
  const count = 2 + Math.floor(hash01(step * 3 + 1) * 3);
  for (let i = 0; i < count; i++) {
    const top = hash01(step * 11 + i * 5 + 2);
    const height = (0.03 + hash01(step * 7 + i * 13 + 3) * 0.12) * amount;
    gaps.push([top, Math.min(1, top + height)]);
  }
  gaps.sort((a, b) => a[0] - b[0]);
  // Overlapping gaps become one.
  const merged: Array<[number, number]> = [];
  for (const gap of gaps) {
    const last = merged[merged.length - 1];
    if (last && gap[0] <= last[1]) last[1] = Math.max(last[1], gap[1]);
    else merged.push([gap[0], gap[1]]);
  }
  return merged;
}

/**
 * The part with its missing slices, as one outline: each kept slice is a strip, joined
 * down a line far to the left of the part (which shows nothing), so the slices between
 * are left out.
 */
export function glitchPolygon(amount: number, step: number): Point[] {
  const pieces: Array<[number, number]> = [];
  let from = -0.5;
  for (const [top, bottom] of glitchGaps(amount, step)) {
    if (top > from) pieces.push([from, top]);
    from = Math.max(from, bottom);
  }
  pieces.push([from, 1.5]);
  return pieces.flatMap(([top, bottom]): Point[] => [
    [-0.5, top],
    [1.5, top],
    [1.5, bottom],
    [-0.5, bottom],
  ]);
}

/** Rows the ink brush paints, one after another, top to bottom. */
const INK_ROWS = 3;

/** Where one row of paint meets the next, wavy like a brush's edge (fraction of the box). */
const inkEdge = (row: number, x: number) =>
  row / INK_ROWS + 0.025 * Math.sin(x * 11 + row * 1.7) + 0.012 * Math.sin(x * 29 + row);

/** Ink brush: the painted part so far, as an outline (fractions of the box). */
export function inkPolygon(ink: number): Point[] {
  const p = Math.max(0, Math.min(1, ink));
  const row = Math.min(INK_ROWS - 1, Math.floor(p * INK_ROWS));
  const q = p * INK_ROWS - row;
  // The brush's tip goes from just before the left edge to just past the right.
  const tip = -0.15 + 1.35 * easeInOutCubic(q);
  const top = (x: number) => (row === 0 ? -0.2 : inkEdge(row, x));
  const bottom = (x: number) => (row === INK_ROWS - 1 ? 1.2 : inkEdge(row + 1, x));
  const points: Point[] = [
    [-0.2, -0.2],
    [1.2, -0.2],
  ];
  // Down the right side to where the painted rows end, then left along that edge.
  const STEPS = 48;
  for (let i = 0; i <= STEPS; i++) {
    const x = 1.2 - (i / STEPS) * (1.2 - tip);
    points.push([x, top(x)]);
  }
  // The brush's tip: rounded, with a few bristle marks.
  const t0 = top(tip);
  const t1 = bottom(tip);
  for (let i = 1; i < 8; i++) {
    const f = i / 8;
    const bristle = 0.006 * Math.sin(i * 2.3 + row);
    points.push([tip + 0.06 * Math.sin(Math.PI * f) + bristle, t0 + (t1 - t0) * f]);
  }
  for (let i = 0; i <= STEPS; i++) {
    const x = tip - (i / STEPS) * (tip + 0.2);
    // A dry, broken edge just behind the tip.
    const dry = x > tip - 0.25 ? 0.008 * Math.sin(x * 55 + row) * ((x - tip + 0.25) / 0.25) : 0;
    points.push([x, bottom(x) + dry]);
  }
  points.push([-0.2, 1.2]);
  return points;
}

const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

/** What's left of the part while it comes in (fractions of its box), or null for all of it. */
export function lookPolygon(look: Appearance): Point[] | null {
  if (look.wipe !== undefined && look.wipe < 1) return slashPolygon(look.wipe);
  if ((look.glitch ?? 0) > 0) return glitchPolygon(look.glitch ?? 0, look.glitchStep ?? 0);
  if (look.ink !== undefined && look.ink < 1) return inkPolygon(look.ink);
  return null;
}

/** CSS clip-path for an outline in fractions of the box. */
export const polygonCss = (points: readonly Point[]): string =>
  `polygon(${points.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(', ')})`;

/** How far the glitch's colours split apart, in design units. */
const GLITCH_SPLIT = 18;

/**
 * The filter for the part while it comes in (CSS, and canvas filters read the same):
 * blur, manga black-and-white, the glitch's split colours. Empty for none.
 */
export function lookFilter(look: Appearance, unit: number, split = true): string {
  const parts: string[] = [];
  if (look.blur > 0) parts.push(`blur(${(look.blur * unit).toFixed(2)}px)`);
  const mono = look.mono ?? 0;
  if (mono > 0)
    parts.push(`grayscale(${mono.toFixed(3)}) contrast(${(1 + 0.5 * mono).toFixed(3)})`);
  const glitch = look.glitch ?? 0;
  if (glitch > 0 && split) {
    const s = (GLITCH_SPLIT * glitch * unit).toFixed(2);
    parts.push(
      `drop-shadow(${s}px 0 rgba(255, 0, 80, 0.85)) drop-shadow(-${s}px 0 rgba(0, 230, 255, 0.85))`,
    );
  }
  return parts.join(' ');
}

// ─── Manga screentone ───────────────────────────────────────────────────────

/** Distance between screentone dots, in design units. */
export const TONE_SPACING = 7;
/** Strongest the dots get (at full black-and-white). */
export const TONE_STRENGTH = 0.55;

/** CSS for the screentone over a box's picture while it's black-and-white. */
export const toneCss = (mono: number, unit: number) => ({
  backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.75) 28%, transparent 31%)',
  backgroundSize: `${TONE_SPACING * unit}px ${TONE_SPACING * unit}px`,
  mixBlendMode: 'multiply' as const,
  opacity: TONE_STRENGTH * mono,
});

/** The screentone over `box` (already cut to the box's outline by the caller). */
export function drawTone(ctx: Ctx, box: PixelBox, mono: number, unit: number): void {
  if (mono <= 0) return;
  const side = Math.max(2, Math.round(TONE_SPACING * unit));
  const tile = document.createElement('canvas');
  tile.width = side;
  tile.height = side;
  const t = tile.getContext('2d');
  if (!t) return;
  t.fillStyle = 'rgba(0,0,0,0.75)';
  t.beginPath();
  t.arc(side / 2, side / 2, side * 0.28, 0, Math.PI * 2);
  t.fill();
  // Made after the dot is drawn (a pattern copies the tile as it is then).
  const tiled = ctx.createPattern(tile, 'repeat');
  if (!tiled) return;
  // The dots start at the box's corner, like the preview's.
  tiled.setTransform(new DOMMatrix().translate(box.x, box.y));
  ctx.save();
  ctx.globalAlpha *= TONE_STRENGTH * mono;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tiled;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

// ─── Sparkle ────────────────────────────────────────────────────────────────

/**
 * Stars over a sparkling part: where (fractions of its box, near its edges, so they stay
 * on the poster even for a part at its edge), how
 * big (design units) and when each twinkles (share of the entrance).
 */
export const STARS: ReadonlyArray<{ x: number; y: number; size: number; at: number }> = [
  { x: 0.1, y: 0.14, size: 83, at: 0 },
  { x: 0.86, y: 0.1, size: 68, at: 0.08 },
  { x: 0.95, y: 0.6, size: 94, at: 0.18 },
  { x: 0.2, y: 0.9, size: 61, at: 0.26 },
  { x: 0.55, y: 0.2, size: 50, at: 0.34 },
  { x: 0.08, y: 0.62, size: 54, at: 0.42 },
  { x: 0.74, y: 0.86, size: 76, at: 0.5 },
  { x: 0.42, y: 0.5, size: 43, at: 0.52 },
];
/** Share of the entrance each star shines for. */
const TWINKLE = 0.45;

/** How big a star is at sparkle progress `p` (0 = not shining, 1 = fullest). */
export const starScale = (at: number, p: number): number => {
  const q = (p - at) / TWINKLE;
  return q <= 0 || q >= 1 ? 0 : Math.sin(Math.PI * q);
};

/** A four-pointed star of radius 1 around (0, 0), as an SVG path. */
export const STAR_PATH =
  'M0,-1 C0.12,-0.12 0.12,-0.12 1,0 C0.12,0.12 0.12,0.12 0,1 C-0.12,0.12 -0.12,0.12 -1,0 C-0.12,-0.12 -0.12,-0.12 0,-1Z';

const starPath = new Map<string, Path2D>();

/** The twinkling stars around `box`. */
export function drawStars(ctx: Ctx, box: PixelBox, p: number, unit: number): void {
  let path = starPath.get(STAR_PATH);
  if (!path) {
    path = new Path2D(STAR_PATH);
    starPath.set(STAR_PATH, path);
  }
  for (const star of STARS) {
    const s = starScale(star.at, p);
    if (s <= 0) continue;
    const r = (star.size / 2) * unit * s;
    ctx.save();
    ctx.translate(box.x + star.x * box.w, box.y + star.y * box.h);
    ctx.rotate(star.at * 2);
    ctx.scale(r, r);
    ctx.shadowColor = 'rgba(255, 240, 180, 0.95)';
    ctx.shadowBlur = r * 0.8;
    ctx.fillStyle = '#ffffff';
    ctx.fill(path);
    ctx.restore();
  }
}

/** Cuts drawing to an outline in fractions of `box` (call inside save / restore). */
export function clipToPolygon(ctx: Ctx, box: PixelBox, points: readonly Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    const px = box.x + x * box.w;
    const py = box.y + y * box.h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.clip();
}

/**
 * Glitch in for a box: its outline in the split colours, just to each side, drawn behind
 * the picture (the colours a drop-shadow would give, which the box's own cut would hide).
 */
export function drawGlitchFringe(
  ctx: Ctx,
  outline: Path2D,
  at: { x: number; y: number },
  glitch: number,
  unit: number,
): void {
  if (glitch <= 0) return;
  const s = GLITCH_SPLIT * glitch * unit;
  for (const [dx, color] of [
    [s, 'rgba(255, 0, 80, 0.85)'],
    [-s, 'rgba(0, 230, 255, 0.85)'],
  ] as const) {
    ctx.save();
    ctx.translate(at.x + dx, at.y);
    ctx.fillStyle = color;
    ctx.fill(outline);
    ctx.restore();
  }
}
