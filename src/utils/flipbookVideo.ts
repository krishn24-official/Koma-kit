/**
 * The flipbook's heavy work, loaded on demand: cutting part of a video into pages, and
 * making the MP4 or GIF of the book being flipped.
 */
import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from 'mediabunny';
import type { FlipOptions, FlipPage } from '@/store/useFlipbookStore';
import { AUDIO_SAMPLE_RATE } from './audio';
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
import { renderSoundtrack, sliceAudio, type FlipSound } from './flipbookSound';
import { GifEncoder } from './gifEncoder';
import { collectPieces } from './filePieces';
import { gifDelay, gifFrameCount } from './gifSize';

/**
 * Longest side of a page cut from a video: sharp enough for 1080p, and smaller when
 * there are many pages so a whole video still fits in a phone's memory. (In the video
 * a page is drawn well under half the frame wide, so even the smallest stays sharp.)
 */
const pageSide = (count: number) =>
  count > 2400 ? 560 : count > 1200 ? 720 : count > 600 ? 800 : count > 250 ? 1024 : 1280;
/**
 * Flipbook videos longer than this (seconds) are written in pieces, not into one big
 * block of memory, which a phone may not be able to set aside for a long video.
 */
const LONG_VIDEO = 60;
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
      throw new Error("This browser can't read that video's picture. Try the latest Chrome");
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

/** The video's sound from `from` to `to` seconds, as one buffer. */
export async function readVideoSound(file: File, from: number, to: number): Promise<AudioBuffer> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('This video has no sound');
    if (!(await track.canDecode())) throw new Error("This browser can't read that video's sound");
    const { sampleRate, numberOfChannels } = track;
    const total = Math.round((to - from) * sampleRate);
    if (total <= 0) throw new Error('This video has no sound');
    const out = new AudioBuffer({ length: total, numberOfChannels, sampleRate });
    let written = 0;
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(from, to)) {
      if (written >= total) break;
      // Decoded pieces don't start exactly at `from`, so the first is cut to the sample.
      const skip = Math.max(0, Math.round((from - timestamp) * sampleRate));
      const take = Math.min(buffer.length - skip, total - written);
      if (take <= 0) continue;
      for (let ch = 0; ch < numberOfChannels; ch++) {
        const data = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
        out.getChannelData(ch).set(data.subarray(skip, skip + take), written);
      }
      written += take;
    }
    if (written === 0) throw new Error('This video has no sound');
    return out;
  } finally {
    input.dispose();
  }
}

/**
 * Makes the flipbook as an MP4 or a GIF. `onProgress` gets 0–1. Returns the file and a
 * note if the sound had to be left out.
 */
export async function exportFlipbook(
  pages: FlipPage[],
  options: FlipOptions,
  sound: FlipSound | null,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; warning: string | null }> {
  if (pages.length === 0) throw new Error('Add pages first');
  const pictureRatio = pages[0]!.width / pages[0]!.height;
  const ratio = frameRatio(options.shape, pictureRatio);
  const duration = flipDuration(pages.length, options.speed);
  const gif = options.format === 'gif';

  let size = flipVideoSize(ratio, gif ? options.gifSize : options.resolution);
  let video: Awaited<ReturnType<typeof openMp4>> | null = null;
  const soundtrack = gif
    ? null
    : await renderSoundtrack(pages.length, options.speed, sound, {
        on: options.rustle,
        volume: options.rustleVolume,
      });
  if (!gif) {
    video = await openMp4(ratio, options.resolution, soundtrack !== null, duration > LONG_VIDEO);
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

  const writeAudio = async () => {
    if (!soundtrack || !video?.audio) return;
    for (let at = 0; at < soundtrack.length; at += AUDIO_SAMPLE_RATE) {
      throwIfAborted(signal);
      const length = Math.min(AUDIO_SAMPLE_RATE, soundtrack.length - at);
      await video.audio.add(sliceAudio(soundtrack, at, length));
    }
  };

  const writeFrames = async () => {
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
  };

  try {
    await Promise.all([writeFrames(), writeAudio()]);
    if (encoder) return { blob: encoder.finish(), warning: null };
    await video!.output.finalize();
    return { blob: video!.result(), warning: video!.warning };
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

/**
 * An MP4 at the largest size up to `resolution` this browser can encode, with sound if
 * wanted. A `long` one is written in pieces (see LONG_VIDEO).
 */
async function openMp4(ratio: number, resolution: number, withSound: boolean, long: boolean) {
  const {
    AudioBufferSource,
    BufferTarget,
    CanvasSource,
    canEncodeVideo,
    getFirstEncodableAudioCodec,
    Mp4OutputFormat,
    Output,
    QUALITY_HIGH,
    QUALITY_MEDIUM,
    StreamTarget,
  } = await import('mediabunny');
  let size = flipVideoSize(ratio, resolution);
  for (let r = resolution; ; r = Math.round(r * 0.8)) {
    size = flipVideoSize(ratio, r);
    if (await canEncodeVideo('avc', { ...size, bitrate: QUALITY_HIGH })) break;
    if (r <= 360) throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  // Pieces: the file's index goes at the end instead of the start (players don't mind).
  const pieces = long ? collectPieces() : null;
  const target = pieces ? new StreamTarget(pieces.stream, { chunked: true }) : new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: long ? false : 'in-memory' }),
    target,
  });
  const result = () => {
    if (pieces) return pieces.toBlob('video/mp4');
    const buffer = (target as InstanceType<typeof BufferTarget>).buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return new Blob([buffer], { type: 'video/mp4' });
  };
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: VIDEO_FPS });
  let audio: InstanceType<typeof AudioBufferSource> | null = null;
  let warning: string | null = null;
  if (withSound) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: 2,
      sampleRate: AUDIO_SAMPLE_RATE,
      bitrate: QUALITY_MEDIUM,
    });
    if (!codec) {
      warning = "This browser can't save sound, so the MP4 is silent";
    } else {
      if (codec !== 'aac') warning = 'Sound was saved as Opus; some apps may not play it';
      audio = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM });
      output.addAudioTrack(audio);
    }
  }
  await output.start();
  return { canvas, size, output, source, audio, warning, result };
}
