import type { NewsArticle } from '@/utils/animeNews';
import type { TodayItem } from '@/utils/animeToday';

/** Canvas dimensions in design units (width is always 1080; height follows the shape). */
export interface AspectRatio {
  width: number;
  height: number;
}

/** The canvas shape the user picked, in real pixels (e.g. 1500 × 500 for an X header). */
export interface CanvasSize {
  /** Ratio or platform preset it came from; null for custom or dragged sizes. */
  presetId: string | null;
  width: number;
  height: number;
  /**
   * True when these exact pixels matter (platform presets, typed sizes), so export
   * offers an "exact size" option.
   */
  exact: boolean;
  /**
   * Set when the canvas is one wide picture to be cut into slides: an Instagram carousel
   * or the 2–4 pictures of a post on X. Any other size change drops it.
   */
  split?: SlideSplit;
}

/** Shape of each Instagram carousel slide. */
export type SlideShape = '4:5' | '1:1' | '3:4';

export type SlideSplit =
  | { platform: 'instagram'; slides: number; shape: SlideShape }
  /** 2–4: X's timeline grid; 5–20: a row of pictures of `shape` (default 1:1), swiped through. */
  | { platform: 'x'; pictures: number; shape?: SlideShape };

export interface CanvasPreset {
  id: string;
  label: string;
  hint: string;
  group: 'ratio' | 'platform';
  width: number;
  height: number;
}

/**
 * How media sits inside its cell.
 * - `scale` is relative to "cover" (1 = media exactly fills the cell).
 * - `offsetX` / `offsetY` move the centre, as a fraction of the cell's width / height.
 */
export interface ImageTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export type MediaKind = 'image' | 'video';

/** An image or video placed in a cell. */
export interface CellMedia {
  id: string;
  kind: MediaKind;
  /** Object URL for previewing. */
  src: string;
  /** Original file; video export decodes frames and audio from it. */
  file: File;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Full length of the source file in seconds (0 for images). */
  duration: number;
  /**
   * Seconds a video waits on its first frame after appearing, before it plays
   * (e.g. to play after another clip ends). Videos only (0 for images).
   */
  delay: number;
  /** True to leave this video's sound out of the preview and the export. */
  muted: boolean;
  /** Videos only: how loud its sound is, 0 to 1 (missing = 1). */
  volume?: number;
  /**
   * Videos only: repeat the (trimmed) clip until the next item in the box or the end of
   * the timeline, instead of holding its last frame. On by default for GIFs.
   */
  loop?: boolean;
  /**
   * Videos only: how fast it plays. 0.5 is half speed, 2 is double. Missing means normal.
   * The sound plays at the same speed.
   */
  speed?: number;
  /**
   * Seconds this item takes to fade in over the previous one in the same box.
   * Missing or 0 is a hard cut.
   */
  fadeIn?: number;
  /** Part of the picture/frame used, as fractions of it (x, y, w, h). Full = 0, 0, 1, 1. */
  crop: CellRect;
  /** Part of the source that plays, in seconds into the file. Videos only (0 for images). */
  trimStart: number;
  trimEnd: number;
  /** Timeline time in seconds when this item appears in its cell. */
  start: number;
  /** How it comes in when it appears; missing = it just shows. */
  enter?: BoxEnter;
  transform: ImageTransform;
  /**
   * Videos only: auto-reframe. The clip follows the person in it (the camera path, in
   * file time); its zoom stays as set. Missing or null = placed by hand.
   */
  reframe?: ReframePath | null;
}

/** Where a reframed clip looks over time: centres as fractions of the whole frame. */
export interface ReframePath {
  /** Seconds into the file. */
  times: number[];
  xs: number[];
  ys: number[];
}

export type BackgroundType = 'solid' | 'gradient' | 'image';

/**
 * How the background picture fits the canvas: 'cover' fills it (cropping the
 * edges), 'contain' shows the whole picture with the background color around it,
 * 'contain-blur' shows the whole picture over a blurred copy of itself.
 */
export type BackgroundFit = 'cover' | 'contain' | 'contain-blur';

