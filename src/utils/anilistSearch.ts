/**
 * Searches AniList (free, no key, works from the browser) for anime, manga or
 * characters with their pictures, for the tier list.
 */
import { readAnswer, writeAnswer } from './savedAnswers';

export type SearchKind = 'anime' | 'manga' | 'character';

export interface SearchResult {
  /** e.g. "anime-21" (unique across kinds). */
  key: string;
  name: string;
  image: string;
}

const MEDIA_QUERY = `
query ($q: String, $type: MediaType) {
  Page(perPage: 24) {
    media(search: $q, type: $type, isAdult: false, sort: SEARCH_MATCH) {
      id
      title { english romaji }
      coverImage { extraLarge large }
    }
  }
}`;

const CHARACTER_QUERY = `
query ($q: String) {
  Page(perPage: 24) {
    characters(search: $q, sort: SEARCH_MATCH) {
      id
      name { full }
      image { large }
    }
  }
}`;

interface MediaHit {
  id: number;
  title: { english: string | null; romaji: string };
  coverImage: { extraLarge: string | null; large: string | null } | null;
}
interface CharacterHit {
  id: number;
  name: { full: string };
  image: { large: string | null } | null;
}

async function ask<T>(query: string, variables: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal,
  });
  if (response.status === 429) throw new Error('AniList is busy. Wait a minute and try again');
  if (!response.ok) throw new Error("Couldn't reach AniList. Check your connection");
  const json = (await response.json()) as { data?: { Page: T } };
  if (!json.data) throw new Error("AniList didn't answer. Try again");
  return json.data.Page;
}

const searchKey = (kind: SearchKind, text: string) =>
  `search:${kind}:${text.trim().toLowerCase()}`;

/** The last results for this search, saved on this device. Null when there are none. */
export function savedSearch(text: string, kind: SearchKind): SearchResult[] | null {
  const q = text.trim();
  if (!q) return null;
  const saved = readAnswer<SearchResult[]>(searchKey(kind, q));
  return saved?.length ? saved : null;
}

/** Anime, manga or characters matching `text`, best matches first. */
export async function searchAniList(
  text: string,
  kind: SearchKind,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const q = text.trim();
  if (!q) return [];
  const key = searchKey(kind, q);
  try {
    const results = await loadSearch(q, kind, signal);
    writeAnswer(key, results);
    return results;
  } catch (error) {
    if (signal?.aborted) throw error;
    const saved = readAnswer<SearchResult[]>(key);
    if (saved) return saved;
    throw error;
  }
}

async function loadSearch(
  q: string,
  kind: SearchKind,
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  if (kind === 'character') {
    const page = await ask<{ characters: CharacterHit[] }>(CHARACTER_QUERY, { q }, signal);
    return page.characters.flatMap((c) =>
      c.image?.large ? [{ key: `character-${c.id}`, name: c.name.full, image: c.image.large }] : [],
    );
  }
  const type = kind === 'anime' ? 'ANIME' : 'MANGA';
  const page = await ask<{ media: MediaHit[] }>(MEDIA_QUERY, { q, type }, signal);
  return page.media.flatMap((m) => {
    const image = m.coverImage?.large ?? m.coverImage?.extraLarge;
    return image
      ? [{ key: `${kind}-${m.id}`, name: m.title.english ?? m.title.romaji, image }]
      : [];
  });
}
