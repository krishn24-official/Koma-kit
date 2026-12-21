/**
 * Thumbnail maker: a YouTube thumbnail (16:9) or a Reels / Shorts cover (9:16) from one
 * picture and a title. The picture fills the canvas (blurred, darkened or tinted by the
 * look), the person or character cut out of it stands big in front with a white outline,
 * and the title sits beside it (16:9) or above it (9:16), huge and outlined, with an
 * optional small tag ("NEW", "EP 12"). Everything is an ordinary, editable design.
 *
 * Kept apart from the cut-out and the editor so the layout can be tested.
 */
import { createSticker, createText, NO_ADJUST } from '@/constants/elements';
import type { BoxFade, PictureEffects, StickerElement, TextElement } from '@/types';
import { createEffects } from '@/constants/elements';

export type ThumbnailShape = 'wide' | 'tall';
export type ThumbnailLookId = 'yellow' | 'red' | 'neon' | 'clean';

export interface ThumbnailLook {
  id: ThumbnailLookId;
  label: string;
  /** Title. */
  fontId: string;
  color: string;
  strokeColor: string;
  /** Outline thickness, % of the font size. */
  strokeWidth: number;
  /** The tag's box and letters. */
  tagFill: string;
  tagColor: string;
  /** The picture behind: blur (design units), brightness, and a color over it. */
  blur: number;
  brightness: number;
  tint: { color: string; opacity: number } | null;
  /** The cut-out's outline and light around it. */
  outline: string;
  glow: { color: string; strength: number } | null;
}

export const THUMBNAIL_LOOKS: readonly ThumbnailLook[] = [
  {
    id: 'yellow',
    label: 'Yellow pop',
    fontId: 'anton',
    color: '#ffe600',
    strokeColor: '#000000',
    strokeWidth: 16,
    tagFill: '#ef4444',
    tagColor: '#ffffff',
    blur: 14,
    brightness: 0.55,
    tint: null,
    outline: '#ffffff',
    glow: null,
  },
  {
    id: 'red',
    label: 'Red alert',
    fontId: 'anton',
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 16,
    tagFill: '#ffe600',
    tagColor: '#000000',
    blur: 18,
    brightness: 0.8,
    tint: { color: '#dc2626', opacity: 0.72 },
    outline: '#ffffff',
    glow: null,
  },
  {
    id: 'neon',
    label: 'Neon',
    fontId: 'bebas-neue',
    color: '#22d3ee',
    strokeColor: '#0b0420',
    strokeWidth: 14,
    tagFill: '#d946ef',
    tagColor: '#ffffff',
    blur: 18,
    brightness: 0.7,
    tint: { color: '#1e1b4b', opacity: 0.7 },
    outline: '#f0abfc',
    glow: { color: '#a855f7', strength: 0.85 },
  },
  {
    id: 'clean',
    label: 'Clean',
    fontId: 'montserrat-black',
    color: '#111111',
    strokeColor: '#ffffff',
    strokeWidth: 0,
    tagFill: '#111111',
    tagColor: '#ffffff',
    blur: 20,
    brightness: 1.1,
    tint: { color: '#ffffff', opacity: 0.82 },
    outline: '#ffffff',
    glow: null,
  },
];

export const getThumbnailLook = (id: ThumbnailLookId): ThumbnailLook =>
  THUMBNAIL_LOOKS.find((l) => l.id === id) ?? THUMBNAIL_LOOKS[0]!;

/** Canvas size, in pixels, for each shape. */
export const THUMBNAIL_SIZES: Record<
  ThumbnailShape,
  { presetId: string; width: number; height: number }
> = {
  wide: { presetId: 'yt-thumb', width: 1280, height: 720 },
  tall: { presetId: 'story', width: 1080, height: 1920 },
};

/** Design units: every canvas is 1080 wide. */
const W = 1080;
/** Lines are about this many times their font size tall. */
const LINE = 1.1;
/** Characters a title line can hold before it breaks. */
const LINE_CHARS = { wide: 12, tall: 10 } as const;

/**
 * The title in lines of at most `max` characters (words aren't split), and at most
 * 3 lines (the rest joins the last one).
 */
export function titleLines(title: string, max: number): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && [...`${last} ${word}`].length <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  if (lines.length > 3) return [...lines.slice(0, 2), lines.slice(2).join(' ')];
  return lines;
}

/**
 * Font size for `lines` to fill `width` design units (condensed thumbnail fonts are
 * about half a font size wide a letter), between `min` and `max`.
 */
export function titleSize(lines: readonly string[], width: number, max: number, min: number) {
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  return Math.round(Math.max(min, Math.min(max, width / (longest * 0.52))));
}

export interface ThumbnailOptions {
  shape: ThumbnailShape;
  look: ThumbnailLookId;
  title: string;
  tag: string;
  /** The cut-out (width / height), or null when the picture isn't cut out. */
  cutout: { aspect: number } | null;
}