export interface BackgroundImage {
  src: string;
  file: File;
  naturalWidth: number;
  naturalHeight: number;
}

/** All lengths are in design units (canvas width = 1080). */
export interface CanvasStyle {
  gap: number;
  padding: number;
  radius: number;
  backgroundType: BackgroundType;
  /** Solid fill; also drawn under gradients and images. */
  backgroundColor: string;
  gradientFrom: string;
  gradientTo: string;
  /** CSS-style angle in degrees: 0 = bottom → top, 90 = left → right. */
  gradientAngle: number;
  backgroundImage: BackgroundImage | null;
  backgroundBlur: number;
  /** Missing in older designs = 'cover'. */
  backgroundFit?: BackgroundFit;
  /** Darkening over the image, 0–1, so the boxes stand out. */
  backgroundDim: number;
  /** Darker edges over the whole design, 0–1. Missing in older designs. */
  vignette?: number;
  /** Film grain over the whole design, 0–1. */
  grain?: number;
}

export interface FontOption {
  id: string;
  label: string;
  family: string;
  weight: number;
  /** Has Japanese characters (kana and kanji). */
  japanese?: boolean;
  /** Has Hindi (Devanagari) letters. */
  hindi?: boolean;
}

import type { CellRect } from './layout';

export type TextAlign = 'left' | 'center' | 'right';

/** Shared by everything placed freely on the canvas. */
interface ElementBase {
  id: string;
  /**
   * Anchor position as a fraction of canvas width / height. The anchor is the
   * element's centre, except for left/right-aligned text where it is the left/right
   * edge (so lines of text stay aligned when edited).
   */
  x: number;
  y: number;
  /** Degrees, clockwise, around the anchor. */
  rotation: number;
  /** 0–1 */
  opacity: number;
  /** Hidden elements are left out of the preview and the download. */
  hidden: boolean;
  /** Locked elements can't be tapped or dragged on the canvas (select them in the list). */
  locked: boolean;
  /** When it shows on the timeline, and how it comes and goes. Missing = always shown. */
  timing?: ElementTiming;
  /** Part of a versus poster: what the poster was made from, so it can be edited again. */
  versus?: VersusInfo;
  /** Part of a poster made by a tool: what it was made from, so it can be edited again. */
  poster?: PosterInfo;
}

/** What a tool's poster was made from (its pictures are the ones in its boxes). */
export type PosterInfo =
  | {
      tool: 'countdown';
      title: string;
      /** What's coming: "Episode 12". */
      label: string;
      /** ISO date and time it comes out. */
      when: string;
    }
  | {
      tool: 'today';
      /** The picks shown, in order. */
      picks: TodayItem[];
    }
  | {
      tool: 'news';
      article: NewsArticle;
      shape: 'wide' | 'post' | 'story';
      summary: boolean;
    };

/** One stat row of a versus poster, 0–100 each side. */
export interface VersusStat {
  label: string;
  left: number;
  right: number;
}

/** What a versus poster was made from (its pictures are the ones in its boxes). */
export interface VersusInfo {
  left: string;
  right: string;
  /** The third fighter's name on a three-way poster, or null. */
  middle: string | null;
  stats: VersusStat[];
  animate: boolean;
}

/** How an element appears or disappears. */
export type ElementTransition =
  | 'none'
  | 'fade'
  | 'slide-up'
  | 'slide-down'
  | 'slide-left'
  | 'slide-right'
  | 'zoom'
  | 'pop'
  | 'blur'
  | 'drop'
  | 'stamp'
  | 'impact'
  | 'slash'
  | 'dash'
  | 'manga'
  | 'sparkle'
  | 'glitch'
  | 'ink';

/** How a picture comes into its box when it appears (e.g. in a build-up animation). */
export interface BoxEnter {
  kind: ElementTransition;
  /** Seconds it takes. */
  duration: number;
  /** Set on the last part of "Animate the poster": what happens once it has landed. */
  finish?: PosterFinish;
}

/** After the whole poster has come in: one big hit (flash, shake, focus lines) or a slow zoom. */
export type PosterFinish = 'hit' | 'zoom';

