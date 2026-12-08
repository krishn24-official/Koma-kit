/**
 * A season's anime from AniList's public API (free, no key, works straight from the
 * browser), for the season chart. https://docs.anilist.co
 */

export type Season = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';
export const SEASONS: ReadonlyArray<{ value: Season; label: string }> = [
  { value: 'WINTER', label: 'Winter' },
  { value: 'SPRING', label: 'Spring' },
  { value: 'SUMMER', label: 'Summer' },
  { value: 'FALL', label: 'Fall' },
];

/** AniList's kinds of show, grouped the way the chart offers them. */
export type ShowKind = 'tv' | 'short' | 'ona' | 'movie' | 'special';
const KIND_OF: Record<string, ShowKind> = {
  TV: 'tv',
  TV_SHORT: 'short',
  ONA: 'ona',
  MOVIE: 'movie',
  OVA: 'special',
  SPECIAL: 'special',
};

export interface ChartShow {
  id: number;
  title: { english: string | null; romaji: string; native: string | null };
  /** Cover picture (about 460 × 650) and a smaller one. */
  cover: string | null;
  coverSmall: string | null;
  /** The cover's main color, e.g. "#e45d50". */
  color: string | null;
  kind: ShowKind;
  episodes: number | null;
  studio: string | null;
  /** When an episode airs (Unix seconds): gives the weekday and time of its weekly slot. */
  airingAt: number | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  /** Place by popularity on AniList (1 = most popular this season). */
  rank: number;
}

const QUERY = `
query ($season: MediaSeason, $year: Int, $page: Int) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    media(season: $season, seasonYear: $year, type: ANIME, isAdult: false, sort: POPULARITY_DESC) {
      id
      format
      episodes
      title { romaji english native }
      coverImage { extraLarge large color }
      startDate { year month day }
      studios(isMain: true) { nodes { name } }
      nextAiringEpisode { airingAt }
      airingSchedule(perPage: 1) { nodes { airingAt } }
    }
  }
}`;

interface RawMedia {
  id: number;
  format: string | null;
  episodes: number | null;
  title: { romaji: string; english: string | null; native: string | null };
  coverImage: { extraLarge: string | null; large: string | null; color: string | null } | null;
  startDate: { year: number | null; month: number | null; day: number | null };
  studios: { nodes: { name: string }[] } | null;
  nextAiringEpisode: { airingAt: number } | null;
  airingSchedule: { nodes: { airingAt: number }[] } | null;
}

/** Most pages read (50 shows each): enough for any season. */
const MAX_PAGES = 4;

/** All shows of a season, most popular first. */
export async function fetchSeason(
  season: Season,
  year: number,
  signal?: AbortSignal,
): Promise<ChartShow[]> {
  const shows: ChartShow[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { season, year, page } }),
      signal,
    });
    if (response.status === 429) {
      throw new Error('AniList is busy. Wait a minute and try again');
    }
    if (!response.ok) throw new Error("Couldn't reach AniList. Check your connection");
    const json = (await response.json()) as {
      data?: { Page: { pageInfo: { hasNextPage: boolean }; media: RawMedia[] } };
    };
    const data = json.data?.Page;
    if (!data) throw new Error("AniList didn't send the season. Try again");
    for (const media of data.media) {
      const kind = KIND_OF[media.format ?? ''];
      if (!kind) continue; // music videos and unknown kinds
      shows.push({
        id: media.id,
        title: media.title,
        cover: media.coverImage?.extraLarge ?? media.coverImage?.large ?? null,
        coverSmall: media.coverImage?.large ?? media.coverImage?.extraLarge ?? null,
        color: media.coverImage?.color ?? null,
        kind,
        episodes: media.episodes,
        studio: media.studios?.nodes[0]?.name ?? null,
        airingAt:
          media.nextAiringEpisode?.airingAt ?? media.airingSchedule?.nodes[0]?.airingAt ?? null,
        startDate: media.startDate,
        rank: shows.length + 1,
      });
    }
    if (!data.pageInfo.hasNextPage) break;
  }
  return shows;
}

const SEASON_BY_MONTH: Season[] = [
  'WINTER',
  'WINTER',
  'WINTER',
  'SPRING',
  'SPRING',
  'SPRING',
  'SUMMER',
  'SUMMER',
  'SUMMER',
  'FALL',
  'FALL',
  'FALL',
];

/**
 * The season people are making charts for: the one starting soon if it's six weeks away
 * or less (charts go up well before a season starts), otherwise the current one.
 */
export function chartSeasonFor(date = new Date()): { season: Season; year: number } {
  const ahead = new Date(date.getTime() + 42 * 86_400_000);
  return { season: SEASON_BY_MONTH[ahead.getMonth()]!, year: ahead.getFullYear() };
}

/** The show's title in the chosen language (falls back to the Japanese name in letters). */
export function showTitle(show: ChartShow, language: 'english' | 'romaji' | 'native'): string {
  if (language === 'english') return show.title.english ?? show.title.romaji;
  if (language === 'native') return show.title.native ?? show.title.romaji;
  return show.title.romaji;
}

export type ChartTimeZone = 'local' | 'japan';
const zoneOf = (zone: ChartTimeZone) => (zone === 'japan' ? 'Asia/Tokyo' : undefined);

/** Weekday of the weekly slot: 0 = Monday … 6 = Sunday. */
export function airingWeekday(show: ChartShow, zone: ChartTimeZone): number | null {
  if (show.airingAt === null) return null;
  const name = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: zoneOf(zone),
  }).format(show.airingAt * 1000);
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(name);
}

/** "22:30" in the chosen time zone. */
export function airingTime(show: ChartShow, zone: ChartTimeZone): string | null {
  if (show.airingAt === null) return null;
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: zoneOf(zone),
  }).format(show.airingAt * 1000);
}

/** Minutes after midnight of the slot (to sort a day's shows). */
export function airingMinutes(show: ChartShow, zone: ChartTimeZone): number {
  const time = airingTime(show, zone);
  if (!time) return 24 * 60;
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
}

/** "Jan 10", or "Jan 2027" / "2027" when the day isn't known yet. */
export function startLabel(show: ChartShow): string | null {
  const { year, month, day } = show.startDate;
  if (!year) return null;
  if (!month) return String(year);
  const date = new Date(Date.UTC(year, month - 1, day ?? 1));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    ...(day ? { day: 'numeric' } : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(date);
}

/** Name of the time zone shown on the chart, e.g. "JST" or "GMT+5:30". */
export function timeZoneLabel(zone: ChartTimeZone): string {
  if (zone === 'japan') return 'JST';
  const part = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' })
    .formatToParts(new Date())
    .find((p) => p.type === 'timeZoneName');
  return part?.value ?? 'your time';
}
