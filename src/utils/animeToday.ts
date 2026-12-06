/**
 * "Today in anime": today's birthdays and releases from the anime-ai backend
 * (character and voice actor birthdays, episodes and chapters released on this day in
 * past years, anime, manga, movie and TV anniversaries), for ready-made posters.
 *
 * The backend runs on a free server that sleeps when unused: the first call can take
 * up to a minute. Its "today" is the UTC date.
 */

export const ANIME_AI_URL = 'https://anime-ai-mk4x.onrender.com';

export type TodayKind =
  'character' | 'actor' | 'episode' | 'chapter' | 'anime' | 'manga' | 'tv' | 'movie';

export type TodayTab = 'birthdays' | 'released' | 'screen';

export interface TodayItem {
  key: string;
  kind: TodayKind;
  tab: TodayTab;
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
  /** Full-size picture for the poster. */
  image: string;
  /** Small picture for the list. */
  thumb: string;
}

type Raw = Record<string, unknown>;

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;
const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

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
    str(doc.poster_image) ??
    str(images.poster) ??
    str(images.profile) ??
    str(doc.cover_image) ??
    str(jpg.large_image_url) ??
    str(jpg.image_url)
  );
}

/**
 * The biggest version of a picture the host offers (AniList covers come as "medium";
 * TMDb as any width), and a small one for the list.
 */
export function pictureSizes(url: string): { image: string; thumb: string } {
  if (url.includes('anilistcdn/media/') && /\/cover\/(small|medium)\//.test(url)) {
    return {
      image: url.replace(/\/cover\/(small|medium)\//, '/cover/large/'),
      thumb: url.replace(/\/cover\/small\//, '/cover/medium/'),
    };
  }
  const tmdb = url.match(/^(https:\/\/image\.tmdb\.org\/t\/p\/)[^/]+(\/.+)$/);
  if (tmdb) return { image: `${tmdb[1]}w780${tmdb[2]}`, thumb: `${tmdb[1]}w185${tmdb[2]}` };
  return { image: url, thumb: url };
}

const yearOf = (date: unknown): number | undefined => {
  const m = str(date)?.match(/^(\d{4})/) ?? str(date)?.match(/(\d{4})$/);
  return m ? Number(m[1]) : undefined;
};

function item(
  doc: Raw,
  kind: TodayKind,
  tab: TodayTab,
  fields: Partial<TodayItem> & { name?: string },
): TodayItem | null {
  const url = imageOf(doc);
  const name = fields.name;
  if (!url || !name) return null;
  const id = str(doc._id) ?? str(doc.content_id) ?? `${name}-${fields.detail ?? ''}`;
  return { key: `${kind}:${id}`, kind, tab, ...fields, name, ...pictureSizes(url) };
}

const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);

/** Turns the backend's /home/today answer into list items, best first per tab. */
export function parseToday(data: Raw): TodayItem[] {
  const out: (TodayItem | null)[] = [];

  for (const b of list(data.birthdays)) {
    const actor = b.entity_type === 'actor';
    out.push(
      item(b, actor ? 'actor' : 'character', 'birthdays', {
        name: str(b.name),
        main: b.role === 'main',
      }),
    );
  }

  const released = (key: string, kind: TodayKind, dateKey: string) => {
    for (const d of list(data[key])) {
      const child = kind === 'episode' || kind === 'chapter';
      out.push(
        item(d, kind, kind === 'movie' || kind === 'tv' ? 'screen' : 'released', {
          name: child ? str(d.parent_title) : titleOf(d),
          detail: child ? str(d.title) : undefined,
          yearsAgo: num(d.years_ago),
          year: yearOf(d[dateKey]),
          popularity: num(d.popularity),
        }),
      );
    }
  };
  released('episode_anniversaries', 'episode', 'release_date');
  released('chapter_anniversaries', 'chapter', 'release_date');
  released('anime_anniversaries', 'anime', 'start_date');
  released('manga_anniversaries', 'manga', 'start_date');
  released('movie_anniversaries', 'movie', 'release_date');
  released('tv_series_anniversaries', 'tv', 'first_air_date');

  const seen = new Set<string>();
  const items = out.filter((i): i is TodayItem => {
    if (!i || seen.has(i.key)) return false;
    seen.add(i.key);
    return true;
  });

  const rank = (i: TodayItem): number => {
    if (i.tab === 'birthdays') return i.kind === 'character' ? (i.main ? 0 : 1) : 2;
    return 0;
  };
  return items.sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r !== 0) return r;
    if (a.tab === 'screen') return (b.popularity ?? 0) - (a.popularity ?? 0);
    if (a.tab === 'released') {
      // Same series together, then the oldest first.
      const s = a.name.localeCompare(b.name);
      return s !== 0 ? s : (b.yearsAgo ?? 0) - (a.yearsAgo ?? 0);
    }
    return 0;
  });
}

