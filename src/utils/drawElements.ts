import type { BadgeElement, CanvasElement, Size, StickerElement, TextElement } from '@/types';
import { gradientLine, hexToRgba } from './background';
import { getAppearance } from './elementTiming';
import {
  clipToPolygon,
  drawSlashLine,
  drawStars,
  drawStreaks,
  elementBox,
  lookFilter,
  lookPolygon,
} from './animeFx';
import { drawManga } from './manga';
import { cachedPostLayout, drawPost, postImagesFrom, type PostPictureKey } from './post';
import { anchorFraction } from './elements';
import { renderStickerLayer } from './pictureEffects';
import { hasCurve, layoutCurvedText } from './curvedText';
import { hasAnimation, hasSpokenWords, textMotions } from './textMotion';
import { drawShape, progressAt } from './shapes';
import { drawScreen } from './screen';
import { getBadgeRenderStyle, getTextRenderStyle, textBoxRadius } from './textStyle';

type Ctx = CanvasRenderingContext2D;

/** Canvas letter spacing (Chrome, Edge, Safari 17+, Firefox 115+); ignored elsewhere. */
function setLetterSpacing(ctx: Ctx, px: number) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

function traceRoundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Text letter by letter (curved or animated): the same layout as the preview
 * (utils/curvedText), each letter moved by its animation at `time` when `motion` is on.
 */
function drawCurvedText(ctx: Ctx, text: TextElement, unit: number, time: number, motion: boolean) {
  const style = getTextRenderStyle(text, unit);
  const layout = layoutCurvedText(text, style);
  const { moves, active } = textMotions(text, layout.letters, time, style.fontSize, motion);

  if (text.box) {
    traceRoundRect(
      ctx,
      layout.left,
      layout.top,
      layout.width,
      layout.height,
      textBoxRadius(text, layout.width, layout.height),
    );
    ctx.fillStyle = hexToRgba(text.box.color, text.box.opacity);
    ctx.fill();
  }

  const setup = (c: Ctx) => {
    c.font = style.cssFont;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    setLetterSpacing(c, 0);
  };
  /** Paints every letter, or only the word being said, or all but it. */
  const each = (
    c: Ctx,
    paint: (ch: string) => void,
    word: 'all' | 'said' | 'rest' = 'all',
  ) => {
    layout.letters.forEach((l, i) => {
      if (word === 'said' && l.word !== active) return;
      if (word === 'rest' && l.word === active) return;
      const m = moves?.[i];
      if (m && m.opacity <= 0) return;
      c.save();
      if (m) c.globalAlpha *= m.opacity;
      c.translate(l.x + (m?.dx ?? 0), l.y + (m?.dy ?? 0));
      c.rotate(l.angle + (m?.rotate ?? 0));
      if (m && m.scale !== 1) c.scale(m.scale, m.scale);
      paint(l.ch);
      c.restore();
    });
  };
  const applyShadow = (c: Ctx) => {
    if (!style.shadow) return;
    c.shadowColor = style.shadow.color;
    c.shadowBlur = style.shadow.blur;
    c.shadowOffsetY = style.shadow.offsetY;
  };
  setup(ctx);

  // All outlines first (with the shadow), then all letters on top, so one letter's
  // outline never covers its neighbour.
  if (style.outline > 0) {
    applyShadow(ctx);
    ctx.lineWidth = style.outline * 2;
    ctx.strokeStyle = text.strokeColor;
    each(ctx, (ch) => ctx.strokeText(ch, 0, 0));
    ctx.shadowColor = 'transparent';
  }

  if (!text.gradient) {
    if (style.outline <= 0) applyShadow(ctx);
    ctx.fillStyle = text.color;
    each(ctx, (ch) => ctx.fillText(ch, 0, 0), active >= 0 ? 'rest' : 'all');
    if (active >= 0) {
      // The word being said, in its own color.
      ctx.fillStyle = text.spoken!.color;
      each(ctx, (ch) => ctx.fillText(ch, 0, 0), 'said');
    }
    ctx.shadowColor = 'transparent';
    return;
  }

  // A gradient follows the canvas's turn, so it can't go on turned letters directly:
  // the letters go on a layer (same transform), the gradient over all of them unturned,
  // as in the preview where one gradient spans the whole text.
  const layer = document.createElement('canvas');
  layer.width = ctx.canvas.width;
  layer.height = ctx.canvas.height;
  const lc = layer.getContext('2d')!;
  lc.setTransform(ctx.getTransform());
  setup(lc);
  lc.fillStyle = '#000';
  each(lc, (ch) => lc.fillText(ch, 0, 0));
  const { inner } = layout;
  const { x0, y0, x1, y1 } = gradientLine(inner, text.gradient.angle);
  const gradient = lc.createLinearGradient(
    inner.left + x0,
    inner.top + y0,
    inner.left + x1,
    inner.top + y1,
  );
  gradient.addColorStop(0, text.gradient.from);
  gradient.addColorStop(1, text.gradient.to);
  lc.globalCompositeOperation = 'source-in';
  lc.fillStyle = gradient;
  lc.fillRect(layout.left, layout.top, layout.width, layout.height);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (style.outline <= 0) applyShadow(ctx);
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
}

