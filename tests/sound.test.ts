import { describe, expect, it } from 'vitest';
import type { Sound, VoiceNote } from '@/types';
import { fitFades, savedSounds, soundEnd, soundGainAt, createSound } from '@/utils/sound';
import { getTimelineDuration } from '@/utils/timeline';

const file = new Blob(['x']) as File;
const sound = (patch: Partial<Sound> = {}): Sound => ({
  ...createSound({ id: 's', file, src: 'blob:s', name: 's.mp3', duration: 10 }, 'voice'),
  ...patch,
});

describe('sound timing', () => {
  it('plays its part of the file once from its start', () => {
    const s = sound({ start: 2, trimStart: 1, trimEnd: 5 });
    expect(soundEnd(s, 100)).toBe(6);
    expect(soundEnd(s, 4)).toBe(4);
  });

  it('a repeating sound lasts until the end of the video', () => {
    expect(soundEnd(sound({ loop: true }), 42)).toBe(42);
  });

  it('a sound played once sets the video length; music does not', () => {
    expect(getTimelineDuration({}, 1, [], [sound({ start: 3 })])).toBe(13);
    expect(getTimelineDuration({}, 1, [], [sound({ loop: true, trimEnd: 4 })])).toBe(4);
    expect(
      getTimelineDuration({}, 1, [], [sound({ trimEnd: 5 }), sound({ loop: true, start: 0 })]),
    ).toBe(5);
    expect(getTimelineDuration({}, 1, [], [])).toBe(0);
  });
});

describe('sound volume', () => {
  it('is silent outside its time and at its volume inside', () => {
    const s = sound({ start: 2, trimEnd: 4, volume: 0.5 });
    expect(soundGainAt(s, 1, 100)).toBe(0);
    expect(soundGainAt(s, 3, 100)).toBe(0.5);
    expect(soundGainAt(s, 6, 100)).toBe(0);
  });

  it('fades in and out', () => {
    const s = sound({ trimEnd: 10, fadeIn: 2, fadeOut: 4 });
    expect(soundGainAt(s, 1, 100)).toBeCloseTo(0.5);
    expect(soundGainAt(s, 5, 100)).toBe(1);
    expect(soundGainAt(s, 9, 100)).toBeCloseTo(0.25);
  });

  it('shortens fades that are longer than the sound', () => {
    expect(fitFades(sound({ fadeIn: 3, fadeOut: 1 }), 2)).toEqual({ fadeIn: 1.5, fadeOut: 0.5 });
  });
});

describe('saved sounds', () => {
  it('an old voice note becomes a sound played once from the start', () => {
    const note: VoiceNote = { id: 'v', file, src: '', name: 'Voice note.webm', duration: 7 };
    expect(savedSounds({ voiceNote: note })).toEqual([
      {
        ...note,
        kind: 'voice',
        start: 0,
        trimStart: 0,
        trimEnd: 7,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        loop: false,
      },
    ]);
  });

  it('prefers the list of sounds and drops sounds without a file', () => {
    const music = sound({ id: 'm', kind: 'music', loop: true });
    const note: VoiceNote = { id: 'v', file, src: '', name: 'n', duration: 1 };
    expect(savedSounds({ sounds: [music], voiceNote: note })).toEqual([music]);
    expect(savedSounds({ sounds: [{ ...music, file: undefined as unknown as File }] })).toEqual([]);
  });
});
