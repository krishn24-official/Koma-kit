/**
 * The chart's video (a bar chart race, or any chart growing in): an MP4, with music if
 * chosen, or a GIF. Loaded on demand.
 */
import { AUDIO_SAMPLE_RATE } from './audio';
import { sliceAudio } from './flipbookSound';
import { GifEncoder } from './gifEncoder';
import { gifDelay, gifFrameCount } from './gifSize';
import {
  drawGraph,
  GRAPH_WIDTH,
  loadGraphFonts,
  loadGraphPictures,
  SHAPE_HEIGHT,
  videoDuration,
  type GraphData,
  type GraphLook,
} from './graph';

const FPS = 30;
/** GIF frames per second: smooth enough for growing bars, and a smaller file. */
export const GIF_FPS = 15;

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Video size whose short side is `resolution` (1080: 1080 × 1080, 1080 × 1350, 1920 × 1080). */
export function videoSize(look: GraphLook, resolution: number) {
  const base = SHAPE_HEIGHT[look.shape];
  let scale = resolution / Math.min(GRAPH_WIDTH, base);
  const height = even(base * scale);
  if (look.shape !== 'wide') return { scale, width: even(GRAPH_WIDTH * scale), height };
  // Exactly 16:9 (1920 × 1080): the layout is a hair shorter, so less than a pixel is cut.
  const width = even((height * 16) / 9);
  scale = width / GRAPH_WIDTH;
  return { scale, width, height };
}

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Canceled', 'AbortError');
};

/** Music under the video: a decoded song (48 kHz) and where in it to start. */
export interface GraphMusic {
  name: string;
  buffer: AudioBuffer;
  /** Seconds into the song the video starts at. */
  start: number;
}

/** Fade-out at the end of the video, so the music doesn't stop mid-note. */
const FADE_OUT = 1.5;

/**
 * The video's soundtrack: `seconds` of the song from its start point, in stereo, fading
 * in quickly and out at the end. A song shorter than the video goes quiet after it ends.
 */
export function soundtrackFor(music: GraphMusic, seconds: number): AudioBuffer {
  const { buffer } = music;
  const rate = buffer.sampleRate;
  const length = Math.max(1, Math.ceil(seconds * rate));
  const out = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: rate });
  const from = Math.max(0, Math.round(music.start * rate));
  const fadeIn = Math.round(0.03 * rate);
  const fadeOut = Math.min(Math.round(FADE_OUT * rate), Math.floor(length / 3));
  for (let ch = 0; ch < 2; ch++) {
    const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
    const dst = out.getChannelData(ch);
    const end = Math.min(length, src.length - from);
    for (let i = 0; i < end; i++) {
      let gain = 1;
      if (i < fadeIn) gain = i / fadeIn;
      if (i > length - fadeOut) gain *= (length - i) / fadeOut;
      dst[i] = src[from + i]! * gain;
    }
  }
  return out;
}

export interface GraphVideoResult {
  blob: Blob;
  /** Something to tell (the music couldn't be kept…), or null. */
  warning: string | null;
}

/** Makes the chart's MP4, with `music` under it if given. `onProgress` gets 0–1. */
export async function exportVideo(
  data: GraphData,
  look: GraphLook,
  resolution: number,
  onProgress: (p: number) => void,
  signal: AbortSignal,
  music: GraphMusic | null = null,
): Promise<GraphVideoResult> {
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
  } = await import('mediabunny');
  const [, pictures] = await Promise.all([loadGraphFonts(look), loadGraphPictures(data)]);

  // The largest size up to `resolution` this browser can encode.
  let size = videoSize(look, resolution);
  for (let r = resolution; ; r = Math.round(r * 0.8)) {
    size = videoSize(look, r);
    const { width, height } = size;
    if (await canEncodeVideo('avc', { width, height, bitrate: QUALITY_HIGH })) break;
    if (r <= 360) throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }

  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d')!;
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: FPS });

  const duration = videoDuration(data, look);
  let audio: InstanceType<typeof AudioBufferSource> | null = null;
  let warning: string | null = null;
  if (music) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: 2,
      sampleRate: AUDIO_SAMPLE_RATE,
      bitrate: QUALITY_MEDIUM,
    });
    if (!codec) warning = "This browser can't save sound, so the MP4 is silent";
    else {
      if (codec !== 'aac') warning = 'Music was saved as Opus; some apps may not play it';
      audio = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM });
      output.addAudioTrack(audio);
    }
  }

  const writeAudio = async () => {
    if (!audio || !music) return;
    const soundtrack = soundtrackFor(music, duration);
    const rate = soundtrack.sampleRate;
    for (let at = 0; at < soundtrack.length; at += rate) {
      throwIfAborted(signal);
      await audio.add(sliceAudio(soundtrack, at, Math.min(rate, soundtrack.length - at)));
    }
  };

  const writeFrames = async () => {
    const frames = Math.ceil(duration * FPS);
    for (let f = 0; f < frames; f++) {
      throwIfAborted(signal);
      const seconds = f / FPS;
      drawGraph(ctx, data, look, size.scale, seconds, pictures);
      await source.add(seconds, 1 / FPS);
      onProgress((f + 1) / frames);
    }
  };

  try {
    await output.start();
    await Promise.all([writeFrames(), writeAudio()]);
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return { blob: new Blob([buffer], { type: 'video/mp4' }), warning };
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** Makes the chart's video as a looping GIF, `resolution` on the short side. */
export async function exportGif(
  data: GraphData,
  look: GraphLook,
  resolution: number,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  const [, pictures] = await Promise.all([loadGraphFonts(look), loadGraphPictures(data)]);
  const size = videoSize(look, resolution);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const encoder = new GifEncoder(size.width, size.height);
  const frames = gifFrameCount(videoDuration(data, look), GIF_FPS);
  try {
    for (let f = 0; f < frames; f++) {
      throwIfAborted(signal);
      drawGraph(ctx, data, look, size.scale, f / GIF_FPS, pictures);
      encoder.addFrame(ctx.getImageData(0, 0, size.width, size.height).data, gifDelay(f, GIF_FPS));
      onProgress((f + 1) / frames);
      // Lets the page update (and Cancel be tapped) between frames.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return encoder.finish();
  } finally {
    canvas.width = canvas.height = 0;
  }
}
