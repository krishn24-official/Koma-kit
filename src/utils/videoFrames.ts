/**
 * Reads exact frames of a video, for GIFs, videos, flipbooks and frame sheets (loaded on
 * demand).
 *
 * Mediabunny decodes them where the browser has a video decoder (WebCodecs) for the file:
 * fast, frame after frame. Where it doesn't (Firefox on Android has none at all), the
 * file is opened in a hidden video element instead, moved to each moment, and the frame
 * it shows is copied: slower, but it reads whatever the preview can play.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, EncodedPacketSink, Input } from 'mediabunny';
import { loadVideoFrame, releaseVideo, seekVideo } from './media';

export interface VideoFrame {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  /** When the frame starts, in seconds (the time asked for, if that isn't known). */
  timestamp: number;
}

/** Reads frames at one size. */
export interface FrameSink {
  getCanvas(time: number): Promise<VideoFrame | null>;
  canvasesAtTimestamps(times: number[]): AsyncGenerator<VideoFrame | null, void, unknown>;
  /** Every frame on screen from `from` up to `to` seconds. */
  canvases(from: number, to: number): AsyncGenerator<VideoFrame, void, unknown>;
}

export interface VideoFrames {
  /** The picture's size as shown. */
  width: number;
  height: number;
  /** When the first frame is, in seconds. */
  first: number;
  /** `pool`: how many canvases take turns (a frame's canvas is drawn on again after). */
  sink(width: number, height: number, pool?: number): FrameSink;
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

/** Frames can be stored a little out of order: this many past the end is surely the end. */
const PAST_END = 32;
/** Frames a second to assume when a file doesn't say when its frames are. */
const GUESSED_FPS = 30;

/** The start times on screen from `from` up to `to`, of all the `starts` (in order). */
export function startsBetween(starts: readonly number[], from: number, to: number): number[] {
  // The last one at or before `from` is still on screen then.
  let first = 0;
  while (first + 1 < starts.length && starts[first + 1]! <= from + 1e-6) first++;
  return starts.slice(first).filter((t) => t < to);
}

/** When the frame on screen at `time` starts, or `time` itself when that isn't known. */
export function startAt(starts: readonly number[], time: number): number {
  let start = time;
  for (const t of starts) {
    if (t > time + 1e-6) break;
    start = t;
  }
  return start;
}

/**
 * When the frames on screen from `from` to `to` start, read from the file without decoding
 * any. Empty when the file doesn't tell.
 */
async function frameStarts(file: Blob, from: number, to: number): Promise<number[]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return [];
    const packets = new EncodedPacketSink(track);
    const light = { metadataOnly: true };
    const start =
      (await packets.getKeyPacket(from, light)) ?? (await packets.getFirstPacket(light));
    if (!start) return [];
    const starts: number[] = [];
    let past = 0;
    for await (const { timestamp } of packets.packets(start, undefined, light)) {
      starts.push(timestamp);
      past = timestamp > to ? past + 1 : 0;
      if (past >= PAST_END) break;
    }
    return startsBetween(
      starts.sort((a, b) => a - b),
      from,
      to,
    );
  } catch (error) {
    console.warn(error);
    return [];
  } finally {
    input.dispose();
  }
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
        sink: (width, height, pool = POOL) =>
          new CanvasSink(track, { width, height, fit: 'fill', poolSize: pool }),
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

  const sink = (width: number, height: number, size = POOL): FrameSink => {
    const pool: HTMLCanvasElement[] = [];
    let turn = 0;
    const getCanvas = async (time: number): Promise<VideoFrame> => {
      const at = seekTarget(time, video.duration);
      if (Math.abs(video.currentTime - at) > 1e-6) await patiently(seekVideo(video, at));
      const canvas = (pool[turn] ??= document.createElement('canvas'));
      turn = (turn + 1) % size;
      // Setting the size also clears it.
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(video, 0, 0, width, height);
      return { canvas, timestamp: time };
    };
    return {
      getCanvas,
      async *canvasesAtTimestamps(times) {
        if (times.length === 0) return;
        // Two times can fall on one frame: its real start tells the caller so.
        const starts = await frameStarts(file, Math.min(...times), Math.max(...times) + 1e-3);
        for (const time of times) {
          const { canvas } = await getCanvas(time);
          yield { canvas, timestamp: startAt(starts, time) };
        }
      },
      async *canvases(from, to) {
        let starts = await frameStarts(file, from, to);
        if (starts.length === 0) {
          const count = Math.max(1, Math.ceil((to - from) * GUESSED_FPS - 1e-6));
          starts = Array.from({ length: count }, (_, i) => from + i / GUESSED_FPS);
        }
        for (const time of starts) yield await getCanvas(time);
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

/** Opens a video's frames; an error to show when this browser can't show its picture. */
export async function needFrames(file: Blob): Promise<VideoFrames> {
  const video = await openFrames(file);
  if (!video) {
    throw new Error("This browser can't read that video's picture. Try the latest Chrome");
  }
  return video;
}
