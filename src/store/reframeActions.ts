/**
 * Auto-reframe: finds the people in frames along each clip in a box (with a small
 * people finder, on the device) and makes the clip follow the main one (see
 * utils/reframe.ts).
 */
import { fromPreset, getCanvasPreset } from '@/constants/canvasSizes';
import type { CellMedia, ReframePath } from '@/types';
import { loadVideoFrame, releaseVideo, seekVideo } from '@/utils/media';
import type { PeopleFinder } from '@/utils/people/findPeople';
import { makePath, sampleTimes, spotFromPeople, type Spot } from '@/utils/reframe';
import { useEditorStore } from './useEditorStore';

/** Frames are sent this big (shortest side, pixels): the size the finder looks at. */
const FRAME_SIDE = 320;

/** The clips in boxes (videos), in box order. */
export function boxClips(cells = useEditorStore.getState().cells): CellMedia[] {
  return Object.keys(cells)
    .map(Number)
    .sort((a, b) => a - b)
    .flatMap((key) => (cells[key] ?? []).filter((item) => item.kind === 'video'));
}

/** True when the design is taller than it is wide. */
export const isTallDesign = (): boolean => {
  const { width, height } = useEditorStore.getState().canvasSize;
  return height > width;
};

/** Makes the design 9:16 (Reels, Shorts, TikTok); the clips keep their boxes. */
export function makeTall(): void {
  const story = getCanvasPreset('9:16');
  if (story) useEditorStore.getState().setCanvasSize(fromPreset(story));
}

/** A frame of `video` as pixels, at the finder's size. */
function framePixels(video: HTMLVideoElement): ImageData {
  const w0 = video.videoWidth;
  const h0 = video.videoHeight;
  const k = Math.min(1, FRAME_SIDE / Math.min(w0, h0));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(video, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** The camera path for one clip, or null when no one is in it. */
async function followClip(
  item: CellMedia,
  finder: PeopleFinder,
  onFrame: () => void,
  signal: AbortSignal,
): Promise<ReframePath | null> {
  const times = sampleTimes(item);
  const video = await loadVideoFrame(item.src, times[0]!);
  try {
    const spots: Spot[] = [];
    let previous: Spot = null;
    for (const t of times) {
      signal.throwIfAborted();
      await seekVideo(video, t);
      const spot = spotFromPeople(await finder.find(framePixels(video)), previous);
      spots.push(spot);
      if (spot) previous = spot;
      onFrame();
    }
    return makePath(times, spots);
  } finally {
    releaseVideo(video);
  }
}

export interface ReframeResult {
  followed: number;
  /** Clips with no one found in them (left as they were). */
  noPerson: number;
}

/**
 * Makes every clip in a box (or those with the given ids) follow its person, in one
 * undo step. `onProgress` gets the share of the model downloaded (the first time), then
 * of the frames looked at (0–1).
 */
export async function followPeople(
  onProgress: (stage: 'download' | 'look', fraction: number) => void,
  signal: AbortSignal,
  ids?: ReadonlySet<string>,
): Promise<ReframeResult> {
  const clips = boxClips().filter((c) => !ids || ids.has(c.id));
  const total = clips.reduce((n, c) => n + sampleTimes(c).length, 0);
  const { startPeopleFinder } = await import('@/utils/people/findPeople');
  const finder = await startPeopleFinder((f) => onProgress('download', f), signal);
  let done = 0;
  onProgress('look', 0);
  const paths = new Map<string, ReframePath>();
  let noPerson = 0;
  try {
    for (const clip of clips) {
      const path = await followClip(clip, finder, () => onProgress('look', ++done / total), signal);
      if (path) paths.set(clip.id, path);
      else noPerson += 1;
    }
  } finally {
    finder.close();
  }
  signal.throwIfAborted();
  if (paths.size > 0) {
    const cells = { ...useEditorStore.getState().cells };
    for (const [key, items] of Object.entries(cells)) {
      if (!items?.some((item) => paths.has(item.id))) continue;
      cells[Number(key)] = items.map((item) =>
        paths.has(item.id) ? { ...item, reframe: paths.get(item.id)! } : item,
      );
    }
    useEditorStore.setState({ cells });
  }
  return { followed: paths.size, noPerson };
}

/** Stops every clip following its person: each stays placed as it was before. */
export function stopFollowing(): void {
  const cells = { ...useEditorStore.getState().cells };
  for (const [key, items] of Object.entries(cells)) {
    if (!items?.some((item) => item.reframe)) continue;
    cells[Number(key)] = items.map((item) => (item.reframe ? { ...item, reframe: null } : item));
  }
  useEditorStore.setState({ cells });
}