export interface ElementTiming {
  /** Seconds on the timeline when it appears. */
  from: number;
  /** Seconds when it disappears, or null to stay until the end. */
  until: number | null;
  enter: ElementTransition;
  exit: ElementTransition;
  /** Seconds each transition takes. */
  duration: number;
  /** Slowly zooms in while shown (keeps still pictures alive). */
  slowZoom: boolean;
  /** Set by "Animate the poster", so removing that animation takes only its own timings away. */
  build?: boolean;
  /** Set on the last part of "Animate the poster": what happens once it has landed. */
  finish?: PosterFinish;
}

export interface TextElement extends ElementBase {
  type: 'text';
  text: string;
  fontId: string;
  /** Font size in design units. */
  fontSize: number;
  align: TextAlign;
  /** Extra space between letters, as a percentage of the font size. */
  letterSpacing: number;
  color: string;
  strokeColor: string;
  /** Visible outline thickness as a percentage of the font size (0 = none). */
  strokeWidth: number;
  shadow: boolean;
  /** Colored box behind the text. Missing (older designs) or null = none. */
  box?: TextBox | null;
  /** Two-color fill instead of `color`. Missing or null = plain color. */
  gradient?: TextGradient | null;
  /**
   * Bend along an arc, as a share of a full circle (−100 to 100): positive arches up,
   * negative bends down. Missing or 0 = straight.
   */
  curve?: number;
  /** Letters that move: how the text is revealed and a motion while shown. Missing = still. */
  animation?: TextAnimation;
  /** A subtitle: white line at the bottom, shown only between its start and end. */
  subtitle?: boolean;
  /**
   * A caption made from speech: when each word is said, so the word being said lights
   * up. Such text is laid out word by word (whole words keep their shaping in every
   * script). Missing or null = an ordinary text.
   */
  spoken?: SpokenWords | null;
  /** The hook: the big line at the start of a video (adding a hook again replaces it). */
  hook?: boolean;
}

/** When each word of a caption is said, and how the word being said looks. */
export interface SpokenWords {
  /** Timeline time (seconds) each word starts, one per word of the text, in order. */
  times: number[];
  /** Color of the word being said. */
  color: string;
  /** The word being said grows a little (1 = it doesn't). */
  pop: number;
  /** The words as heard (before capitals), to restyle the captions later. */
  said?: string[];
}

/** How a text is revealed, letter by letter or word by word. */
export type TextReveal = 'none' | 'typewriter' | 'words' | 'pop' | 'drop';
/** A motion the letters keep doing while the text is shown. */
export type TextLoop = 'none' | 'wave' | 'bounce' | 'shake' | 'pulse';

export interface TextAnimation {
  reveal: TextReveal;
  loop: TextLoop;
  /** 0.5 (slow) to 2 (fast); 1 = normal. */
  speed: number;
}

/** A colored box behind a text, around all its lines. */
export interface TextBox {
  color: string;
  /** 0–1 */
  opacity: number;
  /** Space around the text, as a share of the font size. */
  padding: number;
  /** Corner roundness: 0 = square, 1 = fully rounded ends. */
  roundness: number;
}

/** Linear gradient over the letters, across the whole text block. */
export interface TextGradient {
  from: string;
  to: string;
  /** CSS-style angle in degrees: 90 = left → right, 180 = top → bottom. */
  angle: number;
}

/** An uploaded picture (logo, sticker). `src` is null for an empty placeholder. */
/** The picture a "character in front" copy stays on top of. */
export type FollowLink =
  { kind: 'cell'; index: number; itemId: string } | { kind: 'element'; id: string };

