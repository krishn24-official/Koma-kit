/**
 * "Today in anime": birthdays and releases from the anime-ai backend for a day or the
 * week ahead, for ready-made posters (character and voice actor birthdays, episodes
 * and chapters released on that day in past years, anime / manga / movie / TV
 * anniversaries, and new releases).
 *
 * The backend runs on a free server that sleeps when unused: the first call can take
 * up to a minute. Its days are UTC dates. Anime, manga, movie and TV anniversaries are
 * only available for today; everything else for any day.
 */

import { readAnswer, writeAnswer } from './savedAnswers';

export const ANIME_AI_URL = 'https://anime-ai-mk4x.onrender.com';

export type TodayKind =
  'character' | 'actor' | 'episode' | 'chapter' | 'anime' | 'manga' | 'tv' | 'movie' | 'release';

/** Birthdays; things that came out on this day in past years; new releases. */
export type TodayTab = 'birthdays' | 'released' | 'new';

export interface TodayItem {
  key: string;
  kind: TodayKind;
  tab: TodayTab;
  /** The day it's for (UTC), e.g. "2026-12-09": a poster for it is posted that day. */
  date: string;
  /** Person's name, or the series / movie title. */
  name: string;
  /** e.g. "Episode 38: Simulation", "Chapter 115". */
  detail?: string;
  yearsAgo?: number;
  /** Year it came out (from the release date). */
  year?: number;
  /** Main character first (birthdays). */
  main?: boolean;
  popularity?: number;
  /** New releases: what it is, and whether it starts or ends that day. */
  media?: 'movie' | 'tv' | 'anime' | 'manga';
  release?: 'start' | 'end';
  /** Full-size picture for the poster. */
  image: string;
  /** Small picture for the list. */
  thumb: string;
}

/** A day, or several days in a row, starting at `start` (UTC "YYYY-MM-DD"). */
export interface DayRange {
  start: string;
  days: number;
}

type Raw = Record<string, unknown>;

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const url = (v: unknown): string | undefined => {
  const s = str(v);
  return s && /^https?:\/\//.test(s) ? s : undefined;
};

// ─── Days ────────────────────────────────────────────────────────────────────

/** Today's date as the backend counts it (UTC), e.g. "2026-12-06". */
export const utcDay = (now = new Date()): string => now.toISOString().slice(0, 10);

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

export const addDays = (day: string, n: number): string =>
  utcDay(new Date(toDate(day).getTime() + n * 86_400_000));

export const daysOf = (range: DayRange): string[] =>
  Array.from({ length: range.days }, (_, i) => addDays(range.start, i));

/** e.g. "6 December". */
export const dayLabel = (day: string): string =>
  toDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** e.g. "Tue 8". */
