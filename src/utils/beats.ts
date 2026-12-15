/**
 * Finding the beat of a song, on the device: how loud it gets moment to moment (the
 * bass counted more, where the kick drum is), how often that pattern repeats (the
 * tempo), and where each beat falls, each one moved onto the nearest drum hit so songs
 * that drift a little still line up.
 */
import type { Sound } from '@/types';
import { soundPassLength } from './sound';

/** Samples per second the music is analysed at (plenty for drums, and quick). */
export const ANALYSIS_RATE = 11025;
/** Seconds per step of the loudness curve. */
const HOP = 0.005;
/** Tempos looked for. */
const MIN_BPM = 70;
const MAX_BPM = 180;
/** Tempo it leans to when two are equally likely (a song at 140 could be counted at 70). */
const LIKELY_BPM = 120;
/** How far (share of a beat) a beat may move to sit on a drum hit. */
const SNAP = 0.12;

export interface BeatInfo {
  /** Beats per minute. */
  bpm: number;
  /** Seconds into the file. */
  beats: number[];
}

/** One step of a one-pole low-pass filter: keeps the part below `hz`. */
const lowPassFactor = (hz: number, rate: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);

/** Samples per step of the loudness curve at `rate` (a step is about HOP seconds). */
export const hopOf = (rate: number): number => Math.max(1, Math.round(rate * HOP));

/**
 * How much the sound gets louder at each step (0 when it doesn't): high where a drum is
 * hit. One value every hopOf(rate) samples.
 */
export function onsetCurve(samples: Float32Array, rate: number): Float32Array {
  const hop = hopOf(rate);
  const steps = Math.floor(samples.length / hop);
  const bass = new Float32Array(steps);
  const all = new Float32Array(steps);
  const k = lowPassFactor(150, rate);
  let low = 0;
  for (let s = 0; s < steps; s++) {
    let eLow = 0;
    let eAll = 0;
    for (let i = s * hop, end = i + hop; i < end; i++) {
      const x = samples[i] ?? 0;
      low += k * (x - low);
      eLow += low * low;
      eAll += x * x;
    }
    bass[s] = Math.log1p(1000 * (eLow / hop));
    all[s] = Math.log1p(1000 * (eAll / hop));
  }
  const onset = new Float32Array(steps);
  for (let s = 1; s < steps; s++) {
    onset[s] =
      Math.max(0, (bass[s] ?? 0) - (bass[s - 1] ?? 0)) +
      0.5 * Math.max(0, (all[s] ?? 0) - (all[s - 1] ?? 0));
  }
  // Only rises above the nearby level count (steady loud parts aren't beats).
  const half = Math.round(0.25 / (hop / rate));
  const out = new Float32Array(steps);
  let sum = 0;
  for (let s = 0; s < Math.min(steps, half); s++) sum += onset[s] ?? 0;
  for (let s = 0; s < steps; s++) {
    if (s + half < steps) sum += onset[s + half] ?? 0;
    if (s - half - 1 >= 0) sum -= onset[s - half - 1] ?? 0;
    const count = Math.min(steps - 1, s + half) - Math.max(0, s - half) + 1;
    out[s] = Math.max(0, (onset[s] ?? 0) - sum / count);
  }
  return out;
}

/** Steps between beats, from how the curve repeats (with a part step, for accuracy). */
function beatPeriod(curve: Float32Array, step: number): number {
  const minLag = Math.floor(60 / MAX_BPM / step);
  const maxLag = Math.ceil(60 / MIN_BPM / step);
  const scores = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let i = lag; i < curve.length; i++) s += (curve[i] ?? 0) * (curve[i - lag] ?? 0);
    // Counting the double and half too, so the true beat beats its off-beats.
    const bpm = 60 / (lag * step);
    const lean = Math.exp(-0.5 * (Math.log2(bpm / LIKELY_BPM) / 0.9) ** 2);
    scores[lag] = (s / (curve.length - lag)) * lean;
  }
  let best = minLag;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if ((scores[lag] ?? 0) > (scores[best] ?? 0)) best = lag;
  }
  // Between steps: the top of a parabola through the best and its neighbours.
  const a = scores[best - 1] ?? 0;
  const b = scores[best] ?? 0;
  const c = scores[best + 1] ?? 0;
  const bend = a - 2 * b + c;
  return bend < 0 ? best + (0.5 * (a - c)) / bend : best;
}

