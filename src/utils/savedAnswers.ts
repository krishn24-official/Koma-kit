/**
 * The last answers from AniList and the anime-ai server, kept on this device.
 * A screen can show them at once, then replace them when a newer answer arrives.
 * They are forgotten after a week so a stale list doesn't sit here forever.
 */

const KEY = 'koma-answers';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 40;

interface Entry {
  at: number;
  value: unknown;
}

type Store = Record<string, Entry>;

function readStore(): Store {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(store: Store): void {
  const entries = Object.entries(store).sort((a, b) => b[1].at - a[1].at);
  const kept = Object.fromEntries(entries.slice(0, MAX_ENTRIES));
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // The browser refused (full or blocked). Drop the older half and try once more.
    const half = Object.fromEntries(entries.slice(0, Math.ceil(entries.length / 2)));
    try {
      localStorage.setItem(KEY, JSON.stringify(half));
    } catch {
      // Shown for this visit only.
    }
  }
}

/** The last answer for `key`, or null when there isn't one or it is older than a week. */
export function readAnswer<T>(key: string): T | null {
  const entry = readStore()[key];
  if (!entry || typeof entry.at !== 'number') return null;
  if (Date.now() - entry.at > MAX_AGE) return null;
  return entry.value as T;
}

/** Remembers an answer, replacing the one stored under the same key. */
export function writeAnswer(key: string, value: unknown): void {
  const store = readStore();
  store[key] = { at: Date.now(), value };
  writeStore(store);
}