export interface ThumbnailLayout {
  /** Canvas height in design units. */
  height: number;
  /** The cut-out, placed (its picture is set by the caller), or null. */
  subject: StickerElement | null;
  texts: TextElement[];
  /** How the picture behind looks. */
  effects: PictureEffects;
  fade: BoxFade | null;
}

/** The thumbnail's pieces for a design `shape`, in `look`. */
export function thumbnailLayout(options: ThumbnailOptions): ThumbnailLayout {
  const look = getThumbnailLook(options.look);
  const wide = options.shape === 'wide';
  const size = THUMBNAIL_SIZES[options.shape];
  const H = (W * size.height) / size.width;
  const cut = options.cutout;

  // The picture behind: blurred and darkened or tinted when a cut-out stands in front;
  // as it is otherwise, with a dark fade on the title's side so it reads.
  const effects = createEffects();
  effects.adjust = cut
    ? { ...NO_ADJUST, blur: look.blur, brightness: look.brightness }
    : { ...NO_ADJUST };
  let fade: BoxFade | null = null;
  if (cut && look.tint) {
    fade = { color: look.tint.color, opacity: look.tint.opacity, from: 'full', reach: 1 };
  } else if (!cut) {
    const light = look.id === 'clean';
    fade = {
      color: light ? '#ffffff' : '#000000',
      opacity: light ? 0.85 : 0.75,
      from: wide ? 'left' : 'top',
      reach: 0.65,
      hold: 0.35,
    };
  }

  // The cut-out: as tall as it can be, standing on the bottom edge.
  let subject: StickerElement | null = null;
  /** Where the cut-out's top is (the title stays above it on a tall cover). */
  let subjectTop = H * 0.55;
  if (cut) {
    const aspect = Math.max(0.2, Math.min(5, cut.aspect));
    const maxH = wide ? H * 0.98 : H * 0.62;
    const maxW = wide ? W * 0.56 : W * 0.96;
    const height = Math.min(maxH, maxW / aspect);
    const width = height * aspect;
    const x = wide ? W - width / 2 - W * 0.01 : W / 2;
    subjectTop = H - height;
    subject = createSticker({
      label: 'Character',
      width,
      x: x / W,
      y: (H - height / 2) / H,
      stroke: { width: wide ? 10 : 14, color: look.outline },
      shadow: { strength: 0.55, blur: 30, distance: 10 },
      glow: look.glow ? { ...look.glow, size: 60 } : { color: '#a855f7', strength: 0, size: 40 },
    });
  }

  // The title (and tag above it): left of the cut-out, or above it on a tall cover.
  const texts: TextElement[] = [];
  const lines = titleLines(options.title.toLocaleUpperCase(), LINE_CHARS[options.shape]);
  const areaW = wide ? (cut ? W * 0.5 : W * 0.62) : W * 0.9;
  const fontSize = wide ? titleSize(lines, areaW, 170, 70) : titleSize(lines, areaW, 190, 90);
  const titleH = lines.length * fontSize * LINE;
  const tag = options.tag.trim().toLocaleUpperCase();
  const tagSize = Math.round(wide ? 44 : 56);
  // The tag's box and the space under it, so it clears the title's outline.
  const outline = (fontSize * look.strokeWidth) / 100;
  const tagH = tag ? tagSize * 2.1 + outline : 0;
  const blockH = tagH + titleH;
  const left = W * 0.05;
  const anchorX = wide ? left / W : 0.5;
  const align = wide ? 'left' : 'center';
  // Wide: the block in the middle of the height. Tall: in the middle of the space above
  // the cut-out (never higher than the top 6%, clear of the app's buttons).
  const top = wide
    ? (H - blockH) / 2
    : Math.max(H * 0.06, (Math.max(H * 0.3, subjectTop - H * 0.03) - blockH) / 2);

  if (tag) {
    texts.push(
      createText({
        text: tag,
        fontId: 'montserrat-black',
        fontSize: tagSize,
        align,
        x: anchorX,
        y: (top + tagSize * 0.75) / H,
        color: look.tagColor,
        strokeColor: '#000000',
        strokeWidth: 0,
        letterSpacing: 4,
        shadow: false,
        rotation: wide ? -3 : 0,
        box: { color: look.tagFill, opacity: 1, padding: 0.35, roundness: 0.2 },
      }),
    );
  }
  if (lines.length > 0) {
    texts.push(
      createText({
        text: lines.join('\n'),
        fontId: look.fontId,
        fontSize,
        align,
        x: anchorX,
        y: (top + tagH + titleH / 2) / H,
        color: look.color,
        strokeColor: look.strokeColor,
        strokeWidth: look.strokeWidth,
        letterSpacing: 0,
        shadow: look.strokeWidth > 0,
      }),
    );
  }
  return { height: H, subject, texts, effects, fade };
}
