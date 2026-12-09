/**
 * Anime news from the anime-ai server (the same server as "Today in anime"): the latest
 * articles from Anime News Network, Anime Corner, Crunchyroll, MyAnimeList and official
 * YouTube channels, for news banners.
 */
import { ANIME_AI_URL } from './animeToday';

export type NewsCategory = 'Anime' | 'Games' | 'Movies' | 'TV Series';

export interface NewsArticle {
  id: string;
  title: string;
  /** Plain text, may be empty. */
  summary: string;
  url: string;
  /** Feed name, e.g. "animenewsnetwork". */
  source: string;
  category: string;
  /** Picture from the feed, or null (some feeds have none). */
  image: string | null;
  /** ISO date and time. */
  published: string;
}

export interface NewsPage {
  articles: NewsArticle[];
  total: number;
}

const SOURCE_NAMES: Record<string, string> = {
  animenewsnetwork: 'Anime News Network',
  animecorner: 'Anime Corner',
  crunchyroll: 'Crunchyroll',
  myanimelist: 'MyAnimeList',
  youtube: 'YouTube',
};

/** "animenewsnetwork" → "Anime News Network". */
export const sourceName = (source: string): string =>
  SOURCE_NAMES[source] ?? source.charAt(0).toUpperCase() + source.slice(1);

