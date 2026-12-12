/**
 * Video sizes for posting: the four shapes every platform uses. A video can be made in
 * several at once (one file each), each laid out for its shape rather than stretched.
 */

export type VideoShape = '9:16' | '16:9' | '1:1' | '4:5';
/** A standard shape, or the tool's own shape (the design's size, the book's fit). */
export type SizeChoice = VideoShape | 'as-is';

export interface VideoShapeInfo {
  value: VideoShape;
  label: string;
  /** Where it fits. */
  places: string;
  /** Width ÷ height. */
  ratio: number;
}

export const VIDEO_SHAPES: ReadonlyArray<VideoShapeInfo> = [
  {
    value: '9:16',
    label: '9:16 tall',
    places: 'YouTube Shorts, Instagram Reels, TikTok, Facebook Reels, Stories, WhatsApp Status',
    ratio: 9 / 16,
  },
  {
    value: '16:9',
    label: '16:9 wide',
    places: 'YouTube video, Facebook video, X, LinkedIn',
    ratio: 16 / 9,
  },
  {
    value: '1:1',
    label: '1:1 square',
    places: 'Instagram & Facebook feed, X, WhatsApp chats',
    ratio: 1,
  },
  {
    value: '4:5',
    label: '4:5 portrait',
    places: 'Instagram & Facebook feed (fills more of the screen)',
    ratio: 4 / 5,
  },
];

/** "chart-9x16.mp4": the shape in the name, so several files don't overwrite each other. */
export const shapeFileName = (base: string, shape: VideoShape, ext: string) =>
  `${base}-${shape.replace(':', 'x')}.${ext}`;

/** The shapes in the list's order, without repeats; the first `fallback` when none. */
export function orderedShapes<T extends SizeChoice>(chosen: Iterable<T>, fallback: T): T[] {
  const set = new Set<SizeChoice>(chosen);
  const order: SizeChoice[] = ['as-is', ...VIDEO_SHAPES.map((s) => s.value)];
  const list = order.filter((v) => set.has(v)) as T[];
  return list.length ? list : [fallback];
}

/** The standard shape a width × height matches (within 1%), or null. */
export function matchingShape(width: number, height: number): VideoShape | null {
  const ratio = width / height;
  return VIDEO_SHAPES.find((s) => Math.abs(s.ratio / ratio - 1) < 0.01)?.value ?? null;
}

/** Progress over several videos: video `index` (from 0) at `p` (0–1) of `count`. */
export const overallProgress = (index: number, p: number, count: number) =>
  Math.min(1, (index + Math.min(1, Math.max(0, p))) / Math.max(1, count));
