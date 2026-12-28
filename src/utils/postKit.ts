/**
 * What every kind of card (posts and chats) is drawn with: fonts, colors, line breaking,
 * profile pictures, badges and icons. Lengths are in design units.
 */
import type { PostTheme, PostVerified } from '@/types';
import { sourceSize } from './media';

export interface PostColors {
  bg: string;
  text: string;
  muted: string;
  line: string;
  link: string;
}

export const POST_THEMES: Record<PostTheme, PostColors> = {
  light: { bg: '#ffffff', text: '#0f1419', muted: '#536471', line: '#cfd9de', link: '#1d9bf0' },
  dim: { bg: '#15202b', text: '#f7f9f9', muted: '#8b98a5', line: '#38444d', link: '#1d9bf0' },
  dark: { bg: '#000000', text: '#e7e9ea', muted: '#71767b', line: '#2f3336', link: '#1d9bf0' },
};

export const VERIFIED_COLORS: Record<Exclude<PostVerified, 'none'>, string> = {
  blue: '#1d9bf0',
  gold: '#e2b719',
  gray: '#829aab',
};

const FAMILY =
  '"Inter", system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
export const cssFont = (weight: number, size: number) => `${weight} ${size}px ${FAMILY}`;

/** The fonts a post uses (to load before measuring or exporting). */
export const POST_FONTS = [cssFont(400, 64), cssFont(700, 64)];

