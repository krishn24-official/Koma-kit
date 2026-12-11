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
  soundCues,
  videoDuration,
  type SoundCue,
  type GraphData,
  type GraphLook,
  type GraphPictures,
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

/** Another chart played after the first in the same video (a playlist). */
export interface VideoPart {
  data: GraphData;
  look: GraphLook;
}

interface PlacedPart extends VideoPart {
  start: number;
  duration: number;
  pictures: GraphPictures;
}

/** Seconds one chart fades into the next. */
const CROSSFADE = 0.35;

/** Length of a video of these charts, one after another. */
export const playlistDuration = (parts: VideoPart[]) =>
  parts.reduce((sum, p) => sum + videoDuration(p.data, p.look), 0);

/** Sound effects of every chart in the playlist, at their times in the whole video. */
export function playlistCues(parts: VideoPart[]): SoundCue[] {
  const cues: SoundCue[] = [];
  let start = 0;
  for (const p of parts) {
    if (p.look.sounds) {
      for (const c of soundCues(p.data, p.look)) cues.push({ ...c, at: c.at + start });
    }
    start += videoDuration(p.data, p.look);
  }
  return cues;
}

/** The charts, all in the first one's shape, each with its start, length and pictures. */
async function placeParts(parts: VideoPart[]): Promise<PlacedPart[]> {
  const shape = parts[0]!.look.shape;
  let start = 0;
  const timed = parts.map((p) => {
    const look = { ...p.look, shape };
    const duration = videoDuration(p.data, look);
    const placed = { data: p.data, look, start, duration };
    start += duration;
    return placed;
  });
  return Promise.all(
    timed.map(async (p) => {
      const [, pictures] = await Promise.all([
        loadGraphFonts(p.look),
        loadGraphPictures(p.data, p.look),
      ]);
      return { ...p, pictures };
    }),
  );
}

/**
 * Draws the playlist `seconds` in: the chart playing then, fading in over the last frame of
 * the one before.
 */
