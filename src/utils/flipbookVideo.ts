/**
 * The flipbook's heavy work, loaded on demand: cutting part of a video into pages, and
 * making the MP4 or GIF of the book being flipped.
 */
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { FlipOptions, FlipPage } from '@/store/useFlipbookStore';
import {
  drawFlipFrame,
  flipDuration,
  flipLayout,
  flipStateAt,
  flipVideoSize,
  frameRatio,
  pagesInFrame,
  PrintedPages,
  type PageFaces,
} from './flipbook';
import { GifEncoder } from './gifEncoder';
import { gifDelay, gifFrameCount } from './gifSize';

/**
 * Longest side of a page cut from a video: sharp enough for 1080p, and smaller when
 * there are many pages so a whole video still fits in a phone's memory.
 */
const pageSide = (count: number) => (count > 600 ? 800 : count > 250 ? 1024 : 1280);
export const VIDEO_FPS = 30;

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
};

async function toJpeg(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not save a page'))),
      'image/jpeg',
      0.9,
    ),
  );
}

/** One page per 1/`perSecond` of the video from `from` to `to`, as JPEGs. */
export async function cutVideo(
  file: File,
  from: number,
  to: number,
  perSecond: number,
  onProgress: (done: number, total: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; width: number; height: number }[]> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) {
      throw new Error("This browser can't read that video's picture. Try an MP4 file");
    }
    const w = track.displayWidth;
    const h = track.displayHeight;
    const count = Math.max(1, Math.floor((to - from) * perSecond + 1e-6));
    const k = Math.min(1, pageSide(count) / Math.max(w, h));
    const width = Math.max(2, Math.round(w * k));
    const height = Math.max(2, Math.round(h * k));
    const sink = new CanvasSink(track, { width, height, fit: 'fill', poolSize: 1 });
    const first = await track.getFirstTimestamp();
    const times = Array.from({ length: count }, (_, i) => Math.max(first, from + i / perSecond));
    const pages: { blob: Blob; width: number; height: number }[] = [];
    const frames = sink.canvasesAtTimestamps(times);
    try {
      for (let i = 0; i < count; i++) {
        throwIfAborted(signal);
        const next = await frames.next();
        if (next.done) break;
        if (!next.value) continue;
        // The canvas is reused for the next frame, so it is saved right away.
        pages.push({ blob: await toJpeg(next.value.canvas), width, height });
        onProgress(i + 1, count);
      }
    } finally {
      await frames.return(undefined).catch(() => undefined);
    }
    return pages;
  } finally {
    input.dispose();
  }
}

/** Makes the flipbook as an MP4 or a GIF. `onProgress` gets 0–1. */
export async function exportFlipbook(
  pages: FlipPage[],
  options: FlipOptions,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  if (pages.length === 0) throw new Error('Add pages first');
  const pictureRatio = pages[0]!.width / pages[0]!.height;
  const ratio = frameRatio(options.shape, pictureRatio);
  const duration = flipDuration(pages.length, options.speed);
  const gif = options.format === 'gif';

  let size = flipVideoSize(ratio, gif ? options.gifSize : options.resolution);
  let video: Awaited<ReturnType<typeof openMp4>> | null = null;
  if (!gif) {
    video = await openMp4(ratio, options.resolution);
    size = video.size;
  }
  const canvas = video?.canvas ?? document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: gif })!;
  const layout = flipLayout(size.width, size.height, pictureRatio);
  const printed = new PrintedPages(pages, layout, options);
  const fps = gif ? options.gifFps : VIDEO_FPS;
  const frames = gif ? gifFrameCount(duration, fps) : Math.ceil(duration * fps);
  const encoder = gif ? new GifEncoder(size.width, size.height) : null;

  try {
    for (let f = 0; f < frames; f++) {
      throwIfAborted(signal);
      const t = f / fps;
      const needed = pagesInFrame(flipStateAt(pages.length, options.speed, t));
      const ready = new Map<number, PageFaces>();
      for (const i of needed) ready.set(i, await printed.get(i));
      // Start printing the next pages while this frame is drawn.
      const ahead = flipStateAt(pages.length, options.speed, t + 0.4);
      pagesInFrame(ahead).forEach((i) => void printed.get(i).catch(() => undefined));
      drawFlipFrame(ctx, layout, pages.length, t, options, (i) => ready.get(i) ?? null);
      if (encoder) {
        encoder.addFrame(ctx.getImageData(0, 0, size.width, size.height).data, gifDelay(f, fps));
        await new Promise((resolve) => setTimeout(resolve, 0));
      } else {
        await video!.source.add(t, 1 / fps);
      }
      onProgress((f + 1) / frames);
    }
    if (encoder) return encoder.finish();
    await video!.output.finalize();
    const buffer = video!.output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return new Blob([buffer], { type: 'video/mp4' });
  } catch (error) {
    if (video && (video.output.state === 'started' || video.output.state === 'pending')) {
      await video.output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    printed.close();
    canvas.width = canvas.height = 0;
  }
}

/** An MP4 at the largest size up to `resolution` this browser can encode. */
async function openMp4(ratio: number, resolution: number) {
  const { BufferTarget, CanvasSource, canEncodeVideo, Mp4OutputFormat, Output, QUALITY_HIGH } =
    await import('mediabunny');
  let size = flipVideoSize(ratio, resolution);
  for (let r = resolution; ; r = Math.round(r * 0.8)) {
    size = flipVideoSize(ratio, r);
    if (await canEncodeVideo('avc', { ...size, bitrate: QUALITY_HIGH })) break;
    if (r <= 360) throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  await output.start();
  return { canvas, size, output, source };
}
