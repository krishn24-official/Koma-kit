import { TEXT_LINE_HEIGHT } from '@/constants/editor';
import { ELEMENT_LIMITS, PLACEHOLDER_ASPECT } from '@/constants/elements';
import { toCssFont, getFont } from '@/constants/fonts';
import type {
  BadgeElement,
  CanvasElement,
  CellRect,
  ShapeKind,
  Size,
  StickerElement,
  TextAlign,
} from '@/types';
import { clamp } from './math';
import { scaleCorners, screenBounds } from './screen';
import { DEVICE_SHAPES } from './devices';
import { POST_FONTS, postText } from './post';

/** Sticker height for a given width, using the placeholder shape until a picture is set. */
export const stickerHeight = (sticker: StickerElement, width = sticker.width): number =>
  sticker.src && sticker.naturalWidth > 0
    ? (width * sticker.naturalHeight * sticker.crop.h) / (sticker.naturalWidth * sticker.crop.w)
    : width / (sticker.slotAspect || PLACEHOLDER_ASPECT);

/** Where the anchor sits horizontally: 0 = left edge, 0.5 = centre, 1 = right edge. */
export const anchorFraction = (el: CanvasElement): number => {
  const align: TextAlign = el.type === 'text' ? el.align : 'center';
  return align === 'left' ? 0 : align === 'right' ? 1 : 0.5;
};

/** Badge box height in design units (border included). */
export const badgeHeight = (badge: BadgeElement): number =>
  badge.fontSize * (TEXT_LINE_HEIGHT + badge.paddingY * 2);

/**
 * Scales a whole badge (text, padding and border together) by `factor`.
 * Padding is relative to the font size, so it follows automatically.
 */
export function resizeBadge(badge: BadgeElement, factor: number): Partial<BadgeElement> {
  const { min, max } = ELEMENT_LIMITS.fontSize;
  const fontSize = clamp(badge.fontSize * factor, min, max);
  const applied = fontSize / badge.fontSize;
  return { fontSize, borderWidth: badge.borderWidth * applied };
}

/** Largest text that still fits inside the badge's current height. */
export const maxBadgeTextSize = (badge: BadgeElement): number =>
  Math.min(ELEMENT_LIMITS.fontSize.max, badgeHeight(badge) / TEXT_LINE_HEIGHT);

/**
 * Changes only the badge's text size: the box keeps its height and side padding, so
 * the text grows or shrinks inside it.
 */
export function setBadgeTextSize(badge: BadgeElement, size: number): Partial<BadgeElement> {
  const fontSize = clamp(size, ELEMENT_LIMITS.fontSize.min, maxBadgeTextSize(badge));
  const height = badgeHeight(badge);
  return {
    fontSize,
    paddingX: (badge.paddingX * badge.fontSize) / fontSize,
    paddingY: Math.max(0, (height - fontSize * TEXT_LINE_HEIGHT) / (2 * fontSize)),
  };
}

/** Returns the change that resizes an element by `factor` (text font, badge, sticker width). */
export function scaleElement(el: CanvasElement, factor: number): Partial<CanvasElement> {
  if (el.type === 'sticker') {
    const { min, max } = ELEMENT_LIMITS.stickerWidth;
    return { width: clamp(el.width * factor, min, max) };
  }
  if (el.type === 'badge') return resizeBadge(el, factor);
  if (el.type === 'screen') {
    // Keep the screen between 40 and 2700 units across (a scene: its picture up to 5400).
    const b = screenBounds(el.corners);
    const most = el.scene
      ? 5400 / Math.max(el.scene.width, el.scene.height)
      : 2700 / Math.max(b.width, b.height);
    const k = clamp(factor, 40 / Math.max(1, Math.min(b.width, b.height)), most);
    return {
      corners: scaleCorners(el.corners, k),
      ...(el.scene
        ? { scene: { ...el.scene, width: el.scene.width * k, height: el.scene.height * k } }
        : {}),
    };
  }
  if (el.type === 'post') {
    // The whole card grows together; keep it between 200 and 2700 units wide.
    const k = clamp(factor, 200 / el.width, 2700 / el.width);
    return { width: el.width * k, fontSize: el.fontSize * k, radius: el.radius * k };
  }
  if (el.type === 'shape') {
    // Everything grows together; keep it between 20 and 2700 units.
    const k = clamp(
      factor,
      20 / Math.min(el.width, el.height),
      2700 / Math.max(el.width, el.height),
    );
    return { width: el.width * k, height: el.height * k, strokeWidth: el.strokeWidth * k };
  }
  if (el.type === 'manga') {
    // Everything grows together; keep the box between 40 and 2700 units.
    const k = clamp(
      factor,
      40 / Math.min(el.width, el.height),
      2700 / Math.max(el.width, el.height),
    );
    return {
      width: el.width * k,
      height: el.height * k,
      fontSize: el.fontSize * k,
      strokeWidth: el.strokeWidth * k,
    };
  }
  const { min, max } = ELEMENT_LIMITS.fontSize;
  return { fontSize: clamp(el.fontSize * factor, min, max) };
}

