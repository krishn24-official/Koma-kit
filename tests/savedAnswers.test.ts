// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSubtitle } from '@/constants/elements';
import { savedUpcoming } from '@/utils/countdown';
import { readAnswer, writeAnswer } from '@/utils/savedAnswers';

afterEach(() => {
  localStorage.removeItem('koma-answers');
  vi.useRealTimers();
});

describe('saved answers', () => {
  it('remembers an answer and forgets it after a week', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1));
    writeAnswer('search:anime:frieren', [{ key: 'anime-1', name: 'Frieren', image: 'https://x' }]);
    expect(readAnswer('search:anime:frieren')).toEqual([
      { key: 'anime-1', name: 'Frieren', image: 'https://x' },
    ]);
    vi.setSystemTime(new Date(2026, 0, 9));
    expect(readAnswer('search:anime:frieren')).toBeNull();
  });

  it('turns a saved air time back into a date', () => {
    writeAnswer('upcoming:frieren', [
      {
        id: 1,
        title: 'Frieren',
        image: null,
        thumb: null,
        episode: 2,
        airingAt: '2026-12-20T12:00:00.000Z',
        format: 'TV',
      },
    ]);
    const when = savedUpcoming('Frieren')?.[0]?.airingAt;
    expect(when).toBeInstanceOf(Date);
    expect(when?.toISOString()).toBe('2026-12-20T12:00:00.000Z');
  });
});

describe('subtitles', () => {
  it('places a line at the bottom between two times', () => {
    const line = createSubtitle('Not yet', 4, 6.5);
    expect(line.subtitle).toBe(true);
    expect(line.y).toBeGreaterThan(0.7);
    expect(line.timing).toMatchObject({ from: 4, until: 6.5 });
  });
});
