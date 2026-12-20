/**
 * Post cards: layout and drawing, shared by the preview (drawn on a canvas too) and the
 * download, so both always match. Lengths are in design units; the font size of the post
 * text (`fontSize`, F below) sets every other size.
 *
 * Line breaks are worked out once, in design units, so the preview and a download at
 * any size break the lines in the same places.
 */
import type { PostElement, PostPicture, PostTheme, PostVerified } from '@/types';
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
const cssFont = (weight: number, size: number) => `${weight} ${size}px ${FAMILY}`;

/** The fonts a post uses (to load before measuring or exporting). */
export const POST_FONTS = [cssFont(400, 64), cssFont(700, 64)];

/** All the text a post shows (so fonts load the letters it needs). */
export const postText = (post: PostElement): string =>
  [
    post.name,
    post.handle,
    post.text,
    post.date,
    post.views,
    post.replies,
    post.reposts,
    post.likes,
    post.quote?.name ?? '',
    post.quote?.handle ?? '',
    post.quote?.text ?? '',
    post.quote?.date ?? '',
  ].join(' ');

/** Most pictures a post shows together (X's limit). */
export const MAX_POST_PHOTOS = 4;

/** Which picture of a card: its own, a grid photo (photo1–3) or the quoted post's. */
export type PostPictureKey =
  'avatar' | 'media' | 'photo1' | 'photo2' | 'photo3' | 'quoteAvatar' | 'quoteMedia';

/**
 * Every picture a card holds (not its clip), each with its key. Loading, saving, undo and
 * freeing pictures all go through this, so none is missed.
 */
export function postPictures(post: PostElement): Array<[PostPictureKey, PostPicture]> {
  const out: Array<[PostPictureKey, PostPicture]> = [];
  if (post.avatar) out.push(['avatar', post.avatar]);
  if (post.media) out.push(['media', post.media]);
  (post.photos ?? []).slice(0, MAX_POST_PHOTOS - 1).forEach((photo, i) => {
    out.push([`photo${i + 1}` as PostPictureKey, photo]);
  });
  if (post.quote?.avatar) out.push(['quoteAvatar', post.quote.avatar]);
  if (post.quote?.media) out.push(['quoteMedia', post.quote.media]);
  return out;
}

/** The card with each picture changed by `fn` (e.g. to clear or renew its address). */
export function mapPostPictures(
  post: PostElement,
  fn: (picture: PostPicture) => PostPicture,
): PostElement {
  const one = (p: PostPicture | null | undefined) => (p ? fn(p) : null);
  return {
    ...post,
    avatar: one(post.avatar),
    media: one(post.media),
    ...(post.photos ? { photos: post.photos.map(fn) } : {}),
    ...(post.quote
      ? { quote: { ...post.quote, avatar: one(post.quote.avatar), media: one(post.quote.media) } }
      : {}),
  };
}

// ─── Layout ─────────────────────────────────────────────────────────────────