export interface Run {
  text: string;
  /** From the line's start. */
  x: number;
  link: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;
export function measurer(): CanvasRenderingContext2D {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

/** Splits text into user-perceived characters (keeps emoji whole). */
export function characters(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
  }
  return Array.from(text);
}

/** "#tag," → ["#tag", ","]: hashtags, mentions and links are blue, punctuation after isn't. */
export function splitWord(word: string): Array<{ text: string; link: boolean }> {
  const tag = /^([#@＃][\p{L}\p{N}_]+)(.*)$/u.exec(word);
  if (tag) {
    return [{ text: tag[1]!, link: true }, ...(tag[2] ? [{ text: tag[2], link: false }] : [])];
  }
  if (/^(https?:\/\/|www\.)\S+/i.test(word)) return [{ text: word, link: true }];
  return [{ text: word, link: false }];
}

/**
 * Breaks the post text into lines no wider than `maxWidth`. `indent` leaves room at the
 * start of the first line (for a name written before the text).
 */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  indent = 0,
): Run[][] {
  const lines: Run[][] = [];
  for (const paragraph of text.split('\n')) {
    let line: Run[] = [];
    let x = lines.length === 0 ? indent : 0;
    let space = 0;
    const newLine = () => {
      lines.push(line);
      line = [];
      x = 0;
      space = 0;
    };
    const place = (piece: string, link: boolean, width: number) => {
      const last = line[line.length - 1];
      // Same color as the previous piece and no gap: one run (keeps letter pairs kerned).
      if (last && last.link === link && space === 0) last.text += piece;
      else line.push({ text: piece, x: x + space, link });
      x += space + width;
      space = 0;
    };

    for (const token of paragraph.match(/\s+|\S+/g) ?? []) {
      if (/^\s/.test(token)) {
        if (line.length > 0) space += ctx.measureText(token).width;
        continue;
      }
      const parts = splitWord(token);
      const width = ctx.measureText(token).width;
      if (x > 0 && x + space + width > maxWidth) newLine();
      if (width <= maxWidth) {
        for (const part of parts) place(part.text, part.link, ctx.measureText(part.text).width);
        continue;
      }
      // A word longer than a whole line: break it anywhere.
      for (const part of parts) {
        for (const ch of characters(part.text)) {
          const w = ctx.measureText(ch).width;
          if (x > 0 && x + space + w > maxWidth) newLine();
          place(ch, part.link, w);
        }
      }
    }
    lines.push(line);
  }
  // No empty lines at the end (or start) of the post.
  while (lines.length > 0 && lines[lines.length - 1]!.length === 0) lines.pop();
  while (indent === 0 && lines.length > 0 && lines[0]!.length === 0) lines.shift();
  return lines;
}

/** `text` shortened with "…" to fit `maxWidth`. */
export function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = characters(text);
  while (chars.length > 0 && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

export const ICONS = {
  reply: ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z'],
  repost: [
    'm2 9 3-3 3 3',
    'M13 18H7a2 2 0 0 1-2-2V6',
    'm22 15-3 3-3-3',
    'M11 6h6a2 2 0 0 1 2 2v10',
  ],
  like: [
    'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z',
  ],
  comment: ['M7.9 20A9 9 0 1 0 4 16.1L2 22Z'],
  send: ['m22 2-7 20-4-9-9-4Z', 'M22 2 11 13'],
  share: ['m15 17 5-5-5-5', 'M4 18v-2a4 4 0 0 1 4-4h12'],
  back: ['m15 18-6-6 6-6'],
  video: [
    'm16 13 5.2 3.5a.5.5 0 0 0 .8-.4V7.9a.5.5 0 0 0-.8-.4L16 10.5',
    'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
  ],
  phone: [
    'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
  ],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M12 16v-4', 'M12 8h.01'],
  plus: ['M5 12h14', 'M12 5v14'],
  mic: [
    'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z',
    'M19 10v2a7 7 0 0 1-14 0v-2',
    'M12 19v3',
  ],
  more: ['M12 12h.01', 'M19 12h.01', 'M5 12h.01'],
  save: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'],
} as const;

let iconPaths: Record<keyof typeof ICONS, Path2D[]> | null = null;
const getIcons = () =>
  (iconPaths ??= Object.fromEntries(
    Object.entries(ICONS).map(([k, ds]) => [k, ds.map((d) => new Path2D(d))]),
  ) as Record<keyof typeof ICONS, Path2D[]>);

export type IconName = keyof typeof ICONS;

export type Ctx = CanvasRenderingContext2D;

export function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Draws `image` to cover the box (centred crop), like CSS object-fit: cover. */
export function drawCover(
  ctx: Ctx,
  image: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const { width: iw, height: ih } = sourceSize(image);
  if (iw <= 0 || ih <= 0) return;
  const k = Math.max(w / iw, h / ih);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/** A round badge with wavy edges and a check mark. */
export function drawBadge(ctx: Ctx, cx: number, cy: number, size: number, color: string) {
  const r = size / 2;
  ctx.beginPath();
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const rr = r * (0.9 + 0.1 * Math.cos(a * 8));
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 0.36 * r, cy + 0.02 * r);
  ctx.lineTo(cx - 0.1 * r, cy + 0.28 * r);
  ctx.lineTo(cx + 0.38 * r, cy - 0.24 * r);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.19 * r;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export function drawIcon(
  ctx: Ctx,
  name: keyof typeof ICONS,
  x: number,
  cy: number,
  size: number,
  color: string,
  filled = false,
) {
  ctx.save();
  ctx.translate(x, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = color;
  for (const path of getIcons()[name]) {
    if (filled) ctx.fill(path);
    ctx.stroke(path);
  }
  ctx.restore();
}

/** A round profile picture, or the name's first letter on gray. */
export function drawAvatar(
  ctx: Ctx,
  image: CanvasImageSource | null | undefined,
  name: string,
  x: number,
  y: number,
  size: number,
  c: PostColors,
) {
  const r = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.clip();
  if (image) {
    drawCover(ctx, image, x, y, size, size);
  } else {
    ctx.fillStyle = c.muted;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = c.bg;
    ctx.font = cssFont(700, size * 0.45);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(characters(name.trim() || '?')[0]!.toUpperCase(), x + r, y + r);
  }
  ctx.restore();
}

/** A picture covering a box, or a gray box while it loads. */
export function drawPicture(
  ctx: Ctx,
  image: CanvasImageSource | null | undefined,
  b: Box,
  c: PostColors,
) {
  if (image) drawCover(ctx, image, b.x, b.y, b.w, b.h);
  else {
    ctx.fillStyle = c.line;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}