function drawText(ctx: Ctx, text: TextElement, unit: number, time = 0, motion = false) {
  // Animated text is always drawn letter by letter (as in the preview), moving or not.
  if (hasCurve(text) || hasAnimation(text) || hasSpokenWords(text)) {
    drawCurvedText(ctx, text, unit, time, motion);
    return;
  }
  const style = getTextRenderStyle(text, unit);
  const height = style.lineHeight * style.lines.length;
  const top = -height / 2;

  ctx.font = style.cssFont;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  setLetterSpacing(ctx, style.letterSpacing);

  // The text block (widest line × all lines), placed like the preview: the anchor is the
  // block's centre, or the left/right edge of its box (box padding included).
  const width = Math.max(0, ...style.lines.map((line) => ctx.measureText(line).width));
  const pad = style.boxPadding;
  const a = anchorFraction(text);
  const boxLeft = -a * (width + pad * 2);
  const textLeft = boxLeft + pad;
  const x = textLeft + a * width;
  ctx.textAlign = text.align;

  if (text.box) {
    const boxW = width + pad * 2;
    const boxH = height + pad * 2;
    traceRoundRect(ctx, boxLeft, top - pad, boxW, boxH, textBoxRadius(text, boxW, boxH));
    ctx.fillStyle = hexToRgba(text.box.color, text.box.opacity);
    ctx.fill();
  }

  let fill: string | CanvasGradient = text.color;
  if (text.gradient) {
    const { x0, y0, x1, y1 } = gradientLine({ width, height }, text.gradient.angle);
    const gradient = ctx.createLinearGradient(textLeft + x0, top + y0, textLeft + x1, top + y1);
    gradient.addColorStop(0, text.gradient.from);
    gradient.addColorStop(1, text.gradient.to);
    fill = gradient;
  }

  const applyShadow = () => {
    if (!style.shadow) return;
    ctx.shadowColor = style.shadow.color;
    ctx.shadowBlur = style.shadow.blur;
    ctx.shadowOffsetY = style.shadow.offsetY;
  };
  const clearShadow = () => {
    ctx.shadowColor = 'transparent';
  };

  style.lines.forEach((line, i) => {
    const y = top + style.lineHeight * (i + 0.5);
    // Stroke first, then fill on top, so the outline sits outside the letters
    // (same result as CSS `paint-order: stroke fill`).
    if (style.outline > 0) {
      applyShadow();
      ctx.lineWidth = style.outline * 2;
      ctx.strokeStyle = text.strokeColor;
      ctx.strokeText(line, x, y);
      clearShadow();
    } else {
      applyShadow();
    }
    ctx.fillStyle = fill;
    ctx.fillText(line, x, y);
    clearShadow();
  });
}

function drawSticker(
  ctx: Ctx,
  sticker: StickerElement,
  unit: number,
  image: CanvasImageSource | undefined,
) {
  if (!sticker.src || !image) return; // empty placeholders aren't exported
  // Cropped, flipped, color-adjusted, faded, with glow and shadow.
  const layer = renderStickerLayer(sticker, image, unit);
  ctx.drawImage(layer.canvas, layer.x, layer.y);
}

