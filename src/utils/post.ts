/**
 * Post cards: layout and drawing, shared by the preview (drawn on a canvas too) and the
 * download, so both always match. Lengths are in design units; the font size of the post
 * text (`fontSize`, F below) sets every other size.
 *
 * Line breaks are worked out once, in design units, so the preview and a download at
 * any size break the lines in the same places.
 */
import type { PostElement, PostPicture } from '@/types';
import { chatLayout, chatText } from './chatCard';
import { instagramLayout, tiktokLayout } from './postPlatforms';
import {
  type Box,
  cssFont,
  type Ctx,
  drawAvatar,
  drawBadge,
  drawIcon,
  drawPicture,
  fit,
  type IconName,
  measurer,
  type Point,
  POST_THEMES,
  type PostColors,
  roundRectPath,
  type Run,
  VERIFIED_COLORS,
  wrapText,
} from './postKit';

export { POST_FONTS, POST_THEMES } from './postKit';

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
    post.saves ?? '',
    chatText(post),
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

/** A look with its own drawing (Instagram, TikTok, chats). */
export interface StyledLayout {
  width: number;
  height: number;
  media: PostLayout['media'];
  bg: string;
  /** Around the card; null for none. */
  edge: string | null;
  /** Draws what's inside the card (cut to its shape), from its top left corner. */
  /**
   * `now`: seconds since the card appeared, for messages popping up; null for all of it.
   */
  paint: (ctx: Ctx, images: PostImages, now: number | null) => void;
  /** Draws what goes over the picture; on screen, over the playing clip. */
  paintOver?: (ctx: Ctx, images: PostImages) => void;
}

export type AnyPostLayout = PostLayout | StyledLayout;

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

/** Where everything in the card goes, in design units. */
export function postLayout(post: PostElement): AnyPostLayout {
  if (post.chat) return chatLayout(post, post.chat);
  if (post.platform === 'instagram') return instagramLayout(post);
  if (post.platform === 'tiktok') return tiktokLayout(post);
  return xLayout(post);
}

function xLayout(post: PostElement): PostLayout {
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
const layouts = new WeakMap<PostElement, AnyPostLayout>();
export function cachedPostLayout(post: PostElement): AnyPostLayout {
  let layout = layouts.get(post);
  if (!layout) {
    layout = postLayout(post);
    layouts.set(post, layout);
  }
  return layout;
}

// ─── Drawing ────────────────────────────────────────────────────────────────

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
  layout: AnyPostLayout = postLayout(post),
  pixelRatio = 1,
  /** Seconds since the card appeared, in a video; null shows all of it. */
  now: number | null = null,
): void {
  const c = POST_THEMES[post.theme];
  const L = layout;
  const styled = 'paint' in L;
  const bg = styled ? L.bg : c.bg;
  const edge = styled ? L.edge : post.theme !== 'light' ? c.line : null;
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
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = bg;
    ctx.fill();
  }
  if (styled) {
    ctx.save();
    roundRectPath(ctx, 0, 0, L.width, L.height, post.radius);
    ctx.clip();
    L.paint(ctx, images, now);
    L.paintOver?.(ctx, images);
    ctx.restore();
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.05 * F;
    roundRectPath(ctx, 0, 0, L.width, L.height, post.radius);
    ctx.stroke();
  }

  if (styled) {
    ctx.restore();
    return;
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
    const counts: Array<[IconName, string]> = [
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