/** Strongest point of the curve within `radius` steps of `at`. */
function peakNear(curve: Float32Array, at: number, radius: number): number {
  let best = Math.round(at);
  let value = -1;
  for (let i = Math.max(0, Math.round(at - radius)); i <= Math.round(at + radius); i++) {
    if (i >= curve.length) break;
    const v = curve[i] ?? 0;
    if (v > value) {
      value = v;
      best = i;
    }
  }
  return value > 0 ? best : at;
}

/** The tempo and beats of mono samples at `rate` per second; null if it has no beat. */
export function findBeats(samples: Float32Array, rate: number): BeatInfo | null {
  const curve = onsetCurve(samples, rate);
  /** Seconds per step of the curve. */
  const step = hopOf(rate) / rate;
  const minSteps = (60 / MIN_BPM / step) * 4;
  if (curve.length < minSteps) return null;
  let energy = 0;
  for (const v of curve) energy += v;
  if (energy <= 1e-6) return null;

  const period = beatPeriod(curve, step);
  // Where in the beat the hits fall: the offset whose every-beat points add up most.
  let phase = 0;
  let bestScore = -1;
  for (let p = 0; p < period; p++) {
    let score = 0;
    for (let at = p; at < curve.length; at += period) score += curve[Math.round(at)] ?? 0;
    if (score > bestScore) {
      bestScore = score;
      phase = p;
    }
  }
  // Each beat sits on the nearest hit; the next is looked for one beat after it.
  const beats: number[] = [];
  for (let at = phase; at < curve.length;) {
    const hit = peakNear(curve, at, period * SNAP);
    beats.push(hit * step);
    at = hit + period;
  }
  return { bpm: 60 / (period * step), beats };
}

/** Mono samples at ANALYSIS_RATE (averaged channels, every few samples averaged). */
export function toAnalysisSamples(
  channels: readonly Float32Array[],
  rate: number,
): { samples: Float32Array; rate: number } {
  const step = Math.max(1, Math.floor(rate / ANALYSIS_RATE));
  const length = Math.floor((channels[0]?.length ?? 0) / step);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (const channel of channels) {
      for (let j = i * step, end = j + step; j < end; j++) sum += channel[j] ?? 0;
    }
    samples[i] = sum / (step * Math.max(1, channels.length));
  }
  return { samples, rate: rate / step };
}

const found = new Map<File, Promise<BeatInfo | null>>();

/** The beats of a sound file (worked out once per file). */
export function beatsOfFile(file: File): Promise<BeatInfo | null> {
  let promise = found.get(file);
  if (!promise) {
    promise = (async () => {
      const context = new OfflineAudioContext(1, 1, 44100);
      const audio = await context.decodeAudioData(await file.arrayBuffer());
      const channels = Array.from({ length: audio.numberOfChannels }, (_, c) =>
        audio.getChannelData(c),
      );
      const { samples, rate } = toAnalysisSamples(channels, audio.sampleRate);
      return findBeats(samples, rate);
    })();
    found.set(file, promise);
    promise.catch(() => found.delete(file));
  }
  return promise;
}

/**
 * Timeline times of a sound's beats (only the part of the file that plays; a repeating
 * sound's beats again on every pass), up to timeline time `until`.
 */
export function beatsOnTimeline(
  sound: Sound,
  fileBeats: readonly number[],
  until: number,
): number[] {
  const pass = soundPassLength(sound);
  if (pass <= 0) return [];
  const inPart = fileBeats.filter((b) => b >= sound.trimStart && b < sound.trimEnd);
  const times: number[] = [];
  for (let offset = sound.start; offset < until; offset += pass) {
    for (const b of inPart) {
      const t = offset + (b - sound.trimStart);
      if (t >= until) break;
      times.push(t);
    }
    if (!sound.loop) break;
  }
  return times;
}

/** The sound to follow: the first music, or else the first sound. */
export const beatSound = (sounds: readonly Sound[]): Sound | undefined =>
  sounds.find((s) => s.kind === 'music') ?? sounds[0];
