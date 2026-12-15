/**
 * Release countdown posters ("Episode 12 · 3 DAYS"): the next episodes from AniList
 * (free, no key, works from the browser) and the words for how long is left.
 */
import { readAnswer, writeAnswer } from './savedAnswers';

export interface Upcoming {
  id: number;
  title: string;
  /** Cover picture (portrait). */
  image: string | null;
  /** Small cover for the list. */
  thumb: string | null;
  /** The next episode, when AniList knows when it airs. */
  episode: number | null;
  /** When the next episode (or the show, if it hasn't started) comes out. Null = unknown. */
  airingAt: Date | null;
  /** 'TV', 'MOVIE', 'ONA'… */
  format: string | null;
}

const FIELDS = `
      id
      title { english romaji }
      format
      status
      coverImage { extraLarge large medium }
      startDate { year month day }
      nextAiringEpisode { episode airingAt }`;

const SEARCH_QUERY = `
query ($q: String) {
  Page(perPage: 20) {
    media(search: $q, type: ANIME, isAdult: false, sort: SEARCH_MATCH) {${FIELDS}
    }
  }
}`;

/** With nothing typed: the most popular shows airing now or coming soon. */
const SOON_QUERY = `
query {
  Page(perPage: 24) {
    media(type: ANIME, isAdult: false, status_in: [RELEASING, NOT_YET_RELEASED], sort: POPULARITY_DESC) {${FIELDS}
    }
  }
}`;

interface MediaHit {
  id: number;
  title: { english: string | null; romaji: string };
  format: string | null;
  status: string | null;
  coverImage: { extraLarge: string | null; large: string | null; medium: string | null } | null;
  startDate: { year: number | null; month: number | null; day: number | null } | null;
  nextAiringEpisode: { episode: number; airingAt: number } | null;
}

/** A start date with its day known, as local midnight (AniList gives no time for it). */
function startOf(hit: MediaHit): Date | null {
  const d = hit.startDate;
  if (!d?.year || !d.month || !d.day) return null;
  return new Date(d.year, d.month - 1, d.day);
}

export function toUpcoming(hit: MediaHit, now = new Date()): Upcoming {
  const next = hit.nextAiringEpisode;
  const start = hit.status === 'NOT_YET_RELEASED' ? startOf(hit) : null;
  return {
    id: hit.id,
    title: hit.title.english ?? hit.title.romaji,
    image: hit.coverImage?.extraLarge ?? hit.coverImage?.large ?? null,
    thumb: hit.coverImage?.medium ?? hit.coverImage?.large ?? null,
    episode: next?.episode ?? null,
    airingAt: next
      ? new Date(next.airingAt * 1000)
      : start && start.getTime() > now.getTime() - 86_400_000
        ? start
        : null,
    format: hit.format,
  };
}

const upcomingKey = (text: string) => `upcoming:${text.trim().toLowerCase()}`;

function withDates(list: Upcoming[]): Upcoming[] {
  return list.map((item) => ({
    ...item,
    airingAt: item.airingAt ? new Date(item.airingAt) : null,
  }));
}

/** The last countdown list for this search, saved on this device. */
export function savedUpcoming(text: string): Upcoming[] | null {
  const saved = readAnswer<Upcoming[]>(upcomingKey(text));
  return saved?.length ? withDates(saved) : null;
}

/** Shows matching `text`, or the most popular ones airing soon when it's empty. */
export async function findUpcoming(text: string, signal?: AbortSignal): Promise<Upcoming[]> {
  const q = text.trim();
  try {
    return await loadUpcoming(q, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    const saved = savedUpcoming(q);
    if (saved) return saved;
    throw error;
  }
}

async function loadUpcoming(q: string, signal?: AbortSignal): Promise<Upcoming[]> {
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(q ? { query: SEARCH_QUERY, variables: { q } } : { query: SOON_QUERY }),
    signal,
  });
  if (response.status === 429) throw new Error('AniList is busy. Wait a minute and try again');
  if (!response.ok) throw new Error("Couldn't reach AniList. Check your connection");
  const json = (await response.json()) as { data?: { Page: { media: MediaHit[] } } };
  if (!json.data) throw new Error("AniList didn't answer. Try again");
  const now = new Date();
  const list = json.data.Page.media.map((m) => toUpcoming(m, now));
  // With nothing typed, the soonest first.
  const found = q
    ? list
    : list.filter((u) => u.airingAt).sort((a, b) => a.airingAt!.getTime() - b.airingAt!.getTime());
  writeAnswer(upcomingKey(q), found);
  return found;
}

/** What's coming, for the poster: "Episode 12", "Movie", "Season premiere". */
export function comingLabel(u: Upcoming): string {
  if (u.episode === 1) return 'Premiere';
  if (u.episode) return `Episode ${u.episode}`;
  if (u.format === 'MOVIE') return 'In cinemas';
  return 'Coming soon';
}

/** Whole days between two dates on the calendar here (not 24-hour blocks). */
export function calendarDays(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export interface CountdownWords {
  /** The big number, or null for "TODAY" / "TOMORROW" / "OUT NOW". */
  number: string | null;
  /** Under the number ("DAYS TO GO"), or the big word itself. */
  word: string;
}

/** How long is left, as the poster says it. */
export function countdownWords(when: Date, now = new Date()): CountdownWords {
  if (when.getTime() <= now.getTime()) return { number: null, word: 'OUT NOW' };
  const days = calendarDays(now, when);
  if (days <= 0) {
    const hours = Math.floor((when.getTime() - now.getTime()) / 3_600_000);
    return hours >= 2
      ? { number: String(hours), word: 'HOURS TO GO' }
      : { number: null, word: 'TODAY' };
  }
  if (days === 1) return { number: null, word: 'TOMORROW' };
  if (days < 14 || days % 7 !== 0) return { number: String(days), word: 'DAYS TO GO' };
  return { number: String(days / 7), word: 'WEEKS TO GO' };
}

/** "Fri 19 Dec · 6:30 PM" in this device's language and time zone (no time at midnight). */
export function whenLine(when: Date, locale?: string): string {
  const day = when.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  if (when.getHours() === 0 && when.getMinutes() === 0) return day;
  const time = when.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
}

/** A date for an <input type="datetime-local"> ("2026-12-19T18:30"). */
export function toLocalInput(when: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}T${pad(when.getHours())}:${pad(when.getMinutes())}`;
}

/**
 * The value of a datetime-local field, as a local date. Built from the parts rather
 * than `new Date(text)`, which rejects a time with no seconds on older phones.
 */
export function parseLocalInput(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

/** True when `when` is today or within the next 7 calendar days. */
export function withinWeek(when: Date, now = new Date()): boolean {
  const days = calendarDays(now, when);
  return days >= 0 && days <= 7;
}

const icsStamp = (when: Date) =>
  when
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

const icsText = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

/** An .ics event for one airing (30 minutes), in UTC so calendars show the local time. */
export function icsEvent(title: string, when: Date, detail: string): string {
  const end = new Date(when.getTime() + 30 * 60 * 1000);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Koma Kit//Countdown//EN',
    'BEGIN:VEVENT',
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(when)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${icsText(title.trim() || 'Release')}`,
    `DESCRIPTION:${icsText(detail.trim())}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** "in 3 days", "tomorrow", for the list. */
export function shortWhen(when: Date, now = new Date()): string {
  const w = countdownWords(when, now);
  if (w.number === null) return w.word.toLowerCase();
  return `in ${w.number} ${w.word.split(' ')[0]!.toLowerCase()}`;
}
