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

export type StickerMotion = 'none' | 'bounce' | 'wiggle' | 'pulse' | 'shake' | 'pop' | 'talk';

export const MOTIONS: ReadonlyArray<{ value: StickerMotion; label: string }> = [
  { value: 'none', label: 'Still' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'wiggle', label: 'Wiggle' },
  { value: 'pulse', label: 'Pulse' },
  { value: 'shake', label: 'Shake' },
  { value: 'pop', label: 'Pop in' },
  { value: 'talk', label: 'Talk' },
];

/** Movements that follow the sound (only for a sticker with sound). */
export const SOUND_MOTIONS: ReadonlySet<StickerMotion> = new Set(['talk']);

/** One round of each movement, in seconds; a moving sticker plays it over and over. */
export const MOTION_SECONDS: Record<StickerMotion, number> = {
  none: 1,
  bounce: 0.8,
  wiggle: 1,
  pulse: 1,
  shake: 0.6,
  pop: 1.6,
  talk: 1,
};

export interface StickerLook {
  /** Sticker outline width, as a share of the side (0 = none). */
  outline: number;
  outlineColor: string;
  caption: string;
  captionAt: 'top' | 'bottom';
  /** Plain letters, or the words in a speech or thought bubble above the picture. */
  captionStyle: CaptionStyle;
  captionColor: string;
  motion: StickerMotion;
}

export type CaptionStyle = 'plain' | 'speech' | 'thought';

export const CAPTION_STYLES: ReadonlyArray<{ value: CaptionStyle; label: string }> = [
  { value: 'plain', label: 'Letters' },
  { value: 'speech', label: 'Speech bubble' },
  { value: 'thought', label: 'Thought' },
];

export const START_LOOK: StickerLook = {
  outline: 0.025,
  outlineColor: '#ffffff',
  caption: '',
  captionAt: 'bottom',
  captionStyle: 'plain',
  captionColor: '#ffffff',
  motion: 'none',
};

export const CAPTION_FONT = 'Bangers';
/** Bangers has only Latin letters: Hindi (Devanagari) falls through to Baloo 2. */
export const HINDI_FONT = 'Baloo 2';
/** The caption font list for canvas text. */
export const CAPTION_STACK = `${CAPTION_FONT}, "${HINDI_FONT}", Impact, sans-serif`;

export interface Pose {
  dx: number;
  dy: number;
  scale: number;
  /** Degrees. */
  rotate: number;
  /** 0–1: taller and narrower, like a mouth opening (the Talk movement). */
  squash: number;
}

const STILL: Pose = { dx: 0, dy: 0, scale: 1, rotate: 0, squash: 0 };

/**
 * Where the sticker is `t` seconds in (shares of the side for dx/dy). Every movement
 * starts and ends at rest, so it loops without a jump. `level` (0–1) is how loud the
 * sound is at that moment, for Talk.
 */
export function poseAt(motion: StickerMotion, t: number, level = 0): Pose {
  const length = MOTION_SECONDS[motion];
  const p = (((t % length) + length) % length) / length;
  const wave = Math.sin(2 * Math.PI * p);
  switch (motion) {
    case 'bounce': {
      const up = Math.sin(Math.PI * p);
      return { ...STILL, dy: -0.08 * up * up };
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
    case 'talk': {
      const open = Math.min(1, Math.max(0, level));
      return { ...STILL, dy: -0.025 * open, squash: open };
    }
    default:
      return STILL;
  }
}

/**
 * How loud a sound is at each of `frames` moments `1 / fps` apart (0–1): the loudness
 * of each moment against the loudest, rising fast and falling a little slower, so a
 * talking sticker opens with each word and doesn't flicker.
 */
export function loudness(
  channels: Float32Array[],
  sampleRate: number,
  fps: number,
  frames: number,
): number[] {
  const step = sampleRate / fps;
  const raw: number[] = [];
  for (let f = 0; f < frames; f++) {
    const from = Math.floor(f * step);
    const to = Math.min(channels[0]?.length ?? 0, Math.floor((f + 1) * step));
    let sum = 0;
    let count = 0;
    for (const data of channels) {
      for (let i = from; i < to; i++) sum += data[i]! * data[i]!;
      count += Math.max(0, to - from);
    }
    raw.push(count ? Math.sqrt(sum / count) : 0);
  }
  const loudest = Math.max(...raw, 1e-6);
  // Quiet hiss stays shut.
  const gate = 0.08;
  const out: number[] = [];
  let level = 0;
  for (const r of raw) {
    const target = Math.max(0, (r / loudest - gate) / (1 - gate));
    level = target > level ? target : level * 0.6 + target * 0.4;
    out.push(Math.min(1, level));
  }
  return out;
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
/** Space for a speech or thought bubble, as a share of the side. */
const BUBBLE_BAND = 0.36;
/** Gap around the picture, so a movement doesn't push it off the edge. */
const MARGIN = 0.06;

/** The box the picture is drawn into on a square of `side`. */
export function pictureBox(
  pictureRatio: number,
  side: number,
  look: Pick<StickerLook, 'outline' | 'caption' | 'captionAt' | 'captionStyle'>,
) {
  const pad = (MARGIN + look.outline) * side;
  const words = look.caption.trim() !== '';
  if (words && look.captionStyle !== 'plain') {
    // The bubble goes across the top; the picture sits under it.
    const top = BUBBLE_BAND * side;
    const roomW = side - 2 * pad;
    const roomH = side - top - pad;
    const w = Math.min(roomW, roomH * pictureRatio);
    const h = w / pictureRatio;
    return { x: (side - w) / 2, y: top + (roomH - h) / 2, w, h };
  }
  const band = words ? CAPTION_BAND * side : 0;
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
  level = 0,
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, side, side);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, side, side);
  }
  const pose = poseAt(look.motion, t, level);
  ctx.translate(side / 2 + pose.dx * side, side / 2 + pose.dy * side);
  ctx.rotate((pose.rotate * Math.PI) / 180);
  ctx.scale(pose.scale, pose.scale);
  ctx.translate(-side / 2, -side / 2);

  const box = pictureBox(pictureRatio, side, look);
  const t0 = look.outline * side;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  if (pose.squash > 0) {
    // Stretches up from the picture's feet, like a mouth opening.
    const footX = box.x + box.w / 2;
    const footY = box.y + box.h + t0;
    ctx.translate(footX, footY);
    ctx.scale(1 - 0.06 * pose.squash, 1 + 0.12 * pose.squash);
    ctx.translate(-footX, -footY);
  }
  ctx.drawImage(art, box.x - t0, box.y - t0, box.w + 2 * t0, box.h + 2 * t0);
  ctx.restore();
  if (look.captionStyle === 'plain') drawCaption(ctx, side, look, box);
  else drawBubble(ctx, side, look, box);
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
  ctx.font = `${size}px ${CAPTION_STACK}`;
  const measured = ctx.measureText(text).width;
  if (measured > width) size = Math.max(side * 0.06, (size * width) / measured);
  ctx.font = `${size}px ${CAPTION_STACK}`;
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

