import { describe, expect, it } from 'vitest';
import type { Sound } from '@/types';
import { beatsOnTimeline, beatSound, findBeats, toAnalysisSamples } from '@/utils/beats';
import { DEFAULT_BUILD, buildLength, partStarts } from '@/utils/buildUp';

const RATE = 11025;

/** Fixed "random" numbers, so every run hears the same song. */
function noise(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296 - 0.5;
  };
}

/** A song: a kick drum every beat from `first`, hi-hats between, and a soft hiss under it. */
function song(bpm: number, seconds: number, first = 0.3, drift = 0): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  const rand = noise(bpm);
  for (let i = 0; i < out.length; i++) out[i] = rand() * 0.04;
  const beat = 60 / bpm;
  for (let k = 0; ; k++) {
    const at = first + k * beat * (1 + drift * k);
    if (at >= seconds) break;
    const kick = Math.round(at * RATE);
    for (let i = 0; i < 0.15 * RATE && kick + i < out.length; i++) {
      out[kick + i] =
        (out[kick + i] ?? 0) +
        0.8 * Math.sin((2 * Math.PI * 60 * i) / RATE) * Math.exp(-i / (0.04 * RATE));
    }
    const hat = Math.round((at + beat / 2) * RATE);
    for (let i = 0; i < 0.03 * RATE && hat + i < out.length; i++) {
      out[hat + i] = (out[hat + i] ?? 0) + 0.15 * rand() * Math.exp(-i / (0.01 * RATE));
    }
  }
  return out;
}

const kicks = (bpm: number, seconds: number, first = 0.3) => {
  const times: number[] = [];
  for (let t = first; t < seconds; t += 60 / bpm) times.push(t);
  return times;
};

/** Share of the true beats that a found beat is within 30 ms of. */
const hitRate = (found: number[], truth: number[]) =>
  truth.filter((t) => found.some((f) => Math.abs(f - t) < 0.03)).length / truth.length;

describe('finding the beat', () => {
  for (const bpm of [90, 128, 150]) {
    it(`finds ${bpm} BPM and its beats`, () => {
      const info = findBeats(song(bpm, 20), RATE);
      expect(info).not.toBeNull();
      expect(info!.bpm).toBeGreaterThan(bpm - 1.5);
      expect(info!.bpm).toBeLessThan(bpm + 1.5);
      expect(hitRate(info!.beats, kicks(bpm, 20))).toBeGreaterThan(0.95);
    });
  }

  it('follows a song that speeds up a little', () => {
    const drift = -0.0005;
    const audio = song(120, 20, 0.5, drift);
    const truth: number[] = [];
    for (let k = 0; ; k++) {
      const at = 0.5 + k * 0.5 * (1 + drift * k);
      if (at >= 20) break;
      truth.push(at);
    }
    expect(hitRate(findBeats(audio, RATE)!.beats, truth)).toBeGreaterThan(0.9);
  });

  it('gives up on silence and on very short sounds', () => {
    expect(findBeats(new Float32Array(RATE * 10), RATE)).toBeNull();
    expect(findBeats(song(120, 1), RATE)).toBeNull();
  });

  it('mixes channels down and lowers the rate for analysis', () => {
    const left = new Float32Array(44100).fill(0.5);
    const right = new Float32Array(44100).fill(-0.1);
    const { samples, rate } = toAnalysisSamples([left, right], 44100);
    expect(rate).toBe(11025);
    expect(samples).toHaveLength(11025);
    expect(samples[100]).toBeCloseTo(0.2);
  });
});

const sound = (patch: Partial<Sound>): Sound =>
  ({
    id: 's',
    name: 'song.mp3',
    src: '',
    duration: 10,
    start: 0,
    trimStart: 0,
    trimEnd: 10,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    loop: false,
    kind: 'music',
    ...patch,
  }) as Sound;

describe('beats on the timeline', () => {
  const fileBeats = [0.5, 1, 1.5, 2, 2.5, 3, 3.5];

  it('moves them to where the sound plays, only its part', () => {
    const s = sound({ start: 2, trimStart: 1, trimEnd: 3 });
    expect(beatsOnTimeline(s, fileBeats, 100)).toEqual([2, 2.5, 3, 3.5]);
  });

  it('repeats them on every pass of a repeating sound', () => {
    const s = sound({ trimStart: 1, trimEnd: 2, loop: true });
    expect(beatsOnTimeline(s, fileBeats, 3.2)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3]);
  });

  it('follows the first music', () => {
    const voice = sound({ id: 'v', kind: 'voice' });
    const music = sound({ id: 'm' });
    expect(beatSound([voice, music])?.id).toBe('m');
    expect(beatSound([voice])?.id).toBe('v');
    expect(beatSound([])).toBeUndefined();
  });
});

describe('animating on the beat', () => {
  const beats = [0.5, 1, 1.5, 2, 2.5, 3];
  const options = { ...DEFAULT_BUILD, onBeat: true, every: 1 as const, lead: 0.4, duration: 0.6 };

  it('lands each part on a beat, after the empty start', () => {
    const landings = partStarts(3, options, beats).map((t) => t + 0.6);
    // The first beat it can reach after 0.4 s empty and 0.6 s coming in is 1.0.
    expect(landings[0]).toBeCloseTo(1);
    expect(landings[1]).toBeCloseTo(1.5);
    expect(landings[2]).toBeCloseTo(2);
  });

  it('every 2nd beat, and on past the last beat at the same pace', () => {
    const landings = partStarts(4, { ...options, every: 2 }, beats).map((t) => t + 0.6);
    expect(landings.map((t) => Number(t.toFixed(2)))).toEqual([1, 2, 3, 4]);
    expect(buildLength(4, { ...options, every: 2 }, beats)).toBeCloseTo(4);
  });

  it('keeps the plain timing when off or without beats', () => {
    expect(partStarts(2, { ...options, onBeat: false }, beats)).toEqual([0.4, 0.9]);
    expect(partStarts(2, options, [])).toEqual([0.4, 0.9]);
  });
});