function drawPlaylist(
  ctx: CanvasRenderingContext2D,
  parts: PlacedPart[],
  seconds: number,
  scale: number,
  lastFrames: Map<number, HTMLCanvasElement>,
) {
  let i = parts.findIndex((p) => seconds < p.start + p.duration);
  if (i < 0) i = parts.length - 1;
  const part = parts[i]!;
  const local = seconds - part.start;
  drawGraph(ctx, part.data, part.look, scale, local, part.pictures);
  if (i === 0 || local >= CROSSFADE) return;
  let last = lastFrames.get(i - 1);
  if (!last) {
    const prev = parts[i - 1]!;
    last = document.createElement('canvas');
    last.width = ctx.canvas.width;
    last.height = ctx.canvas.height;
    drawGraph(last.getContext('2d')!, prev.data, prev.look, scale, prev.duration, prev.pictures);
    lastFrames.set(i - 1, last);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1 - local / CROSSFADE;
  ctx.drawImage(last, 0, 0);
  ctx.restore();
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

/** Adds a sound effect at `at` samples: a short soft tick, or a bell-like ding. */
function addCue(channels: Float32Array[], rate: number, at: number, kind: SoundCue['kind']) {
  const partials =
    kind === 'tick'
      ? [
          { freq: 1500, gain: 0.22, decay: 0.035 },
          { freq: 3000, gain: 0.06, decay: 0.02 },
        ]
      : [
          { freq: 1046.5, gain: 0.22, decay: 0.6 },
          { freq: 1568, gain: 0.12, decay: 0.45 },
          { freq: 2093, gain: 0.06, decay: 0.3 },
        ];
  const length = Math.round((kind === 'tick' ? 0.12 : 1.6) * rate);
  for (let i = 0; i < length; i++) {
    const tSec = i / rate;
    const attack = Math.min(1, i / (0.002 * rate));
    let v = 0;
    for (const p of partials)
      v += p.gain * Math.exp(-tSec / p.decay) * Math.sin(2 * Math.PI * p.freq * tSec);
    const j = at + i;
    for (const ch of channels) if (j < ch.length) ch[j]! += v * attack;
  }
}

/**
 * The video's soundtrack, `seconds` long in stereo: the song from its start point (fading
 * in quickly and out at the end; a song shorter than the video goes quiet after it ends),
 * with the sound effects on top.
 */
export function soundtrackFor(
  music: GraphMusic | null,
  seconds: number,
  cues: SoundCue[] = [],
): AudioBuffer {
  const rate = music?.buffer.sampleRate ?? AUDIO_SAMPLE_RATE;
  const length = Math.max(1, Math.ceil(seconds * rate));
  const out = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: rate });
  if (music) {
    const { buffer } = music;
    const from = Math.max(0, Math.round(music.start * rate));
    const fadeIn = Math.round(0.03 * rate);
    const fadeOut = Math.min(Math.round(FADE_OUT * rate), Math.floor(length / 3));
    // Under sound effects the music is a little quieter.
    const level = cues.length ? 0.8 : 1;
    for (let ch = 0; ch < 2; ch++) {
      const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
      const dst = out.getChannelData(ch);
      const end = Math.min(length, src.length - from);
      for (let i = 0; i < end; i++) {
        let gain = level;
        if (i < fadeIn) gain *= i / fadeIn;
        if (i > length - fadeOut) gain *= (length - i) / fadeOut;
        dst[i] = src[from + i]! * gain;
      }
    }
  }
  const channels = [out.getChannelData(0), out.getChannelData(1)];
  for (const cue of cues) addCue(channels, rate, Math.round(cue.at * rate), cue.kind);
  // Keeps peaks from clipping where effects land on loud music.
  for (const ch of channels)
    for (let i = 0; i < ch.length; i++) ch[i] = Math.max(-1, Math.min(1, ch[i]!));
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
  /** Charts played after this one (a playlist), in its shape. */
  more: VideoPart[] = [],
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
  const all: VideoPart[] = [{ data, look }, ...more];
  const parts = await placeParts(all);
  const lastFrames = new Map<number, HTMLCanvasElement>();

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

  const duration = playlistDuration(all);
  let audio: InstanceType<typeof AudioBufferSource> | null = null;
  let warning: string | null = null;
  const cues = playlistCues(all);
  if (music || cues.length) {
    const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], {
      numberOfChannels: 2,
      sampleRate: AUDIO_SAMPLE_RATE,
      bitrate: QUALITY_MEDIUM,
    });
    if (!codec) warning = "This browser can't save sound, so the MP4 is silent";
    else {
      if (codec !== 'aac') warning = 'Sound was saved as Opus; some apps may not play it';
      audio = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM });
      output.addAudioTrack(audio);
    }
  }

  const writeAudio = async () => {
    if (!audio) return;
    const soundtrack = soundtrackFor(music, duration, cues);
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
      drawPlaylist(ctx, parts, seconds, size.scale, lastFrames);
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
    for (const c of lastFrames.values()) c.width = c.height = 0;
  }
}

/** Makes the chart's video as a looping GIF, `resolution` on the short side. */
export async function exportGif(
  data: GraphData,
  look: GraphLook,
  resolution: number,
  onProgress: (p: number) => void,
  signal: AbortSignal,
  more: VideoPart[] = [],
): Promise<Blob> {
  const all: VideoPart[] = [{ data, look }, ...more];
  const parts = await placeParts(all);
  const lastFrames = new Map<number, HTMLCanvasElement>();
  const size = videoSize(look, resolution);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const encoder = new GifEncoder(size.width, size.height);
  const frames = gifFrameCount(playlistDuration(all), GIF_FPS);
  try {
    for (let f = 0; f < frames; f++) {
      throwIfAborted(signal);
      drawPlaylist(ctx, parts, f / GIF_FPS, size.scale, lastFrames);
      encoder.addFrame(ctx.getImageData(0, 0, size.width, size.height).data, gifDelay(f, GIF_FPS));
      onProgress((f + 1) / frames);
      // Lets the page update (and Cancel be tapped) between frames.
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return encoder.finish();
  } finally {
    canvas.width = canvas.height = 0;
    for (const c of lastFrames.values()) c.width = c.height = 0;
  }
}
