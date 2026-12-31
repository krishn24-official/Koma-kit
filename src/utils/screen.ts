/**
 * A clip pinned onto a screen: the perspective math that stretches a rectangle onto the
 * four corners of a screen in the picture, shared by the preview (a CSS matrix3d) and the
 * download (drawn in small triangles, which canvas can do), so both put it in the same place.
 */
import type { DesignPoint, ScreenElement, ScreenMask, ScreenMedia } from '@/types';
import {
  DEVICE_SHAPES,
  drawDeviceBody,
  drawDeviceOverlay,
  hasDeviceOverlay,
  roundRectPath,
} from './devices';
import { sourceSize } from './media';
import { getVideoLocalTime, type Timing } from './timeline';
import { maskTile } from './reactionMask';

type Corners = ScreenElement['corners'];

/**
 * The projective map from the unit square onto the corners (top left, top right, bottom
 * right, bottom left): (u, v) → ((a·u + b·v + c) / w, (d·u + e·v + f) / w), w = g·u + h·v + 1.
 */
export interface Homography {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  g: number;
  h: number;
}

export function squareToQuad(corners: Corners): Homography {
  const [p0, p1, p2, p3] = corners;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;
  let g = 0;
  let h = 0;
  const det = dx1 * dy2 - dx2 * dy1;
  if ((Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) && Math.abs(det) > 1e-12) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  return {
    a: p1.x - p0.x + g * p1.x,
    b: p3.x - p0.x + h * p3.x,
    c: p0.x,
    d: p1.y - p0.y + g * p1.y,
    e: p3.y - p0.y + h * p3.y,
    f: p0.y,
    g,
    h,
  };
}

/** Where the point (u, v) of the unit square lands. */
export function mapPoint(m: Homography, u: number, v: number): DesignPoint {
  const w = m.g * u + m.h * v + 1;
  return { x: (m.a * u + m.b * v + m.c) / w, y: (m.d * u + m.e * v + m.f) / w };
}

/**
 * CSS matrix3d that puts a `width` × `height` box (transform-origin at its top left) onto
 * the corners, in the same units as the corners.
 */
export function cssMatrix3d(corners: Corners, width: number, height: number): string {
  const m = squareToQuad(corners);
  const values = [
    m.a / width,
    m.d / width,
    0,
    m.g / width,
    m.b / height,
    m.e / height,
    0,
    m.h / height,
    0,
    0,
    1,
    0,
    m.c,
    m.f,
    0,
    1,
  ];
  return `matrix3d(${values.map((n) => +n.toFixed(8)).join(',')})`;
}

const cross = (o: DesignPoint, a: DesignPoint, b: DesignPoint) =>
  (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/**
 * True when the corners make a proper four-sided shape (no corner pushed inside, no sides
 * crossing): the only shapes a flat screen can have in a picture.
 */
export function isConvex(corners: Corners): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const turn = cross(corners[i]!, corners[(i + 1) % 4]!, corners[(i + 2) % 4]!);
    if (Math.abs(turn) < 1e-6) return false;
    const s = Math.sign(turn);
    if (sign !== 0 && s !== sign) return false;
    sign = s;
  }
  return true;
}

