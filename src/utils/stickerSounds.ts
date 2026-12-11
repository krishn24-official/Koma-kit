/**
 * Ready-made sticker sounds, made on the device with Web Audio (no sound files to
 * download or licence). Each is a short recipe of tones and filtered noise.
 */
import { AUDIO_SAMPLE_RATE } from './audio';

export type PresetSound = 'boing' | 'pop' | 'rimshot' | 'whoosh' | 'ding' | 'wahwah';

export const PRESET_SOUNDS: ReadonlyArray<{ value: PresetSound; label: string }> = [
  { value: 'boing', label: 'Boing' },
  { value: 'pop', label: 'Pop' },
  { value: 'rimshot', label: 'Ba-dum-tss' },
  { value: 'whoosh', label: 'Whoosh' },
  { value: 'ding', label: 'Ding' },
  { value: 'wahwah', label: 'Wah-wah' },
];

/** Each sound's length in seconds. */
export const PRESET_SECONDS: Record<PresetSound, number> = {
  boing: 0.9,
  pop: 0.25,
  rimshot: 1.6,
  whoosh: 0.8,
  ding: 1.6,
  wahwah: 2.6,
};

/** White noise, the same every time. */
function noise(context: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = context.createBuffer(
    1,
    Math.ceil(seconds * context.sampleRate),
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 16807) % 2147483647;
    data[i] = seed / 1073741823.5 - 1;
  }
  return buffer;
}

/** A gain that rises fast at `at`, then dies away over `decay` seconds. */
function hit(context: BaseAudioContext, at: number, level: number, decay: number): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, 0);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  gain.connect(context.destination);
  return gain;
}

function tone(
  context: BaseAudioContext,
  type: OscillatorType,
  at: number,
  length: number,
  into: AudioNode,
): OscillatorNode {
  const osc = context.createOscillator();
  osc.type = type;
  osc.connect(into);
  osc.start(at);
  osc.stop(at + length);
  return osc;
}

function noiseBurst(
  context: BaseAudioContext,
  at: number,
  length: number,
  filter: BiquadFilterType,
  frequency: number,
  into: AudioNode,
): BiquadFilterNode {
  const node = context.createBufferSource();
  node.buffer = noise(context, length);
  const f = context.createBiquadFilter();
  f.type = filter;
  f.frequency.value = frequency;
  node.connect(f).connect(into);
  node.start(at);
  return f;
}

const RECIPES: Record<PresetSound, (c: OfflineAudioContext) => void> = {
  boing(c) {
    const out = hit(c, 0, 0.6, 0.85);
    const osc = tone(c, 'sine', 0, 0.9, out);
    osc.frequency.setValueAtTime(110, 0);
    osc.frequency.exponentialRampToValueAtTime(330, 0.12);
    osc.frequency.exponentialRampToValueAtTime(180, 0.85);
    // The spring's wobble: a fast vibrato that dies down.
    const lfo = c.createOscillator();
    lfo.frequency.value = 14;
    const depth = c.createGain();
    depth.gain.setValueAtTime(60, 0);
    depth.gain.exponentialRampToValueAtTime(2, 0.85);
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(0);
    lfo.stop(0.9);
  },
  pop(c) {
    const out = hit(c, 0, 0.7, 0.12);
    const osc = tone(c, 'sine', 0, 0.15, out);
    osc.frequency.setValueAtTime(300, 0);
    osc.frequency.exponentialRampToValueAtTime(1400, 0.06);
    noiseBurst(c, 0, 0.03, 'highpass', 2000, hit(c, 0, 0.25, 0.03));
  },
  rimshot(c) {
    for (const [at, pitch] of [
      [0, 180],
      [0.22, 120],
    ] as const) {
      const osc = tone(c, 'sine', at, 0.3, hit(c, at, 0.8, 0.25));
      osc.frequency.setValueAtTime(pitch * 1.6, at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + 0.08);
    }
    // The cymbal: bright noise ringing out.
    noiseBurst(c, 0.45, 1.15, 'highpass', 6000, hit(c, 0.45, 0.5, 1.1));
    noiseBurst(c, 0.45, 0.2, 'bandpass', 3500, hit(c, 0.45, 0.4, 0.18));
  },
  whoosh(c) {
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, 0);
    gain.gain.exponentialRampToValueAtTime(0.9, 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, 0.78);
    gain.connect(c.destination);
    const filter = noiseBurst(c, 0, 0.8, 'bandpass', 300, gain);
    filter.Q.value = 1.5;
    filter.frequency.setValueAtTime(300, 0);
    filter.frequency.exponentialRampToValueAtTime(3000, 0.35);
    filter.frequency.exponentialRampToValueAtTime(400, 0.78);
  },
  ding(c) {
    for (const [pitch, level] of [
      [1320, 0.45],
      [2640, 0.15],
      [3960, 0.06],
    ] as const) {
      tone(c, 'sine', 0, 1.6, hit(c, 0, level, 1.55)).frequency.value = pitch;
    }
  },
  wahwah(c) {
    const notes = [
      [0, 0.45, 294],
      [0.5, 0.45, 277],
      [1, 0.45, 262],
      [1.5, 1.05, 247],
    ] as const;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    filter.connect(c.destination);
    for (const [at, length, pitch] of notes) {
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.35, at + 0.06);
      gain.gain.setValueAtTime(0.35, at + length - 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      gain.connect(filter);
      const osc = tone(c, 'sawtooth', at, length, gain);
      osc.frequency.setValueAtTime(pitch * 1.03, at);
      osc.frequency.exponentialRampToValueAtTime(pitch, at + 0.15);
      if (length > 0.6) {
        // The last, long note wobbles.
        const lfo = c.createOscillator();
        lfo.frequency.value = 6;
        const depth = c.createGain();
        depth.gain.value = 8;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(at + 0.2);
        lfo.stop(at + length);
      }
    }
  },
};

/** Makes one of the ready-made sounds. */
export async function presetSound(sound: PresetSound): Promise<AudioBuffer> {
  const seconds = PRESET_SECONDS[sound];
  const context = new OfflineAudioContext(
    2,
    Math.ceil(seconds * AUDIO_SAMPLE_RATE),
    AUDIO_SAMPLE_RATE,
  );
  RECIPES[sound](context);
  return context.startRendering();
}