export const shortDay = (day: string): string =>
  toDate(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

/** e.g. "7–13 December", or "28 December – 3 January". */
export function rangeLabel(first: string, last: string): string {
  if (first === last) return dayLabel(first);
  const a = toDate(first);
  const b = toDate(last);
  if (a.getUTCMonth() === b.getUTCMonth()) {
    return `${a.getUTCDate()}–${dayLabel(last)}`;
  }
  return `${dayLabel(first)} – ${dayLabel(last)}`;
}

/** Month and day as "M-D", to find which day of a range a yearly date falls on. */
const monthDay = (m: unknown, d: unknown): string | undefined => {
  const month = num(m);
  const day = num(d);
  return month && day ? `${month}-${day}` : undefined;
};

/** Month and day from "1960-12-07" or "December 7, 1960". */
function monthDayOf(date: unknown): string | undefined {
  const s = str(date);
  if (!s) return undefined;
  const iso = s.match(/^\d{4}-(\d{2})-(\d{2})/);
  if (iso) return `${Number(iso[1])}-${Number(iso[2])}`;
  const parsed = new Date(`${s} UTC`);
  return Number.isNaN(parsed.getTime())
    ? undefined
    : `${parsed.getUTCMonth() + 1}-${parsed.getUTCDate()}`;
}

// ─── Reading the backend's answers ───────────────────────────────────────────

/** A title that may be a plain string or { english, romaji }. */
function titleOf(doc: Raw): string | undefined {
  const t = doc.title;
  if (t && typeof t === 'object') {
    const o = t as Raw;
    return str(o.english) ?? str(o.romaji) ?? str(o.native);
  }
  return str(t) ?? str(doc.name);
}

function imageOf(doc: Raw): string | undefined {
  const images = (doc.images ?? {}) as Raw;
  const jpg = (images.jpg ?? {}) as Raw;
  return (
    url(doc.poster_image) ??
    url(images.poster) ??
    url(images.profile) ??
    url(doc.cover_image) ??
    url(jpg.large_image_url) ??
    url(jpg.image_url)
  );
}

/**
 * The biggest version of a picture the host offers (AniList covers come as "medium";
 * TMDb as any width), and a small one for the list.
 */
export function pictureSizes(link: string): { image: string; thumb: string } {
  if (link.includes('anilistcdn/media/') && /\/cover\/(small|medium)\//.test(link)) {
    return {
      image: link.replace(/\/cover\/(small|medium)\//, '/cover/large/'),
      thumb: link.replace(/\/cover\/small\//, '/cover/medium/'),
    };
  }
  const tmdb = link.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)[^/]+(\/.+)$/);
  if (tmdb) return { image: `${tmdb[1]}w780${tmdb[2]}`, thumb: `${tmdb[1]}w185${tmdb[2]}` };
  return { image: link, thumb: link };
}

const yearOf = (date: unknown): number | undefined => {
  const m = str(date)?.match(/^(\d{4})/) ?? str(date)?.match(/(\d{4})$/);
  return m ? Number(m[1]) : undefined;
};

function item(
  doc: Raw,
  kind: TodayKind,
  tab: TodayTab,
  date: string | undefined,
  fields: Partial<TodayItem> & { name?: string },
): TodayItem | null {
  const picture = imageOf(doc);
  const name = fields.name;
  if (!picture || !name || !date) return null;
  const id = str(doc._id) ?? str(doc.content_id) ?? `${name}-${fields.detail ?? ''}`;
  return {
    key: `${kind}:${id}:${date}`,
    kind,
    tab,
    date,
    ...fields,
    name,
    ...pictureSizes(picture),
  };
}

const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

const MEDIA: Record<string, TodayItem['media']> = {
  movie: 'movie',
  tv_series: 'tv',
  anime: 'anime',
  manga: 'manga',
};

export interface RangeAnswers {
  characters: unknown;
  actors: unknown;
  events: unknown;
  releases: unknown;
  /** /home/today, when the range includes today (for its anniversaries). */
  home?: unknown;
}

/** Turns the backend's answers for `range` into list items, best first per tab. */
export function parseRange(range: DayRange, answers: RangeAnswers): TodayItem[] {
  const days = daysOf(range);
  const byMonthDay = new Map(days.map((d) => [monthDayOf(d)!, d]));
  const dayOf = (md: string | undefined) => (md ? byMonthDay.get(md) : undefined);
  const yearIn = (day: string) => Number(day.slice(0, 4));
  const out: (TodayItem | null)[] = [];

  for (const c of list(answers.characters)) {
    out.push(
      item(c, 'character', 'birthdays', dayOf(monthDay(c.birth_month, c.birth_day)), {
        name: str(c.name),
        main: c.role === 'main',
      }),
    );
  }
  for (const a of list(answers.actors)) {
    const md = monthDay(a.birth_month, a.birth_day) ?? monthDayOf(a.birthdate);
    out.push(item(a, 'actor', 'birthdays', dayOf(md), { name: str(a.name) }));
  }

  // Episodes and chapters that came out on these days in past years.
  for (const e of list(answers.events)) {
    const day = dayOf(monthDay(e.month, e.day));
    const year = num(e.year) ?? yearOf(e.release_date);
    if (!day || !year || year >= yearIn(day)) continue;
    const episode = e.event_type === 'anime_release' || (!!e.anime_id && !e.manga_id);
    const n = num(episode ? e.episode_number : e.chapter_number);
    out.push(
      item(e, episode ? 'episode' : 'chapter', 'released', day, {
        name: str(e.parent_title),
        detail: n !== undefined ? `${episode ? 'Episode' : 'Chapter'} ${n}` : str(e.title),
        year,
        yearsAgo: yearIn(day) - year,
      }),
    );
  }

  // Anime, manga, movie and TV anniversaries: today only.
  const today = utcDay();
  if (answers.home && days.includes(today)) {
    const home = answers.home as Raw;
    const anniversaries = (key: string, kind: TodayKind, dateKey: string) => {
      for (const d of list(home[key])) {
        out.push(
          item(d, kind, 'released', today, {
            name: titleOf(d),
            yearsAgo: num(d.years_ago),
            year: yearOf(d[dateKey]),
            popularity: num(d.popularity),
          }),
        );
      }
    };
    anniversaries('anime_anniversaries', 'anime', 'start_date');
    anniversaries('manga_anniversaries', 'manga', 'start_date');
    anniversaries('movie_anniversaries', 'movie', 'release_date');
    anniversaries('tv_series_anniversaries', 'tv', 'first_air_date');
  }

  for (const r of list(answers.releases)) {
    const day = str(r.date);
    if (!day || !days.includes(day)) continue;
    out.push(
      item(r, 'release', 'new', day, {
        name: titleOf(r),
        media: MEDIA[str(r.content_type) ?? ''] ?? 'movie',
        release: r.event_type === 'release_end' ? 'end' : 'start',
      }),
    );
  }

  const seen = new Set<string>();
  const items = out.filter((i): i is TodayItem => {
    if (!i || seen.has(i.key)) return false;
    seen.add(i.key);
    return true;
  });

  /** Lower comes first: main characters, then other characters, then actors; anime first. */
  const rank = (i: TodayItem): number => {
    if (i.tab === 'birthdays') return i.kind === 'character' ? (i.main ? 0 : 1) : 2;
    if (i.tab === 'new') return i.media === 'anime' || i.media === 'manga' ? 0 : 1;
    return i.kind === 'movie' || i.kind === 'tv' ? 1 : 0;
  };
  return items.sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kind === 'movie' || a.kind === 'tv') return (b.popularity ?? 0) - (a.popularity ?? 0);
    if (a.tab === 'released') {
      // Same series together, then the oldest first.
      const s = a.name.localeCompare(b.name);
      return s !== 0 ? s : (b.yearsAgo ?? 0) - (a.yearsAgo ?? 0);
    }
    return 0;
  });
}

