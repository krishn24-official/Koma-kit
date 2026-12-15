// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { countdownTexts } from '@/store/countdownPoster';
import {
  calendarDays,
  comingLabel,
  countdownWords,
  icsEvent,
  parseLocalInput,
  shortWhen,
  toLocalInput,
  toUpcoming,
  withinWeek,
} from '@/utils/countdown';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);

describe('countdownWords', () => {
  const now = at(2026, 12, 14, 20, 0);

  it('counts calendar days, not 24-hour blocks', () => {
    // 1 AM on the 17th is under 3 × 24 hours away but 3 days on the calendar.
    expect(calendarDays(now, at(2026, 12, 17, 1))).toBe(3);
    expect(countdownWords(at(2026, 12, 17, 1), now)).toEqual({ number: '3', word: 'DAYS TO GO' });
  });

  it('says tomorrow, today, hours and out now', () => {
    expect(countdownWords(at(2026, 12, 15, 9), now)).toEqual({ number: null, word: 'TOMORROW' });
    expect(countdownWords(at(2026, 12, 14, 23, 30), now)).toEqual({
      number: '3',
      word: 'HOURS TO GO',
    });
    expect(countdownWords(at(2026, 12, 14, 21), now)).toEqual({ number: null, word: 'TODAY' });
    expect(countdownWords(at(2026, 12, 14, 19), now)).toEqual({ number: null, word: 'OUT NOW' });
  });

  it('says weeks for whole weeks from two on', () => {
    expect(countdownWords(at(2026, 12, 28, 18), now)).toEqual({ number: '2', word: 'WEEKS TO GO' });
    expect(countdownWords(at(2026, 12, 21, 18), now)).toEqual({ number: '7', word: 'DAYS TO GO' });
    expect(countdownWords(at(2026, 12, 29, 18), now).word).toBe('DAYS TO GO');
  });

  it('has a short form for the list', () => {
    expect(shortWhen(at(2026, 12, 17, 1), now)).toBe('in 3 days');
    expect(shortWhen(at(2026, 12, 15, 9), now)).toBe('tomorrow');
  });
});

describe('toUpcoming', () => {
  const hit = {
    id: 1,
    title: { english: null, romaji: 'Kimi no Show' },
    format: 'TV',
    status: 'RELEASING',
    coverImage: {
      extraLarge: 'https://x/big.jpg',
      large: 'https://x/l.jpg',
      medium: 'https://x/m.jpg',
    },
    startDate: { year: 2026, month: 10, day: 3 },
    nextAiringEpisode: { episode: 12, airingAt: 1_766_000_000 },
  };

  it('takes the next episode and its time', () => {
    const u = toUpcoming(hit);
    expect(u.title).toBe('Kimi no Show');
    expect(u.episode).toBe(12);
    expect(u.airingAt?.getTime()).toBe(1_766_000_000_000);
    expect(u.image).toBe('https://x/big.jpg');
    expect(comingLabel(u)).toBe('Episode 12');
  });

  it('uses the start day of a show not out yet', () => {
    const now = at(2026, 12, 14);
    const u = toUpcoming(
      {
        ...hit,
        status: 'NOT_YET_RELEASED',
        format: 'MOVIE',
        nextAiringEpisode: null,
        startDate: { year: 2027, month: 1, day: 9 },
      },
      now,
    );
    expect(u.airingAt).toEqual(at(2027, 1, 9));
    expect(comingLabel(u)).toBe('In cinemas');
    expect(toUpcoming({ ...hit, nextAiringEpisode: null }, now).airingAt).toBeNull();
  });
});

describe('countdownTexts', () => {
  const now = at(2026, 12, 14, 12);
  const info = {
    title: 'Kimi no Show',
    label: 'Episode 12',
    when: at(2026, 12, 17, 18, 30),
    image: null,
  };

  it('puts the title on top and the count at the bottom, inside the canvas', () => {
    const texts = countdownTexts(info, 1350, now);
    expect(texts.map((t) => t.text)).toEqual([
      'Kimi no Show',
      expect.stringContaining('DEC'),
      'DAYS TO GO',
      '3',
      'EPISODE 12',
    ]);
    const ys = texts.map((t) => t.y);
    expect(ys[0]).toBeLessThan(0.15);
    // Bottom up, each above the last.
    expect(ys[1]).toBeGreaterThan(ys[2]!);
    expect(ys[2]).toBeGreaterThan(ys[3]!);
    expect(ys[3]).toBeGreaterThan(ys[4]!);
    for (const t of texts) {
      const half = (t.fontSize * 1.15) / 2 / 1350;
      expect(t.y - half).toBeGreaterThanOrEqual(0);
      expect(t.y + half).toBeLessThanOrEqual(1);
    }
  });

  it('fits a short canvas and says TOMORROW without a number', () => {
    const texts = countdownTexts({ ...info, when: at(2026, 12, 15, 18) }, 607.5, now);
    expect(texts.map((t) => t.text)).toContain('TOMORROW');
    // The label stays below the title.
    const title = texts[0]!;
    const label = texts[texts.length - 1]!;
    expect(label.y - (label.fontSize * 0.6) / 607.5).toBeGreaterThan(
      title.y + (title.fontSize * 0.5) / 607.5,
    );
  });

  it('round-trips a date for the time field', () => {
    expect(toLocalInput(at(2026, 12, 9, 6, 5))).toBe('2026-12-09T06:05');
    expect(parseLocalInput('2026-12-09T06:05')).toEqual(at(2026, 12, 9, 6, 5));
    expect(parseLocalInput('2026-12-09')).toBeNull();
    expect(parseLocalInput('nope')).toBeNull();
  });
});

describe('withinWeek and calendar file', () => {
  const now = at(2026, 12, 14, 20);

  it('keeps today through the next 7 days', () => {
    expect(withinWeek(at(2026, 12, 14, 23), now)).toBe(true);
    expect(withinWeek(at(2026, 12, 21, 1), now)).toBe(true);
    expect(withinWeek(at(2026, 12, 22), now)).toBe(false);
    expect(withinWeek(at(2026, 12, 13), now)).toBe(false);
  });

  it('writes an event the calendar can open', () => {
    const text = icsEvent('Kimi, no Show', at(2026, 12, 19, 18, 30), 'Episode 12');
    expect(text).toContain('BEGIN:VEVENT');
    expect(text).toContain('SUMMARY:Kimi\\, no Show');
    expect(text).toContain('DESCRIPTION:Episode 12');
    expect(text).toContain('DTSTART:');
    expect(text).toContain('DTEND:');
  });
});
