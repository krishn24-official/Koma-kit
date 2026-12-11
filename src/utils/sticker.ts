/**
 * Sticker maker drawing: the picture (often a cut-out) with a sticker outline, a caption
 * and a little movement, on a 512 × 512 square, as WhatsApp stickers are.
 */

/** WhatsApp stickers are 512 × 512. */
export const STICKER_SIDE = 512;
/** WhatsApp's largest sticker files. */
export const STILL_MAX_BYTES = 100 * 1024;
export const MOVING_MAX_BYTES = 500 * 1024;
/** Longest sound for a sound sticker clip, and the length it starts at. */
export const SOUND_MAX_SECONDS = 10;
export const SOUND_START_SECONDS = 3;

export type StickerMotion = 'none' | 'bounce' | 'wiggle' | 'pulse' | 'shake' | 'pop';

export const MOTIONS: ReadonlyArray<{ value: StickerMotion; label: string }> = [
  { value: 'none', label: 'Still' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'wiggle', label: 'Wiggle' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'shake', label: 'Shake' },
  { value: 'pop', label: 'Pop in' },
];

/** One round of each movement, in seconds; a moving sticker plays it over and over. */
export const MOTION_SECONDS: Record<StickerMotion, number> = {
  none: 1,
  bounce: 0.8,
  wiggle: 1,
  pulse: 1,
  shake: 0.6,
  pop: 1.6,
};

export interface StickerLook {
  /** Sticker outline width, as a share of the side (0 = none). */
  outline: number;
  outlineColor: string;
  caption: string;
  captionAt: 'top' | 'bottom';
  captionColor: string;
  motion: StickerMotion;
}

export const START_LOOK: StickerLook = {
  outline: 0.025,
  outlineColor: '#ffffff',
  caption: '',
  captionAt: 'bottom',
  captionColor: '#ffffff',
  motion: 'none',
};

export const CAPTION_FONT = 'Bangers';

export interface Pose {
  dx: number;
  dy: number;
  scale: number;
  /** Degrees. */
  rotate: number;
}

const STILL: Pose = { dx: 0, dy: 0, scale: 1, rotate: 0 };

/**
 * Where the sticker is `t` seconds in (shares of the side for dx/dy). Every movement
 * starts and ends at rest, so it loops without a jump.
 */
export function poseAt(motion: StickerMotion, t: number): Pose {
  const length = MOTION_SECONDS[motion];
  const p = (((t % length) + length) % length) / length;
  const wave = Math.sin(2 * Math.PI * p);
  switch (motion) {
    case 'bounce': {
      const up = Math.sin(Math.PI * p);
      return { dx: 0, dy: -0.08 * up * up, scale: 1, rotate: 0 };
    }
    case 'wiggle':
      return { ...STILL, rotate: 9 * wave };
    case 'pulse':
      return { ...STILL, scale: 1 + 0.07 * (1 - Math.cos(2 * Math.PI * p)) * 0.5 };
    case 'shake':
      return { ...STILL, dx: 0.035 * Math.sin(2 * Math.PI * 3 * p) * Math.sin(Math.PI * p) };
    case 'pop': {
      // Grows in with a little overshoot, stays, then shrinks away at the very end.
      const grow = Math.min(1, p / 0.25);
      const overshoot = 1 + 0.18 * Math.sin(Math.PI * grow) * (grow > 0.5 ? 1 : 0.4);
      const away = p > 0.92 ? 1 - (p - 0.92) / 0.08 : 1;
      return { ...STILL, scale: Math.max(0.001, easeOut(grow) * overshoot * away) };
    }
    default:
      return STILL;
  }
}

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

/** Frame count and each frame's length for one round of the movement at `fps`. */
export function loopFrames(motion: StickerMotion, fps: number): { count: number; ms: number } {
  const count = Math.max(1, Math.round(MOTION_SECONDS[motion] * fps));
  return { count, ms: (MOTION_SECONDS[motion] * 1000) / count };
}

/** The part of a picture that isn't see-through, or null if it all is. */
export function solidBounds(
  alpha: (x: number, y: number) => number,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number } | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** The picture cut down to its solid part (a cut-out has wide see-through edges). */
export function trimPicture(source: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  // Found on a small copy, then used on the full one.
  const k = Math.min(1, 256 / Math.max(width, height));
  const sw = Math.max(1, Math.round(width * k));
  const sh = Math.max(1, Math.round(height * k));
  const small = document.createElement('canvas');
  small.width = sw;
  small.height = sh;
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(source, 0, 0, sw, sh);
  const data = sctx.getImageData(0, 0, sw, sh).data;
  const box = solidBounds((x, y) => data[(y * sw + x) * 4 + 3]!, sw, sh) ?? {
    x: 0,
    y: 0,
    w: sw,
    h: sh,
  };
  const x = Math.max(0, Math.floor((box.x - 1) / k));
  const y = Math.max(0, Math.floor((box.y - 1) / k));
  const w = Math.min(width - x, Math.ceil((box.w + 2) / k));
  const h = Math.min(height - y, Math.ceil((box.h + 2) / k));
  const out = document.createElement('canvas');
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  out.getContext('2d')!.drawImage(source, x, y, w, h, 0, 0, w, h);
  return out;
}