let cache: { day: string; items: TodayItem[] } | null = null;

/** Today's date as the backend counts it (UTC), e.g. "2026-12-06". */
export const utcDay = (now = new Date()): string => now.toISOString().slice(0, 10);

/** e.g. "6 December". */
export const dayLabel = (now = new Date()): string =>
  now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Today's list (kept for the rest of the day once loaded). */
export async function fetchToday(signal?: AbortSignal): Promise<TodayItem[]> {
  const day = utcDay();
  if (cache?.day === day) return cache.items;
  let response: Response;
  try {
    response = await fetch(`${ANIME_AI_URL}/home/today`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Couldn't reach the anime-ai server. Check your connection and try again");
  }
  if (!response.ok) throw new Error(`The anime-ai server had a problem (${response.status})`);
  const items = parseToday((await response.json()) as Raw);
  cache = { day, items };
  return items;
}

const yearsText = (n: number) => `${n} year${n === 1 ? '' : 's'} ago`;

/** Short episode / chapter label: "Ep 38", "Ch 115". */
function shortDetail(i: TodayItem): string | undefined {
  const n = i.detail?.match(/(\d+)/)?.[1];
  if (i.kind === 'episode') return n ? `Ep ${n}` : i.detail;
  if (i.kind === 'chapter') return n ? `Ch ${n}` : i.detail;
  return undefined;
}

/** The line under the name in the list and on the poster. */
export function subLine(i: TodayItem): string {
  if (i.tab === 'birthdays') {
    return i.kind === 'actor' ? 'Actor' : i.main ? 'Main character' : 'Character';
  }
  const parts = [shortDetail(i), i.yearsAgo ? yearsText(i.yearsAgo) : undefined];
  return parts.filter(Boolean).join(' · ');
}

/** Title for a poster of these picks. */
export function posterTitle(picks: TodayItem[]): string {
  if (picks.every((p) => p.tab === 'birthdays')) return 'HAPPY BIRTHDAY';
  if (picks.length === 1 && picks[0]!.yearsAgo) {
    return `${yearsText(picks[0]!.yearsAgo).toUpperCase()} TODAY`;
  }
  if (picks.every((p) => p.tab !== 'birthdays')) return 'ON THIS DAY';
  return 'TODAY IN ANIME';
}

/** Caption for one pick in a grid (name, then what and when). */
export function caption(i: TodayItem): string {
  if (i.tab === 'birthdays') return i.name;
  const line = subLine(i);
  return line ? `${i.name}\n${line}` : i.name;
}

/** The second text on a single-picture poster. */
export function singleDetail(i: TodayItem, day: string): string {
  if (i.tab === 'birthdays') return day;
  const what = i.detail ?? (i.kind === 'movie' ? 'Movie' : i.kind === 'tv' ? 'Series' : undefined);
  return [what, i.year ? `${day} ${i.year}` : day].filter(Boolean).join(' · ');
}