interface Run {
  text: string;
  /** From the line's start. */
  x: number;
  link: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface QuoteLayout extends Box {
  r: number;
  avatar: Point & { size: number };
  name: Point & { size: number; text: string; width: number };
  badge: (Point & { size: number }) | null;
  /** "@handle · date", after the name. */
  handle: Point & { size: number; text: string };
  lines: Run[][];
  textTop: number;
  lineHeight: number;
  textSize: number;
  /** Its picture, across the bottom of the box. */
  media: Box | null;
}

/** Lines of a quoted post's text shown at most (the last ends in "…"). */
const QUOTE_LINES = 6;

/**
 * Where each of `n` photos goes in a w × h grid, like X: two side by side, three as one
 * tall and two stacked, four as two by two.
 */
export function photoTiles(
  n: number,
  x: number,
  y: number,
  w: number,
  h: number,
  gap: number,
): Box[] {
  const half = (w - gap) / 2;
  const halfH = (h - gap) / 2;
  if (n <= 1) return [{ x, y, w, h }];
  if (n === 2)
    return [
      { x, y, w: half, h },
      { x: x + half + gap, y, w: half, h },
    ];
  if (n === 3) {
    return [
      { x, y, w: half, h },
      { x: x + half + gap, y, w: half, h: halfH },
      { x: x + half + gap, y: y + halfH + gap, w: half, h: halfH },
    ];
  }
  return [
    { x, y, w: half, h: halfH },
    { x: x + half + gap, y, w: half, h: halfH },
    { x, y: y + halfH + gap, w: half, h: halfH },
    { x: x + half + gap, y: y + halfH + gap, w: half, h: halfH },
  ];
}

export interface PostLayout {
  width: number;
  height: number;
  pad: number;
  avatar: Point & { size: number };
  name: Point & { size: number; text: string; width: number };
  badge: (Point & { size: number }) | null;
  handle: Point & { size: number; text: string };
  /** Post text: the centre of the first line, then one line every `lineHeight`. */
  lines: Run[][];
  textTop: number;
  lineHeight: number;
  media: { x: number; y: number; w: number; h: number; r: number } | null;
  /** With several photos: each one's place inside `media` (the first is the main one). */
  tiles: Box[] | null;
  /** The quoted post's box. */
  quote: QuoteLayout | null;
  /** Date · views, centred on `y`. */
  meta: {
    y: number;
    size: number;
    runs: Array<{ text: string; x: number; strong: boolean }>;
  } | null;
  /** Separator line, then the counts row centred on `y`. */
  stats: { lineY: number; y: number; size: number } | null;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function measurer(): CanvasRenderingContext2D {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  return measureCtx;
}

/** Splits text into user-perceived characters (keeps emoji whole). */
function characters(text: string): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    return [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
  }
  return Array.from(text);
}

/** "#tag," → ["#tag", ","]: hashtags, mentions and links are blue, punctuation after isn't. */
function splitWord(word: string): Array<{ text: string; link: boolean }> {
  const tag = /^([#@＃][\p{L}\p{N}_]+)(.*)$/u.exec(word);
  if (tag) {
    return [{ text: tag[1]!, link: true }, ...(tag[2] ? [{ text: tag[2], link: false }] : [])];
  }
  if (/^(https?:\/\/|www\.)\S+/i.test(word)) return [{ text: word, link: true }];
  return [{ text: word, link: false }];
}

/** Breaks the post text into lines no wider than `maxWidth`. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): Run[][] {
  const lines: Run[][] = [];
  for (const paragraph of text.split('\n')) {
    let line: Run[] = [];
    let x = 0;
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
      if (line.length > 0 && x + space + width > maxWidth) newLine();
      if (width <= maxWidth) {
        for (const part of parts) place(part.text, part.link, ctx.measureText(part.text).width);
        continue;
      }
      // A word longer than a whole line: break it anywhere.
      for (const part of parts) {
        for (const ch of characters(part.text)) {
          const w = ctx.measureText(ch).width;
          if (line.length > 0 && x + space + w > maxWidth) newLine();
          place(ch, part.link, w);
        }
      }
    }
    lines.push(line);
  }
  // No empty lines at the end (or start) of the post.
  while (lines.length > 0 && lines[lines.length - 1]!.length === 0) lines.pop();
  while (lines.length > 0 && lines[0]!.length === 0) lines.shift();
  return lines;
}

/** `text` shortened with "…" to fit `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = characters(text);
  while (chars.length > 0 && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** Where everything in the card goes, in design units. */
export function postLayout(post: PostElement): PostLayout {
  const ctx = measurer();
  const F = post.fontSize;
  const W = post.width;
  const pad = 1.1 * F;
  const inner = W - pad * 2;

  const avatar = { x: pad, y: pad, size: 2.3 * F };
  const nameX = avatar.x + avatar.size + 0.65 * F;
  const nameSize = 0.95 * F;
  const badgeSize = 1.05 * F;
  const hasBadge = post.verified !== 'none';
  const room = W - pad - nameX;

  ctx.font = cssFont(700, nameSize);
  const nameText = fit(ctx, post.name || 'Name', room - (hasBadge ? badgeSize + 0.3 * F : 0));
  const nameWidth = ctx.measureText(nameText).width;
  const nameY = avatar.y + avatar.size * 0.3;

  const handleSize = 0.9 * F;
  ctx.font = cssFont(400, handleSize);
  const handleText = post.handle ? fit(ctx, `@${post.handle.replace(/^@+/, '')}`, room) : '';

  let y = avatar.y + avatar.size;

  ctx.font = cssFont(400, F);
  const lines = post.text.trim() ? wrapText(ctx, post.text, inner) : [];
  const lineHeight = 1.38 * F;
  const textTop = y + 0.75 * F;
  if (lines.length > 0) y = textTop + lines.length * lineHeight;

  let media: PostLayout['media'] = null;
  let tiles: PostLayout['tiles'] = null;
  // A clip takes the picture's place (the picture is its cover).
  const picture = post.clip ?? post.media;
  const count =
    post.clip || !post.media ? 0 : 1 + Math.min(MAX_POST_PHOTOS - 1, post.photos?.length ?? 0);
  if (picture && count > 1) {
    // Several photos: a 16:9 grid.
    const h = inner * 0.5625;
    media = { x: pad, y: y + 0.75 * F, w: inner, h, r: 0.9 * F };
    tiles = photoTiles(count, media.x, media.y, inner, h, 0.12 * F);
    y = media.y + h;
  } else if (picture) {
    const aspect = picture.height / Math.max(1, picture.width);
    const h = inner * Math.min(1.25, Math.max(0.35, aspect));
    media = { x: pad, y: y + 0.75 * F, w: inner, h, r: 0.9 * F };
    y = media.y + h;
  }

  let quote: QuoteLayout | null = null;
  if (post.quote) {
    quote = quoteLayout(ctx, post, pad, y + 0.75 * F, inner);
    y = quote.y + quote.h;
  }

  let meta: PostLayout['meta'] = null;
  const views = post.views.trim();
  const date = post.date.trim();
  if (date || views) {
    const size = 0.85 * F;
    const runs: NonNullable<PostLayout['meta']>['runs'] = [];
    let x = 0;
    const add = (text: string, strong: boolean) => {
      ctx.font = cssFont(strong ? 700 : 400, size);
      runs.push({ text, x, strong });
      x += ctx.measureText(text).width;
    };
    if (date) add(date, false);
    if (views) {
      if (date) add(' · ', false);
      add(views, true);
      add(' Views', false);
    }
    meta = { y: y + 0.95 * F + size * 0.6, size, runs };
    y = meta.y + size * 0.6;
  }

  let stats: PostLayout['stats'] = null;
  if (post.showStats) {
    const lineY = y + 0.85 * F;
    stats = { lineY, y: lineY + 1.35 * F, size: 0.85 * F };
    y = lineY + 2.7 * F;
  } else {
    y += 0.05 * F;
  }

  return {
    width: W,
    height: y + pad,
    pad,
    avatar,
    name: { x: nameX, y: nameY, size: nameSize, text: nameText, width: nameWidth },
    badge: hasBadge
      ? { x: nameX + nameWidth + 0.3 * F + badgeSize / 2, y: nameY, size: badgeSize }
      : null,
    handle: { x: nameX, y: avatar.y + avatar.size * 0.74, size: handleSize, text: handleText },
    lines,
    textTop,
    lineHeight,
    media,
    tiles,
    quote,
    meta,
    stats,
  };
}

/** The quoted post's box at (x, y), w wide: a small header, its text, its picture. */
function quoteLayout(
  ctx: CanvasRenderingContext2D,
  post: PostElement,
  x: number,
  y: number,
  w: number,
): QuoteLayout {
  const q = post.quote!;
  const F = post.fontSize;
  const qp = 0.75 * F;
  const inner = w - qp * 2;
  const avatar = { x: x + qp, y: y + qp, size: 1.3 * F };
  const midY = avatar.y + avatar.size / 2;
  const nameSize = 0.85 * F;
  const badgeSize = 0.9 * F;
  const nameX = avatar.x + avatar.size + 0.4 * F;
  const room = x + w - qp - nameX;

  ctx.font = cssFont(700, nameSize);
  const hasBadge = q.verified !== 'none';
  // The name gets up to 60% of the line; the handle and date the rest.
  const nameText = fit(ctx, q.name || 'Name', room * 0.6 - (hasBadge ? badgeSize + 0.25 * F : 0));
  const nameWidth = ctx.measureText(nameText).width;
  const afterName = nameX + nameWidth + (hasBadge ? 0.25 * F + badgeSize : 0) + 0.3 * F;

  const handleSize = 0.85 * F;
  ctx.font = cssFont(400, handleSize);
  const handlePart = q.handle ? `@${q.handle.replace(/^@+/, '')}` : '';
  const after = [handlePart, q.date.trim()].filter(Boolean).join(' · ');
  const handleText = after ? fit(ctx, after, x + w - qp - afterName) : '';

  let bottom = avatar.y + avatar.size;
  const textSize = 0.9 * F;
  const lineHeight = 1.35 * textSize;
  ctx.font = cssFont(400, textSize);
  let lines = q.text.trim() ? wrapText(ctx, q.text, inner) : [];
  if (lines.length > QUOTE_LINES) {
    lines = lines.slice(0, QUOTE_LINES);
    const last = lines[QUOTE_LINES - 1]!;
    const text = last.map((run) => run.text).join('');
    const start = last[0]?.x ?? 0;
    // Always ends in "…": shortened further only if it doesn't fit.
    lines[QUOTE_LINES - 1] = [{ text: fit(ctx, text + '…', inner - start), x: start, link: false }];
  }
  const textTop = bottom + 0.45 * F;
  if (lines.length > 0) bottom = textTop + lines.length * lineHeight;

  let media: Box | null = null;
  if (q.media) {
    const aspect = q.media.height / Math.max(1, q.media.width);
    const h = w * Math.min(0.9, Math.max(0.4, aspect));
    media = { x, y: bottom + 0.65 * F, w, h };
    bottom = media.y + h;
  } else {
    bottom += qp;
  }

  return {
    x,
    y,
    w,
    h: bottom - y,
    r: 0.9 * F,
    avatar,
    name: { x: nameX, y: midY, size: nameSize, text: nameText, width: nameWidth },
    badge: hasBadge
      ? { x: nameX + nameWidth + 0.25 * F + badgeSize / 2, y: midY, size: badgeSize }
      : null,
    handle: { x: afterName, y: midY, size: handleSize, text: handleText },
    lines,
    textTop,
    lineHeight,
    textSize,
    media,
  };
}

/**
 * The layout, worked out once per version of the card (a video export draws it on every
 * frame). Only for drawing after fonts have loaded, as exports do.
 */
const layouts = new WeakMap<PostElement, PostLayout>();
export function cachedPostLayout(post: PostElement): PostLayout {
  let layout = layouts.get(post);
  if (!layout) {
    layout = postLayout(post);
    layouts.set(post, layout);
  }
  return layout;
}

// ─── Drawing ────────────────────────────────────────────────────────────────

const ICONS = {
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
  save: ['m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z'],
} as const;

let iconPaths: Record<keyof typeof ICONS, Path2D[]> | null = null;
const getIcons = () =>
  (iconPaths ??= Object.fromEntries(
    Object.entries(ICONS).map(([k, ds]) => [k, ds.map((d) => new Path2D(d))]),
  ) as Record<keyof typeof ICONS, Path2D[]>);

type Ctx = CanvasRenderingContext2D;

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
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
function drawCover(ctx: Ctx, image: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const { width: iw, height: ih } = sourceSize(image);
  if (iw <= 0 || ih <= 0) return;
  const k = Math.max(w / iw, h / ih);
  const sw = w / k;
  const sh = h / k;
  ctx.drawImage(image, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/** A round badge with wavy edges and a check mark. */
function drawBadge(ctx: Ctx, cx: number, cy: number, size: number, color: string) {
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

function drawIcon(
  ctx: Ctx,
  name: keyof typeof ICONS,
  x: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.translate(x, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const path of getIcons()[name]) ctx.stroke(path);
  ctx.restore();
}

export interface PostImages {
  avatar?: CanvasImageSource | null;
  /** The picture, or the clip's frame at this moment. */
  media?: CanvasImageSource | null;
  /** The grid's 2nd to 4th photos. */
  photos?: Array<CanvasImageSource | null | undefined>;
  quoteAvatar?: CanvasImageSource | null;
  quoteMedia?: CanvasImageSource | null;
}

/** A post's loaded pictures, by key (see postPictures), as drawPost takes them. */
export function postImagesFrom(
  get: (key: PostPictureKey) => CanvasImageSource | null | undefined,
): PostImages {
  return {
    avatar: get('avatar'),
    media: get('media'),
    photos: [get('photo1'), get('photo2'), get('photo3')],
    quoteAvatar: get('quoteAvatar'),
    quoteMedia: get('quoteMedia'),
  };
}

/** A round profile picture, or the name's first letter on gray. */
function drawAvatar(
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
function drawPicture(ctx: Ctx, image: CanvasImageSource | null | undefined, b: Box, c: PostColors) {
  if (image) drawCover(ctx, image, b.x, b.y, b.w, b.h);
  else {
    ctx.fillStyle = c.line;
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}

/**
 * Draws the card centred on the current origin. `unit` is pixels per design unit.
 * Canvas doesn't scale shadows with the drawing, so a context that is already scaled
 * (the preview, by the screen's pixel ratio) passes that scale as `pixelRatio`.
 */
export function drawPost(
  ctx: Ctx,
  post: PostElement,
  unit: number,
  images: PostImages,
  layout: PostLayout = postLayout(post),
  pixelRatio = 1,
): void {
  const c = POST_THEMES[post.theme];
  const L = layout;
  const F = post.fontSize;

  ctx.save();
  ctx.scale(unit, unit);
  ctx.translate(-L.width / 2, -L.height / 2);

  // Card.
  roundRectPath(ctx, 0, 0, L.width, L.height, post.radius);
  if (post.shadow > 0) {
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${0.45 * post.shadow})`;
    ctx.shadowBlur = 60 * post.shadow * unit * pixelRatio;
    ctx.shadowOffsetY = 14 * post.shadow * unit * pixelRatio;
    ctx.fillStyle = c.bg;
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = c.bg;
    ctx.fill();
  }
  if (post.theme !== 'light') {
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 0.05 * F;
    roundRectPath(ctx, 0, 0, L.width, L.height, post.radius);
    ctx.stroke();
  }

  // Profile picture (or the name's first letter).
  const { avatar } = L;
  drawAvatar(
    ctx,
    post.avatar ? images.avatar : null,
    post.name,
    avatar.x,
    avatar.y,
    avatar.size,
    c,
  );

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Name, badge, handle.
  ctx.font = cssFont(700, L.name.size);
  ctx.fillStyle = c.text;
  ctx.fillText(L.name.text, L.name.x, L.name.y);
  if (L.badge && post.verified !== 'none') {
    drawBadge(ctx, L.badge.x, L.badge.y, L.badge.size, VERIFIED_COLORS[post.verified]);
  }
  if (L.handle.text) {
    ctx.font = cssFont(400, L.handle.size);
    ctx.fillStyle = c.muted;
    ctx.fillText(L.handle.text, L.handle.x, L.handle.y);
  }

  // Post text.
  ctx.font = cssFont(400, F);
  L.lines.forEach((line, i) => {
    const y = L.textTop + (i + 0.5) * L.lineHeight;
    for (const run of line) {
      ctx.fillStyle = run.link ? c.link : c.text;
      ctx.fillText(run.text, L.pad + run.x, y);
    }
  });

  // Attached picture.
  if (L.media) {
    const m = L.media;
    ctx.save();
    roundRectPath(ctx, m.x, m.y, m.w, m.h, m.r);
    ctx.clip();
    if (L.tiles) {
      // The gaps between photos show the card.
      L.tiles.forEach((tile, i) =>
        drawPicture(ctx, i === 0 ? images.media : images.photos?.[i - 1], tile, c),
      );
    } else {
      drawPicture(ctx, images.media, m, c);
    }
    ctx.restore();
    roundRectPath(ctx, m.x, m.y, m.w, m.h, m.r);
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 0.05 * F;
    ctx.stroke();
  }

  if (L.quote) drawQuote(ctx, post, L.quote, images, c);

  // Date · views.
  if (L.meta) {
    for (const run of L.meta.runs) {
      ctx.font = cssFont(run.strong ? 700 : 400, L.meta.size);
      ctx.fillStyle = run.strong ? c.text : c.muted;
      ctx.fillText(run.text, L.pad + run.x, L.meta.y);
    }
  }

  // Replies, reposts, likes.
  if (L.stats) {
    const s = L.stats;
    ctx.fillStyle = c.line;
    ctx.fillRect(L.pad, s.lineY, L.width - L.pad * 2, Math.max(0.04 * F, 1 / unit));
    const icon = 1.2 * F;
    const slot = (L.width - L.pad * 2 - icon) / 3.3;
    const counts: Array<[keyof typeof ICONS, string]> = [
      ['reply', post.replies],
      ['repost', post.reposts],
      ['like', post.likes],
    ];
    ctx.font = cssFont(400, s.size);
    counts.forEach(([name, count], i) => {
      const x = L.pad + i * slot;
      drawIcon(ctx, name, x, s.y, icon, c.muted);
      if (count.trim()) {
        ctx.fillStyle = c.muted;
        ctx.fillText(count.trim(), x + icon + 0.35 * F, s.y);
      }
    });
    drawIcon(ctx, 'save', L.width - L.pad - icon, s.y, icon, c.muted);
  }

  ctx.restore();
}

/** The quoted post: a bordered box with its header, text and picture. */
function drawQuote(ctx: Ctx, post: PostElement, Q: QuoteLayout, images: PostImages, c: PostColors) {
  const q = post.quote!;
  const F = post.fontSize;
  if (Q.media) {
    ctx.save();
    roundRectPath(ctx, Q.x, Q.y, Q.w, Q.h, Q.r);
    ctx.clip();
    drawPicture(ctx, q.media ? images.quoteMedia : null, Q.media, c);
    ctx.restore();
  }
  drawAvatar(
    ctx,
    q.avatar ? images.quoteAvatar : null,
    q.name,
    Q.avatar.x,
    Q.avatar.y,
    Q.avatar.size,
    c,
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = cssFont(700, Q.name.size);
  ctx.fillStyle = c.text;
  ctx.fillText(Q.name.text, Q.name.x, Q.name.y);
  if (Q.badge && q.verified !== 'none') {
    drawBadge(ctx, Q.badge.x, Q.badge.y, Q.badge.size, VERIFIED_COLORS[q.verified]);
  }
  if (Q.handle.text) {
    ctx.font = cssFont(400, Q.handle.size);
    ctx.fillStyle = c.muted;
    ctx.fillText(Q.handle.text, Q.handle.x, Q.handle.y);
  }
  ctx.font = cssFont(400, Q.textSize);
  const left = Q.x + 0.75 * F;
  Q.lines.forEach((line, i) => {
    const y = Q.textTop + (i + 0.5) * Q.lineHeight;
    for (const run of line) {
      ctx.fillStyle = run.link ? c.link : c.text;
      ctx.fillText(run.text, left + run.x, y);
    }
  });
  roundRectPath(ctx, Q.x, Q.y, Q.w, Q.h, Q.r);
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 0.05 * F;
  ctx.stroke();
}

/** How far the shadow reaches outside the card, in design units. */
export const postShadowReach = (post: PostElement): number => 90 * post.shadow;

// ─── Numbers and dates ──────────────────────────────────────────────────────

/** 2155406 → "2.2M", 1520 → "1.5K", 545 → "545". */
export function compactNumber(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** "10:14 AM · Mar 22, 2026", in this device's time zone. */
export function formatPostDate(date: Date): string {
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${time} · ${day}`;
}
