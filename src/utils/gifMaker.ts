/**
 * Makes the GIF maker's GIF (loaded on demand): decodes exactly the frames needed from
 * the video with Mediabunny (fast, frame-accurate, also for long episodes), draws the
 * caption on each, and encodes them. Also estimates the file size from a few frames.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { GifCaption, GifSource } from '@/store/useGifStore';
import { captionFont, drawGifCaption } from './gifCaption';
import { GifEncoder } from './gifEncoder';
import { estimateGifBytes, gifDelay, gifFrameCount, type GifQuality } from './gifSize';
import { videoSize } from './videoSize';

export interface GifJob {
  source: GifSource;
  from: number;
  to: number;
  caption: GifCaption;
  quality: GifQuality;
}

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('GIF canceled', 'AbortError');
};

/** Pixel size of the GIF. */
export const gifOutputSize = (source: GifSource, resolution: number) =>
  videoSize(resolution, { width: source.width, height: source.height });

/** Opens the video's frames at the GIF's size, with a canvas to draw each GIF frame on. */
async function openVideo(job: GifJob) {
  const size = gifOutputSize(job.source, job.quality.resolution);
  const input = new Input({ source: new BlobSource(job.source.file), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track || !(await track.canDecode())) {
    input.dispose();
    throw new Error("This browser can't read that video's picture. Try an MP4 file");
  }
  const sink = new CanvasSink(track, {
    width: size.width,
    height: size.height,
    fit: 'fill',
    poolSize: 2,
  });
  const first = await track.getFirstTimestamp();
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  if ('fonts' in document && job.caption.text.trim()) {
    await document.fonts
      .load(captionFont(job.caption, size.width), job.caption.text)
      .catch(() => []);
  }
  /** One GIF frame: the video frame with the caption on it. */
  const compose = (frame: CanvasImageSource | null) => {
    if (frame) ctx.drawImage(frame, 0, 0, size.width, size.height);
    drawGifCaption(ctx, job.caption, size.width, size.height);
    return ctx.getImageData(0, 0, size.width, size.height).data;
  };
  return { input, sink, first, size, compose };
}

/** Estimated file size of the GIF, in bytes. */
export async function estimateGifMaker(job: GifJob): Promise<number> {
  const video = await openVideo(job);
  try {
    return await estimateGifBytes(job.to - job.from, job.quality, video.size, async (time) => {
      const frame = await video.sink.getCanvas(Math.max(video.first, job.from + time));
      return video.compose(frame?.canvas ?? null);
    });
  } finally {
    video.input.dispose();
  }
}

/** Makes the GIF. `onProgress` gets 0–1. */
export async function makeGif(
  job: GifJob,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const video = await openVideo(job);
  const { fps } = job.quality;
  const count = gifFrameCount(job.to - job.from, fps);
  const times = Array.from({ length: count }, (_, i) => Math.max(video.first, job.from + i / fps));
  const frames = video.sink.canvasesAtTimestamps(times);
  const encoder = new GifEncoder(video.size.width, video.size.height);
  let last: CanvasImageSource | null = null;
  try {
    for (let i = 0; i < count; i++) {
      throwIfAborted(signal);
      const next = await frames.next();
      if (!next.done && next.value) last = next.value.canvas;
      encoder.addFrame(video.compose(last), gifDelay(i, fps));
      onProgress((i + 1) / count);
      // Let the progress bar (and Cancel) update between frames.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return encoder.finish();
  } finally {
    await frames.return(undefined).catch(() => undefined);
    video.input.dispose();
  }
}
