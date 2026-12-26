/**
 * Thumbnail maker: a YouTube thumbnail (16:9) or a Reels / Shorts cover (9:16) from one
 * to three pictures and a title. The picture fills the canvas (blurred, darkened or tinted by the
 * look), the person or character cut out of it stands big in front with a white outline,
 * and the title sits beside it (16:9) or above it (9:16), huge and outlined, with an
 * optional small tag ("NEW", "EP 12"). Everything is an ordinary, editable design.
 *
 * With more pictures: a main one in front of another as its background, or two or three
 * people side by side with the title between them (short titles, 16:9) or above them; or
 * a before and an after, half the canvas each, labelled, with an arrow between them.
 *
 * Kept apart from the cut-out and the editor so the layout can be tested.
 */
import { createShape, createSticker, createText, NO_ADJUST } from '@/constants/elements';
import type { BoxFade, CanvasElement, PictureEffects, StickerElement, TextElement } from '@/types';
import { createEffects } from '@/constants/elements';

export type ThumbnailShape = 'wide' | 'tall';
/** One picture; a main one with another behind it; two or three side by side; or two halves. */
export type ThumbnailArrangement = 'single' | 'backdrop' | 'people' | 'compare';
export type ThumbnailLookId = 'yellow' | 'red' | 'neon' | 'clean';

