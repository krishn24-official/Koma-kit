import type {
  BadgeElement,
  BoxFade,
  MangaElement,
  MangaKind,
  PostElement,
  ShapeElement,
  ShapeKind,
  PictureBorder,
  PictureStroke,
  PictureEffects,
  StickerAdjust,
  StickerFade,
  StickerGlow,
  StickerShadow,
  StickerElement,
  TextBox,
  TextElement,
  TextGradient,
} from '@/types';
import { createId } from '@/utils/id';
import { newSeed } from '@/utils/manga';
import { DEFAULT_FONT_ID } from './fonts';

export const ELEMENT_LIMITS = {
  fontSize: { min: 8, max: 300 },
  strokeWidth: { min: 0, max: 20 },
  letterSpacing: { min: -10, max: 50 },
  stickerWidth: { min: 20, max: 1080 },
  borderWidth: { min: 0, max: 12 },
  padding: { min: 0, max: 3 },
  rotation: { min: -180, max: 180 },
} as const;

/** No cropping: the whole picture. */
export const FULL_CROP = { x: 0, y: 0, w: 1, h: 1 } as const;

const base = () => ({
  id: createId(),
  x: 0.5,
  y: 0.5,
  rotation: 0,
  opacity: 1,
  hidden: false,
  locked: false,
});

export const NO_FADE: StickerFade = { top: 0, bottom: 0, left: 0, right: 0 };
export const DEFAULT_GLOW: StickerGlow = { color: '#a855f7', strength: 0, size: 40 };
export const DEFAULT_SHADOW: StickerShadow = { strength: 0, blur: 30, distance: 12 };
export const NO_ADJUST: Required<StickerAdjust> = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  temperature: 0,
  tint: 0,
  fade: 0,
  blur: 0,
  sharpen: 0,
};
export const NO_BORDER: PictureBorder = { width: 0, color: '#ffffff' };
export const NO_STROKE: PictureStroke = { width: 0, color: '#ffffff' };

/** Fresh effects with everything off. */
export const createEffects = (): PictureEffects => ({
  border: { ...NO_BORDER },
  fade: { ...NO_FADE },
  glow: { ...DEFAULT_GLOW },
  shadow: { ...DEFAULT_SHADOW },
  adjust: { ...NO_ADJUST },
});

export const createText = (patch: Partial<TextElement> = {}): TextElement => ({
  ...base(),
  type: 'text',
  text: 'Your title',
  fontId: DEFAULT_FONT_ID,
  fontSize: 96,
  align: 'center',
  letterSpacing: 0,
  color: '#ffffff',
  strokeColor: '#000000',
  strokeWidth: 6,
  shadow: true,
  ...patch,
});

/** A subtitle line: white with a dark edge, near the bottom, shown between two times. */
export function createSubtitle(text: string, from: number, until: number): TextElement {
  return createText({
    text,
    subtitle: true,
    x: 0.5,
    // Above the band Reels and TikTok cover at the bottom of a story.
    y: 0.78,
    fontId: 'inter',
    fontSize: 48,
    align: 'center',
    letterSpacing: 0,
    color: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 16,
    shadow: true,
    timing: {
      from,
      until,
      enter: 'fade',
      exit: 'fade',
      duration: 0.15,
      slowZoom: false,
    },
  });
}

/** An empty picture slot; tap it to upload. Width is in design units. */
export const createSticker = (patch: Partial<StickerElement> = {}): StickerElement => ({
  ...base(),
  type: 'sticker',
  src: null,
  file: null,
  naturalWidth: 0,
  naturalHeight: 0,
  crop: { ...FULL_CROP },
  width: 300,
  label: 'Logo',
  slotAspect: PLACEHOLDER_ASPECT,
  flipX: false,
  shape: 'none',
  points: null,
  border: { ...NO_BORDER },
  fade: { ...NO_FADE },
  glow: { ...DEFAULT_GLOW },
  shadow: { ...DEFAULT_SHADOW },
  adjust: { ...NO_ADJUST },
  ...patch,
});

