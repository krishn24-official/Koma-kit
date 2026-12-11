/**
 * Saving a sticker: a still or moving WebP under WhatsApp's size limits, or a short MP4
 * of the sticker with its sound, to make a sound sticker in WhatsApp's sticker editor.
 */
import { AUDIO_SAMPLE_RATE } from './audio';
import { canvasToBlob } from './download';
import {
  drawStickerFrame,
  loopFrames,
  MOVING_MAX_BYTES,
  outlinedPicture,
  pictureBox,
  STICKER_SIDE,
  STILL_MAX_BYTES,
  type StickerLook,
} from './sticker';
import { animatedWebp } from './webpAnim';

export interface StickerArt {
  /** The (trimmed) picture. */
  picture: HTMLCanvasElement;
  ratio: number;
}

export interface StickerSound {
  buffer: AudioBuffer;
  /** Seconds into the sound where the clip starts. */
  from: number;
  /** Clip length in seconds. */
  length: number;
}

const throwIfAborted = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Canceled', 'AbortError');
};

/** The outlined picture at the size it's drawn on a square of `side`. */
export function artFor(art: StickerArt, look: StickerLook, side: number): HTMLCanvasElement {
  const box = pictureBox(art.ratio, side, look);
  return outlinedPicture(art.picture, box.w, box.h, look.outline * side, look.outlineColor);
}

function squareCanvas(side = STICKER_SIDE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return { canvas, ctx: canvas.getContext('2d')! };
}

const bytesOf = async (canvas: HTMLCanvasElement, quality: number) =>
  new Uint8Array(await (await canvasToBlob(canvas, 'image/webp', quality)).arrayBuffer());

/** Best quality from `qualities` (high to low) whose result is at most `max` bytes. */
async function bestUnder<T extends { length: number }>(
  qualities: number[],
  max: number,
  make: (quality: number) => Promise<T>,
): Promise<T | null> {
  for (const q of qualities) {
    const result = await make(q);
    if (result.length <= max) return result;
  }
  return null;
}

const QUALITIES = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];

/** A still 512 × 512 WebP sticker, at most 100 KB. */
export async function stillSticker(art: StickerArt, look: StickerLook): Promise<Blob> {
  const still = { ...look, motion: 'none' as const };
  const { canvas, ctx } = squareCanvas();
  drawStickerFrame(ctx, STICKER_SIDE, artFor(art, still, STICKER_SIDE), art.ratio, still, 0, null);
  const bytes = await bestUnder(QUALITIES, STILL_MAX_BYTES, (q) => bytesOf(canvas, q));
  canvas.width = canvas.height = 0;
  if (!bytes) throw new Error("Couldn't make the sticker small enough");
  return new Blob([bytes], { type: 'image/webp' });
}