function drawBadge(ctx: Ctx, badge: BadgeElement, unit: number) {
  const s = getBadgeRenderStyle(badge, unit);
  ctx.font = s.cssFont;
  setLetterSpacing(ctx, s.letterSpacing);
  // Letter spacing also adds space after the last letter; leave it out so the text is
  // centred (the preview cancels it the same way).
  const textWidth = ctx.measureText(badge.text).width - s.letterSpacing;
  // Same box as the CSS preview: text + padding + border on each side.
  const width = textWidth + s.paddingX * 2 + s.borderWidth * 2;
  const x = -width / 2;
  const y = -s.height / 2;

  if (badge.fill) {
    traceRoundRect(ctx, x, y, width, s.height, s.radius);
    ctx.fillStyle = badge.fill;
    ctx.fill();
  }
  if (s.borderWidth > 0) {
    const half = s.borderWidth / 2;
    traceRoundRect(
      ctx,
      x + half,
      y + half,
      width - s.borderWidth,
      s.height - s.borderWidth,
      s.radius - half,
    );
    ctx.lineWidth = s.borderWidth;
    ctx.strokeStyle = badge.borderColor;
    ctx.stroke();
  }
  ctx.fillStyle = badge.textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.text, s.letterSpacing / 2, 0);
}

/** Key of a post card's picture in the loaded pictures map. */
export const postImageKey = (id: string, which: PostPictureKey): string => `${id}:${which}`;

/** Key of a screen's picture (or its clip's current frame) in the loaded pictures map. */
export const screenImageKey = (id: string): string => `${id}:screen`;

/** Key of a cut-out reaction's masks in the loaded pictures map. */
export const screenMaskKey = (id: string): string => `${id}:mask`;

/** Key of a scene's picture in the loaded pictures map. */
export const sceneImageKey = (id: string): string => `${id}:scene`;

/**
 * Draws every element in order (later ones on top), as it looks at timeline time `time`
 * (timed elements may be hidden, fading, sliding…). `timelineEnd` is the timeline length.
 */
export function drawElements(
  ctx: Ctx,
  elements: CanvasElement[],
  size: Size,
  unit: number,
  stickers: Map<string, CanvasImageSource>,
  time = 0,
  timelineEnd = 0,
  /** Animated texts move (videos, GIFs, a playing preview); otherwise they rest. */
  motion = false,
): void {
  for (const el of elements) {
    if (el.hidden) continue;
    const look = getAppearance(el, time, timelineEnd);
    if (!look.visible || look.opacity <= 0) continue;
    ctx.save();
    ctx.globalAlpha = el.opacity * look.opacity;
    ctx.translate((el.x + look.dx) * size.width, (el.y + look.dy) * size.height);
    ctx.rotate((el.rotation * Math.PI) / 180);
    if (look.scale !== 1) ctx.scale(look.scale, look.scale);
    // Blur, manga greys, glitch colours (browsers without canvas filters skip them).
    const filter = lookFilter(look, unit);
    if (filter && 'filter' in ctx) ctx.filter = filter;
    // Cut-outs (slash, glitch, ink brush), speed lines and stars need the element's box.
    const outline = lookPolygon(look);
    const wiping = look.wipe !== undefined && look.wipe < 1;
    const streaking = (look.streak ?? 0) > 0;
    const sparkling = look.sparkle !== undefined && look.sparkle < 1;
    const box = outline || streaking || sparkling ? elementBox(ctx, el, unit) : null;
    if (box && streaking) drawStreaks(ctx, box, look.streak ?? 0, size.width, unit);
    if (box && outline) {
      ctx.save();
      clipToPolygon(ctx, box, outline);
    }
    if (el.type === 'text') drawText(ctx, el, unit, time, motion);
    else if (el.type === 'sticker') drawSticker(ctx, el, unit, stickers.get(el.id));
    else if (el.type === 'manga') drawManga(ctx, el, unit);
    else if (el.type === 'shape') drawShape(ctx, el, unit, progressAt(time, timelineEnd));
    else if (el.type === 'screen') {
      drawScreen(
        ctx,
        el,
        unit,
        stickers.get(screenImageKey(el.id)),
        time,
        stickers.get(screenMaskKey(el.id)),
        stickers.get(sceneImageKey(el.id)),
      );
    }
    else if (el.type === 'post') {
      drawPost(
        ctx,
        el,
        unit,
        postImagesFrom((key) => stickers.get(postImageKey(el.id, key))),
        cachedPostLayout(el),
        1,
        motion ? time - (el.timing?.from ?? 0) : null,
      );
    } else drawBadge(ctx, el, unit);
    if (box && outline) ctx.restore();
    if (box) {
      ctx.filter = 'none';
      if (wiping) drawSlashLine(ctx, box, look.wipe ?? 1, unit);
      if (sparkling) drawStars(ctx, box, look.sparkle ?? 1, unit);
    }
    ctx.restore();
  }
}