export const createBadge = (patch: Partial<BadgeElement> = {}): BadgeElement => ({
  ...base(),
  type: 'badge',
  text: 'NEW INFO',
  fontId: 'inter',
  fontSize: 22,
  letterSpacing: 4,
  textColor: '#ffffff',
  fill: null,
  borderColor: '#ffffff',
  borderWidth: 3,
  paddingX: 1.6,
  paddingY: 0.45,
  roundness: 1,
  ...patch,
});

const SHAPE_DEFAULTS: Record<ShapeKind, Partial<ShapeElement>> = {
  arrow: { width: 360, height: 60, strokeWidth: 16, rotation: -30 },
  line: { width: 400, height: 12, strokeWidth: 12, color: '#ffffff' },
  rect: { width: 420, height: 280, strokeWidth: 10 },
  ellipse: { width: 320, height: 320, strokeWidth: 10 },
};

/** An arrow, line, box or circle (red by default: for pointing at things). */
export const createShape = (kind: ShapeKind, patch: Partial<ShapeElement> = {}): ShapeElement => ({
  ...base(),
  type: 'shape',
  kind,
  width: 300,
  height: 300,
  color: '#ef4444',
  strokeWidth: 10,
  fill: null,
  roundness: 0.15,
  dashed: false,
  ...SHAPE_DEFAULTS[kind],
  ...patch,
});

/** A post card, ready to fill in or to import from a link. */
export const createPost = (patch: Partial<PostElement> = {}): PostElement => ({
  ...base(),
  type: 'post',
  name: 'Your name',
  handle: 'yourhandle',
  verified: 'blue',
  text: 'Type the post here. #anime',
  avatar: null,
  media: null,
  clip: null,
  date: '',
  views: '',
  showStats: false,
  replies: '',
  reposts: '',
  likes: '',
  theme: 'light',
  width: 900,
  fontSize: 38,
  radius: 28,
  shadow: 0.5,
  sourceUrl: '',
  ...patch,
});

/** Placeholder shape for an empty sticker (width : height). */
export const PLACEHOLDER_ASPECT = 2.5;

/**
 * A new bubble or effect. `canvasHeight` (design units) lets focus lines cover the whole
 * canvas.
 */
export function createManga(kind: MangaKind, canvasHeight = 1350): MangaElement {
  const bubble = {
    ...base(),
    type: 'manga' as const,
    kind,
    fill: '#ffffff',
    strokeColor: '#000000',
    strokeWidth: 5,
    fontId: 'bangers',
    fontSize: 64,
    textColor: '#000000',
    density: 18,
    inner: 0.5,
    seed: newSeed(),
  };
  switch (kind) {
    case 'speech':
      return { ...bubble, width: 520, height: 340, tail: { x: -0.2, y: 0.75 }, text: 'Huh?!' };
    case 'thought':
      return { ...bubble, width: 540, height: 360, tail: { x: 0.3, y: 0.8 }, text: 'Hmm…' };
    case 'shout':
      return {
        ...bubble,
        width: 620,
        height: 440,
        tail: { x: 0.25, y: 0.75 },
        text: 'WHAT?!',
        fontSize: 84,
        strokeWidth: 6,
      };
    case 'caption':
      return {
        ...bubble,
        width: 560,
        height: 180,
        tail: null,
        text: 'Meanwhile…',
        fontId: 'inter',
        fontSize: 48,
        strokeWidth: 4,
      };
    case 'speed':
      return { ...bubble, width: 1080, height: 600, tail: null, text: '', density: 40 };
    case 'focus':
      return {
        ...bubble,
        width: 1080,
        height: canvasHeight,
        tail: null,
        text: '',
        fill: '#ffffff',
        density: 90,
        inner: 0.55,
      };
  }
}

/** A new box behind a text: dark, see-through, slightly rounded. */
export const DEFAULT_TEXT_BOX: TextBox = {
  color: '#000000',
  opacity: 0.7,
  padding: 0.3,
  roundness: 0.3,
};

/** A new gradient fill: yellow to orange, top to bottom. */
export const DEFAULT_TEXT_GRADIENT: TextGradient = { from: '#facc15', to: '#f97316', angle: 180 };

export const DEFAULT_BOX_FADE: BoxFade = {
  color: '#0a0f1e',
  opacity: 0.95,
  from: 'left',
  reach: 0.75,
};
