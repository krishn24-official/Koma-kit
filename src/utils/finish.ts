/**
 * The design's finish: a vignette (darker edges) and film grain over everything.
 * The editor shows them as CSS layers and the download draws the same on the canvas.
 */
import type { CSSProperties } from 'react';
import type { CanvasStyle, Size } from '@/types';

/** Where the vignette starts darkening, as a share of the way to the corners. */
const VIGNETTE_START = 0.35;
/** Grain tiles across the design's width (so the grain looks the same at any size). */
const GRAIN_TILES = 4;
const GRAIN_SIZE = 256;
/** Grain at full strength. */
const GRAIN_MAX = 0.55;

export const vignetteOf = (style: CanvasStyle): number => style.vignette ?? 0;
export const grainOf = (style: CanvasStyle): number => style.grain ?? 0;
export const hasFinish = (style: CanvasStyle): boolean =>
  vignetteOf(style) > 0 || grainOf(style) > 0;

let tile: HTMLCanvasElement | null = null;
let tileUrl: string | null = null;

/** Gray noise, the same every time (a fixed seed), so the preview matches the download. */
function grainTile(): HTMLCanvasElement {
  if (tile) return tile;
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN_SIZE;
  canvas.height = GRAIN_SIZE;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  let seed = 0x2f6b9a1d;
  const random = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < image.data.length; i += 4) {
    // Two samples averaged: softer than plain white noise, closer to film.
    const v = Math.round(((random() + random()) / 2) * 255);
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  tile = canvas;
  return canvas;
}

function grainTileUrl(): string {
  tileUrl ??= grainTile().toDataURL('image/png');
  return tileUrl;
}

/** CSS for the vignette layer (an ellipse reaching the corners, like the canvas one). */
export function vignetteCss(style: CanvasStyle): CSSProperties {
  return {
    backgroundImage: `radial-gradient(ellipse farthest-corner at center, rgba(0,0,0,0) ${
      VIGNETTE_START * 100
    }%, rgba(0,0,0,${vignetteOf(style)}) 100%)`,
  };
}

/** CSS for the grain layer, for a design shown `width` pixels wide. */
export function grainCss(style: CanvasStyle, width: number): CSSProperties {
  const size = width / GRAIN_TILES;
  return {
    backgroundImage: `url(${grainTileUrl()})`,
    backgroundSize: `${size}px ${size}px`,
    backgroundRepeat: 'repeat',
    mixBlendMode: 'overlay',
    opacity: grainOf(style) * GRAIN_MAX,
  };
}

/** Draws the vignette, then the grain, over the finished frame. */
export function drawFinish(ctx: CanvasRenderingContext2D, style: CanvasStyle, size: Size): void {
  const { width: w, height: h } = size;
  const vignette = vignetteOf(style);
  if (vignette > 0) {
    // CSS "ellipse farthest-corner": radii w/2·√2 and h/2·√2. A circle, squashed.
    const r = (w / 2) * Math.SQRT2;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(1, h / w);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(VIGNETTE_START, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${vignette})`);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, 2 * r, 2 * r);
    ctx.restore();
  }
  const grain = grainOf(style);
  if (grain > 0) {
    const pattern = ctx.createPattern(grainTile(), 'repeat');
    if (pattern) {
      const scale = w / GRAIN_TILES / GRAIN_SIZE;
      pattern.setTransform(new DOMMatrix().scale(scale));
      ctx.save();
      ctx.globalAlpha = grain * GRAIN_MAX;
      ctx.globalCompositeOperation = 'overlay';
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
}
