/**
 * Wallpaper: a picture made to the exact size of a screen, so the whole picture shows
 * when it's set as the background of a laptop or phone. The picture is drawn as large
 * as fits (nothing cut off), with a blurred copy of itself or a plain color in the
 * space left over; or, if the person wants, filling the screen and cut to fit.
 */
import type { PixelRect, Size } from '@/types';
import { getBackgroundImageRect, getWholeImageRect } from './background';

export type WallpaperFit = 'blur' | 'color' | 'fill';

export interface WallpaperOptions {
  fit: WallpaperFit;
  /** Behind the whole picture in 'color' mode. */
  color: string;
  /** Blur of the copy behind, 0–60 (thousandths of the screen's longer side). */
  blur: number;
  /** Darkening of the copy behind, 0–1, so the picture stands out. */
  dim: number;
  /**
   * Where the picture goes, as shares of the screen's width and height (0–1, can go
   * past the edges). Missing = where its fit puts it.
   */
  place?: Placement | null;
}

/** A box in shares of the screen: x, y, w, h. */
export interface Placement {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Edges and corners a box is stretched by. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** Smallest the picture can be made, as a share of the screen. */
const MIN_SHARE = 0.03;

/**
 * Parts of the screen covered by the system, in screen pixels: a taskbar along the
 * bottom, or a phone lock screen's clock at the top and its shortcuts at the bottom.
 */
export interface Insets {
  top: number;
  bottom: number;
}

export const NO_INSETS: Insets = { top: 0, bottom: 0 };

/**
 * Where the fit puts the picture: whole (nothing cut off) or filling the screen, in the
 * part of the screen between the insets, so nothing there covers any of it.
 */
export function defaultPlacement(
  natural: Size,
  size: Size,
  fit: WallpaperFit,
  insets: Insets = NO_INSETS,
): Placement {
  const top = Math.max(0, insets.top);
  const area = {
    width: size.width,
    height: Math.max(1, size.height - top - Math.max(0, insets.bottom)),
  };
  const rect =
    fit === 'fill' ? getBackgroundImageRect(natural, area, 0) : getWholeImageRect(natural, area);
  return {
    x: rect.x / size.width,
    y: (rect.y + top) / size.height,
    w: rect.width / size.width,
    h: rect.height / size.height,
  };
}

/**
 * Where things sit on a phone's lock screen, as shares of its height (Android and
 * iPhone are close enough to share these): the status bar, the big clock and date,
 * and the shortcut buttons and gesture bar at the bottom.
 */
export const LOCK_SCREEN = {
  statusBar: 0.035,
  clockTop: 0.075,
  clockBottom: 0.25,
  shortcutsTop: 0.87,
} as const;

/** A screen taller than it is wide is treated as a phone (or tablet held upright). */
export const isPortraitScreen = (size: Size) => size.height > size.width * 1.2;

/** The lock screen's clock and shortcuts, as insets for a screen this size. */
export const lockScreenInsets = (size: Size): Insets => ({
  top: Math.round(size.height * LOCK_SCREEN.clockBottom),
  bottom: Math.round(size.height * (1 - LOCK_SCREEN.shortcutsTop)),
});

/**
 * Height of this screen's taskbar (or dock) along the bottom, in real pixels: the part
 * of the screen that windows can't use. 0 when there's none (as on most phones).
 */
export function deviceTaskbar(
  screen: { height: number; availHeight: number },
  pixelRatio: number,
): number {
  const gap = screen.height - screen.availHeight;
  // More than a fifth of the screen isn't a taskbar (the browser reported something odd).
  if (!(gap > 0) || gap > screen.height / 5) return 0;
  return Math.round(gap * (pixelRatio > 0 ? pixelRatio : 1));
}

/** The box made `factor` times bigger (or smaller), around its centre. */
export function zoomPlacement(p: Placement, factor: number): Placement {
  const k = Math.max(factor, MIN_SHARE / Math.min(p.w, p.h));
  const w = p.w * k;
  const h = p.h * k;
  return { x: p.x + (p.w - w) / 2, y: p.y + (p.h - h) / 2, w, h };
}

/** How big the box is next to the fit's own, e.g. 1.5 = 150%. */
export function placementZoom(p: Placement, base: Placement): number {
  return Math.sqrt((p.w * p.h) / (base.w * base.h));
}

/**
 * The box after dragging a handle by dx, dy (shares of the screen). An edge moves only
 * that side (the picture stretches); a corner keeps the picture's shape, with the
 * opposite corner staying put.
 */
export function resizePlacement(
  start: Placement,
  handle: Handle,
  dx: number,
  dy: number,
): Placement {
  const left = handle.includes('w');
  const right = handle.includes('e');
  const top = handle.includes('n');
  const bottom = handle.includes('s');

  if (handle.length === 2) {
    // Corner: one scale for both sides, from how far the pointer moved on each.
    const sx = (start.w + (right ? dx : -dx)) / start.w;
    const sy = (start.h + (bottom ? dy : -dy)) / start.h;
    const k = Math.max((sx + sy) / 2, MIN_SHARE / Math.min(start.w, start.h));
    const w = start.w * k;
    const h = start.h * k;
    return {
      x: left ? start.x + start.w - w : start.x,
      y: top ? start.y + start.h - h : start.y,
      w,
      h,
    };
  }

  let { x, y, w, h } = start;
  if (right) w = Math.max(MIN_SHARE, start.w + dx);
  if (left) {
    w = Math.max(MIN_SHARE, start.w - dx);
    x = start.x + start.w - w;
  }
  if (bottom) h = Math.max(MIN_SHARE, start.h + dy);
  if (top) {
    h = Math.max(MIN_SHARE, start.h - dy);
    y = start.y + start.h - h;
  }
  return { x, y, w, h };
}

const toPixels = (p: Placement, size: Size): PixelRect => ({
  x: p.x * size.width,
  y: p.y * size.height,
  width: p.w * size.width,
  height: p.h * size.height,
});

export const WALLPAPER_DEFAULTS: WallpaperOptions = {
  fit: 'blur',
  color: '#ffffff',
  blur: 25,
  dim: 0.2,
};

export type ScreenKind = 'laptop' | 'monitor' | 'phone' | 'tablet';

export interface ScreenPreset {
  id: string;
  kind: ScreenKind;
  /** Shown after the kind, e.g. "16:10" or "4K". */
  note?: string;
  width: number;
  height: number;
}

/** Common screen sizes, in real pixels. */
export const SCREEN_PRESETS: ScreenPreset[] = [
  { id: 'fhd', kind: 'laptop', width: 1920, height: 1080 },
  { id: 'hd', kind: 'laptop', width: 1366, height: 768 },
  { id: 'wide', kind: 'laptop', note: '16:10', width: 1920, height: 1200 },
  { id: 'retina', kind: 'laptop', note: '16:10', width: 2560, height: 1600 },
  { id: 'qhd', kind: 'monitor', width: 2560, height: 1440 },
  { id: '4k', kind: 'monitor', note: '4K', width: 3840, height: 2160 },
  { id: 'phone', kind: 'phone', width: 1080, height: 2400 },
  { id: 'phone-tall', kind: 'phone', width: 1080, height: 1920 },
  { id: 'tablet', kind: 'tablet', width: 1600, height: 2560 },
];

/** Biggest side a wallpaper can have (keeps the browser from running out of memory). */
export const MAX_WALLPAPER_SIDE = 8192;

/**
 * This device's screen in real pixels: the size the browser reports times the pixel
 * ratio (a laptop at 150% scaling reports 1280 × 720 for a 1920 × 1080 screen).
 */
export function deviceScreenSize(
  screen: { width: number; height: number },
  pixelRatio: number,
): Size {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  return clampSize({ width: screen.width * ratio, height: screen.height * ratio });
}

/** Whole pixels, at least 1 and at most MAX_WALLPAPER_SIDE on each side. */
export function clampSize(size: Size): Size {
  const side = (n: number) =>
    Math.min(MAX_WALLPAPER_SIDE, Math.max(1, Math.round(Number.isFinite(n) ? n : 1)));
  return { width: side(size.width), height: side(size.height) };
}

/** Draws the wallpaper at the canvas's size. */
export function drawWallpaper(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  natural: Size,
  size: Size,
  options: WallpaperOptions,
  /** What the system covers, in screen pixels (see defaultPlacement). */
  insets: Insets = NO_INSETS,
): void {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = options.fit === 'blur' ? '#000000' : options.color;
  ctx.fillRect(0, 0, size.width, size.height);

  if (options.fit === 'blur') {
    const blur = (Math.max(size.width, size.height) * options.blur) / 1000;
    // Drawn past the edges, so the blur doesn't fade to black at the sides.
    const rect = getBackgroundImageRect(natural, size, blur * 2);
    ctx.save();
    if (blur > 0) ctx.filter = `blur(${blur}px)`;
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
    ctx.restore();
    if (options.dim > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${options.dim})`;
      ctx.fillRect(0, 0, size.width, size.height);
    }
  }

  const rect = toPixels(
    options.place ?? defaultPlacement(natural, size, options.fit, insets),
    size,
  );
  ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height);
  ctx.restore();
}

/** File name for the wallpaper: the picture's name plus the screen size. */
export function wallpaperFileName(pictureName: string, size: Size): string {
  const base = pictureName.replace(/\.[^.]+$/, '').trim() || 'wallpaper';
  return `${base}-wallpaper-${size.width}x${size.height}.png`;
}