// ─── Loading ─────────────────────────────────────────────────────────────────

const cache = new Map<string, TodayItem[]>();
const daysKey = (range: DayRange) => `today:${range.start}:${range.days}`;

/** The last list for this day, saved on this device. */
export function savedDays(range: DayRange): TodayItem[] | null {
  const saved = readAnswer<TodayItem[]>(daysKey(range));
  return saved?.length ? saved : null;
}

async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${ANIME_AI_URL}${path}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Couldn't reach the anime-ai server. Check your connection and try again");
  }
  if (!response.ok) throw new Error(`The anime-ai server had a problem (${response.status})`);
  return response.json();
}

/** Birthdays and releases for `range` (kept once loaded, and on this device). */
export async function fetchDays(range: DayRange, signal?: AbortSignal): Promise<TodayItem[]> {
  const key = `${range.start}:${range.days}`;
  const cached = cache.get(key);
  if (cached) return cached;
  try {
    const end = addDays(range.start, range.days - 1);
    const span = `start_date=${range.start}&end_date=${end}`;
    const withToday = daysOf(range).includes(utcDay());
    const [characters, actors, events, releases, home] = await Promise.all([
      getJson(`/characters/birthdays/range?${span}`, signal),
      getJson(`/actors/birthdays/range?${span}`, signal),
      getJson(`/events/range?${span}`, signal),
      getJson(`/content/releases-range?${span}`, signal),
      withToday ? getJson('/home/today', signal) : Promise.resolve(undefined),
    ]);
    const items = parseRange(range, { characters, actors, events, releases, home });
    cache.set(key, items);
    writeAnswer(daysKey(range), items);
    return items;
  } catch (error) {
    if (signal?.aborted) throw error;
    const saved = savedDays(range);
    if (saved) {
      cache.set(key, saved);
      return saved;
    }
    throw error;
  }
}