export interface StickerElement extends ElementBase {
  type: 'sticker';
  src: string | null;
  file: File | null;
  naturalWidth: number;
  naturalHeight: number;
  /** Part of the picture shown, as fractions of it (x, y, w, h). Full = 0, 0, 1, 1. */
  crop: CellRect;
  /** Width in design units of the shown (cropped) part; height follows its shape. */
  width: number;
  /** Placeholder label, e.g. "Anime logo". */
  label: string;
  /** Shape (width / height) of the empty placeholder slot. */
  slotAspect: number;
  /** Mirrored left ↔ right. */
  flipX: boolean;
  /** Outline the picture is cut to (logos, frames); 'none' shows the whole crop. */
  shape: StickerShape;
  /** Corners of a 'custom' shape, as fractions of the element's box. */
  points: Array<[number, number]> | null;
  /** For a piece taken out of a picture: where it came from (to remove the original). */
  cutFrom?: CutSource;
  /**
   * "Character in front": this is a cut-out copy of a picture, kept exactly on top of
   * it (re-placed whenever that picture moves), so text can sit behind the character.
   */
  follows?: FollowLink;
  border: PictureBorder;
  /** Sticker outline around the picture's own shape. Missing (older designs) = none. */
  stroke?: PictureStroke;
  /** How far each edge fades out to transparent, as a share of the picture (0 = none). */
  fade: StickerFade;
  /** Soft colored light around the picture's outline. */
  glow: StickerGlow;
  /** Shadow behind the picture's outline, so overlapping pictures separate. */
  shadow: StickerShadow;
  /** Color adjustments; 1 = unchanged. */
  adjust: StickerAdjust;
}

/** Blending effects shared by pictures on the canvas and grid boxes. */
export interface PictureEffects {
  border: PictureBorder;
  /** Sticker outline around the picture's own shape. Missing (older designs) = none. */
  stroke?: PictureStroke;
  fade: StickerFade;
  glow: StickerGlow;
  shadow: StickerShadow;
  adjust: StickerAdjust;
}

export type StickerShape =
  | 'none'
  | 'square'
  | 'rounded'
  | 'circle'
  | 'hexagon'
  | 'diamond'
  | 'triangle'
  | 'pentagon'
  | 'star'
  | 'heart'
  /** Drawn by the user: see `points`. */
  | 'custom';

/** The picture a cut-out piece was taken from: one on the canvas, or one in a box. */
export type CutSource =
  { kind: 'element'; id: string } | { kind: 'cell'; index: number; itemId: string };

/**
 * Sticker outline: a solid band around the picture's visible shape (its transparent
 * parts included, so a cut-out character gets a die-cut sticker edge).
 */
export interface PictureStroke {
  /** Design units (0 = none). */
  width: number;
  color: string;
}

/** Outline drawn just inside a picture's or box's edge (follows its shape). */
export interface PictureBorder {
  /** Design units (0 = none). */
  width: number;
  color: string;
}

