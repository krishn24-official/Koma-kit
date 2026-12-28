import type {
  BadgeElement,
  BoxFade,
  MangaElement,
  MangaKind,
  PostElement,
  PostPicture,
  DeviceKind,
  ReactionKind,
  ScreenElement,
  ScreenMedia,
  ScreenScene,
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
import { DEVICE_DEFAULT_COLOR, DEVICE_SHAPES } from '@/utils/devices';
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

/** A made-up chat, with a few messages to change. */
export const createChat = (): PostElement =>
  createPost({
    name: 'Name',
    handle: '',
    verified: 'none',
    text: '',
    width: 860,
    fontSize: 38,
    radius: 44,
    chat: {
      app: 'whatsapp',
      status: 'online',
      day: 'Today',
      seen: true,
      messages: [
        { id: createId(), text: 'Did you watch the new episode?', mine: false, time: '9:41 PM' },
        { id: createId(), text: 'Not yet, no spoilers!', mine: true, time: '9:42 PM' },
        { id: createId(), text: 'Too late 😭', mine: false, time: '9:42 PM' },
      ],
    },
  });

/**
 * An empty screen to pin a clip onto: a 16:9 rectangle in the middle, `width` design
 * units wide, ready for its corners to be dragged onto the screen in the picture.
 */
export const createScreen = (width = 560, patch: Partial<ScreenElement> = {}): ScreenElement => {
  const w = width / 2;
  const h = (width * 9) / 16 / 2;
  return {
    ...base(),
    type: 'screen',
    media: null,
    corners: [
      { x: -w, y: -h },
      { x: w, y: -h },
      { x: w, y: h },
      { x: -w, y: h },
    ],
    fit: 'cover',
    clipStart: 0,
    glare: 0.25,
    glow: 0.3,
    device: 'none',
    deviceColor: '#17171a',
    shadow: 0,
    ...patch,
  };
};

/**
 * A device (phone, TV…) with a clip playing in its screen, `size` design units across its
 * longer side, in the middle of the canvas.
 */
export const createDevice = (
  device: Exclude<DeviceKind, 'none'>,
  size = 620,
  patch: Partial<ScreenElement> = {},
): ScreenElement =>
  createScreen(560, {
    device,
    corners: deviceCorners(device, size),
    glare: 0.15,
    glow: 0,
    deviceColor: DEVICE_DEFAULT_COLOR[device],
    shadow: 0.5,
    ...patch,
  });

/**
 * A reaction's corners: square for a circle face-cam, the clip's shape otherwise, `size`
 * design units across the longer side.
 */
export function reactionCorners(
  kind: ReactionKind,
  media: { width: number; height: number } | null,
  size: number,
): ScreenElement['corners'] {
  const aspect = kind === 'circle' || !media ? 1 : media.width / Math.max(1, media.height);
  const w = (aspect >= 1 ? size : size * aspect) / 2;
  const h = (aspect >= 1 ? size / aspect : size) / 2;
  return [
    { x: -w, y: -h },
    { x: w, y: -h },
    { x: w, y: h },
    { x: -w, y: h },
  ];
}

/** A reaction (face-cam or cut-out character) showing `media`, `size` units across. */
export const createReaction = (
  media: ScreenMedia,
  kind: ReactionKind = 'circle',
  size = 320,
  patch: Partial<ScreenElement> = {},
): ScreenElement =>
  createScreen(560, {
    media: media.kind === 'video' ? { ...media, loop: true } : media,
    reaction: { kind, borderWidth: kind === 'cutout' ? 0 : 8, borderColor: '#ffffff' },
    corners: reactionCorners(kind, media, size),
    glare: 0,
    glow: 0,
    shadow: 0.4,
    ...patch,
  });

/**
 * Where a scene's window starts: a box in its upper middle (a sky, a window or a TV is
 * usually there), for the dots to be dragged onto the real one.
 */
export function sceneWindowCorners(width: number, height: number): ScreenElement['corners'] {
  const left = -width * 0.32;
  const right = width * 0.32;
  const top = -height * 0.4;
  const bottom = height * 0.02;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ];
}

/** The window covering the whole scene: the clip plays behind everything but the character. */
export function sceneFullCorners(scene: Pick<ScreenScene, 'width' | 'height'>) {
  const w = scene.width / 2;
  const h = scene.height / 2;
  return [
    { x: -w, y: -h },
    { x: w, y: -h },
    { x: w, y: h },
    { x: -w, y: h },
  ] as ScreenElement['corners'];
}

/**
 * A scene with a window: `picture` filling `width` × `height` design units, its window
 * waiting for a clip. The character in front is cut out afterwards (see the panel).
 */
export const createScene = (
  picture: PostPicture,
  width: number,
  height: number,
  patch: Partial<ScreenElement> = {},
): ScreenElement =>
  createScreen(560, {
    scene: { picture, width, height },
    corners: sceneWindowCorners(width, height),
    glare: 0,
    glow: 0.25,
    shadow: 0,
    ...patch,
  });

/** A flat device's corners, `size` design units across its longer side. */
export function deviceCorners(
  device: Exclude<DeviceKind, 'none'>,
  size: number,
): ScreenElement['corners'] {
  const { width, height } = DEVICE_SHAPES[device];
  const k = size / Math.max(width, height);
  const w = (width * k) / 2;
  const h = (height * k) / 2;
  return [
    { x: -w, y: -h },
    { x: w, y: -h },
    { x: w, y: h },
    { x: -w, y: h },
  ];
}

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