// ─── Words on the list and the posters ───────────────────────────────────────

const yearsText = (n: number) => `${n} year${n === 1 ? '' : 's'} ago`;

/** Short episode / chapter label: "Ep 38", "Ch 115". */
function shortDetail(i: TodayItem): string | undefined {
  const n = i.detail?.match(/(\d+)/)?.[1];
  if (i.kind === 'episode') return n ? `Ep ${n}` : i.detail;
  if (i.kind === 'chapter') return n ? `Ch ${n}` : i.detail;
  return undefined;
}

/** "New movie", "Final episode"… */
function releaseText(i: TodayItem): string {
  if (i.release === 'end') return i.media === 'manga' ? 'Final chapter' : 'Final episode';
  const what = { movie: 'movie', tv: 'series', anime: 'anime', manga: 'manga' }[i.media ?? 'movie'];
  return `New ${what}`;
}

/** The line under the name in the list and on the poster (with the day when `days`). */
export function subLine(i: TodayItem, days = false): string {
  let line: string;
  if (i.tab === 'birthdays') {
    line = i.kind === 'actor' ? 'Actor' : i.main ? 'Main character' : 'Character';
  } else if (i.tab === 'new') {
    line = releaseText(i);
  } else {
    const what =
      shortDetail(i) ?? (i.kind === 'movie' ? 'Movie' : i.kind === 'tv' ? 'Series' : undefined);
    line = [what, i.yearsAgo ? yearsText(i.yearsAgo) : undefined].filter(Boolean).join(' · ');
  }
  return days ? [shortDay(i.date), line].filter(Boolean).join(' · ') : line;
}

const sameDay = (picks: TodayItem[]) => picks.every((p) => p.date === picks[0]?.date);

/** Title for a poster of these picks (posted on their day, so "today"). */
export function posterTitle(picks: TodayItem[]): string {
  const oneDay = sameDay(picks);
  if (picks.every((p) => p.tab === 'birthdays')) return 'HAPPY BIRTHDAY';
  if (picks.every((p) => p.tab === 'new')) {
    if (picks.length === 1 && picks[0]!.release === 'end') return 'FINALE TODAY';
    return oneDay ? 'OUT TODAY' : 'NEW THIS WEEK';
  }
  if (picks.length === 1 && picks[0]!.yearsAgo) {
    return `${yearsText(picks[0]!.yearsAgo).toUpperCase()} TODAY`;
  }
  if (picks.every((p) => p.tab === 'released'))
    return oneDay ? 'ON THIS DAY' : 'THIS WEEK IN ANIME';
  return oneDay ? 'TODAY IN ANIME' : 'THIS WEEK IN ANIME';
}

/** The date line of a poster: its day, or the first to last day of the picks. */
export function posterDay(picks: TodayItem[]): string {
  const dates = picks.map((p) => p.date).sort();
  return rangeLabel(dates[0]!, dates[dates.length - 1]!);
}

/** Caption for one pick in a grid (name, then what and when; the day if they differ). */
export function caption(i: TodayItem, days = false): string {
  // Birthdays: just the name (and which day, on a poster of several days).
  const line = i.tab === 'birthdays' ? (days ? shortDay(i.date) : '') : subLine(i, days);
  return line ? `${i.name}\n${line}` : i.name;
}

/** The second text on a single-picture poster. */
export function singleDetail(i: TodayItem): string {
  const day = dayLabel(i.date);
  if (i.tab === 'birthdays') return day;
  if (i.tab === 'new') return `${releaseText(i)} · ${day}`;
  const what = i.detail ?? (i.kind === 'movie' ? 'Movie' : i.kind === 'tv' ? 'Series' : undefined);
  return [what, i.year ? `${day} ${i.year}` : day].filter(Boolean).join(' · ');
}

/** Whether these picks are from more than one day. */
export const manyDays = (picks: TodayItem[]): boolean => !sameDay(picks);