/** A moving 512 × 512 WebP sticker (one round of the movement, looping), at most 500 KB. */
export async function movingSticker(
  art: StickerArt,
  look: StickerLook,
  onProgress: (p: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const { canvas, ctx } = squareCanvas();
  const outlined = artFor(art, look, STICKER_SIDE);
  // Fewer frames per second only when even a low quality is too big.
  const tries = [15, 10, 8];
  let step = 0;
  const total = tries.length * QUALITIES.length;
  try {
    for (const fps of tries) {
      const { count, ms } = loopFrames(look.motion, fps);
      const frames: HTMLCanvasElement[] = [];
      for (let i = 0; i < count; i++) {
        const frame = document.createElement('canvas');
        frame.width = frame.height = STICKER_SIDE;
        drawStickerFrame(ctx, STICKER_SIDE, outlined, art.ratio, look, (i * ms) / 1000, null);
        frame.getContext('2d')!.drawImage(canvas, 0, 0);
        frames.push(frame);
      }
      const file = await bestUnder(QUALITIES, MOVING_MAX_BYTES, async (q) => {
        throwIfAborted(signal);
        const stills = [];
        for (const frame of frames) stills.push({ webp: await bytesOf(frame, q), ms });
        onProgress(Math.min(0.99, ++step / total));
        return animatedWebp(stills, STICKER_SIDE, STICKER_SIDE);
      });
      frames.forEach((f) => (f.width = f.height = 0));
      if (file) return new Blob([file], { type: 'image/webp' });
    }
  } finally {
    canvas.width = canvas.height = 0;
  }
  throw new Error("Couldn't make the moving sticker small enough");
}

/** The sound's clip, as 48 kHz stereo, with a quick fade at both ends (no clicks). */
export async function clipSound(sound: StickerSound): Promise<AudioBuffer> {
  const length = Math.max(1, Math.round(sound.length * AUDIO_SAMPLE_RATE));
  const mixer = new OfflineAudioContext(2, length, AUDIO_SAMPLE_RATE);
  const node = mixer.createBufferSource();
  node.buffer = sound.buffer;
  const gain = mixer.createGain();
  const fade = Math.min(0.03, sound.length / 4);
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(1, fade);
  gain.gain.setValueAtTime(1, sound.length - fade);
  gain.gain.linearRampToValueAtTime(0, sound.length);
  node.connect(gain).connect(mixer.destination);
  node.start(0, sound.from, sound.length);
  return mixer.startRendering();
}

const FPS = 30;

/**
 * A square MP4 of the sticker moving on `background`, as long as the sound clip, with
 * the sound. For WhatsApp's Create sticker → pick this video → keep its sound.
 */
export async function soundStickerVideo(
  art: StickerArt,
  look: StickerLook,
  sound: StickerSound,
  background: string,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; warning: string | null }> {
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
  if (!(await canEncodeVideo('avc', { width: STICKER_SIDE, height: STICKER_SIDE }))) {
    throw new Error("This browser can't create MP4 videos. Try the latest Chrome.");
  }
  const codec = await getFirstEncodableAudioCodec(['aac', 'opus'], {
    numberOfChannels: 2,
    sampleRate: AUDIO_SAMPLE_RATE,
    bitrate: QUALITY_MEDIUM,
  });
  if (!codec) throw new Error("This browser can't save sound in a video. Try the latest Chrome.");
  const clip = await clipSound(sound);

  const { canvas, ctx } = squareCanvas();
  const outlined = artFor(art, look, STICKER_SIDE);
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: QUALITY_HIGH });
  const audio = new AudioBufferSource({ codec, bitrate: QUALITY_MEDIUM });
  output.addVideoTrack(video, { frameRate: FPS });
  output.addAudioTrack(audio);
  try {
    await output.start();
    const frames = Math.max(1, Math.ceil(sound.length * FPS));
    const writeFrames = async () => {
      for (let f = 0; f < frames; f++) {
        throwIfAborted(signal);
        drawStickerFrame(ctx, STICKER_SIDE, outlined, art.ratio, look, f / FPS, background);
        await video.add(f / FPS, 1 / FPS);
        onProgress((f + 1) / frames);
      }
    };
    await Promise.all([writeFrames(), audio.add(clip)]);
    await output.finalize();
    const buffer = output.target.buffer;
    if (!buffer) throw new Error('Video encoding produced no data');
    return {
      blob: new Blob([buffer], { type: 'video/mp4' }),
      warning: codec === 'aac' ? null : 'Sound was saved as Opus; some apps may not play it',
    };
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') {
      await output.cancel().catch(() => undefined);
    }
    throw error;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** Longest part of a sound file that's read (a sticker uses a few seconds of it). */
const READ_SECONDS = 120;

/** The sound of an audio file, or of a video (its sound track). Throws if there's none. */
export async function readSoundFile(file: File): Promise<AudioBuffer> {
  const { decodeAudioFile } = await import('./audio');
  try {
    const buffer = await decodeAudioFile(file);
    if (buffer.duration > 0) return buffer;
  } catch {
    // Not something the browser decodes by itself: try it as a video below.
  }
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  let duration: number;
  try {
    duration = await input.computeDuration();
  } finally {
    input.dispose();
  }
  const { readVideoSound } = await import('./flipbookVideo');
  return readVideoSound(file, 0, Math.min(duration, READ_SECONDS));
}
