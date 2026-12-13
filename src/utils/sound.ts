/**
 * Sounds on the timeline (voice notes, music): when each plays, which part of its file,
 * and how loud at each moment. The preview and the video export both use these, so what
 * is heard while editing is what the MP4 gets.
 */
import type { Sound, VoiceNote } from '@/types';
import { clamp } from './math';
import { getPlayLength, type Timing } from './timeline';

/** Longest fade offered, in seconds. */
export const MAX_FADE = 5;

/** A sound's timing in the shape videos use, so the same timeline helpers apply. */
export const soundTiming = (sound: Sound): Timing => ({
  start: sound.start,
  delay: 0,
  trimStart: sound.trimStart,
  trimEnd: sound.trimEnd,
  loop: sound.loop,
});

/** Seconds of the file that play (one pass, for a repeating sound). */
export const soundPassLength = (sound: Sound): number => getPlayLength(soundTiming(sound));

/**
 * Timeline time when the sound stops, on a video `duration` long: the end of the video
 * for a repeating sound, otherwise the end of its part of the file (or of the video).
 */
export const soundEnd = (sound: Sound, duration: number): number =>
  sound.loop ? duration : Math.min(duration, sound.start + soundPassLength(sound));

/**
 * Fade lengths that fit the time it plays: if fade in and fade out together are longer
 * than that, both are shortened in step.
 */
export function fitFades(sound: Sound, playing: number): { fadeIn: number; fadeOut: number } {
  const fadeIn = clamp(sound.fadeIn, 0, MAX_FADE);
  const fadeOut = clamp(sound.fadeOut, 0, MAX_FADE);
  const total = fadeIn + fadeOut;
  if (total <= playing || total <= 0) return { fadeIn, fadeOut };
  const k = Math.max(0, playing) / total;
  return { fadeIn: fadeIn * k, fadeOut: fadeOut * k };
}

/** How loud the sound is at timeline time `t` (0 to its volume), with its fades. */
export function soundGainAt(sound: Sound, t: number, duration: number): number {
  const end = soundEnd(sound, duration);
  if (t < sound.start || t >= end) return 0;
  const { fadeIn, fadeOut } = fitFades(sound, end - sound.start);
  let gain = clamp(sound.volume, 0, 1);
  if (fadeIn > 0) gain *= Math.min(1, (t - sound.start) / fadeIn);
  if (fadeOut > 0) gain *= Math.min(1, (end - t) / fadeOut);
  return clamp(gain, 0, 1);
}

/** A new sound from a file that was just read. Music repeats, quieter, and fades out. */
export function createSound(
  fields: Pick<Sound, 'id' | 'file' | 'src' | 'name' | 'duration'>,
  kind: Sound['kind'],
  start = 0,
): Sound {
  const music = kind === 'music';
  return {
    ...fields,
    kind,
    start,
    trimStart: 0,
    trimEnd: fields.duration,
    volume: music ? 0.5 : 1,
    fadeIn: 0,
    fadeOut: music ? 2 : 0,
    loop: music,
  };
}

/**
 * A sound from a design saved by this or an older version: an old voice note becomes a
 * sound that plays once from the start, and fields added later get their defaults.
 */
export function soundFromSaved(saved: VoiceNote & Partial<Sound>): Sound {
  const duration = Number.isFinite(saved.duration) ? saved.duration : 0;
  const trimStart = clamp(saved.trimStart ?? 0, 0, duration);
  return {
    id: saved.id,
    file: saved.file,
    src: saved.src,
    name: saved.name,
    duration,
    kind: saved.kind ?? 'voice',
    start: Math.max(0, saved.start ?? 0),
    trimStart,
    trimEnd: clamp(saved.trimEnd ?? duration, trimStart, duration),
    volume: clamp(saved.volume ?? 1, 0, 1),
    fadeIn: clamp(saved.fadeIn ?? 0, 0, MAX_FADE),
    fadeOut: clamp(saved.fadeOut ?? 0, 0, MAX_FADE),
    loop: saved.loop ?? false,
  };
}

/**
 * The sounds of a saved design: its `sounds`, or the single voice note older versions
 * kept. Only sounds whose file is there.
 */
export function savedSounds(design: {
  sounds?: ReadonlyArray<VoiceNote & Partial<Sound>> | null;
  voiceNote?: VoiceNote | null;
}): Sound[] {
  const list = design.sounds ?? (design.voiceNote ? [design.voiceNote] : []);
  return list.filter((s) => s?.file).map(soundFromSaved);
}

/** The volume a clip plays at (0 to 1); clips saved before volume existed play at full. */
export const clipVolume = (clip: { volume?: number }): number => clamp(clip.volume ?? 1, 0, 1);
