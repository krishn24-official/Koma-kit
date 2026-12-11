/**
 * Makes a chart look read from a file or from storage safe to draw: unknown choices,
 * wrong types and numbers out of range fall back to the defaults, so a bad chart file
 * can't break the chart maker.
 */
import { DEFAULT_LOOK, THEMES, type GraphLook, type GraphType } from './graph';

/** Every chart type (a Record, so adding a type without listing it here won't compile). */
const TYPES: Record<GraphType, true> = {
  bar: true,
  column: true,
  line: true,
  pie: true,
  donut: true,
  race: true,
  linerace: true,
  counter: true,
  table: true,
  versus: true,
  ring: true,
  score: true,
  treemap: true,
  verdict: true,
  calendar: true,
  rank: true,
  map: true,
  countdown: true,
};

const CHOICES: Partial<Record<keyof GraphLook, readonly string[]>> = {
  type: Object.keys(TYPES),
  shape: ['square', 'portrait', 'wide', 'story'],
  theme: Object.keys(THEMES),
  numberStyle: ['full', 'short', 'indian'],
  sort: ['none', 'desc', 'asc'],
  growStyle: ['together', 'oneByOne'],
  scoreStyle: ['bars', 'stars'],
  countStyle: ['count', 'roll', 'flip'],
  multi: ['grouped', 'stacked', 'behind'],
  across: ['auto', 'rows', 'columns'],
};

/** Numbers kept within [min, max]. */
const RANGES: Partial<Record<keyof GraphLook, [number, number]>> = {
  color: [0, 100],
  barsShown: [1, 100],
  stepSeconds: [0.1, 10],
  growSeconds: [0.1, 30],
  itemSeconds: [0.05, 10],
  holdSeconds: [0, 30],
  scoreMax: [1, 1000],
  backgroundStrength: [0, 1],
};

/** Longest text kept in a field (pictures are data URLs, so they may be long). */
const MAX_TEXT = 2000;
const PICTURE_FIELDS = new Set<keyof GraphLook>(['poster', 'background']);
const MAX_PICTURE = 20 * 1024 * 1024;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Name → text notes (captions, pins), keeping only text values. */
function cleanNotes(v: unknown): Record<string, string> | undefined {
  if (!isPlainObject(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, text] of Object.entries(v).slice(0, 500)) {
    if (typeof text === 'string') out[k.slice(0, MAX_TEXT)] = text.slice(0, MAX_TEXT);
  }
  return out;
}

function cleanSheetColumns(v: unknown): GraphLook['sheetColumns'] | undefined {
  if (v === null) return null;
  if (!isPlainObject(v)) return undefined;
  const { name, numbers, header, shorten } = v;
  if (
    !Number.isInteger(name) ||
    !Array.isArray(numbers) ||
    !numbers.every(Number.isInteger) ||
    typeof header !== 'boolean' ||
    typeof shorten !== 'boolean'
  ) {
    return undefined;
  }
  return { name: name as number, numbers: (numbers as number[]).slice(0, 100), header, shorten };
}

/** One field of a look, or undefined when it can't be used. */
function cleanField(key: keyof GraphLook, value: unknown): unknown {
  const fallback = DEFAULT_LOOK[key];
  const choices = CHOICES[key];
  if (choices) return typeof value === 'string' && choices.includes(value) ? value : undefined;
  if (key === 'captions' || key === 'pins') return cleanNotes(value);
  if (key === 'sheetColumns') return cleanSheetColumns(value);
  if (typeof fallback === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    const range = RANGES[key];
    return range ? Math.min(range[1], Math.max(range[0], value)) : value;
  }
  if (typeof fallback === 'boolean') return typeof value === 'boolean' ? value : undefined;
  if (typeof fallback === 'string') {
    if (typeof value !== 'string') return undefined;
    if (PICTURE_FIELDS.has(key)) {
      return value === '' || (value.startsWith('data:image/') && value.length <= MAX_PICTURE)
        ? value
        : undefined;
    }
    return value.slice(0, MAX_TEXT);
  }
  return undefined;
}

/** A full look from anything: each usable field kept, the rest from the defaults. */
export function cleanLook(raw: unknown): GraphLook {
  const look: GraphLook = { ...DEFAULT_LOOK, captions: {}, pins: {} };
  if (!isPlainObject(raw)) return look;
  for (const key of Object.keys(DEFAULT_LOOK) as Array<keyof GraphLook>) {
    if (!Object.hasOwn(raw, key)) continue;
    const value = cleanField(key, raw[key]);
    if (value !== undefined) (look as unknown as Record<string, unknown>)[key] = value;
  }
  return look;
}