/** Space for the caption, as a share of the side. */
const CAPTION_BAND = 0.2;
/** Gap around the picture, so a movement doesn't push it off the edge. */
const MARGIN = 0.06;

/** The box the picture is drawn into on a square of `side`. */
export function pictureBox(
  pictureRatio: number,
  side: number,
  look: Pick<StickerLook, 'outline' | 'caption' | 'captionAt'>,
) {
  const pad = (MARGIN + look.outline) * side;
  const band = look.caption.trim() ? CAPTION_BAND * side : 0;
  const roomW = side - 2 * pad;
  const roomH = side - 2 * pad - band * 0.75;
  const w = Math.min(roomW, roomH * pictureRatio);
  const h = w / pictureRatio;
  const x = (side - w) / 2;
  const top = look.captionAt === 'top' ? pad + band * 0.75 : pad;
  const y = top + (roomH - h) / 2;
  return { x, y, w, h };
}

/**
 * The picture with its outline, for a box `w` × `h`: the outline is the picture's shape
 * filled with the colour, drawn around it in a ring of offsets, so it follows a cut-out.
 */
export function outlinedPicture(
  picture: HTMLCanvasElement,
  w: number,
  h: number,
  thickness: number,
  color: string,
): HTMLCanvasElement {
  const t = Math.max(0, thickness);
  const out = document.createElement('canvas');
  out.width = Math.ceil(w + 2 * t);
  out.height = Math.ceil(h + 2 * t);
  const ctx = out.getContext('2d')!;
  if (t > 0) {
    const shape = document.createElement('canvas');
    shape.width = out.width;
    shape.height = out.height;
    const sctx = shape.getContext('2d')!;
    sctx.drawImage(picture, t, t, w, h);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, shape.width, shape.height);
    const steps = 24;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      ctx.drawImage(shape, Math.cos(a) * t, Math.sin(a) * t);
    }
    // Fill tiny gaps between the ring's copies.
    ctx.drawImage(shape, 0, 0);
    shape.width = shape.height = 0;
  }
  ctx.drawImage(picture, t, t, w, h);
  return out;
}

/**
 * Draws one frame of the sticker on `ctx` (a square of `side`), `t` seconds into its
 * movement. `art` is the outlined picture for that side (from `outlinedPicture`).
 * `background` fills the square first (null keeps it see-through).
 */
export function drawStickerFrame(
  ctx: CanvasRenderingContext2D,
  side: number,
  art: HTMLCanvasElement,
  pictureRatio: number,
  look: StickerLook,
  t: number,
  background: string | null,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, side, side);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, side, side);
  }
  const pose = poseAt(look.motion, t);
  ctx.translate(side / 2 + pose.dx * side, side / 2 + pose.dy * side);
  ctx.rotate((pose.rotate * Math.PI) / 180);
  ctx.scale(pose.scale, pose.scale);
  ctx.translate(-side / 2, -side / 2);

  const box = pictureBox(pictureRatio, side, look);
  const t0 = look.outline * side;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(art, box.x - t0, box.y - t0, box.w + 2 * t0, box.h + 2 * t0);
  drawCaption(ctx, side, look, box);
  ctx.restore();
}

/** The caption: big comic letters with a thick dark edge, shrunk to fit on one line. */
function drawCaption(
  ctx: CanvasRenderingContext2D,
  side: number,
  look: StickerLook,
  box: { y: number; h: number },
): void {
  const text = look.caption.trim();
  if (!text) return;
  const width = side * 0.9;
  let size = side * 0.15;
  ctx.font = `${size}px ${CAPTION_FONT}, Impact, sans-serif`;
  const measured = ctx.measureText(text).width;
  if (measured > width) size = Math.max(side * 0.06, (size * width) / measured);
  ctx.font = `${size}px ${CAPTION_FONT}, Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y =
    look.captionAt === 'top'
      ? Math.max(size * 0.6, box.y - size * 0.35)
      : Math.min(side - size * 0.6, box.y + box.h + size * 0.35);
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = '#111111';
  ctx.strokeText(text, side / 2, y, width);
  ctx.fillStyle = look.captionColor;
  ctx.fillText(text, side / 2, y, width);
}
