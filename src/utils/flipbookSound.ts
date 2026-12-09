/**
 * The flipbook's soundtrack: the user's music (or the video's own sound) and, if wanted, a
 * soft paper rustle as each page is let go. Mixed into one buffer for the preview and the
 * MP4, so both sound the same.
 */
import { AUDIO_SAMPLE_RATE } from './audio';
import { flipDuration, LEAD } from './flipbook';

export interface FlipSound {
  name: string;
  buffer: AudioBuffer;
  /** Taken from the video the pages were cut from. */
  fromVideo: boolean;
  /** Pages per second of video the pages were cut at (keeps a video's sound in step). */
  pace: number | null;
  /** Seconds into the sound where the book starts. */
  offset: number;
  /** Silence at the start of the book before the sound comes in. */
  delay: number;
  /** 0–1. */
  volume: number;
  fadeIn: boolean;
  fadeOut: boolean;
}

export interface FlipRustle {
  on: boolean;
  /** 0–1. */
  volume: number;
}

const CHANNELS = 2;
const FADE = 1;

/** Short burst of noise that, filtered, sounds like a page slipping off a thumb. */
function rustleBuffer(context: BaseAudioContext): AudioBuffer {
  const length = Math.round(0.09 * context.sampleRate);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < length; i++) {
    seed = (seed * 16807) % 2147483647;
    const noise = seed / 1073741823.5 - 1;
    const p = i / length;
    // Quick rise, then a fast fall.
    data[i] = noise * Math.min(1, p * 25) * Math.pow(1 - p, 3);
  }
  return buffer;
}

/** Mixes the soundtrack for a book of `pages` turned at `speed`, or null if silent. */
export async function renderSoundtrack(
  pages: number,
  speed: number,
  sound: FlipSound | null,
  rustle: FlipRustle,
): Promise<AudioBuffer | null> {
  const withSound = sound !== null && sound.volume > 0;
  const withRustle = rustle.on && rustle.volume > 0 && pages > 1;
  if (!withSound && !withRustle) return null;

  const duration = flipDuration(pages, speed);
  const length = Math.ceil(duration * AUDIO_SAMPLE_RATE);
  const mixer = new OfflineAudioContext(CHANNELS, length, AUDIO_SAMPLE_RATE);

  if (sound && withSound) {
    const node = mixer.createBufferSource();
    node.buffer = sound.buffer;
    const gain = mixer.createGain();
    node.connect(gain).connect(mixer.destination);
    const start = Math.min(sound.delay, duration);
    const end = Math.min(duration, start + Math.max(0, sound.buffer.duration - sound.offset));
    const fade = Math.min(FADE, (end - start) / 2);
    const level = gain.gain;
    if (sound.fadeIn && fade > 0) {
      level.setValueAtTime(0, start);
      level.linearRampToValueAtTime(sound.volume, start + fade);
    } else {
      level.setValueAtTime(sound.volume, 0);
    }
    if (sound.fadeOut && fade > 0) {
      level.setValueAtTime(sound.volume, end - fade);
      level.linearRampToValueAtTime(0, end);
    }
    if (end > start) node.start(start, Math.max(0, sound.offset));
  }

  if (withRustle) {
    const burst = rustleBuffer(mixer);
    // Fast flipping blurs into one rustle, so each page is quieter.
    const level = rustle.volume * Math.min(1, 6 / speed) * 0.9;
    const filter = mixer.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200;
    filter.Q.value = 0.8;
    filter.connect(mixer.destination);
    for (let i = 0; i < pages - 1; i++) {
      const node = mixer.createBufferSource();
      node.buffer = burst;
      // A little variety so it doesn't sound like a machine.
      node.playbackRate.value = 0.8 + ((i * 7919) % 41) / 100;
      const gain = mixer.createGain();
      gain.gain.value = level * (0.75 + ((i * 104729) % 26) / 100);
      node.connect(gain).connect(filter);
      node.start(LEAD + i / speed);
    }
  }

  const mixed = await mixer.startRendering();
  preventClipping(mixed);
  return mixed;
}

/** Loud music plus rustle can add up past full volume; scale down so nothing distorts. */
function preventClipping(buffer: AudioBuffer): void {
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    for (const sample of buffer.getChannelData(ch)) peak = Math.max(peak, Math.abs(sample));
  }
  if (peak <= 1) return;
  const gain = 0.98 / peak;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) data[i]! *= gain;
  }
}

/** Part of `buffer` from `offset`, `length` samples long. */
export function sliceAudio(buffer: AudioBuffer, offset: number, length: number): AudioBuffer {
  const out = new AudioBuffer({
    length,
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate,
  });
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.getChannelData(ch).set(buffer.getChannelData(ch).subarray(offset, offset + length));
  }
  return out;
}

/**
 * Plays the soundtrack under the preview. `sync` is called every frame with where the
 * book is; the sound starts, stops or jumps to keep up (after a seek, a loop or a new mix).
 */
export class SoundPlayer {
  private context: AudioContext | null = null;
  private node: AudioBufferSourceNode | null = null;
  private buffer: AudioBuffer | null = null;
  /** Where the book was last frame, to notice a seek or the loop starting over. */
  private last = 0;

  setBuffer(buffer: AudioBuffer | null): void {
    if (buffer === this.buffer) return;
    this.stop();
    this.buffer = buffer;
  }

  sync(playing: boolean, t: number): void {
    if (!playing || !this.buffer || t >= this.buffer.duration) {
      this.stop();
      return;
    }
    this.context ??= new AudioContext();
    if (this.context.state !== 'running') {
      // Browsers hold sound back until the page is tapped; try again next frame.
      void this.context.resume().catch(() => undefined);
      return;
    }
    // Frames are at most a few hundredths of a second apart; a bigger step is a jump.
    const jumped = t < this.last || t - this.last > 0.25;
    this.last = t;
    if (this.node && !jumped) return;
    this.stop();
    const node = this.context.createBufferSource();
    node.buffer = this.buffer;
    node.connect(this.context.destination);
    node.start(0, t);
    this.node = node;
  }

  stop(): void {
    if (!this.node) return;
    try {
      this.node.stop();
    } catch {
      // Already ended.
    }
    this.node.disconnect();
    this.node = null;
  }

  close(): void {
    this.stop();
    void this.context?.close().catch(() => undefined);
    this.context = null;
  }
}