/** Splits words into lines no wider than `width` (at the context's font). */
export function wrapWords(
  text: string,
  width: number,
  measure: (line: string) => number,
): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The caption in a comic bubble across the top: a rounded speech balloon with a
 * pointed tail, or a cloud with little circles trailing down for a thought.
 */
function drawBubble(
  ctx: CanvasRenderingContext2D,
  side: number,
  look: StickerLook,
  box: { x: number; y: number; w: number; h: number },
): void {
  const text = look.caption.trim();
  if (!text) return;
  const left = side * 0.05;
  // A cloud's bumps stick out past its middle, so it starts a little lower.
  const top = side * (look.captionStyle === 'thought' ? 0.05 : 0.03);
  const width = side * 0.9;
  const height = side * (BUBBLE_BAND - 0.1);
  const room = width * 0.8;
  // The biggest letters whose lines fit in the bubble.
  let size = side * 0.11;
  let lines: string[] = [];
  for (; size > side * 0.04; size *= 0.92) {
    ctx.font = `${size}px ${CAPTION_STACK}`;
    lines = wrapWords(text, room, (l) => ctx.measureText(l).width);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length * size * 1.05 <= height * 0.8 && widest <= room) break;
  }
  const line = Math.max(3, side * 0.012);
  const cx = left + width / 2;
  const cy = top + height / 2;
  const tipX = Math.min(box.x + box.w * 0.55, cx + width * 0.1);
  const tipY = Math.min(box.y + box.h * 0.12, top + height + side * 0.08);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = line;
  ctx.strokeStyle = '#111111';
  ctx.fillStyle = '#ffffff';
  if (look.captionStyle === 'speech') {
    const r = Math.min(height / 2, side * 0.08);
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, r);
    // The tail, joined to the balloon.
    ctx.moveTo(cx - side * 0.05, top + height - line);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(cx + side * 0.04, top + height - line);
    ctx.fill();
    ctx.stroke();
    // Hide the balloon's edge where the tail joins.
    ctx.beginPath();
    ctx.moveTo(cx - side * 0.05 + line, top + height - line * 1.5);
    ctx.lineTo(cx + side * 0.04 - line, top + height - line * 1.5);
    ctx.lineTo(tipX, tipY - line * 2.5);
    ctx.fill();
  } else {
    // A cloud: an ellipse with bumps all round, then circles trailing to the picture.
    const bumps = 11;
    ctx.beginPath();
    for (let i = 0; i < bumps; i++) {
      const a = (i / bumps) * Math.PI * 2;
      const bx = cx + Math.cos(a) * width * 0.4;
      const by = cy + Math.sin(a) * height * 0.3;
      const br = side * 0.06;
      ctx.moveTo(bx + br, by);
      ctx.arc(bx, by, br, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy, width * 0.42, height * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [k, r] of [
      [0.45, 0.028],
      [0.8, 0.017],
    ] as const) {
      ctx.beginPath();
      ctx.arc(
        cx + (tipX - cx) * k,
        top + height + (tipY - top - height) * k,
        side * r,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.font = `${size}px ${CAPTION_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111111';
  const first = cy - ((lines.length - 1) * size * 1.05) / 2;
  lines.forEach((l, i) => ctx.fillText(l, cx, first + i * size * 1.05, room));
  ctx.restore();
}