export interface StickerFade {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface StickerGlow {
  color: string;
  /** 0 = off, up to 1. */
  strength: number;
  /** Blur size in design units. */
  size: number;
}

export interface StickerShadow {
  /** 0 = off, up to 1. */
  strength: number;
  /** Blur size in design units. */
  blur: number;
  /** Offset down/right in design units (follows the picture's rotation). */
  distance: number;
}

export interface StickerAdjust {
  brightness: number;
  contrast: number;
  saturation: number;
  /** −1 (cool, blue) to 1 (warm, orange); 0 = unchanged. Missing in older designs. */
  temperature?: number;
  /** −1 (green) to 1 (magenta); 0 = unchanged. */
  tint?: number;
  /** 0–1: lifts the blacks for a faded film look. */
  fade?: number;
  /** Blur radius in design units (0 = sharp). */
  blur?: number;
  /** 0–1: how much edges are sharpened (unsharp mask). */
  sharpen?: number;
}

/** A label in a rounded box, e.g. "NEW INFO". */
export interface BadgeElement extends ElementBase {
  type: 'badge';
  text: string;
  fontId: string;
  fontSize: number;
  letterSpacing: number;
  textColor: string;
  /** Fill color, or null for transparent. */
  fill: string | null;
  borderColor: string;
  /** Border thickness in design units (0 = none). */
  borderWidth: number;
  /** Space around the text, as multiples of the font size. */
  paddingX: number;
  paddingY: number;
  /** Corner roundness: 0 = square, 1 = fully rounded pill. */
  roundness: number;
}

export type MangaKind = 'speech' | 'thought' | 'shout' | 'caption' | 'speed' | 'focus';

/** A manga speech bubble (speech, thought, shout, caption) or effect (speed/focus lines). */
export interface MangaElement extends ElementBase {
  type: 'manga';
  kind: MangaKind;
  /** Box size in design units (a tail may reach outside it). */
  width: number;
  height: number;
  /** Where the tail points, from the centre, as a share of width / height. Null = none. */
  tail: { x: number; y: number } | null;
  /** Bubble fill, or the line color of effects. */
  fill: string;
  strokeColor: string;
  /** Visible outline thickness in design units (bubbles). */
  strokeWidth: number;
  /** Text inside a bubble. */
  text: string;
  fontId: string;
  fontSize: number;
  textColor: string;
  /** Number of spikes (shout) or lines (speed, focus). */
  density: number;
  /** Focus lines: size of the clear middle, 0–1. */
  inner: number;
  /** Picks the random spikes and lines; the same seed always gives the same shape. */
  seed: number;
}

/** A picture inside a post card (profile picture, attached picture). */
export interface PostPicture {
  src: string;
  file: Blob;
  width: number;
  height: number;
}

/** A video inside a post card. */
export interface PostClip {
  src: string;
  file: Blob;
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
  /** True to leave its sound out of the preview and the export. */
  muted: boolean;
  /** How loud its sound is, 0 to 1 (missing = 1). */
  volume?: number;
  /** Repeat until the end of the timeline instead of holding the last frame. */
  loop: boolean;
}

export type PostTheme = 'light' | 'dim' | 'dark';
export type PostVerified = 'none' | 'blue' | 'gold' | 'gray';
/** Whose posts the card looks like. */
export type PostPlatform = 'x' | 'instagram' | 'tiktok';
export type ChatApp = 'whatsapp' | 'instagram' | 'x' | 'messages';

export interface ChatMessage {
  id: string;
  text: string;
  /** True for a message from the phone's owner (on the right). */
  mine: boolean;
  /** Shown as typed, e.g. "9:41 PM"; empty hides it. */
  time: string;
}

/** A made-up chat, drawn as the chat screen of an app. */
export interface PostChat {
  app: ChatApp;
  /** Under the name, e.g. "online"; empty hides it. */
  status: string;
  /** Above the first message, e.g. "Today"; empty hides it. */
  day: string;
  /** The last message of the owner's has been read (blue ticks, "Seen"). */
  seen: boolean;
  /**
   * In videos, messages pop up one after another, this many seconds apart. Missing or
   * null: all there from the start.
   */
  popUp?: number | null;
  messages: ChatMessage[];
}

/** A post quoted inside a post card, drawn as a smaller box under it. */
export interface PostQuote {
  name: string;
  /** Without the @. */
  handle: string;
  verified: PostVerified;
  avatar: PostPicture | null;
  text: string;
  /** Its first picture (a video's cover). */
  media: PostPicture | null;
  /** Shown as typed after the handle, e.g. "Mar 22"; empty hides it. */
  date: string;
}

/** A social post card (name, handle, text, picture, date, counts), e.g. a post on X. */
export interface PostElement extends ElementBase {
  type: 'post';
  name: string;
  /** Without the @. */
  handle: string;
  verified: PostVerified;
  text: string;
  avatar: PostPicture | null;
  /** Picture attached to the post (for a video post, its cover). */
  media: PostPicture | null;
  /**
   * More pictures after `media` (the 2nd to the 4th), shown together in a grid. Not shown
   * with a clip. Missing in older designs.
   */
  photos?: PostPicture[];
  /** A quoted post, under the card's own. Missing in older designs. */
  quote?: PostQuote | null;
  /**
   * Video attached to the post, shown instead of the picture. It plays from when the
   * card appears (the start of the timeline, or the card's "show from" time).
   */
  clip: PostClip | null;
  /** Shown as typed, e.g. "10:14 AM · Mar 22, 2026"; empty hides it. */
  date: string;
  /** Shown as typed after the date, e.g. "110.9M"; empty hides it. */
  views: string;
  /** Reply, repost and like counts row. */
  showStats: boolean;
  replies: string;
  reposts: string;
  likes: string;
  /** Missing in older designs: X. */
  platform?: PostPlatform;
  /** How many saved it (TikTok only). */
  saves?: string;
  /**
   * Set for a chat instead of a post: the name, picture, check mark and look are the
   * card's own, the rest of the post isn't shown.
   */
  chat?: PostChat | null;
  theme: PostTheme;
  /** Card width in design units; the height follows the content. */
  width: number;
  /** Size of the post text in design units; everything else is sized from it. */
  fontSize: number;
  /** Corner radius in design units. */
  radius: number;
  /** 0 = no shadow, up to 1. */
  shadow: number;
  /** The post's address, when it was imported from a link. */
  sourceUrl: string;
}

export type ShapeKind = 'arrow' | 'line' | 'rect' | 'ellipse';

/** An arrow, line, box or circle drawn on top, e.g. to point at something. */
export interface ShapeElement extends ElementBase {
  type: 'shape';
  kind: ShapeKind;
  /** Box size in design units. Arrows and lines run along the width (rotate to aim them). */
  width: number;
  height: number;
  /** Line color. */
  color: string;
  /** Line thickness in design units. */
  strokeWidth: number;
  /** Inside of a box or circle, or null for none. */
  fill: string | null;
  /** Box corners: 0 = square, 1 = as round as the box allows. */
  roundness: number;
  dashed: boolean;
  /**
   * A progress bar (a box): `color` fills it from the left as the video plays, over
   * `fill` (the track). Missing or false = an ordinary box.
   */
  progress?: boolean;
}

/** A clip or picture shown on a screen. */
export interface ScreenMedia extends PostClip {
  kind: 'video' | 'image';
}

/** A device drawn around a screen, or 'none' for a bare screen (one in the picture). */
export type DeviceKind =
  | 'none'
  | 'tv'
  | 'crt'
  | 'monitor'
  | 'laptop'
  | 'tablet'
  | 'phone'
  | 'phone-wide';

/** How a reaction looks: a face-cam in a circle or rounded box, or the character cut out. */
export type ReactionKind = 'circle' | 'rounded' | 'cutout';

export interface ReactionLook {
  kind: ReactionKind;
  /** Face-cam border in design units (0 = none). */
  borderWidth: number;
  borderColor: string;
}

/**
 * Where the character is in each frame of a clip (or in a picture), found once by the
 * cut-out model: one picture holding every frame's mask side by side (white, see-through
 * where there's no character), in rows of `cols`.
 */
export interface ScreenMask {
  src: string;
  file: Blob;
  /** Masks per second of the clip (0 for a picture: one mask). */
  fps: number;
  count: number;
  cols: number;
  /** Size of one mask in the picture, in pixels. */
  width: number;
  height: number;
}

/** A point in design units. */
export interface DesignPoint {
  x: number;
  y: number;
}

/**
 * A clip or picture pinned onto a screen (a TV, phone or monitor in the picture or video
 * behind it), stretched in perspective so it sits on that screen.
 */
export interface ScreenElement extends ElementBase {
  type: 'screen';
  /** Null until a clip or picture is added (an empty screen shows only in the editor). */
  media: ScreenMedia | null;
  /**
   * The screen's corners: top left, top right, bottom right, bottom left, in design units
   * from the anchor (x, y), which is always the middle of their bounding box.
   */
  corners: [DesignPoint, DesignPoint, DesignPoint, DesignPoint];
  /** 'cover' keeps the clip's shape and cuts off what doesn't fit; 'fill' stretches it. */
  fit: 'cover' | 'fill';
  /** Seconds into the clip where it starts when the screen appears (to carry on a clip). */
  clipStart: number;
  /** A soft light reflection across the screen, 0 = none, up to 1. */
  glare: number;
  /** Light from the screen spilling around it, 0 = none, up to 1. */
  glow: number;
  /**
   * A device drawn around the clip (its corners are then the device's, and the clip plays
   * in its screen), or 'none' to put the clip on a screen in the picture.
   */
  device: DeviceKind;
  /** The device's body color. */
  deviceColor: string;
  /** A soft shadow under the whole thing, so it stands out from the background. 0 = none, up to 1. */
  shadow: number;
  /**
   * Set for a reaction (a GIF, clip or picture of someone reacting, put next to or in front
   * of the clip): its look. It's resized like a picture, not pinned by its corners.
   */
  reaction?: ReactionLook | null;
  /**
   * The character's outline in every frame, for a cut-out reaction; for a scene, the
   * outline of what stays in front of the clip (the character in the scene picture).
   */
  mask?: ScreenMask | null;
  /**
   * Set for a scene with a window: a picture (a room, someone watching the sky…) with the
   * clip playing in its window (the corners) and, once cut out, its character in front.
   */
  scene?: ScreenScene | null;
}

/** The picture of a scene with a window, centred on the screen's anchor. */
export interface ScreenScene {
  picture: PostPicture;
  /** Its size in design units. */
  width: number;
  height: number;
}

export type CanvasElement =
  | TextElement
  | StickerElement
  | BadgeElement
  | MangaElement
  | PostElement
  | ShapeElement
  | ScreenElement;
export type ElementType = CanvasElement['type'];

/**
 * A color fade over a box's picture, e.g. dark on the left so text stays readable.
 */
export interface BoxFade {
  color: string;
  /** Strength at the strongest edge, 0–1. */
  opacity: number;
  /**
   * Side the fade starts from. 'sides' darkens left and right (art in the middle);
   * 'full' tints the whole box evenly.
   */
  from: 'left' | 'right' | 'top' | 'bottom' | 'sides' | 'full';
  /** How far across the box the fade reaches, 0–1. */
  reach: number;
  /**
   * Share of the reach that stays at full strength before fading out (text over a solid
   * part stays readable on any picture). Missing = 0: it fades from the very edge.
   */
  hold?: number;
}

export type Selection = { kind: 'cell'; index: number } | { kind: 'element'; id: string } | null;

export type ExportFormat = 'png' | 'jpeg' | 'mp4' | 'webm' | 'gif';

/** Formats made from the timeline (the others are still images). */
export type VideoFormat = Extract<ExportFormat, 'mp4' | 'webm' | 'gif'>;

export interface ExportOptions {
  format: ExportFormat;
  /** Resolution multiplier for still images. */
  scale: number;
  /** JPEG quality, 0–1. */
  quality: number;
  /** MP4/WebM resolution, the "p" number (720, 1080): the video's short side in pixels. */
  videoWidth: number;
  /** GIF resolution, the "p" number (360 to 720). */
  gifWidth: number;
  /** GIF frames per second. */
  gifFps: number;
  /** Lower the GIF's size or speed as needed to stay under X's 15 MB limit. */
  gifFit: boolean;
  /** Part of the timeline a video or GIF covers, in seconds; null for all of it. */
  clip: { from: number; to: number } | null;
  fileName: string;
  /** On a carousel canvas: download one wide picture instead of the slides. */
  keepWhole?: boolean;
}

/**
 * A voice note as older versions saved it: one sound that played from the start.
 * Read only to bring old designs back (see `soundFromNote`).
 */
export interface VoiceNote {
  id: string;
  file: File;
  /** Object URL used to hear it in the editor. */
  src: string;
  name: string;
  /** Length in seconds. */
  duration: number;
}

/**
 * A sound on the timeline: a recorded voice note, music or any sound file. Several can
 * play at once; each has its own start, part of the file, volume and fades.
 */
export interface Sound extends VoiceNote {
  /** Timeline time (seconds) when it starts playing. */
  start: number;
  /** Part of the file that plays, in seconds into the file. */
  trimStart: number;
  trimEnd: number;
  /** 0 to 1. */
  volume: number;
  /** Seconds to rise from silence at its start, and to fall to silence at its end. */
  fadeIn: number;
  fadeOut: number;
  /**
   * Repeat until the end of the video, like background music. A repeating sound doesn't
   * make the video longer; one that plays once does (a voice note sets the length).
   */
  loop: boolean;
  /** How it was added: only changes its icon. */
  kind: 'voice' | 'music';
}