export interface ThumbnailLook {
  id: ThumbnailLookId;
  label: string;
  /** Title. */
  fontId: string;
  /** About how wide a capital letter is, in font sizes. */
  letter: number;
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
    letter: 0.46,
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
    letter: 0.46,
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
    letter: 0.45,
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
    letter: 0.7,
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
export function titleSize(
  lines: readonly string[],
  width: number,
  max: number,
  min: number,
  letter = 0.52,
) {
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  return Math.round(Math.max(min, Math.min(max, width / (longest * letter))));
}

export interface ThumbnailOptions {
  shape: ThumbnailShape;
  look: ThumbnailLookId;
  title: string;
  tag: string;
  arrangement: Exclude<ThumbnailArrangement, 'compare'>;
  /**
   * The pictures in front (width / height), left to right. Empty when a single picture
   * isn't cut out.
   */
  cutouts: readonly { aspect: number }[];
}

export interface ThumbnailLayout {
  /** Canvas height in design units. */
  height: number;
  /** The pictures in front, in the order given (the caller sets their pictures). */
  subjects: StickerElement[];
  texts: TextElement[];
  /** How the picture behind looks. */
  effects: PictureEffects;
  fade: BoxFade | null;
}

const clampAspect = (aspect: number) => Math.max(0.2, Math.min(5, aspect));

/** A picture in front, `height` tall, standing on the bottom edge with its middle at `x`. */
function standing(
  look: ThumbnailLook,
  wide: boolean,
  H: number,
  aspect: number,
  height: number,
  x: number,
): StickerElement {
  return createSticker({
    label: 'Character',
    width: height * aspect,
    x: x / W,
    y: (H - height / 2) / H,
    stroke: { width: wide ? 10 : 14, color: look.outline },
    shadow: { strength: 0.55, blur: 30, distance: 10 },
    glow: look.glow ? { ...look.glow, size: 60 } : { color: '#a855f7', strength: 0, size: 40 },
  });
}

/** The small tag ("NEW") in its box. */
const tagText = (look: ThumbnailLook, patch: Partial<TextElement>): TextElement =>
  createText({
    fontId: 'montserrat-black',
    color: look.tagColor,
    strokeColor: '#000000',
    strokeWidth: 0,
    letterSpacing: 4,
    shadow: false,
    box: { color: look.tagFill, opacity: 1, padding: 0.35, roundness: 0.2 },
    ...patch,
  });

/** The big title. */
const titleText = (look: ThumbnailLook, patch: Partial<TextElement>): TextElement =>
  createText({
    fontId: look.fontId,
    color: look.color,
    strokeColor: look.strokeColor,
    strokeWidth: look.strokeWidth,
    letterSpacing: 0,
    shadow: look.strokeWidth > 0,
    ...patch,
  });

/** A title across the canvas: in 1 or 2 lines, of at least `max` characters. */
function acrossTitle(title: string, look: ThumbnailLook, max: number) {
  let lines = titleLines(title, max);
  while (lines.length > 2) lines = titleLines(title, ++max);
  return { lines, fontSize: titleSize(lines, W * 0.9, 130, 36, look.letter) };
}

/** Side by side: the space between two people for a short title, and its smallest size. */
const BETWEEN = { slot: W * 0.34, title: W * 0.26, minSize: 84 };

/**
 * The title for people side by side: between the two of them when it's short enough to
 * be big there, else above everyone in at most 2 lines (3 on a tall cover).
 */
function peopleTitle(title: string, look: ThumbnailLook, wide: boolean, count: number) {
  if (wide && count === 2) {
    const lines = titleLines(title, Math.floor(BETWEEN.title / (BETWEEN.minSize * look.letter)));
    const size = titleSize(lines, BETWEEN.title, 170, 1, look.letter);
    if (size >= BETWEEN.minSize) return { lines, fontSize: size, between: true };
  }
  if (!wide) {
    const lines = titleLines(title, LINE_CHARS.tall);
    return { lines, fontSize: titleSize(lines, W * 0.9, 190, 60, look.letter), between: false };
  }
  return { ...acrossTitle(title, look, 22), between: false };
}

/** The thumbnail's pieces for a design `shape`, in `look`. */
export function thumbnailLayout(options: ThumbnailOptions): ThumbnailLayout {
  const look = getThumbnailLook(options.look);
  const wide = options.shape === 'wide';
  const size = THUMBNAIL_SIZES[options.shape];
  const H = (W * size.height) / size.width;
  const people = options.arrangement === 'people';
  const cut = options.cutouts[0] ?? null;

  // The picture behind: blurred and darkened or tinted when a cut-out stands in front;
  // as it is otherwise, with a dark fade on the title's side so it reads.
  const effects = createEffects();
  // A background picked on purpose is blurred and tinted less, so it can be recognised.
  const own = options.arrangement === 'backdrop';
  effects.adjust = cut
    ? { ...NO_ADJUST, blur: own ? look.blur * 0.25 : look.blur, brightness: look.brightness }
    : { ...NO_ADJUST };
  let fade: BoxFade | null = null;
  if (cut && look.tint) {
    const opacity = look.tint.opacity * (own ? 0.75 : 1);
    fade = { color: look.tint.color, opacity, from: 'full', reach: 1 };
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
  let subjects: StickerElement[] = [];
  /** Where the cut-out's top is (the title stays above it on a tall cover). */
  let subjectTop = H * 0.55;
  if (cut && !people) {
    const aspect = clampAspect(cut.aspect);
    const maxH = wide ? H * 0.98 : H * 0.62;
    const maxW = wide ? W * 0.56 : W * 0.96;
    const height = Math.min(maxH, maxW / aspect);
    const width = height * aspect;
    const x = wide ? W - width / 2 - W * 0.01 : W / 2;
    subjectTop = H - height;
    subjects = [standing(look, wide, H, aspect, height, x)];
  }

  // The title (and tag above it): left of the cut-out, or above it on a tall cover.
  const texts: TextElement[] = [];
  const words = options.title.toLocaleUpperCase();
  // Beside the cut-out: at most half the canvas, and never onto a wide one.
  const beside = Math.min(W * 0.5, W * 0.93 - (subjects[0]?.width ?? 0));
  const areaW = wide ? (cut ? beside : W * 0.62) : W * 0.9;
  const besideLines = titleLines(words, LINE_CHARS[options.shape]);
  const { lines, fontSize, between } = people
    ? peopleTitle(words, look, wide, options.cutouts.length)
    : {
        lines: besideLines,
        fontSize: wide
          ? titleSize(besideLines, areaW, 170, 50, look.letter)
          : titleSize(besideLines, areaW, 190, 90, look.letter),
        between: false,
      };
  const titleH = lines.length * fontSize * LINE;
  const tag = options.tag.trim().toLocaleUpperCase();
  const tagSize = Math.round(wide ? 44 : 56);
  // The tag's box and the space under it, so it clears the title's outline.
  const outline = (fontSize * look.strokeWidth) / 100;
  const tagH = tag ? tagSize * 2.1 + outline : 0;
  const blockH = tagH + titleH;
  const left = W * 0.05;
  const atLeft = wide && !people;
  const anchorX = atLeft ? left / W : 0.5;
  const align = atLeft ? 'left' : 'center';

  // People side by side: each as tall as fits its share of the width and, unless the
  // title is between them, the space under the title.
  if (people && cut) {
    const count = options.cutouts.length;
    const slot = between ? BETWEEN.slot : W / count;
    const under = blockH > 0 && !between ? H * 0.05 + blockH + outline + H * 0.02 : 0;
    const maxH = Math.min(H * (wide ? 0.96 : 0.62), H - under);
    subjects = options.cutouts.map((c, i) => {
      const aspect = clampAspect(c.aspect);
      const height = Math.min(maxH, slot / aspect);
      const x = between ? (i === 0 ? slot / 2 : W - slot / 2) : slot * (i + 0.5);
      subjectTop = i === 0 ? H - height : Math.min(subjectTop, H - height);
      return standing(look, wide, H, aspect, height, x);
    });
  }

  // Wide: the block in the middle of the height. Tall: in the middle of the space above
  // the cut-out (never higher than the top 6%, clear of the app's buttons).
  const top = wide
    ? people && !between
      ? H * 0.05
      : (H - blockH) / 2
    : Math.max(H * 0.06, (Math.max(H * 0.3, subjectTop - H * 0.03) - blockH) / 2);

  if (tag) {
    texts.push(
      tagText(look, {
        text: tag,
        fontSize: tagSize,
        align,
        x: anchorX,
        y: (top + tagSize * 0.75) / H,
        rotation: atLeft ? -3 : 0,
      }),
    );
  }
  if (lines.length > 0) {
    texts.push(
      titleText(look, {
        text: lines.join('\n'),
        fontSize,
        align,
        x: anchorX,
        y: (top + tagH + titleH / 2) / H,
      }),
    );
  }
  return { height: H, subjects, texts, effects, fade };
}

export interface CompareOptions {
  shape: ThumbnailShape;
  look: ThumbnailLookId;
  title: string;
  tag: string;
  /** What each half is called ("Before", "After"); an empty one is left off. */
  labels: readonly [string, string];
}

export interface CompareLayout {
  height: number;
  /** The ready layout with the two halves: side by side (16:9), or one above the other. */
  layoutId: 'cols-2' | 'rows-2';
  elements: CanvasElement[];
  /** Darkens (or lightens) each half under the title; null without a title or tag. */
  fades: [BoxFade, BoxFade] | null;
}

/**
 * Before and after: a half each with its label, a line where they meet, and an arrow on
 * it. The title runs along the bottom (16:9), or over the line, instead of the arrow, on
 * a tall cover.
 */
export function compareLayout(options: CompareOptions): CompareLayout {
  const look = getThumbnailLook(options.look);
  const wide = options.shape === 'wide';
  const size = THUMBNAIL_SIZES[options.shape];
  const H = (W * size.height) / size.width;
  const light = look.id === 'clean';

  const words = options.title.toLocaleUpperCase();
  const { lines, fontSize } = acrossTitle(words, look, wide ? 22 : 14);
  const outline = (fontSize * look.strokeWidth) / 100;
  const titleH = lines.length * fontSize * LINE;
  const tag = options.tag.trim().toLocaleUpperCase();
  const tagSize = wide ? 44 : 56;
  const blockH = (tag ? tagSize * 2.1 + outline : 0) + titleH;
  const top = wide ? H * 0.96 - outline - blockH : (H - blockH) / 2;

  const line = { strokeWidth: 0, roundness: 0, color: look.outline, fill: look.outline };
  const elements: CanvasElement[] = [
    createShape('rect', {
      ...line,
      x: 0.5,
      y: 0.5,
      width: wide ? 10 : W,
      height: wide ? H : 12,
    }),
  ];

  // The arrow, in a disc on the line: in the space above the title.
  if (wide || blockH === 0) {
    const y = blockH > 0 ? (top - outline) / 2 / H : 0.5;
    const disc = wide ? 120 : 150;
    elements.push(
      createShape('ellipse', { ...line, x: 0.5, y, width: disc, height: disc }),
      createShape('arrow', {
        x: 0.5,
        y,
        width: disc * 0.62,
        strokeWidth: disc * 0.13,
        color: '#111111',
        rotation: wide ? 0 : 90,
      }),
    );
  }

  // The labels: in the outer top corners (16:9); on a tall cover each at the top left of
  // its half, clear of the app's bar at the top and of the title.
  options.labels.forEach((label, i) => {
    const text = label.trim().toLocaleUpperCase();
    if (!text) return;
    const fit = Math.min(wide ? 44 : 60, (W * 0.36) / ([...text].length * 0.85));
    const labelSize = Math.round(fit);
    const right = wide && i === 1;
    const edge = W * 0.03 + labelSize * 0.35;
    const y = wide
      ? H * 0.05 + labelSize * 0.9
      : i === 0
        ? H * 0.1
        : H / 2 + blockH / 2 + outline + labelSize * 1.5;
    // The first in black (white when the look's own is black), the second in the look's.
    const plain = light
      ? { color: '#111111', fill: '#ffffff' }
      : { color: '#ffffff', fill: '#111111' };
    elements.push(
      tagText(look, {
        text,
        fontSize: labelSize,
        align: right ? 'right' : 'left',
        x: (right ? W - edge : edge) / W,
        y: y / H,
        ...(i === 0 && {
          color: plain.color,
          box: { color: plain.fill, opacity: 1, padding: 0.35, roundness: 0.2 },
        }),
      }),
    );
  });

  if (tag) {
    const y = (top + tagSize * 0.75) / H;
    elements.push(tagText(look, { text: tag, fontSize: tagSize, align: 'center', x: 0.5, y }));
  }
  if (lines.length > 0) {
    const y = (top + blockH - titleH / 2) / H;
    elements.push(
      titleText(look, { text: lines.join('\n'), fontSize, align: 'center', x: 0.5, y }),
    );
  }

  const fade = (from: BoxFade['from']): BoxFade => ({
    color: light ? '#ffffff' : '#000000',
    opacity: light ? 0.9 : 0.75,
    from,
    reach: Math.min(0.9, (blockH / H) * (wide ? 1.7 : 2)),
    hold: 0.5,
  });
  return {
    height: H,
    layoutId: wide ? 'cols-2' : 'rows-2',
    elements,
    fades: blockH > 0 ? [fade('bottom'), fade(wide ? 'bottom' : 'top')] : null,
  };
}
