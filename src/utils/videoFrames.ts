/**
 * Reads exact frames of a video, for making GIFs and videos (loaded on demand).
 *
 * Mediabunny decodes them where the browser has a video decoder (WebCodecs) for the file:
 * fast, frame after frame. Where it doesn't (Firefox on Android has none at all), the
 * file is opened in a hidden video element instead, moved to each moment, and the frame
 * it shows is copied: slower, but it reads whatever the preview can play.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import { loadVideoFrame, releaseVideo, seekVideo } from './media';

export interface VideoFrame {
  canvas: CanvasImageSource;
}

/** Reads frames at one size. A frame's canvas is used again a few frames later. */
export interface FrameSink {
  getCanvas(time: number): Promise<VideoFrame | null>;
  canvasesAtTimestamps(times: number[]): AsyncGenerator<VideoFrame | null, void, unknown>;
}

export interface VideoFrames {
  /** The picture's size as shown. */
  width: number;
  height: number;
  /** When the first frame is, in seconds. */
  first: number;
  sink(width: number, height: number): FrameSink;
  close(): void;
}

/** One canvas drawn, one being read ahead, one spare. */
const POOL = 3;
/** A phone's browser may never answer a video it can't handle: give up after this. */
const PATIENCE_MS = 15_000;

/** Lands inside the frame that starts at a moment, not on the end of the one before. */
const INSIDE_FRAME = 0.001;

/** The moment to move a video of `duration` seconds to, to show the frame at `time`. */
export function seekTarget(time: number, duration: number): number {
  const at = Math.max(0, time) + INSIDE_FRAME;
  // Some recordings don't know their length.
  return Number.isFinite(duration) ? Math.min(at, Math.max(0, duration - INSIDE_FRAME)) : at;
}

function patiently<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Reading the video took too long')), PATIENCE_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

async function openDecoder(file: Blob): Promise<VideoFrames | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (track && (await track.canDecode())) {
      return {
        width: track.displayWidth,
        height: track.displayHeight,
        first: await track.getFirstTimestamp(),
        sink: (width, height) =>
          new CanvasSink(track, { width, height, fit: 'fill', poolSize: POOL }),
        close: () => input.dispose(),
      };
    }
  } catch (error) {
    // A file it can't make sense of: the video element may.
    console.warn(error);
  }
  input.dispose();
  return null;
}

async function openElement(file: Blob): Promise<VideoFrames | null> {
  const src = URL.createObjectURL(file);
  const video = await patiently(loadVideoFrame(src, 0)).catch(() => null);
  if (!video || !video.videoWidth || !video.videoHeight) {
    if (video) releaseVideo(video);
    URL.revokeObjectURL(src);
    return null;
  }

  const sink = (width: number, height: number): FrameSink => {
    const pool: HTMLCanvasElement[] = [];
    let turn = 0;
    const getCanvas = async (time: number): Promise<VideoFrame> => {
      const at = seekTarget(time, video.duration);
      if (Math.abs(video.currentTime - at) > 1e-6) await patiently(seekVideo(video, at));
      const canvas = (pool[turn] ??= document.createElement('canvas'));
      turn = (turn + 1) % POOL;
      // Setting the size also clears it.
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(video, 0, 0, width, height);
      return { canvas };
    };
    return {
      getCanvas,
      async *canvasesAtTimestamps(times) {
        for (const time of times) yield await getCanvas(time);
      },
    };
  };
  return {
    width: video.videoWidth,
    height: video.videoHeight,
    first: 0,
    sink,
    close: () => {
      releaseVideo(video);
      URL.revokeObjectURL(src);
    },
  };
}

/** Opens a video's frames, or null when this browser can't show its picture at all. */
export const openFrames = async (file: Blob): Promise<VideoFrames | null> =>
  (await openDecoder(file)) ?? openElement(file);