/** Text from a feed: tags and entities removed, spaces tidied. */
function plain(text: unknown): string {
  if (typeof text !== 'string') return '';
  const doc = new DOMParser().parseFromString(text, 'text/html');
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function toArticle(raw: Record<string, unknown>): NewsArticle | null {
  const id = String(raw.id ?? raw._id ?? '');
  const title = plain(raw.title);
  if (!id || !title) return null;
  const image = typeof raw.image_url === 'string' && raw.image_url ? raw.image_url : null;
  return {
    id,
    title,
    summary: plain(raw.summary ?? raw.description),
    url: typeof raw.url === 'string' ? raw.url : '',
    source: typeof raw.source === 'string' ? raw.source : '',
    category: typeof raw.category === 'string' ? raw.category : '',
    image,
    published: typeof raw.published_at === 'string' ? raw.published_at : '',
  };
}

/** One page of the latest news (newest first), optionally only matching `search`. */
export async function fetchNews(
  options: { category: NewsCategory; search?: string; page?: number; limit?: number },
  signal?: AbortSignal,
): Promise<NewsPage> {
  const params = new URLSearchParams({
    category: options.category,
    page: String(options.page ?? 1),
    limit: String(options.limit ?? 20),
  });
  if (options.search?.trim()) params.set('search', options.search.trim());
  let response: Response;
  try {
    response = await fetch(`${ANIME_AI_URL}/news?${params}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Couldn't reach the anime-ai server. Check your connection and try again");
  }
  if (!response.ok) throw new Error(`The anime-ai server had a problem (${response.status})`);
  const data = (await response.json()) as { items?: unknown[]; total?: number };
  const articles = (data.items ?? []).flatMap((raw) =>
    raw && typeof raw === 'object' ? (toArticle(raw as Record<string, unknown>) ?? []) : [],
  );
  return { articles, total: data.total ?? articles.length };
}

const YOUTUBE_THUMB = /^(https:\/\/i\d?\.ytimg\.com\/vi\/[^/]+\/)[a-z]*default\.jpg$/;

/**
 * Pictures to try for an article, best first. A YouTube video's list picture is small
 * and has black bars; its full-size frame (when the channel uploaded one) is 1280×720.
 */
export function pictureChoices(article: NewsArticle): string[] {
  if (!article.image) return [];
  const youtube = article.image.match(YOUTUBE_THUMB);
  if (youtube) return [`${youtube[1]}maxresdefault.jpg`, article.image];
  return [article.image];
}

/** The small picture for the list. */
export const listPicture = (article: NewsArticle): string | null => article.image;

/**
 * The anime a headline is about, as a search for its art: the words before what
 * happened ("Frieren Season 2 Reveals Trailer" → "Frieren Season 2"), or the quoted
 * title ("'Cheat Fuyo' Announces Cast" → "Cheat Fuyo").
 */
export function animeNameIn(title: string): string | null {
  const quoted = title.match(/[‘'"“「『]([^'"’”」』]{3,60})[’'"”」』]/);
  if (quoted) return quoted[1]!.trim();
  const verbs =
    /\s(Reveals?|Announces?|Unveils?|Releases?|Shares?|Gets?|Confirms?|Streams?|Debuts?|Premieres?|Drops?|Launches?|Opens?|Ends?|Begins?|Delays?|Teases?|Previews?|Posts?|Adds?|Casts?|Sets?|Scores?|Tops?|Is|Has|Will|to)\s/;
  const cut = title.split(verbs)[0]?.trim();
  if (!cut || cut === title.trim() || cut.length < 3) return null;
  // "Season 3", "Part 2", "Movie" don't help the search.
  return cut
    .replace(/\s+(Season|Part|Cour)\s+\d+.*$/i, '')
    .replace(/[:–-]\s*$/, '')
    .trim();
}

/** Wide art (or the cover) of the anime best matching `name` on AniList, or null. */
export async function anilistArt(name: string, signal?: AbortSignal): Promise<string | null> {
  const query = `query ($q: String) {
    Media(search: $q, type: ANIME) { bannerImage coverImage { extraLarge } }
  }`;
  try {
    const response = await fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables: { q: name } }),
      signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      data?: { Media?: { bannerImage?: string | null; coverImage?: { extraLarge?: string } } };
    };
    const media = data.data?.Media;
    return media?.bannerImage ?? media?.coverImage?.extraLarge ?? null;
  } catch {
    return null;
  }
}

/** "5 min ago", "3 h ago", "Dec 7". */
export function timeAgo(iso: string, now = Date.now()): string {
  // The server's times are UTC without a zone mark.
  const time = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(time)) return '';
  const minutes = Math.max(0, Math.round((now - time) / 60_000));
  if (minutes < 60) return `${Math.max(1, minutes)} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "December 9, 2026" for the banner. */
export function bannerDate(iso: string): string {
  const time = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  const date = Number.isNaN(time) ? new Date() : new Date(time);
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * A short summary for the banner: the first sentence or two, up to about `max` letters,
 * or '' when the feed's text is just links and hashtags (common on YouTube).
 */
export function shortSummary(article: NewsArticle, max = 170): string {
  const text = article.summary
    .replace(/https?:\/\/\S+/g, '')
    .replace(/#\S+/g, '')
    .replace(/(^|\s)@\S+/g, ' ')
    // Video descriptions often open with "ABOUT THE SHOW NAME" in capitals.
    .replace(/^\s*ABOUT\s+[^a-z]+?\s+(?=[A-Z][a-z])/, '')
    .replace(/\s+/g, ' ')
    .replace(/(\.\.\.|…)$/, '')
    .trim();
  if (text.length < 25 || text.toLowerCase().startsWith(article.title.toLowerCase())) return '';
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?。]+[.!?。]+/g) ?? [];
  let out = '';
  for (const s of sentences) {
    if ((out + s).length > max) break;
    out += s;
  }
  if (out.trim().length >= 40) return out.trim();
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 40 ? cut.lastIndexOf(' ') : max).trim()}…`;
}

/** Parts of a video title that only say what kind of video or whose channel it is. */
const BOILERPLATE =
  /^(official\s+)?(main\s+|final\s+|new\s+)?(trailer|teaser|pv|cm|promo|clip|opening|ending|preview|announcement)(\s+\d+)?$|^(english\s+)?(sub|dub|subbed|dubbed)$|^(netflix|crunchyroll|ani-one( asia)?|muse asia|aniplex|toho animation|4k|hd)$/i;

/**
 * The headline for a banner: a video title's " | " parts that only name the kind of
 * video or the channel are left out ("Frieren | Official Trailer | Netflix" → "Frieren").
 */
export function headlineOf(article: NewsArticle): string {
  const parts = article.title
    .split(/\s+[|｜]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return article.title;
  const kept = parts.filter((p) => !BOILERPLATE.test(p.replace(/[【】[\]()]/g, '').trim()));
  return (kept.length > 0 ? kept : parts.slice(0, 1)).join(' · ');
}

/** The label on the banner's badge. */
export function badgeFor(article: NewsArticle): string {
  if (/\b(trailer|teaser|pv|promo|opening|ending)\b/i.test(article.title)) return 'NEW TRAILER';
  switch (article.category) {
    case 'Games':
      return 'GAME NEWS';
    case 'Movies':
      return 'MOVIE NEWS';
    case 'TV Series':
      return 'TV NEWS';
    default:
      return 'ANIME NEWS';
  }
}

/** True when the text is mostly Japanese or Chinese (it needs a Japanese font). */
export const isCjk = (text: string): boolean =>
  (text.match(/[぀-ヿ㐀-鿿＀-￯]/g)?.length ?? 0) > text.length * 0.2;