/** The box around the corners, in design units from the anchor. */
export function screenBounds(corners: Corners) {
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const right = Math.max(...xs);
  const bottom = Math.max(...ys);
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * The screen's shape (width / height) as it would be seen face on, guessed from its sides:
 * the average of the top and bottom over the average of the left and right.
 */
export function screenAspect(corners: Corners): number {
  const [p0, p1, p2, p3] = corners;
  const len = (a: DesignPoint, b: DesignPoint) => Math.hypot(b.x - a.x, b.y - a.y);
  const across = len(p0, p1) + len(p3, p2);
  const down = len(p0, p3) + len(p1, p2);
  return down > 0 ? across / down : 16 / 9;
}

/** The device drawn around a screen, or null for a bare screen. */
export const deviceOf = (
  screen: Pick<ScreenElement, 'device'> & Partial<Pick<ScreenElement, 'reaction'>>,
) =>
  !screen.reaction && screen.device && screen.device !== 'none' && screen.device in DEVICE_SHAPES
    ? screen.device
    : null;

/**
 * How a screen is laid out flat, before it's stretched onto its corners: the shape of the
 * whole thing (width / height) and where the clip goes in it, as fractions (its corner
 * radius as a share of the width). A bare screen is all screen; a device has its own shape.
 */
export function screenLayout(
  screen: Pick<ScreenElement, 'corners' | 'device'> & Partial<Pick<ScreenElement, 'reaction'>>,
) {
  const reaction = screen.reaction;
  if (reaction) {
    // A face-cam's corners are as round as its look; a cut-out has none.
    const aspect = screenAspect(screen.corners);
    const shorter = Math.min(1, 1 / Math.max(0.05, aspect));
    const r =
      reaction.kind === 'circle' ? 0.5 * shorter : reaction.kind === 'rounded' ? 0.1 * shorter : 0;
    return { aspect, screen: { x: 0, y: 0, w: 1, h: 1, r } };
  }
  const device = deviceOf(screen);
  if (!device) {
    return { aspect: screenAspect(screen.corners), screen: { x: 0, y: 0, w: 1, h: 1, r: 0 } };
  }
  const { width, height, screen: s } = DEVICE_SHAPES[device];
  return {
    aspect: width / height,
    screen: { x: s.x / width, y: s.y / height, w: s.w / width, h: s.h / height, r: s.r / width },
  };
}

/** The part of the clip shown on the screen, as fractions of it (x, y, w, h). */
export function screenCrop(
  screen: Pick<ScreenElement, 'corners' | 'fit'> & Partial<Pick<ScreenElement, 'device'>>,
  media: Pick<ScreenMedia, 'width' | 'height'>,
) {
  if (screen.fit === 'fill' || media.width <= 0 || media.height <= 0) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const device = deviceOf({ device: screen.device ?? 'none' });
  const want = device
    ? DEVICE_SHAPES[device].screen.w / DEVICE_SHAPES[device].screen.h
    : screenAspect(screen.corners);
  const have = media.width / media.height;
  if (have > want) {
    const w = want / have;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = have / want;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

/**
 * The same corners, moved so the anchor is the middle of their box again, and how far the
 * anchor moves (design units, before the element's rotation) to keep them where they were.
 */
export function recenter(corners: Corners): { corners: Corners; shift: DesignPoint } {
  const b = screenBounds(corners);
  const shift = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  return {
    corners: corners.map((p) => ({ x: p.x - shift.x, y: p.y - shift.y })) as Corners,
    shift,
  };
}

/**
 * The change that moves one corner by (dx, dy) on the canvas (design units), keeping the
 * others where they are, or null if the screen would fold over. `design` is the canvas
 * size in design units.
 */
export function moveCorner(
  screen: ScreenElement,
  index: number,
  dx: number,
  dy: number,
  design: { width: number; height: number },
): Partial<ScreenElement> | null {
  // The corners are in the element's own (turned) axes.
  const a = (-screen.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(a) - dy * Math.sin(a);
  const ly = dx * Math.sin(a) + dy * Math.cos(a);
  const moved = screen.corners.map((p, i) =>
    i === index ? { x: p.x + lx, y: p.y + ly } : p,
  ) as Corners;
  if (!isConvex(moved)) return null;
  // A scene's anchor is its picture's middle: the window moves inside it, not the anchor.
  if (screen.scene) return { corners: moved };
  const { corners, shift } = recenter(moved);
  const r = (screen.rotation * Math.PI) / 180;
  return {
    corners,
    x: screen.x + (shift.x * Math.cos(r) - shift.y * Math.sin(r)) / design.width,
    y: screen.y + (shift.x * Math.sin(r) + shift.y * Math.cos(r)) / design.height,
  };
}

/**
 * The box a screen takes, in design units from the anchor: its scene picture's and its
 * corners' together (a window can be dragged past the picture's edge).
 */
export function screenExtent(screen: Pick<ScreenElement, 'corners' | 'scene'>) {
  const b = screenBounds(screen.corners);
  const scene = screen.scene;
  if (!scene) return b;
  const left = Math.min(b.left, -scene.width / 2);
  const top = Math.min(b.top, -scene.height / 2);
  const right = Math.max(b.left + b.width, scene.width / 2);
  const bottom = Math.max(b.top + b.height, scene.height / 2);
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Draws what of `picture` the mask keeps (the character in front of a scene's window)
 * onto `ctx` at `x, y, w, h`, `pixels` canvas pixels per unit of those.
 */
export function drawMaskedPicture(
  ctx: CanvasRenderingContext2D,
  picture: CanvasImageSource,
  maskImage: CanvasImageSource,
  mask: Pick<ScreenMask, 'width' | 'height'>,
  x: number,
  y: number,
  w: number,
  h: number,
  pixels: number,
): void {
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.min(4096, Math.round(w * pixels)));
  layer.height = Math.max(1, Math.min(4096, Math.round(h * pixels)));
  const lc = layer.getContext('2d');
  if (!lc) return;
  lc.imageSmoothingQuality = 'high';
  lc.drawImage(picture, 0, 0, layer.width, layer.height);
  lc.globalCompositeOperation = 'destination-in';
  lc.drawImage(maskImage, 0, 0, mask.width, mask.height, 0, 0, layer.width, layer.height);
  ctx.drawImage(layer, x, y, w, h);
  layer.width = layer.height = 0;
}

/** The corners scaled by `factor` around the anchor. */
export const scaleCorners = (corners: Corners, factor: number): Corners =>
  corners.map((p) => ({ x: p.x * factor, y: p.y * factor })) as Corners;

/** Seconds into a screen's clip (file time) at timeline `time`; 0 for a picture. */
export function screenFileTime(screen: ScreenElement, time: number): number {
  const timing = screenClipTiming(screen);
  return timing ? getVideoLocalTime(timing, time) : 0;
}

/**
 * When a screen's clip plays, as video timing: from when the screen appears, starting
 * `clipStart` seconds into the clip. Null for an empty screen or a picture.
 */
export function screenClipTiming(screen: ScreenElement): Timing | null {
  const media = screen.media;
  if (!media || media.kind !== 'video') return null;
  const trimStart = Math.min(Math.max(0, screen.clipStart || 0), Math.max(0, media.duration - 0.1));
  return {
    start: screen.timing?.from ?? 0,
    delay: 0,
    trimStart,
    trimEnd: media.duration,
    loop: media.loop,
  };
}

/** Screens with a clip that plays (on the timeline, in the sound mix, in the export). */
export const hasScreenClip = (el: {
  type: string;
  hidden: boolean;
}): el is ScreenElement & { media: ScreenMedia & { kind: 'video' } } =>
  el.type === 'screen' && !el.hidden && (el as ScreenElement).media?.kind === 'video';

/** The light reflection across the screen, as a CSS gradient over the clip. */
export function glareGradient(strength: number): string {
  const a = Math.max(0, Math.min(1, strength)) * 0.45;
  return (
    `linear-gradient(115deg, rgba(255,255,255,${a}) 0%, rgba(255,255,255,${a * 0.55}) 30%, ` +
    `rgba(255,255,255,0) 31%, rgba(255,255,255,0) 100%)`
  );
}

/** The same reflection drawn on a canvas of `width` × `height` (matches glareGradient). */
function drawGlare(ctx: CanvasRenderingContext2D, width: number, height: number, strength: number) {
  const a = Math.max(0, Math.min(1, strength)) * 0.45;
  if (a <= 0) return;
  // CSS gradient line for 115deg: through the middle, long enough to reach the corners.
  const angle = (115 * Math.PI) / 180;
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  const cx = width / 2;
  const cy = height / 2;
  const gradient = ctx.createLinearGradient(
    cx - dx * half,
    cy - dy * half,
    cx + dx * half,
    cy + dy * half,
  );
  gradient.addColorStop(0, `rgba(255,255,255,${a})`);
  gradient.addColorStop(0.3, `rgba(255,255,255,${a * 0.55})`);
  gradient.addColorStop(0.31, 'rgba(255,255,255,0)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
}

/** The average color of a picture, as "r, g, b" (for the light it spills). */
let colorCanvas: HTMLCanvasElement | null = null;
export function averageColor(source: CanvasImageSource): string | null {
  colorCanvas ??= document.createElement('canvas');
  colorCanvas.width = 4;
  colorCanvas.height = 4;
  const ctx = colorCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(source, 0, 0, 4, 4);
    const data = ctx.getImageData(0, 0, 4, 4).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]!;
      g += data[i + 1]!;
      b += data[i + 2]!;
    }
    const n = data.length / 4;
    // Brightened a little: a screen's light is lighter than its average pixel.
    const lift = (v: number) => Math.round(Math.min(255, (v / n) * 1.2 + 20));
    return `${lift(r)}, ${lift(g)}, ${lift(b)}`;
  } catch {
    return null;
  }
}

/** How big the spilled light is, as a share of the screen's size. */
export const GLOW_REACH = 0.35;

/**
 * Draws a screen onto `ctx`, whose origin is the screen's anchor and whose units are
 * pixels (`unit` pixels per design unit): the light it spills, then its device (if any)
 * with the clip in its screen and the reflection, all stretched onto its corners.
 */
export function drawScreen(
  ctx: CanvasRenderingContext2D,
  screen: ScreenElement,
  unit: number,
  source: CanvasImageSource | undefined,
  /** Timeline time, for the right mask of a cut-out reaction. */
  time = 0,
  /** The picture with a cut-out reaction's masks (a scene's: its character's). */
  maskImage?: CanvasImageSource,
  /** A scene's picture. */
  sceneImage?: CanvasImageSource,
): void {
  const scene = screen.scene;
  if (!scene) {
    drawClipScreen(ctx, screen, unit, source, time, maskImage);
    return;
  }
  // The scene, the clip in its window, then the character cut out of the scene in front.
  const w = scene.width * unit;
  const h = scene.height * unit;
  if (sceneImage) ctx.drawImage(sceneImage, -w / 2, -h / 2, w, h);
  drawClipScreen(ctx, screen, unit, source, time);
  if (sceneImage && screen.mask && maskImage) {
    const t = ctx.getTransform();
    const pixels = Math.hypot(t.a, t.b) || 1;
    drawMaskedPicture(ctx, sceneImage, maskImage, screen.mask, -w / 2, -h / 2, w, h, pixels);
  }
}

function drawClipScreen(
  ctx: CanvasRenderingContext2D,
  screen: ScreenElement,
  unit: number,
  source: CanvasImageSource | undefined,
  time = 0,
  maskImage?: CanvasImageSource,
): void {
  const media = screen.media;
  const reaction = screen.reaction ?? null;
  const shown = media && source ? { media, source } : null;
  const device = deviceOf(screen);
  // An empty bare screen isn't exported; an empty device is, with its screen off.
  if (!shown && !device) return;
  const corners = screen.corners.map((p) => ({ x: p.x * unit, y: p.y * unit })) as Corners;
  const bounds = screenBounds(corners);
  const layout = screenLayout(screen);

  if (shown && screen.glow > 0 && !reaction) {
    const color = averageColor(shown.source);
    if (color) {
      // From the screen only (not a device's body).
      const m = squareToQuad(corners);
      const r = layout.screen;
      const glowing = [
        mapPoint(m, r.x, r.y),
        mapPoint(m, r.x + r.w, r.y),
        mapPoint(m, r.x + r.w, r.y + r.h),
        mapPoint(m, r.x, r.y + r.h),
      ];
      const across = screenBounds(glowing as Corners);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.shadowColor = `rgba(${color}, ${Math.min(1, screen.glow)})`;
      ctx.shadowBlur = Math.max(across.width, across.height) * GLOW_REACH;
      ctx.fillStyle = `rgb(${color})`;
      ctx.beginPath();
      glowing.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Everything on a flat canvas about as big as it's shown, then stretched onto the corners.
  const scale = ctx.getTransform();
  const pixels = Math.hypot(scale.a, scale.b) || 1;
  const width = Math.max(2, Math.min(2048, Math.round(bounds.width * pixels)));
  const height = Math.max(2, Math.min(2048, Math.round(width / Math.max(0.05, layout.aspect))));
  const flat = document.createElement('canvas');
  flat.width = width;
  flat.height = height;
  const fc = flat.getContext('2d');
  if (!fc) return;
  fc.imageSmoothingQuality = 'high';
  if (device) {
    const shape = DEVICE_SHAPES[device];
    fc.save();
    fc.scale(width / shape.width, height / shape.height);
    drawDeviceBody(fc, device, screen.deviceColor);
    fc.restore();
  }
  const r = layout.screen;
  const box = { x: r.x * width, y: r.y * height, w: r.w * width, h: r.h * height };
  fc.save();
  fc.beginPath();
  roundRectPath(fc, box.x, box.y, box.w, box.h, r.r * width);
  fc.clip();
  if (shown) {
    const crop = screenCrop(screen, shown.media);
    // The frame's own size: export decodes clips smaller than the file.
    const size = sourceSize(shown.source);
    const sw = size.width || shown.media.width;
    const sh = size.height || shown.media.height;
    fc.drawImage(
      shown.source,
      crop.x * sw,
      crop.y * sh,
      crop.w * sw,
      crop.h * sh,
      box.x,
      box.y,
      box.w,
      box.h,
    );
    if (reaction?.kind === 'cutout' && screen.mask && maskImage) {
      // Only the character stays: the mask for this moment, the same part as the frame.
      const tile = maskTile(screen.mask, screenFileTime(screen, time));
      fc.globalCompositeOperation = 'destination-in';
      fc.drawImage(
        maskImage,
        tile.x + crop.x * tile.w,
        tile.y + crop.y * tile.h,
        crop.w * tile.w,
        crop.h * tile.h,
        box.x,
        box.y,
        box.w,
        box.h,
      );
      fc.globalCompositeOperation = 'source-over';
    }
    if (reaction && reaction.kind !== 'cutout' && reaction.borderWidth > 0) {
      // A border just inside the face-cam's edge (the clip keeps the outer half).
      const perUnit = width / Math.max(1, screenBounds(screen.corners).width);
      fc.lineWidth = reaction.borderWidth * perUnit * 2;
      fc.strokeStyle = reaction.borderColor;
      fc.beginPath();
      roundRectPath(fc, box.x, box.y, box.w, box.h, r.r * width);
      fc.stroke();
    }
    fc.translate(box.x, box.y);
    if (!reaction) drawGlare(fc, box.w, box.h, screen.glare);
  } else if (device) {
    fc.fillStyle = '#060607';
    fc.fillRect(box.x, box.y, box.w, box.h);
  }
  fc.restore();
  if (device && hasDeviceOverlay(device)) {
    const shape = DEVICE_SHAPES[device];
    fc.save();
    fc.scale(width / shape.width, height / shape.height);
    drawDeviceOverlay(fc, device);
    fc.restore();
  }
  const shadow = screenShadow(screen, Math.max(bounds.width, bounds.height));
  if (!shadow) {
    drawWarped(ctx, flat, corners);
  } else {
    // The stretched picture goes on its own layer first, then onto the design with the
    // shadow (each small triangle casting its own would darken the others).
    const pad = Math.ceil((shadow.blur * 2 + shadow.offset) * pixels) + 2;
    const layer = document.createElement('canvas');
    layer.width = Math.min(4096, Math.ceil(bounds.width * pixels) + pad * 2);
    layer.height = Math.min(4096, Math.ceil(bounds.height * pixels) + pad * 2);
    const lc = layer.getContext('2d');
    if (lc) {
      lc.imageSmoothingQuality = 'high';
      lc.setTransform(pixels, 0, 0, pixels, pad - bounds.left * pixels, pad - bounds.top * pixels);
      drawWarped(lc, flat, corners);
      ctx.save();
      // Canvas shadows are in pixels on the canvas, whatever the transform.
      ctx.shadowColor = `rgba(0, 0, 0, ${shadow.alpha})`;
      ctx.shadowBlur = shadow.blur * pixels;
      ctx.shadowOffsetY = shadow.offset * pixels;
      ctx.drawImage(
        layer,
        bounds.left - pad / pixels,
        bounds.top - pad / pixels,
        layer.width / pixels,
        layer.height / pixels,
      );
      ctx.restore();
      layer.width = layer.height = 0;
    }
  }
  flat.width = flat.height = 0;
}

/**
 * The shadow under a screen or device that's `size` across (in the units it's drawn in):
 * its blur, how far down it falls, and how dark it is. Null for none.
 */
export function screenShadow(screen: Pick<ScreenElement, 'shadow'>, size: number) {
  const strength = Math.max(0, Math.min(1, screen.shadow ?? 0));
  if (strength <= 0 || size <= 0) return null;
  return { blur: size * 0.05, offset: size * 0.025, alpha: 0.35 + strength * 0.45 };
}

/**
 * Draws all of `image` stretched onto the corners. Canvas can only draw with flat
 * (affine) transforms, so the screen is cut into a grid of small triangles, each drawn
 * with its own transform; at this size the bend inside one triangle can't be seen.
 */
export function drawWarped(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  corners: Corners,
  steps = 16,
): void {
  const m = squareToQuad(corners);
  const W = image.width;
  const H = image.height;
  const grid: DesignPoint[][] = [];
  for (let j = 0; j <= steps; j++) {
    const row: DesignPoint[] = [];
    for (let i = 0; i <= steps; i++) row.push(mapPoint(m, i / steps, j / steps));
    grid.push(row);
  }
  // A pixel in the drawing's units: triangles overlap that much, so no hairline gaps
  // show between them.
  const t = ctx.getTransform();
  const bleed = 1 / (Math.hypot(t.a, t.b) || 1);

  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const u0 = (i / steps) * W;
      const u1 = ((i + 1) / steps) * W;
      const v0 = (j / steps) * H;
      const v1 = ((j + 1) / steps) * H;
      const d00 = grid[j]![i]!;
      const d10 = grid[j]![i + 1]!;
      const d01 = grid[j + 1]![i]!;
      const d11 = grid[j + 1]![i + 1]!;
      const cell = { x: u0, y: v0, w: u1 - u0, h: v1 - v0 };
      drawTriangle(ctx, image, cell, [u0, v0, d00], [u1, v0, d10], [u0, v1, d01], bleed);
      drawTriangle(ctx, image, cell, [u1, v0, d10], [u1, v1, d11], [u0, v1, d01], bleed);
    }
  }
}

type Vertex = [number, number, DesignPoint];

function drawTriangle(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  cell: { x: number; y: number; w: number; h: number },
  [x0, y0, p0]: Vertex,
  [x1, y1, p1]: Vertex,
  [x2, y2, p2]: Vertex,
  bleed: number,
): void {
  const denom = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(denom) < 1e-9) return;
  const a = ((p1.x - p0.x) * (y2 - y0) - (p2.x - p0.x) * (y1 - y0)) / denom;
  const c = ((p2.x - p0.x) * (x1 - x0) - (p1.x - p0.x) * (x2 - x0)) / denom;
  const b = ((p1.y - p0.y) * (y2 - y0) - (p2.y - p0.y) * (y1 - y0)) / denom;
  const d = ((p2.y - p0.y) * (x1 - x0) - (p1.y - p0.y) * (x2 - x0)) / denom;
  const e = p0.x - a * x0 - c * y0;
  const f = p0.y - b * x0 - d * y0;

  // The triangle with every side pushed out by the bleed, so neighbours overlap along
  // the whole shared side (anti-aliased edges would otherwise let the picture behind
  // show through as hairlines).
  const [q0, q1, q2] = growTriangle(p0, p1, p2, bleed);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(q0.x, q0.y);
  ctx.lineTo(q1.x, q1.y);
  ctx.lineTo(q2.x, q2.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  // Only this cell of the picture (and a pixel around it), not the whole picture.
  const sx = Math.max(0, Math.floor(cell.x - 2));
  const sy = Math.max(0, Math.floor(cell.y - 2));
  const sw = Math.min(image.width - sx, Math.ceil(cell.w + 4));
  const sh = Math.min(image.height - sy, Math.ceil(cell.h + 4));
  if (sw > 0 && sh > 0) ctx.drawImage(image, sx, sy, sw, sh, sx, sy, sw, sh);
  ctx.restore();
}

/**
 * The triangle with each side moved outward by `d`, its corners where the moved sides
 * meet (no further than 4·d from the old corner, for very sharp corners).
 */
export function growTriangle(
  p0: DesignPoint,
  p1: DesignPoint,
  p2: DesignPoint,
  d: number,
): [DesignPoint, DesignPoint, DesignPoint] {
  const pts = [p0, p1, p2];
  // Outward is to the right of each side for clockwise points, to the left otherwise.
  const turn = cross(p0, p1, p2) > 0 ? 1 : -1;
  const normal = (a: DesignPoint, b: DesignPoint) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (turn * (b.y - a.y)) / len, y: (turn * -(b.x - a.x)) / len };
  };
  return pts.map((p, i) => {
    const prev = pts[(i + 2) % 3]!;
    const next = pts[(i + 1) % 3]!;
    const n1 = normal(prev, p);
    const n2 = normal(p, next);
    const k = 1 + n1.x * n2.x + n1.y * n2.y;
    let mx = (n1.x + n2.x) / Math.max(k, 1e-6);
    let my = (n1.y + n2.y) / Math.max(k, 1e-6);
    const len = Math.hypot(mx, my);
    if (len > 4) {
      mx = (mx / len) * 4;
      my = (my / len) * 4;
    }
    return { x: p.x + mx * d, y: p.y + my * d };
  }) as [DesignPoint, DesignPoint, DesignPoint];
}
