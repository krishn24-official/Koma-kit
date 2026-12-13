/**
 * Anime-style entrances that reach past the part itself: the slanted cut of "slash", the
 * speed lines of "speed dash" and the poster shake and white flash of "impact". The
 * shapes are worked out here once; the download (canvas) and the preview (CSS/SVG) both
 * draw them from these numbers, so they match frame for frame.
 */
import type { CanvasElement, CellMedia } from '@/types';
import { anchorFraction, stickerHeight } from './elements';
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

/** How the whole poster shakes and flashes at time `t` (STILL when it doesn't). */
export function posterShake(landings: readonly number[], t: number): PosterShake {
  let dx = 0;
  let dy = 0;
  let strongest = 0;
  let flash = 0;
  for (const land of landings) {
    const since = t - land;
    if (since < 0 || since >= SHAKE_TIME) continue;
    const amp = SHAKE * (1 - since / SHAKE_TIME) ** 2;
    // Fixed wobbles (no randomness), so every frame is the same each time.
    dx += amp * Math.sin(since * 95 + land * 7.1);
    dy += amp * Math.cos(since * 77 + land * 3.3);
    strongest = Math.max(strongest, amp);
    if (since < FLASH_TIME) flash = Math.max(flash, FLASH * (1 - since / FLASH_TIME));
  }
  if (strongest === 0 && flash === 0) return STILL;
  return { dx, dy, zoom: 1 + 2.4 * Math.hypot(dx, dy) + strongest, flash };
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