const SHAPE_NAMES: Record<ShapeKind, string> = {
  arrow: 'Arrow',
  line: 'Line',
  rect: 'Box',
  ellipse: 'Circle',
};

/** Short name for lists. */
export function describeElement(el: CanvasElement): string {
  if (el.type === 'sticker') return el.src ? (el.file?.name ?? 'Picture') : `${el.label} (empty)`;
  if (el.type === 'post' && el.chat) return `Chat: ${el.name || 'empty'}`;
  if (el.type === 'post') return `Post: ${el.name || el.text.split('\n')[0] || 'empty'}`;
  if (el.type === 'shape') return SHAPE_NAMES[el.kind];
  if (el.type === 'screen' && el.reaction) {
    const name = el.media?.file instanceof File ? el.media.file.name : 'GIF';
    return `Reaction: ${name}`;
  }
  if (el.type === 'screen' && el.scene) {
    const picture = el.scene.picture.file;
    return `Scene: ${picture instanceof File ? picture.name : 'picture'}`;
  }
  if (el.type === 'screen') {
    const kind = el.device && el.device !== 'none' ? DEVICE_SHAPES[el.device]?.label : null;
    if (kind) return el.media ? `${kind}: ${el.media.file instanceof File ? el.media.file.name : 'clip'}` : kind;
    if (!el.media) return 'Screen (empty)';
    const name = el.media.file instanceof File ? el.media.file.name : '';
    return `Screen: ${name || (el.media.kind === 'video' ? 'clip' : 'picture')}`;
  }
  if (el.type === 'manga' && !el.text.trim()) {
    return el.kind === 'speed' ? 'Speed lines' : el.kind === 'focus' ? 'Focus lines' : 'Bubble';
  }
  return el.text.split('\n')[0]?.trim() || 'Empty text';
}

/**
 * Every CSS font the elements use, with the text written in it, so exports can wait for
 * them to load. The text matters: big fonts (Japanese) load only the parts for the
 * characters used.
 */
export const elementFonts = (elements: CanvasElement[]): Array<{ font: string; text: string }> => {
  const byFont = new Map<string, string>();
  for (const el of elements) {
    if (el.type === 'sticker' || el.type === 'shape' || el.type === 'screen') continue;
    if (el.type === 'post') {
      for (const font of POST_FONTS) byFont.set(font, (byFont.get(font) ?? '') + postText(el));
      continue;
    }
    const font = toCssFont(getFont(el.fontId), 64);
    byFont.set(font, (byFont.get(font) ?? '') + el.text);
  }
  return [...byFont].map(([font, text]) => ({ font, text: text || 'A' }));
};

/**
 * Applies a new crop to a sticker so the part that stays is exactly where it was on
 * screen: same scale, same position (also when rotated). `design` is the canvas size
 * in design units; `rect` is the new crop in fractions of the full picture.
 */
export function cropSticker(
  sticker: StickerElement,
  rect: CellRect,
  design: Size,
): Partial<StickerElement> {
  const old = sticker.crop;
  // Size of the whole (uncropped) picture on the canvas, in design units.
  const fullW = sticker.width / old.w;
  const fullH = (fullW * sticker.naturalHeight) / sticker.naturalWidth;

  // Move from the old crop's centre to the new one, in the picture's own (rotated) axes.
  // A mirrored picture moves the other way on screen.
  const dx = (rect.x + rect.w / 2 - (old.x + old.w / 2)) * fullW * (sticker.flipX ? -1 : 1);
  const dy = (rect.y + rect.h / 2 - (old.y + old.h / 2)) * fullH;
  const a = (sticker.rotation * Math.PI) / 180;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);

  return {
    crop: rect,
    width: fullW * rect.w,
    x: sticker.x + rx / design.width,
    y: sticker.y + ry / design.height,
  };
}
