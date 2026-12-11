/**
 * Saving a sticker: a still or moving WebP under WhatsApp's size limits, or a short MP4
 * of the sticker with its sound, to make a sound sticker in WhatsApp's sticker editor.
 */
import { AUDIO_SAMPLE_RATE } from './audio';
import { canvasToBlob } from './download';
import {
  CAPTION_FONT,
  drawStickerFrame,
  HINDI_FONT,
  loudness,
  MOTION_SECONDS,
  wrapWords,
  MOVING_MAX_BYTES,
  outlinedPicture,
  pictureBox,
  STICKER_SIDE,
  STILL_MAX_BYTES,
  type StickerLook,
} from './sticker';
import { animatedWebp } from './webpAnim';

export interface StickerArt {
  /** The (trimmed) picture, or the frames of a video moment. */
  pictures: HTMLCanvasElement[];
  ratio: number;
  /** Frames per second of `pictures` when there are several. */
  fps: number;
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

/** The outlined pictures at the size they're drawn on a square of `side`. */
export function artFor(art: StickerArt, look: StickerLook, side: number): HTMLCanvasElement[] {
  const box = pictureBox(art.ratio, side, look);
  return art.pictures.map((picture) =>
    outlinedPicture(picture, box.w, box.h, look.outline * side, look.outlineColor),
  );
}

/** Length of one round of the moving sticker: the video moment, or the movement. */
export function roundSeconds(art: StickerArt, look: StickerLook): number {
  return art.pictures.length > 1 ? art.pictures.length / art.fps : MOTION_SECONDS[look.motion];
}

/** Which of the outlined pictures shows `t` seconds in. */
export const pictureAt = <T>(pictures: T[], fps: number, t: number): T =>
  pictures[Math.max(0, Math.floor(t * fps + 1e-6)) % pictures.length]!;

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
  const outlined = artFor({ ...art, pictures: art.pictures.slice(0, 1) }, still, STICKER_SIDE);
  drawStickerFrame(ctx, STICKER_SIDE, outlined[0]!, art.ratio, still, 0, null);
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
  const seconds = roundSeconds(art, look);
  // Fewer frames per second only when even a low quality is too big.
  const tries = art.pictures.length > 1 ? [art.fps, art.fps / 1.5, art.fps / 2] : [15, 10, 8];
  let step = 0;
  const total = tries.length * QUALITIES.length;
  try {
    for (const fps of tries) {
      const count = Math.max(1, Math.round(seconds * fps));
      const ms = (seconds * 1000) / count;
      const frames: HTMLCanvasElement[] = [];
      for (let i = 0; i < count; i++) {
        const t = (i * ms) / 1000;
        const frame = document.createElement('canvas');
        frame.width = frame.height = STICKER_SIDE;
        const picture = pictureAt(outlined, art.fps, t);
        drawStickerFrame(ctx, STICKER_SIDE, picture, art.ratio, look, t, null);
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
    const levels = soundLevels(clip, FPS, frames);
    const writeFrames = async () => {
      for (let f = 0; f < frames; f++) {
        throwIfAborted(signal);
        const t = f / FPS;
        const picture = pictureAt(outlined, art.fps, t);
        drawStickerFrame(ctx, STICKER_SIDE, picture, art.ratio, look, t, background, levels[f]);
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

/** Longest video moment for a moving sticker, and its frames per second. */
export const MOMENT_MAX_SECONDS = 4;
export const MOMENT_FPS = 12;
/** Longest side of a video moment's frames (they're drawn at most about 440 px). */
const MOMENT_SIDE = 480;

/** A video's length in seconds. */
export async function videoLength(file: File): Promise<number> {
  const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
}

/** The frames of `length` seconds of a video from `from`, as sticker art. */
export async function videoMoment(
  file: File,
  from: number,
  length: number,
  onProgress: (p: number) => void,
  signal: AbortSignal,
): Promise<StickerArt> {
  const { cutVideo } = await import('./flipbookVideo');
  const shots = await cutVideo(
    file,
    from,
    from + length,
    MOMENT_FPS,
    (done, total) => onProgress(done / total),
    signal,
  );
  if (shots.length === 0) throw new Error("Couldn't read that part of the video");
  const pictures: HTMLCanvasElement[] = [];
  for (const shot of shots) {
    const bitmap = await createImageBitmap(shot.blob);
    const k = Math.min(1, MOMENT_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    pictures.push(canvas);
  }
  return { pictures, ratio: pictures[0]!.width / pictures[0]!.height, fps: MOMENT_FPS };
}

/** A sticker pack's 96 × 96 tray icon (PNG), from its first sticker. */
export async function trayIcon(art: StickerArt, look: StickerLook): Promise<Blob> {
  const plain = { ...look, motion: 'none' as const, caption: '' };
  const big = squareCanvas();
  const outlined = artFor({ ...art, pictures: art.pictures.slice(0, 1) }, plain, STICKER_SIDE);
  drawStickerFrame(big.ctx, STICKER_SIDE, outlined[0]!, art.ratio, plain, 0, null);
  const icon = squareCanvas(96);
  icon.ctx.imageSmoothingQuality = 'high';
  icon.ctx.drawImage(big.canvas, 0, 0, 96, 96);
  big.canvas.width = big.canvas.height = 0;
  return canvasToBlob(icon.canvas, 'image/png');
}

/** How loud a sound is at each frame (0–1), for the Talk movement. */
export function soundLevels(buffer: AudioBuffer, fps: number, frames: number): number[] {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  return loudness(channels, buffer.sampleRate, fps, frames);
}

export type TextStyle = 'bubble' | 'comic' | 'gradient' | 'neon';

export const TEXT_STYLES: ReadonlyArray<{ value: TextStyle; label: string }> = [
  { value: 'bubble', label: 'Bubble' },
  { value: 'comic', label: 'Comic' },
  { value: 'gradient', label: 'Rainbow' },
  { value: 'neon', label: 'Neon' },
];

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

/**
 * Words (or emoji) drawn big in a sticker style, on a see-through canvas: the picture
 * for a text sticker. Emoji keep their own colours; letters get the style.
 */
export function textArt(text: string, style: TextStyle): HTMLCanvasElement {
  const side = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  const font = (size: number) => `${size}px ${CAPTION_FONT}, "${HINDI_FONT}", ${EMOJI_FONT}`;
  const room = side * 0.86;
  let size = side * 0.42;
  let lines: string[] = [];
  for (; size > side * 0.06; size *= 0.92) {
    ctx.font = font(size);
    lines = wrapWords(text.trim(), room, (l) => ctx.measureText(l).width);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (lines.length * size * 1.05 <= side * 0.86 && widest <= room) break;
  }
  ctx.font = font(size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const gap = size * 1.05;
  const first = side / 2 - ((lines.length - 1) * gap) / 2;
  const top = first - size / 2;
  const bottom = first + (lines.length - 1) * gap + size / 2;

  const fill = (): string | CanvasGradient => {
    if (style === 'gradient') {
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      ['#ff3b6b', '#ff9f1c', '#ffe14d', '#3ddc97', '#3aa0ff', '#9b5cff'].forEach((c, i, all) =>
        g.addColorStop(i / (all.length - 1), c),
      );
      return g;
    }
    if (style === 'comic') return '#ffe14d';
    if (style === 'neon') return '#e9fbff';
    return '#ffffff';
  };

  const each = (draw: (line: string, y: number) => void) =>
    lines.forEach((line, i) => draw(line, first + i * gap));

  if (style === 'neon') {
    ctx.shadowColor = '#22d3ee';
    for (const blur of [size * 0.35, size * 0.15]) {
      ctx.shadowBlur = blur;
      ctx.lineWidth = size * 0.05;
      ctx.strokeStyle = '#22d3ee';
      each((line, y) => ctx.strokeText(line, side / 2, y, room));
    }
    ctx.shadowBlur = 0;
  } else {
    // A soft drop, then a thick dark edge.
    ctx.lineWidth = size * (style === 'bubble' ? 0.3 : 0.2);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    each((line, y) => ctx.strokeText(line, side / 2 + size * 0.04, y + size * 0.06, room));
    ctx.strokeStyle = style === 'bubble' ? '#1e1b4b' : '#111111';
    each((line, y) => ctx.strokeText(line, side / 2, y, room));
  }
  ctx.fillStyle = fill();
  each((line, y) => ctx.fillText(line, side / 2, y, room));
  if (style === 'bubble') {
    // A shine across the top of the letters.
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const shine = ctx.createLinearGradient(0, top, 0, bottom);
    shine.addColorStop(0, 'rgba(147,197,253,0.0)');
    shine.addColorStop(0.55, 'rgba(147,197,253,0.0)');
    shine.addColorStop(0.56, 'rgba(147,197,253,0.45)');
    shine.addColorStop(1, 'rgba(147,197,253,0.45)');
    ctx.fillStyle = shine;
    each((line, y) => ctx.fillText(line, side / 2, y, room));
    ctx.restore();
  }
  return canvas;
}
