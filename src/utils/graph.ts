/**
 * Number charts (bar, column, line, pie, donut) drawn on a canvas: the same drawing makes
 * the preview and the download. Sizes are in chart units (1080 wide), scaled by the caller.
 *
 * Colors are a fixed-order categorical palette, stepped separately for the dark and light
 * themes and checked for color-blind separation. Text never takes a series color.
 */
import { getFont, toCssFont } from '@/constants/fonts';

export const GRAPH_WIDTH = 1080;
const MAX_CANVAS_SIDE = 16_000;

export type GraphType =
  | 'bar'
  | 'column'
  | 'line'
  | 'pie'
  | 'donut'
  | 'race'
  | 'linerace'
  | 'counter'
  | 'table'
  | 'versus'
  | 'ring'
  | 'score'
  | 'treemap'
  | 'verdict'
  | 'calendar'
  | 'rank'
  | 'map'
  | 'countdown';
export type GraphShape = 'square' | 'portrait' | 'wide' | 'story';
export type GraphTheme = 'dark' | 'light' | 'gold' | 'neon' | 'paper';
export type GraphSort = 'none' | 'desc' | 'asc';
/** full: 1,234,567 · short: 1.2M · indian: 12.3 L, 4.5 Cr */
export type NumberStyle = 'full' | 'short' | 'indian';
export type GrowStyle = 'together' | 'oneByOne';
/** How a big number's digits change: counting, rolling like an odometer, flipping on cards. */
export type CountStyle = 'count' | 'roll' | 'flip';

/** Number columns a still chart draws (a race uses them all, as its moments). */
export const MAX_SERIES = 4;
/** Number columns kept: a race's moments (Day 1, Day 2…). */
export const MAX_COLUMNS = 60;
export const MAX_ROWS = 40;
/** A pie keeps this many slices; the rest become "Other". */
const MAX_SLICES = 8;

export interface GraphRow {
  id: string;
  label: string;
  /** As typed, one per series ("1.2M", "₹500", "1,234"). */
  values: string[];
  /** A small picture (poster, face) as a data URL, drawn by the row's name. */
  picture?: string;
}

export interface GraphData {
  /** Series names; one per value column. */
  series: string[];
  rows: GraphRow[];
}

export interface GraphLook {
  type: GraphType;
  shape: GraphShape;
  theme: GraphTheme;
  title: string;
  subtitle: string;
  /** Small line at the bottom, e.g. "Source: …". */
  source: string;
  prefix: string;
  suffix: string;
  numberStyle: NumberStyle;
  sort: GraphSort;
  showValues: boolean;
  /** Palette slot of a single series. */
  color: number;
  /** Title font. */
  fontId: string;
  /** Race: bars on screen. */
  barsShown: number;
  /** Race: seconds from one moment (number column) to the next. */
  stepSeconds: number;
  /** Race: each bar its own color (the first 8; the rest gray), or all in `color`. */
  colorEach: boolean;
  /** Grow video: seconds the chart takes to grow in. */
  growSeconds: number;
  /** Grow video: all items at once (slightly staggered), or one after another. */
  growStyle: GrowStyle;
  /** Grow video, one by one: seconds each item takes. */
  itemSeconds: number;
  /** Video: seconds the finished chart (or a race's last moment) stays at the end. */
  holdSeconds: number;
  /** A line to compare with ("100 Cr"), as typed; '' for none. */
  target: string;
  /** The target line's name ("₹100 Cr club"); empty: its number. */
  targetLabel: string;
  /** Video: a card with this text before the chart. */
  intro: string;
  /** Video: a caption while an item grows (or a race's moment shows), by its name. */
  captions: Record<string, string>;
  /** Columns and lines: short notes pinned above items, by the item's name. */
  pins: Record<string, string>;
  /** Items with a picture take their color from it. */
  posterColors: boolean;
  /** Score card: its picture (a data URL); '' for none. */
  poster: string;
  /** Score card: the best score (5, 10, 100). */
  scoreMax: number;
  /** Score card: each score as a filling bar, or as stars. */
  scoreStyle: 'bars' | 'stars';
  /** Calendar: the first row's date ("2026-12-01") when the names aren't dates. */
  calendarStart: string;
  /** Countdown: the release date ("2026-12-25"); '' for none. */
  releaseDate: string;
  /** Counter, countdown and the total: how the digits change in the video. */
  countStyle: CountStyle;
  /** Bars and columns with several number columns: side by side, stacked, or behind. */
  multi: MultiLayout;
  /** Picture behind the whole chart (a data URL, blurred and dimmed); '' for none. */
  background: string;
  /** How much the background picture shows through (0–1). */
  backgroundStrength: number;
  /** Video: a tick as each item lands, a ding at the end. */
  sounds: boolean;
  /** The Google Sheets link the rows came from, to refresh them; '' for none. */
  sheetLink: string;
  /** The columns chosen from that sheet, used again on refresh (see tableChoice). */
  sheetColumns: { name: number; numbers: number[]; header: boolean; shorten: boolean } | null;
  /** Still charts: rows or number columns along the bottom (auto picks; see stillAcross). */
  across: 'auto' | Across;
  /** One series: ▲/▼ change from the item before, next to each value (bars, columns). */
  showChange: boolean;
  /** A total line under the title. */
  showTotal: boolean;
  /** Numbers add up as they go: daily numbers become a running total. */
  cumulative: boolean;
  /** Name of the item drawn in color, the rest gray; '' for none. */
  highlight: string;
  /** Short note by the highlighted item (or under the title). */
  note: string;
}

/** A race of bars or of lines: rows are items, number columns are moments in time. */
export const isTimeline = (type: GraphType) => type === 'race' || type === 'linerace';

/** One big number: a counter, a ring filling up to the target, or days to a release. */
export const isSingle = (type: GraphType) =>
  type === 'counter' || type === 'ring' || type === 'countdown';

/** Charts that read the table as it is (rows are the items), never turned. */
export const readsAsIs = (type: GraphType) =>
  isTimeline(type) ||
  isSingle(type) ||
  type === 'table' ||
  type === 'score' ||
  type === 'verdict' ||
  type === 'calendar' ||
  type === 'rank' ||
  type === 'map';

/** Parts of a whole from the first number column: a pie, a donut, or blocks. */
export const isShare = (type: GraphType) =>
  type === 'pie' || type === 'donut' || type === 'treemap';

export const SHAPE_HEIGHT: Record<GraphShape, number> = {
  square: 1080,
  portrait: 1350,
  wide: 608,
  story: 1920,
};

interface Theme {
  dark: boolean;
  surface: string;
  ink: string;
  ink2: string;
  grid: string;
  axis: string;
  other: string;
  /** Items left gray when one is highlighted. */
  muted: string;
  /** Change labels: up and down (always with ▲/▼, never color alone). */
  up: string;
  down: string;
  series: string[];
  /** Text color on top of a fill. */
  onFill: (color: string) => string;
}

/** Black or white text on a fill: whichever reads better. */
function inkOn(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(m[1]!.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return (lum + 0.05) / 0.05 > 1.05 / (lum + 0.05) ? '#0b0b0b' : '#ffffff';
}

export const THEMES: Record<GraphTheme, Theme> = {
  dark: {
    dark: true,
    surface: '#191919',
    ink: '#efefef',
    ink2: '#9c9c9c',
    grid: '#303030',
    axis: '#474747',
    other: '#5c5c5c',
    muted: '#464646',
    up: '#4ac26b',
    down: '#f47067',
    series: [
      '#338ced',
      '#e76624',
      '#00a888',
      '#d28e05',
      '#e24d8b',
      '#0aac23',
      '#9887ef',
      '#eb6263',
    ],
    onFill: () => '#ffffff',
  },
  light: {
    dark: false,
    surface: '#ffffff',
    ink: '#191919',
    ink2: '#666666',
    grid: '#e7e7e7',
    axis: '#c2c2c2',
    other: '#b3b3b3',
    muted: '#d6d6d6',
    up: '#1a7f37',
    down: '#cf222e',
    series: [
      '#257de0',
      '#f47230',
      '#00b894',
      '#f2a600',
      '#ee7fac',
      '#008a17',
      '#6a4ce2',
      '#ec4647',
    ],
    onFill: (c) => (c === '#f2a600' || c === '#b3b3b3' ? '#0b0b0b' : '#ffffff'),
  },
  // Warm black with gold first, for film posts.
  gold: {
    dark: true,
    surface: '#16130e',
    ink: '#f4ecdc',
    ink2: '#a89f8f',
    grid: '#2e2920',
    axis: '#4a4234',
    other: '#6b6253',
    muted: '#3e382e',
    up: '#4ac26b',
    down: '#f47067',
    series: [
      '#c39520',
      '#4f8fe0',
      '#e0673a',
      '#2fb39a',
      '#c470c9',
      '#8ca83a',
      '#8f86f0',
      '#e8706f',
    ],
    onFill: inkOn,
  },
  // Deep blue-black with bright colors.
  neon: {
    dark: true,
    surface: '#0c0b1d',
    ink: '#f3f1ff',
    ink2: '#9e99c6',
    grid: '#24223f',
    axis: '#3b3862',
    other: '#5b5784',
    muted: '#2d2b4c',
    up: '#3ddc84',
    down: '#ff6b8b',
    series: [
      '#ff3fa4',
      '#79b103',
      '#08b0c7',
      '#e57e21',
      '#b87cf3',
      '#02b982',
      '#bc9906',
      '#5a9ff4',
    ],
    onFill: inkOn,
  },
  // Cream paper with ink colors.
  paper: {
    dark: false,
    surface: '#f6f1e6',
    ink: '#2b2620',
    ink2: '#6b6255',
    grid: '#e3dbca',
    axis: '#c8bda7',
    other: '#b3a892',
    muted: '#ddd4c2',
    up: '#1a7f37',
    down: '#b42318',
    series: [
      '#265d93',
      '#c1502e',
      '#288d6c',
      '#a37508',
      '#9c4f87',
      '#5c7a2b',
      '#6b5ca5',
      '#a33b3b',
    ],
    onFill: inkOn,
  },
};

export const DEFAULT_LOOK: GraphLook = {
  type: 'bar',
  shape: 'square',
  theme: 'dark',
  title: 'Views per episode',
  subtitle: 'Sample numbers: type your own in the Data tab',
  source: '',
  prefix: '',
  suffix: '',
  numberStyle: 'short',
  sort: 'none',
  showValues: true,
  color: 0,
  fontId: 'inter',
  barsShown: 10,
  stepSeconds: 1,
  colorEach: true,
  growSeconds: 2,
  growStyle: 'together',
  itemSeconds: 0.6,
  holdSeconds: 2.5,
  target: '',
  targetLabel: '',
  intro: '',
  captions: {},
  pins: {},
  posterColors: false,
  poster: '',
  scoreMax: 10,
  scoreStyle: 'bars',
  calendarStart: '',
  releaseDate: '',
  countStyle: 'count',
  multi: 'grouped',
  background: '',
  backgroundStrength: 0.3,
  sounds: false,
  sheetLink: '',
  sheetColumns: null,
  across: 'auto',
  showChange: false,
  showTotal: false,
  cumulative: false,
  highlight: '',
  note: '',
};

// ── Numbers ────────────────────────────────────────────────────────────────

const MULTIPLIERS: Array<[RegExp, number]> = [
  [/^(crores?|cr)$/, 1e7],
  [/^(lakhs?|lacs?|l)$/, 1e5],
  [/^(trillion|t)$/, 1e12],
  [/^(billion|bn|b)$/, 1e9],
  [/^(million|mn|m)$/, 1e6],
  [/^(thousand|k)$/, 1e3],
];

/** Multiplier of a unit word ("cr" → 10,000,000), or null. */
function unitMultiplier(unit: string): number | null {
  return MULTIPLIERS.find(([re]) => re.test(unit))?.[1] ?? null;
}

/**
 * When the text after numbers is a unit (" Cr", "M", " lakh"), numbers are counted in it:
 * with " Cr", "500", "500 Cr" and "50,000 L" all mean 500.
 */
export function unitScale(look: Pick<GraphLook, 'suffix'>): number {
  return unitMultiplier(look.suffix.trim().toLowerCase().replace(/\.$/, '')) ?? 1;
}

/**
 * A typed number: "1,234", "1.2M", "₹500 Cr", "80 L", "45%", "-3.5". Null when empty or
 * not a number. `scale` is the unit numbers are counted in (see unitScale).
 */
export function parseValue(text: string, scale = 1): number | null {
  const cleaned = text
    .toLowerCase()
    .replace(/[₹$€£¥%]|rs\.?|inr|usd/g, '')
    .replace(/[,\s_]/g, '')
    .replace(/[−–]/g, '-');
  const m = /^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)([a-z]*)\.?$/.exec(cleaned);
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  const unit = m[2]!;
  if (!unit) return n;
  const multiplier = unitMultiplier(unit);
  return multiplier === null ? null : (n * multiplier) / scale;
}

const fmt = (n: number, digits: number, locale = 'en-US') =>
  n.toLocaleString(locale, { maximumFractionDigits: digits });

/** Fewer decimals for bigger numbers: 1.25, 12.5, 125. */
const digitsFor = (n: number) => (Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : 2);

export function formatNumber(n: number, style: NumberStyle): string {
  const abs = Math.abs(n);
  if (style === 'short') {
    for (const [size, unit] of [
      [1e12, 'T'],
      [1e9, 'B'],
      [1e6, 'M'],
      [1e3, 'K'],
    ] as const) {
      if (abs >= size) return fmt(n / size, digitsFor(n / size)) + unit;
    }
    return fmt(n, digitsFor(n));
  }
  if (style === 'indian') {
    if (abs >= 1e7) return fmt(n / 1e7, digitsFor(n / 1e7), 'en-IN') + ' Cr';
    if (abs >= 1e5) return fmt(n / 1e5, digitsFor(n / 1e5), 'en-IN') + ' L';
    return fmt(n, digitsFor(n), 'en-IN');
  }
  return fmt(n, abs >= 1000 ? 0 : digitsFor(n));
}

/** A value as shown on the chart, with the prefix and suffix. */
export function formatValue(n: number, look: GraphLook): string {
  const sign = n < 0 ? '-' : '';
  return sign + look.prefix + formatNumber(Math.abs(n), look.numberStyle) + look.suffix;
}

/** Axis ticks: compact from 10,000 up; a long suffix ("views") is left off. */
function formatTick(n: number, look: GraphLook, maxAbs: number): string {
  const style = look.numberStyle === 'full' && maxAbs >= 10_000 ? 'short' : look.numberStyle;
  const suffix = look.suffix.trim().length <= 3 ? look.suffix : '';
  const sign = n < 0 ? '-' : '';
  return sign + look.prefix + formatNumber(Math.abs(n), style) + suffix;
}

/** Round tick values covering min..max. */
function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) max = min + 1;
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((s) => s * power >= raw) ?? 10) * power;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

// ── Pasting ────────────────────────────────────────────────────────────────

const VALUE_AT_END =
  /^(.*?)[\s:=|]*([-+−]?\s*(?:rs\.?|₹|\$|€|£|¥)?\s*[\d][\d,]*\.?\d*\s*(?:[a-z]+|%)?)\s*$/i;

/**
 * Rows pasted from a spreadsheet (tab-separated, several columns) or typed as
 * "Name 1.2M" / "Name: 500" lines. A first row with no numbers names the series.
 */
export function parsePasted(text: string): {
  series: string[] | null;
  rows: Array<{ label: string; values: string[] }>;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const split = (line: string): string[] => {
    if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
    if (line.includes(';')) return line.split(';').map((c) => c.trim());
    const numbersAfterName = (parts: string[]) =>
      parts.length > 1 && parts.slice(1).every((p) => parseValue(p) !== null);
    // "Week 1, 100, 200": commas with spaces split columns ("1,234" stays one number).
    const spaced = line.split(/\s*,\s+/);
    if (spaced.length > 2 && numbersAfterName(spaced)) return spaced;
    const m = VALUE_AT_END.exec(line);
    if (m && m[1]!.trim() && parseValue(m[2]!) !== null) {
      return [m[1]!.replace(/[\s:=|,-]+$/, '').trim(), m[2]!.trim()];
    }
    // "Name, 123, 456" (only when every part after the name is a number)
    const parts = line.split(',').map((c) => c.trim());
    if (numbersAfterName(parts)) return parts;
    return [line];
  };
  const cells = lines.map(split);
  let series: string[] | null = null;
  const first = cells[0];
  if (first && first.length > 1 && first.slice(1).every((c) => parseValue(c) === null)) {
    series = first.slice(1, 1 + MAX_COLUMNS);
    cells.shift();
  }
  const width = Math.min(
    MAX_COLUMNS,
    Math.max(series?.length ?? 1, ...cells.map((c) => c.length - 1), 1),
  );
  const rows = cells.slice(0, MAX_ROWS).map((c) => ({
    label: c[0] ?? '',
    values: Array.from({ length: width }, (_, i) => c[i + 1] ?? ''),
  }));
  return { series, rows };
}

// ── Preparing ──────────────────────────────────────────────────────────────

interface Series {
  name: string;
  color: string;
  values: (number | null)[];
  /** Sum of the numbers as typed (before adding up). */
  total: number;
  /** The numbers as typed, in the order shown (before adding up). */
  typed: (number | null)[];
}

/** Loaded pictures, by their data URL. */
export type GraphPictures = Map<string, HTMLImageElement>;

interface Prepared {
  labels: string[];
  images: (HTMLImageElement | undefined)[];
  /** One color: each item's color from its picture (see posterColors). */
  itemColors: (string | undefined)[];
  series: Series[];
  /** Place of the highlighted item, or -1. */
  focus: number;
}

/**
 * What a still chart puts along the bottom: the rows (movies), each number column a color;
 * or the number columns (Day 1, Day 2…), each row a color.
 */
export type Across = 'rows' | 'columns';

/**
 * Auto: the number columns go along the bottom when there are more of them than rows, or
 * more than fit as colors, as long as the rows fit as colors (two movies over six days).
 */
export function stillAcross(data: GraphData, look: Pick<GraphLook, 'across'>): Across {
  if (look.across !== 'auto') return look.across;
  const rows = data.rows.length;
  const columns = data.series.length;
  if (columns <= 1) return 'rows';
  return (columns > rows || columns > MAX_SERIES) && rows <= MAX_SERIES ? 'columns' : 'rows';
}

/** The table turned so the number columns become the rows (and the rows the colors). */
function turned(data: GraphData): GraphData {
  return {
    series: data.rows.map((r, i) => r.label.trim() || `Row ${i + 1}`),
    rows: data.series.slice(0, MAX_ROWS).map((name, j) => ({
      id: `column-${j}`,
      label: name,
      values: data.rows.map((r) => r.values[j] ?? ''),
    })),
  };
}

function prepare(
  data: GraphData,
  look: GraphLook,
  theme: Theme,
  pictures?: GraphPictures,
): Prepared {
  const k = Math.min(MAX_SERIES, data.series.length);
  const scale = unitScale(look);
  let rows = data.rows
    .map((r) => ({
      label: r.label.trim(),
      image: r.picture ? pictures?.get(r.picture) : undefined,
      values: r.values.slice(0, k).map((v) => parseValue(v, scale)),
    }))
    .filter((r) => r.label || r.values.some((v) => v !== null))
    .map((r) => ({ ...r, typed: r.values }));
  const totals = Array.from({ length: k }, (_, i) =>
    rows.reduce((n, r) => n + (r.values[i] ?? 0), 0),
  );
  if (look.cumulative) {
    const sums = new Array<number>(k).fill(0);
    rows = rows.map((r) => ({
      ...r,
      values: r.values.map((v, i) => (v === null ? null : (sums[i]! += v))),
    }));
  }
  if (look.type !== 'line' && look.sort !== 'none') {
    const dir = look.sort === 'desc' ? -1 : 1;
    rows = [...rows].sort(
      (a, b) => dir * ((a.values[0] ?? -Infinity) - (b.values[0] ?? -Infinity)),
    );
  }
  const focus = look.highlight.trim()
    ? rows.findIndex((r) => r.label === look.highlight.trim())
    : -1;
  return {
    labels: rows.map((r) => r.label),
    images: rows.map((r) => r.image),
    itemColors: rows.map((r) =>
      look.posterColors && k === 1 && r.image ? colorFromPicture(r.image, theme) : undefined,
    ),
    focus,
    series: data.series.slice(0, k).map((name, i) => ({
      name: name.trim() || `Series ${i + 1}`,
      color:
        k === 1
          ? theme.series[look.color % theme.series.length]!
          : theme.series[i % theme.series.length]!,
      values: rows.map((r) => r.values[i] ?? null),
      total: totals[i]!,
      typed: rows.map((r) => r.typed[i] ?? null),
    })),
  };
}

/**
 * The names a highlight can pick: what's along the bottom of a still chart (or a pie's
 * slices), or a race's bars.
 */
export function categoriesOf(data: GraphData, look: GraphLook): string[] {
  const shown =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;
  return [...new Set(shown.rows.map((r) => r.label.trim()).filter(Boolean))];
}

/** The pictures a chart draws (only rows along the bottom show theirs), and its background. */
export function graphPictureUrls(
  data: GraphData,
  look?: Partial<Pick<GraphLook, 'background' | 'poster'>>,
): string[] {
  const urls = data.rows.map((r) => r.picture);
  if (look?.background) urls.push(look.background);
  if (look?.poster) urls.push(look.poster);
  return [...new Set(urls.filter((p): p is string => !!p))];
}

const pictureCache = new Map<string, Promise<HTMLImageElement | null>>();

/** Loads a chart's pictures (kept loaded for the next drawing). */
export async function loadGraphPictures(
  data: GraphData,
  look?: Partial<Pick<GraphLook, 'background' | 'poster' | 'type'>>,
): Promise<GraphPictures> {
  if (look?.type === 'map') await loadWorld();
  const urls = graphPictureUrls(data, look);
  const loaded = await Promise.all(
    urls.map((url) => {
      let p = pictureCache.get(url);
      if (!p) {
        p = new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = url;
        });
        pictureCache.set(url, p);
        if (pictureCache.size > 200) pictureCache.delete(pictureCache.keys().next().value!);
      }
      return p;
    }),
  );
  const map: GraphPictures = new Map();
  urls.forEach((url, i) => {
    if (loaded[i]) map.set(url, loaded[i]);
  });
  return map;
}

interface Slice {
  label: string;
  value: number;
  color: string;
  image?: HTMLImageElement;
}

/** Pie slices from the first series, largest first; past 8 the rest are "Other". */
function slicesOf(
  data: GraphData,
  look: GraphLook,
  theme: Theme,
  pictures?: GraphPictures,
): Slice[] {
  const scale = unitScale(look);
  const items = data.rows
    .map((r) => ({
      label: r.label.trim() || '—',
      value: parseValue(r.values[0] ?? '', scale) ?? 0,
      image: r.picture ? pictures?.get(r.picture) : undefined,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  const kept = items.length > MAX_SLICES ? items.slice(0, MAX_SLICES - 1) : items;
  const focus = look.highlight.trim();
  const slices: Slice[] = kept.map((it, i) => ({
    ...it,
    color:
      focus && it.label !== focus
        ? theme.muted
        : (look.posterColors && it.image && colorFromPicture(it.image, theme)) || theme.series[i]!,
  }));
  if (items.length > MAX_SLICES) {
    const rest = items.slice(MAX_SLICES - 1).reduce((n, it) => n + it.value, 0);
    slices.push({ label: 'Other', value: rest, color: theme.other });
  }
  return slices;
}

// ── Colors from pictures ───────────────────────────────────────────────────

const pictureHues = new WeakMap<HTMLImageElement, [number, number, number] | null>();

/** A picture's main vivid color (hue, saturation, lightness, 0–1), or null for a gray one. */
function pictureHue(img: HTMLImageElement): [number, number, number] | null {
  const kept = pictureHues.get(img);
  if (kept !== undefined) return kept;
  let found: [number, number, number] | null = null;
  try {
    const SIDE = 32;
    const c = document.createElement('canvas');
    c.width = c.height = SIDE;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, SIDE, SIDE);
    const px = x.getImageData(0, 0, SIDE, SIDE).data;
    // Vivid pixels, by hue in 12 bins: the bin with the most (weighted by how vivid) wins.
    const bins = Array.from({ length: 12 }, () => ({ w: 0, h: 0, s: 0, l: 0 }));
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i]! / 255;
      const g = px[i + 1]! / 255;
      const b = px[i + 2]! / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 2;
      const d = max - min;
      if (d < 0.12 || l < 0.12 || l > 0.92) continue;
      const sat = d / (1 - Math.abs(2 * l - 1));
      let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = ((h * 60 + 360) % 360) / 360;
      const bin = bins[Math.floor(h * 12) % 12]!;
      const w = sat * d;
      bin.w += w;
      bin.h += h * w;
      bin.s += sat * w;
      bin.l += l * w;
    }
    const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
    if (best.w > 0.5) found = [best.h / best.w, best.s / best.w, best.l / best.w];
  } catch {
    // A picture that can't be read: no color from it.
  }
  pictureHues.set(img, found);
  return found;
}

/**
 * A picture's main color, made to read on the chart: strong enough, and in a band of
 * lightness that stands apart from the background (lighter on dark, darker on light).
 */
export function colorFromPicture(img: HTMLImageElement, t: Theme): string | undefined {
  const hue = pictureHue(img);
  if (!hue) return undefined;
  const [h, sat, l] = hue;
  const s = clamp(sat, 0.55, 0.85);
  const light = t.dark ? clamp(l, 0.5, 0.62) : clamp(l, 0.38, 0.5);
  return `hsl(${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(light * 100)}%)`;
}

// ── Drawing helpers ────────────────────────────────────────────────────────

const SANS = 'Inter, "Noto Sans JP", system-ui, sans-serif';
const sans = (weight: number, size: number) => `${weight} ${size}px ${SANS}`;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeOut = (x: number) => 1 - (1 - x) ** 3;
const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * How far item `i` of `n` has grown when the chart is `g` (0–1) of the way in: each starts
 * a little after the one before.
 */
function growOf(g: number, i: number, n: number, oneByOne = false): number {
  if (g >= 1) return 1;
  // One by one: each item has its own slice of the time, starting when the one before ends.
  if (oneByOne) return easeOut(clamp(g * n - i, 0, 1));
  const lag = Math.min(0.08, 0.5 / Math.max(1, n));
  return easeOut(clamp((g - lag * i) / (1 - lag * (n - 1)), 0, 1));
}

/** Text that appears at the end of the growing: 0 until 80% in, then fades in. */
const fadeIn = (g: number) => clamp((g - 0.8) / 0.2, 0, 1);

/** Shortens text with "…" to fit `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + '…' : '';
}

/** Breaks text into at most `maxLines` lines (the last shortened with "…"). */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (ctx.measureText(next).width <= maxWidth || !line) {
      line = next;
      continue;
    }
    if (lines.length === maxLines - 1) {
      line = `${line} ${words.slice(i).join(' ')}`;
      break;
    }
    lines.push(line);
    line = words[i]!;
  }
  if (line) lines.push(line);
  return lines.map((l, i) =>
    i === lines.length - 1 || ctx.measureText(l).width > maxWidth ? fit(ctx, l, maxWidth) : l,
  );
}

/**
 * A bar: square where it starts (the baseline), rounded at the data end.
 * `horizontal`: grows along x from x0 to x1; otherwise along y from y0 (baseline) to y1.
 */
function bar(
  ctx: CanvasRenderingContext2D,
  horizontal: boolean,
  base: number,
  end: number,
  across: number,
  thickness: number,
  round = true,
) {
  const length = Math.abs(end - base);
  if (length < 0.5) return;
  const r = round ? Math.min(8, thickness / 2, length) : 0;
  const dir = end >= base ? 1 : -1;
  ctx.beginPath();
  if (horizontal) {
    const y0 = across;
    const y1 = across + thickness;
    ctx.moveTo(base, y0);
    ctx.lineTo(end - dir * r, y0);
    ctx.arcTo(end, y0, end, y0 + r, r);
    ctx.lineTo(end, y1 - r);
    ctx.arcTo(end, y1, end - dir * r, y1, r);
    ctx.lineTo(base, y1);
  } else {
    const x0 = across;
    const x1 = across + thickness;
    ctx.moveTo(x0, base);
    ctx.lineTo(x0, end - dir * r);
    ctx.arcTo(x0, end, x0 + r, end, r);
    ctx.lineTo(x1 - r, end);
    ctx.arcTo(x1, end, x1, end - dir * r, r);
    ctx.lineTo(x1, base);
  }
  ctx.closePath();
  ctx.fill();
}

/** A rounded rectangle path. */
function rounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A 20 × 20 color key with rounded corners. */
function swatch(ctx: CanvasRenderingContext2D, x: number, y: number) {
  rounded(ctx, x, y, 20, 20, 4);
  ctx.fill();
}

/** A picture filling the box (cropped to it), with rounded corners. */
function picture(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || w < 4 || h < 4) return;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s;
  const sh = h / s;
  ctx.save();
  rounded(ctx, x, y, w, h, Math.min(10, w * 0.12));
  ctx.clip();
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
  ctx.restore();
}

const PILL_SIZE = 22;
const PILL_H = 40;

const pillWidth = (ctx: CanvasRenderingContext2D, text: string) => {
  ctx.font = sans(600, PILL_SIZE);
  return ctx.measureText(text).width + 28;
};

/** A note in a dark (light) pill, so it reads on any color. `x` is its left edge. */
function pill(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  text: string,
  x: number,
  cy: number,
  maxW: number,
) {
  ctx.font = sans(600, PILL_SIZE);
  const shown = fit(ctx, text, maxW - 28);
  const w = ctx.measureText(shown).width + 28;
  ctx.fillStyle = t.ink;
  rounded(ctx, x, cy - PILL_H / 2, w, PILL_H, PILL_H / 2);
  ctx.fill();
  ctx.fillStyle = t.surface;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shown, x + 14, cy + 1);
}

/** "▲ 12%" from the item before, or null for the first, a gap or a zero before. */
function changeOf(values: (number | null)[], i: number): { text: string; dir: number } | null {
  const v = values[i];
  const prev = values[i - 1];
  if (
    i === 0 ||
    v === null ||
    v === undefined ||
    prev === null ||
    prev === undefined ||
    prev === 0
  ) {
    return null;
  }
  const pct = ((v - prev) / Math.abs(prev)) * 100;
  const abs = Math.abs(pct);
  const num = abs.toFixed(abs < 10 ? 1 : 0).replace(/\.0$/, '');
  if (num === '0') return { text: '0%', dir: 0 };
  return { text: `${pct > 0 ? '▲' : '▼'} ${num}%`, dir: pct > 0 ? 1 : -1 };
}

const changeColor = (t: Theme, dir: number) => (dir > 0 ? t.up : dir < 0 ? t.down : t.ink2);

/** The target line's number, or null. */
const targetOf = (look: GraphLook): number | null =>
  look.target.trim() ? parseValue(look.target, unitScale(look)) : null;

const TARGET_ROOM = 34;

/** A dashed target line from (x0, y0) to (x1, y1). */
function dashed(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  ctx.save();
  ctx.strokeStyle = t.ink2;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

/** The target line's name on a patch of background, so it reads over bars. */
function targetName(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  look: GraphLook,
  value: number,
  x: number,
  cy: number,
  align: 'left' | 'right' | 'center',
) {
  const text = look.targetLabel.trim() || formatValue(value, look);
  ctx.font = sans(600, 20);
  const w = ctx.measureText(text).width + 16;
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  ctx.fillStyle = t.surface;
  rounded(ctx, left, cy - 14, w, 28, 6);
  ctx.fill();
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 8, cy + 1);
}

interface PinSpot {
  i: number;
  x: number;
  text: string;
  left: number;
  w: number;
  level: number;
}

const PIN_LEVELS = 3;
const PIN_ROW = PILL_H + 8;

/** Notes pinned to items, set in rows above the plot so they don't cover each other. */
function placePins(
  ctx: CanvasRenderingContext2D,
  look: GraphLook,
  labels: string[],
  xOf: (i: number) => number,
  box: Box,
): PinSpot[] {
  const spots: PinSpot[] = [];
  const ends = new Array<number>(PIN_LEVELS).fill(-Infinity);
  labels.forEach((label, i) => {
    const text = look.pins[label.trim()]?.trim();
    if (!text) return;
    const w = Math.min(pillWidth(ctx, text), box.w);
    const x = xOf(i);
    const left = clamp(x - w / 2, box.x, box.x + box.w - w);
    const level = ends.findIndex((end) => end + 8 <= left);
    if (level < 0) return;
    ends[level] = left + w;
    spots.push({ i, x, text, left, w, level });
  });
  return spots;
}

const pinsHeight = (spots: PinSpot[]) =>
  spots.length ? (Math.max(...spots.map((s) => s.level)) + 1) * PIN_ROW + 6 : 0;

/** The pinned notes, each with a line down to its item (`markTop`). */
function drawPins(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  spots: PinSpot[],
  top: number,
  markTop: (i: number) => number,
  alphaOf: (i: number) => number,
) {
  for (const s of spots) {
    const a = alphaOf(s.i);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    const cy = top + s.level * PIN_ROW + PILL_H / 2;
    ctx.fillStyle = t.ink2;
    const y1 = markTop(s.i) - 6;
    if (y1 > cy + PILL_H / 2) vline(ctx, s.x, cy + PILL_H / 2, y1, 2);
    pill(ctx, t, s.text, s.left, cy, s.w);
    ctx.globalAlpha = 1;
  }
}

/** A mark's color: gray when another item is highlighted. */
const markColor = (p: Prepared, i: number, color: string, t: Theme) =>
  p.focus >= 0 && i !== p.focus ? t.muted : color;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function hline(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, width = 1) {
  ctx.fillRect(x0, Math.round(y) - width / 2, x1 - x0, width);
}
function vline(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, width = 1) {
  ctx.fillRect(Math.round(x) - width / 2, y0, width, y1 - y0);
}

function domainOf(values: (number | null)[]): [number, number] {
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length === 0) return [0, 1];
  return [Math.min(0, ...nums), Math.max(0, ...nums)];
}

// ── Charts ─────────────────────────────────────────────────────────────────

/** How an item's number columns share its space: side by side, stacked, or the second behind. */
export type MultiLayout = 'grouped' | 'stacked' | 'behind';

/** Opacity of the "behind" bar (the one compared with). */
const BEHIND_ALPHA = 0.35;

interface Mark {
  /** Value span (from the baseline, or from the segment below when stacked). */
  from: number;
  to: number;
  color: string;
  alpha: number;
  /** Place across the band (side by side), from 0. */
  slot: number;
  /** Half as thick, centered: the front bar when another is behind it. */
  narrow: boolean;
  /** Rounded at its data end (stacked: only the outermost). */
  round: boolean;
}

/** The layout a chart with these series uses (one series: side by side, trivially). */
const layoutOf = (p: Prepared, look: GraphLook): MultiLayout =>
  p.series.length > 1 ? look.multi : 'grouped';

/** The marks of item `i`. */
function marksOf(p: Prepared, i: number, layout: MultiLayout, t: Theme): Mark[] {
  const color = (j: number) =>
    markColor(p, i, (p.series.length === 1 && p.itemColors[i]) || p.series[j]!.color, t);
  const at = (j: number) => p.series[j]?.values[i] ?? null;
  if (layout === 'behind') {
    const out: Mark[] = [];
    const back = at(1);
    const front = at(0);
    const base = { from: 0, slot: 0, round: true };
    if (back !== null)
      out.push({ ...base, to: back, color: color(1), alpha: BEHIND_ALPHA, narrow: false });
    if (front !== null) out.push({ ...base, to: front, color: color(0), alpha: 1, narrow: true });
    return out;
  }
  if (layout === 'stacked') {
    let pos = 0;
    let neg = 0;
    const out: Mark[] = [];
    p.series.forEach((_, j) => {
      const v = at(j);
      if (v === null || v === 0) return;
      const from = v > 0 ? pos : neg;
      if (v > 0) pos += v;
      else neg += v;
      out.push({
        from,
        to: from + v,
        color: color(j),
        alpha: 1,
        slot: 0,
        narrow: false,
        round: false,
      });
    });
    // Only the ends of the stack are rounded.
    const lastPos = out.filter((m) => m.to > m.from).pop();
    const lastNeg = out.filter((m) => m.to < m.from).pop();
    if (lastPos) lastPos.round = true;
    if (lastNeg) lastNeg.round = true;
    return out;
  }
  return p.series.flatMap((_, j) => {
    const v = at(j);
    return v === null
      ? []
      : [{ from: 0, to: v, color: color(j), alpha: 1, slot: j, narrow: false, round: true }];
  });
}

/** An item's number as shown: its stack's total, the front one, or (side by side) each. */
interface Shown {
  value: number;
  /** Where the number goes (the far end of what it labels). */
  end: number;
  slot: number;
  /** "vs 40" after it, when one is behind. */
  versus: number | null;
}

function shownOf(p: Prepared, i: number, layout: MultiLayout): Shown[] {
  const at = (j: number) => p.series[j]?.values[i] ?? null;
  if (layout === 'stacked') {
    const vals = p.series.map((_, j) => at(j)).filter((v): v is number => v !== null);
    if (vals.length === 0) return [];
    const pos = vals.filter((v) => v > 0).reduce((a, b) => a + b, 0);
    const neg = vals.filter((v) => v < 0).reduce((a, b) => a + b, 0);
    const total = pos + neg;
    return [{ value: total, end: pos > 0 ? pos : neg, slot: 0, versus: null }];
  }
  if (layout === 'behind') {
    const front = at(0);
    if (front === null) return [];
    const back = at(1);
    const end =
      back !== null && Math.abs(back) > Math.abs(front) && Math.sign(back) === Math.sign(front)
        ? back
        : front;
    return [{ value: front, end, slot: 0, versus: back }];
  }
  return p.series.flatMap((_, j) => {
    const v = at(j);
    return v === null ? [] : [{ value: v, end: v, slot: j, versus: null }];
  });
}

/** Values that set the scale: stacks' ends, or every value. */
function scaleValues(p: Prepared, layout: MultiLayout): (number | null)[] {
  if (layout === 'stacked') {
    return p.labels.flatMap((_, i) => {
      const vals = p.series.map((s) => s.values[i] ?? 0);
      return [
        vals.filter((v) => v > 0).reduce((a, b) => a + b, 0),
        vals.filter((v) => v < 0).reduce((a, b) => a + b, 0),
      ];
    });
  }
  return p.series.flatMap((s) => s.values);
}

/** Change labels: from one item to the next, of a single series or of the stacks' totals. */
function changesOf(p: Prepared, look: GraphLook, layout: MultiLayout) {
  if (!look.showChange) return [];
  const values =
    p.series.length === 1
      ? p.series[0]!.values
      : layout === 'stacked'
        ? p.labels.map((_, i) => shownOf(p, i, layout)[0]?.value ?? null)
        : null;
  return values ? values.map((_, i) => changeOf(values, i)) : [];
}

/** Horizontal bars: names on the left, best for rankings and long names. */
function drawBars(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const n = p.labels.length;
  const k = p.series.length;
  const layout = layoutOf(p, look);
  const seq = look.growStyle === 'oneByOne';
  const target = targetOf(look);
  const [min, max] = domainOf([...scaleValues(p, layout), target]);
  // Room above the bars for the target line's name.
  if (target !== null) box = { ...box, y: box.y + TARGET_ROOM, h: box.h - TARGET_ROOM };
  const band = box.h / n;
  const labelSize = clamp(band * 0.4, 18, 30);
  const valueSize = labelSize;
  const changes = changesOf(p, look, layout);
  const changeSize = Math.round(valueSize * 0.8);
  const shown = p.labels.map((_, i) => shownOf(p, i, layout));

  // Pictures (3:4) left of the names.
  const axisH = look.showValues ? 0 : 36;
  const picH = p.images.some(Boolean) ? Math.min(((box.h - axisH) / n) * 0.86, 120) : 0;
  const picW = picH * 0.75;
  const picGap = picW ? 14 : 0;

  ctx.font = sans(600, labelSize);
  const labelW = Math.min(
    box.w * 0.38 - picW,
    Math.max(0, ...p.labels.map((l) => ctx.measureText(l).width)),
  );
  const gap = labelW > 0 ? 20 : 0;
  ctx.font = sans(600, changeSize);
  const changeW = Math.max(0, ...changes.map((c) => (c ? ctx.measureText(c.text).width + 12 : 0)));
  const versusW = Math.max(
    0,
    ...shown
      .flat()
      .map((s) =>
        s.versus === null ? 0 : ctx.measureText(`vs ${formatValue(s.versus, look)}`).width + 10,
      ),
  );
  ctx.font = sans(600, valueSize);
  const valueW = look.showValues
    ? Math.max(0, ...shown.flat().map((s) => ctx.measureText(formatValue(s.value, look)).width)) +
      14 +
      changeW +
      versusW
    : 0;
  const left = box.x + picW + picGap;
  const plot: Box = {
    x: left + labelW + gap + (min < 0 ? valueW : 0),
    y: box.y,
    w: box.x + box.w - left - labelW - gap - valueW - (min < 0 ? valueW : 0),
    h: box.h - axisH,
  };
  const bandH = plot.h / n;
  const ticks = look.showValues ? [] : niceTicks(min, max);
  const lo = ticks.length ? Math.min(min, ticks[0]!) : min;
  const hi = ticks.length ? Math.max(max, ticks[ticks.length - 1]!) : max;
  const xOf = (v: number) => plot.x + ((v - lo) / (hi - lo || 1)) * plot.w;
  const maxAbs = Math.max(Math.abs(min), Math.abs(max));

  if (ticks.length) {
    ctx.font = sans(500, 20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of ticks) {
      ctx.fillStyle = t.grid;
      vline(ctx, xOf(v), plot.y, plot.y + plot.h);
      ctx.fillStyle = t.ink2;
      ctx.fillText(formatTick(v, look, maxAbs), xOf(v), plot.y + plot.h + 10);
    }
  }

  const slots = layout === 'grouped' ? k : 1;
  const groupT = Math.min(bandH * 0.72, slots === 1 ? 72 : 36 * slots);
  const thick = (groupT - 2 * (slots - 1)) / slots;
  for (let i = 0; i < n; i++) {
    const top = plot.y + i * bandH;
    const slotY = (slot: number) => top + (bandH - groupT) / 2 + slot * (thick + 2);
    const img = p.images[i];
    if (img) picture(ctx, img, box.x, top + (bandH - picH) / 2, picW, picH);
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, p.labels[i]!, labelW), left, top + bandH / 2);

    const grown = growOf(g, i, n, seq);
    for (const m of marksOf(p, i, layout, t)) {
      const th = m.narrow ? thick * 0.5 : thick;
      const y = slotY(m.slot) + (thick - th) / 2;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      bar(ctx, true, xOf(m.from * grown), xOf(m.to * grown), y, th, m.round);
      ctx.globalAlpha = 1;
      // A gap of background between stacked pieces.
      if (m.from !== 0 && grown > 0) {
        ctx.fillStyle = t.surface;
        vline(ctx, xOf(m.from * grown), y, y + th, 2);
      }
    }

    shown[i]!.forEach((s, idx) => {
      const y = slotY(s.slot);
      const v = s.value * grown;
      const tip = s.end * grown;
      let end = xOf(tip) + (tip < 0 ? -10 : 10);
      const size = Math.min(valueSize, thick * 0.9);
      if (look.showValues && grown > 0 && size >= 11) {
        ctx.font = sans(600, size);
        ctx.fillStyle = t.ink;
        ctx.textAlign = tip < 0 ? 'right' : 'left';
        const text = formatValue(v, look);
        ctx.fillText(text, end, y + thick / 2);
        end += (tip < 0 ? -1 : 1) * ctx.measureText(text).width;
        const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
        const change = idx === 0 ? changes[i] : null;
        if (tip >= 0 && fade > 0 && (change || s.versus !== null)) {
          ctx.globalAlpha = fade;
          ctx.font = sans(600, Math.min(changeSize, size));
          ctx.textAlign = 'left';
          if (s.versus !== null) {
            ctx.fillStyle = t.ink2;
            const vs = `vs ${formatValue(s.versus, look)}`;
            ctx.fillText(vs, end + 10, y + thick / 2);
            end += 10 + ctx.measureText(vs).width;
          }
          if (change) {
            ctx.fillStyle = changeColor(t, change.dir);
            ctx.fillText(change.text, end + 12, y + thick / 2);
            end += 12 + ctx.measureText(change.text).width;
          }
          ctx.globalAlpha = 1;
        }
      }
      // The note by the highlighted bar: after its number, or inside the bar's end.
      if (i === p.focus && idx === 0 && look.note.trim() && fadeIn(g) > 0 && tip >= 0) {
        ctx.globalAlpha = fadeIn(g);
        const w = Math.min(pillWidth(ctx, look.note.trim()), box.w * 0.6);
        const right = box.x + box.w;
        const x = end + 14 + w <= right ? end + 14 : Math.max(xOf(0) + 8, xOf(tip) - 10 - w);
        pill(ctx, t, look.note.trim(), x, y + thick / 2, Math.min(w, right - x));
        ctx.globalAlpha = 1;
      }
    });
  }
  ctx.fillStyle = t.axis;
  vline(ctx, xOf(0), plot.y, plot.y + plot.h, 2);
  if (target !== null) {
    const x = xOf(target);
    dashed(ctx, t, x, plot.y - 6, x, plot.y + plot.h);
    const right = x > plot.x + plot.w * 0.7;
    targetName(
      ctx,
      t,
      look,
      target,
      right ? x + 10 : x - 10,
      plot.y - TARGET_ROOM / 2 - 4,
      right ? 'right' : 'left',
    );
  }
}

/** Vertical columns with names underneath. */
function drawColumns(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const n = p.labels.length;
  const k = p.series.length;
  const layout = layoutOf(p, look);
  const slots = layout === 'grouped' ? k : 1;
  const seq = look.growStyle === 'oneByOne';
  const target = targetOf(look);
  const shown = p.labels.map((_, i) => shownOf(p, i, layout));
  // Values that would be too small to read on narrow columns: show the axis instead.
  if (look.showValues) {
    const bandW = box.w / n;
    const thickness =
      (Math.min(bandW * 0.72, slots === 1 ? 140 : 56 * slots) - 2 * (slots - 1)) / slots;
    const room = slots === 1 ? bandW - 4 : thickness + 6;
    const size = clamp(Math.min(26, bandW * 0.24), 11, 26);
    ctx.font = sans(600, size);
    const readable = shown
      .flat()
      .every(
        (s) =>
          Math.min(size, (size * room) / ctx.measureText(formatValue(s.value, look)).width) >= 13,
      );
    if (!readable) look = { ...look, showValues: false };
  }
  const [min, max] = domainOf([...scaleValues(p, layout), target]);
  const maxAbs = Math.max(Math.abs(min), Math.abs(max));
  const ticks = look.showValues ? [] : niceTicks(min, max);

  ctx.font = sans(500, 20);
  const axisW = ticks.length
    ? Math.max(...ticks.map((v) => ctx.measureText(formatTick(v, look, maxAbs)).width)) + 14
    : 0;
  const plotX = box.x + axisW;
  const plotW = box.w - axisW;
  const bandW = plotW / n;

  // Names: up to two lines under each column, with a picture (3:4) above and the change
  // from the column before (or "vs" the one behind) below.
  let labelSize = clamp(bandW * 0.26, 15, 26);
  ctx.font = sans(600, labelSize);
  const labelLines = p.labels.map((l) => wrap(ctx, l, bandW - 8, 2));
  // Names that don't fit under their column are slanted instead of cut short, and when even
  // slanted names would touch, every few are shown.
  const slant = labelLines.some(
    (ls, i) => ls.join(' ') !== p.labels[i]!.trim().split(/\s+/).join(' '),
  );
  let every = 1;
  let slantLen = 0;
  if (slant) {
    labelSize = clamp(bandW * 0.62, 14, 22);
    ctx.font = sans(600, labelSize);
    every = Math.max(1, Math.ceil((labelSize * 1.2) / (bandW * Math.SQRT1_2)));
    slantLen = Math.min(
      Math.max(...p.labels.map((l) => ctx.measureText(l).width), 1),
      Math.max(120, box.h * 0.26),
    );
  }
  const lines = slant ? 0 : Math.max(1, ...labelLines.map((l) => l.length));
  const picW = p.images.some(Boolean) ? Math.min(bandW * 0.7, 96, box.h * 0.16) : 0;
  const picH = picW * (4 / 3);
  const changes = changesOf(p, look, layout);
  const versus = shown.map((s) => s[0]?.versus ?? null);
  const changeSize = Math.round(clamp(bandW * 0.22, 13, 22));
  const underCount =
    (changes.some(Boolean) ? 1 : 0) + (versus.some((v) => v !== null) && look.showValues ? 1 : 0);
  const changeH = underCount * (changeSize * 1.3 + 4);
  const labelH =
    (slant ? slantLen * Math.SQRT1_2 + labelSize : lines * labelSize * 1.2) +
    14 +
    (picH ? picH + 12 : 0) +
    changeH;
  const noteH = p.focus >= 0 && look.note.trim() ? PILL_H + 14 : 0;
  const pins = placePins(ctx, look, p.labels, (i) => plotX + i * bandW + bandW / 2, box);
  const pinsH = pinsHeight(pins);

  const groupW = Math.min(bandW * 0.72, slots === 1 ? 140 : 56 * slots);
  const thick = (groupW - 2 * (slots - 1)) / slots;
  const valueSize = clamp(Math.min(26, bandW * 0.24), 11, 26);
  ctx.font = sans(600, valueSize);
  const sizeFor = (text: string) => {
    const w = ctx.measureText(text).width;
    const room = slots === 1 ? bandW - 4 : thick + 6;
    return w <= room ? valueSize : (valueSize * room) / w;
  };
  const room = look.showValues ? valueSize + 12 : 0;
  const plot: Box = {
    x: plotX,
    y: box.y + pinsH + (max > 0 ? room : 0) + noteH,
    w: plotW,
    h: box.h - pinsH - labelH - (max > 0 ? room : 0) - (min < 0 ? room : 0) - noteH,
  };
  const lo = ticks.length ? Math.min(min, ticks[0]!) : min;
  const hi = ticks.length ? Math.max(max, ticks[ticks.length - 1]!) : max;
  const yOf = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo || 1)) * plot.h;

  if (ticks.length) {
    ctx.font = sans(500, 20);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of ticks) {
      ctx.fillStyle = t.grid;
      hline(ctx, plot.x, plot.x + plot.w, yOf(v));
      ctx.fillStyle = t.ink2;
      ctx.fillText(formatTick(v, look, maxAbs), plot.x - 14, yOf(v));
    }
  }

  for (let i = 0; i < n; i++) {
    const left = plot.x + i * bandW;
    const slotX = (slot: number) => left + (bandW - groupW) / 2 + slot * (thick + 2);
    const grown = growOf(g, i, n, seq);
    for (const m of marksOf(p, i, layout, t)) {
      const th = m.narrow ? thick * 0.5 : thick;
      const x = slotX(m.slot) + (thick - th) / 2;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      bar(ctx, false, yOf(m.from * grown), yOf(m.to * grown), x, th, m.round);
      ctx.globalAlpha = 1;
      if (m.from !== 0 && grown > 0) {
        ctx.fillStyle = t.surface;
        hline(ctx, x, x + th, yOf(m.from * grown), 2);
      }
    }
    shown[i]!.forEach((s, idx) => {
      const x = slotX(s.slot);
      const v = s.value * grown;
      const tip = s.end * grown;
      if (i === p.focus && idx === 0 && look.note.trim() && fadeIn(g) > 0) {
        // The note above the highlighted column (and its number), kept inside the picture.
        ctx.globalAlpha = fadeIn(g);
        const top = Math.min(yOf(tip), yOf(0)) - (look.showValues && tip >= 0 ? room : 0);
        const w = Math.min(pillWidth(ctx, look.note.trim()), box.w);
        const cx = left + bandW / 2;
        const px = clamp(cx - w / 2, box.x, box.x + box.w - w);
        pill(ctx, t, look.note.trim(), px, top - 8 - PILL_H / 2, w);
        ctx.globalAlpha = 1;
      }
      if (!look.showValues || grown === 0) return;
      const text = formatValue(v, look);
      const size = Math.min(valueSize, sizeFor(text));
      if (size < 11) return;
      ctx.font = sans(600, size);
      ctx.fillStyle = t.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = tip < 0 ? 'top' : 'bottom';
      ctx.fillText(text, x + thick / 2, yOf(tip) + (tip < 0 ? 8 : -8));
      ctx.font = sans(600, valueSize);
    });
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let below = Math.max(yOf(0), yOf(lo)) + (min < 0 ? room : 0) + 12;
    const img = p.images[i];
    if (img) picture(ctx, img, left + (bandW - picW) / 2, below, picW, picH);
    if (picH) below += picH + 12;
    if (slant) {
      if (i % every === 0) {
        // Ends under the column, running down to the left; kept inside the picture.
        const cx = left + bandW / 2;
        const room = Math.min(slantLen, (cx - (box.x - 36)) / Math.SQRT1_2);
        ctx.save();
        ctx.translate(cx, below + labelSize * 0.5);
        ctx.rotate(-Math.PI / 4);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(fit(ctx, p.labels[i]!, room), 0, 0);
        ctx.restore();
        ctx.textAlign = 'center';
      }
      below += slantLen * Math.SQRT1_2 + labelSize + 4;
    } else {
      labelLines[i]!.forEach((line, li) => {
        ctx.fillText(line, left + bandW / 2, below + li * labelSize * 1.2);
      });
      below += lines * labelSize * 1.2 + 4;
    }
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.font = sans(600, changeSize);
      const vs = versus[i];
      if (vs !== null && vs !== undefined && look.showValues) {
        ctx.fillStyle = t.ink2;
        ctx.fillText(fit(ctx, `vs ${formatValue(vs, look)}`, bandW - 4), left + bandW / 2, below);
        below += changeSize * 1.3 + 4;
      }
      const change = changes[i];
      if (change) {
        ctx.fillStyle = changeColor(t, change.dir);
        ctx.fillText(fit(ctx, change.text, bandW - 4), left + bandW / 2, below);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = t.axis;
  hline(ctx, plot.x, plot.x + plot.w, yOf(0), 2);
  if (target !== null) {
    const y = yOf(target);
    dashed(ctx, t, plot.x, y, plot.x + plot.w, y);
    targetName(ctx, t, look, target, plot.x + plot.w, y - 18, 'right');
  }
  drawPins(
    ctx,
    t,
    pins,
    box.y,
    (i) => {
      const end = Math.max(0, ...shown[i]!.map((s) => s.end));
      const note = i === p.focus && look.note.trim() ? PILL_H + 8 : 0;
      return yOf(end) - (look.showValues && end > 0 ? room : 0) - note;
    },
    (i) => (seq ? clamp((growOf(g, i, n, true) - 0.85) / 0.15, 0, 1) : fadeIn(g)),
  );
}

/** Lines over time (or any order): one line per series, values at the ends. */
function drawLines(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  /** A picture for each line, ridden at its end. */
  images: (HTMLImageElement | undefined)[] = [],
) {
  const n = p.labels.length;
  const all = p.series.flatMap((s) => s.values);
  const nums = all.filter((v): v is number => v !== null);
  const target = targetOf(look);
  const dataMin = Math.min(...nums, ...(target === null ? [] : [target]));
  const dataMax = Math.max(...nums, ...(target === null ? [] : [target]));
  // Lines don't need zero: start near the data unless it's close to zero anyway.
  const min = dataMin >= 0 && dataMin < (dataMax - dataMin) * 1.5 ? 0 : dataMin;
  const ticks = niceTicks(min, dataMax);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const maxAbs = Math.max(Math.abs(lo), Math.abs(hi));

  ctx.font = sans(500, 20);
  const axisW =
    Math.max(...ticks.map((v) => ctx.measureText(formatTick(v, look, maxAbs)).width)) + 14;
  const valueSize = 24;
  ctx.font = sans(700, valueSize);
  const ends = p.series.map((s) => {
    const last = [...s.values].reverse().find((v) => v !== null);
    return last === undefined || last === null ? '' : formatValue(last, look);
  });
  const endPic = images.some(Boolean) ? 36 : 0;
  const endW =
    (look.showValues ? Math.max(0, ...ends.map((e) => ctx.measureText(e).width)) + 24 : 12) +
    endPic;
  const labelSize = 20;
  const note = p.focus >= 0 ? look.note.trim() : '';
  const noteH = note ? PILL_H + 10 : 0;
  const plotX = box.x + axisW;
  const plotW = box.w - axisW - endW;
  const pins = placePins(
    ctx,
    look,
    p.labels,
    (i) => (n === 1 ? plotX + plotW / 2 : plotX + (plotW * i) / (n - 1)),
    box,
  );
  const pinsH = pinsHeight(pins);
  const plot: Box = {
    x: plotX,
    y: box.y + noteH + pinsH + (look.showValues ? valueSize + 20 : 8),
    w: plotW,
    h: box.h - 40 - noteH - pinsH - (look.showValues ? valueSize + 20 : 8),
  };
  const xOf = (i: number) => (n === 1 ? plot.x + plot.w / 2 : plot.x + (plot.w * i) / (n - 1));
  const yOf = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo || 1)) * plot.h;

  ctx.font = sans(500, 20);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of ticks) {
    ctx.fillStyle = v === 0 ? t.axis : t.grid;
    hline(ctx, plot.x, plot.x + plot.w, yOf(v), v === 0 ? 2 : 1);
    ctx.fillStyle = t.ink2;
    ctx.fillText(formatTick(v, look, maxAbs), plot.x - 14, yOf(v));
  }

  // Names along the bottom, every few when crowded.
  ctx.font = sans(500, labelSize);
  const widest = Math.max(...p.labels.map((l) => ctx.measureText(l).width), 1);
  const stepW = n > 1 ? plot.w / (n - 1) : plot.w;
  const every = Math.max(1, Math.ceil((Math.min(widest, 220) + 18) / stepW));
  ctx.fillStyle = t.ink2;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (let i = 0; i < n; i += every) {
    const text = fit(ctx, p.labels[i]!, Math.min(220, stepW * every - 12));
    // Centered under its point, but kept inside the picture.
    const half = ctx.measureText(text).width / 2;
    const x = clamp(xOf(i), box.x + half, box.x + box.w - half);
    ctx.fillText(text, x, plot.y + plot.h + 12);
  }

  if (target !== null) {
    const y = yOf(target);
    dashed(ctx, t, plot.x, y, plot.x + plot.w, y);
    targetName(ctx, t, look, target, plot.x + 8, y - 18, 'left');
  }

  // The highlighted point: a guide line up to its note.
  if (p.focus >= 0) {
    const x = xOf(p.focus);
    ctx.fillStyle = t.ink2;
    vline(ctx, x, box.y + (note ? PILL_H : 0), plot.y + plot.h, 2);
    if (note && fadeIn(g) > 0) {
      ctx.globalAlpha = fadeIn(g);
      const w = Math.min(pillWidth(ctx, note), box.w);
      pill(ctx, t, note, clamp(x - w / 2, box.x, box.x + box.w - w), box.y + PILL_H / 2, w);
      ctx.globalAlpha = 1;
    }
  }

  const markers = n <= 24;
  // Growing: the lines draw themselves from left to right.
  ctx.save();
  if (g < 1) {
    ctx.beginPath();
    ctx.rect(
      box.x,
      box.y - 20,
      plot.x - box.x + plot.w * (look.growStyle === 'oneByOne' ? g : easeInOut(g)) + 10,
      box.h + 40,
    );
    ctx.clip();
  }
  p.series.forEach((s) => {
    // Runs of values without gaps.
    const runs: Array<Array<[number, number]>> = [];
    let run: Array<[number, number]> = [];
    s.values.forEach((v, i) => {
      if (v === null) {
        if (run.length) runs.push(run);
        run = [];
      } else run.push([xOf(i), yOf(v)]);
    });
    if (run.length) runs.push(run);

    if (p.series.length === 1) {
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = s.color;
      for (const r of runs) {
        if (r.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(r[0]![0], yOf(Math.max(lo, Math.min(0, hi))));
        r.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(r[r.length - 1]![0], yOf(Math.max(lo, Math.min(0, hi))));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const r of runs) {
      ctx.beginPath();
      r.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    const points = runs.flat();
    const dots = markers ? points : points.slice(-1);
    for (const [x, y] of dots) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = t.surface;
      ctx.stroke();
    }
  });
  ctx.restore();

  drawPins(
    ctx,
    t,
    pins,
    box.y + noteH,
    (i) =>
      Math.min(
        ...p.series.map((s) => {
          const v = s.values[i];
          return v === null || v === undefined ? plot.y + plot.h : yOf(v) - 8;
        }),
      ),
    () => fadeIn(g),
  );

  // Line ends: each line's picture and number beside its last point, moved apart so none
  // covers another (a short line joins a moved one to its point).
  const fade = fadeIn(g);
  if (fade > 0 && (look.showValues || endPic)) {
    const endH = Math.max(look.showValues ? valueSize * 1.15 : 0, endPic ? 44 : 0);
    const heads = p.series
      .flatMap((s, j) => {
        const i = s.values
          .map((v, idx) => (v === null ? -1 : idx))
          .filter((idx) => idx >= 0)
          .pop();
        return i === undefined ? [] : [{ j, x: xOf(i), y: yOf(s.values[i]!) }];
      })
      .sort((a, b) => a.y - b.y);
    const ys = heads.map((h) => h.y);
    for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k]!, ys[k - 1]! + endH);
    const lowest = plot.y + plot.h + 10;
    if (ys.length && ys[ys.length - 1]! > lowest) {
      ys[ys.length - 1] = lowest;
      for (let k = ys.length - 2; k >= 0; k--) ys[k] = Math.min(ys[k]!, ys[k + 1]! - endH);
    }
    ctx.save();
    ctx.globalAlpha = fade;
    heads.forEach((h, k) => {
      const ly = ys[k]!;
      const lx = h.x + 16;
      if (Math.abs(ly - h.y) > 3) {
        ctx.strokeStyle = t.ink2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.x + 9, h.y);
        ctx.lineTo(lx, ly);
        ctx.stroke();
      }
      let x = lx + 2;
      const img = images[h.j];
      if (img) {
        picture(ctx, img, x, ly - 20, 30, 40);
        x += 36;
      }
      if (look.showValues) {
        ctx.font = sans(700, valueSize);
        ctx.fillStyle = t.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ends[h.j]!, x, ly);
      }
    });
    ctx.restore();
  }

  if (!look.showValues || fade === 0) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = sans(700, valueSize);
  ctx.fillStyle = t.ink;
  // One series: also the highest point, if it isn't the last.
  if (p.series.length === 1) {
    const values = p.series[0]!.values;
    let top = -1;
    values.forEach((v, i) => {
      if (v !== null && (top < 0 || v > values[top]!)) top = i;
    });
    const lastIdx = values
      .map((v, i) => (v === null ? -1 : i))
      .filter((i) => i >= 0)
      .pop();
    if (top >= 0 && top !== lastIdx) {
      ctx.textAlign = top === 0 ? 'left' : 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatValue(values[top]!, look), xOf(top), yOf(values[top]!) - 14);
    }
  }
  ctx.restore();
}

/** Pie or donut with a legend of names, amounts and shares. */
function drawPie(
  ctx: CanvasRenderingContext2D,
  slices: Slice[],
  look: GraphLook,
  t: Theme,
  box: Box,
  donut: boolean,
  g: number,
) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const pct = (v: number) => {
    const p = (v / total) * 100;
    return `${p < 10 && p !== 0 ? p.toFixed(1).replace(/\.0$/, '') : Math.round(p)}%`;
  };
  const side = look.shape === 'wide';
  const cols = !side && slices.length > 4 ? 2 : 1;
  const rowH = 46;
  const legendRows = Math.ceil(slices.length / cols);
  const legendH = legendRows * rowH;

  let cx: number, cy: number, r: number;
  let legend: Box;
  if (side) {
    r = Math.min(box.h / 2, box.w * 0.22);
    cx = box.x + r;
    cy = box.y + box.h / 2;
    const lx = box.x + r * 2 + 56;
    legend = { x: lx, y: cy - legendH / 2, w: box.x + box.w - lx, h: legendH };
  } else {
    r = Math.min(box.w / 2, (box.h - legendH - 40) / 2);
    cx = box.x + box.w / 2;
    cy = box.y + r;
    legend = { x: box.x, y: box.y + r * 2 + 40, w: box.w, h: legendH };
  }

  const inner = donut ? r * 0.58 : 0;
  // Growing: the slices sweep round from the top.
  const start = -Math.PI / 2;
  // One by one: each slice sweeps in its own turn.
  let end = start + Math.PI * 2 * easeInOut(g);
  if (look.growStyle === 'oneByOne' && g < 1) {
    const at = g * slices.length;
    const done = Math.floor(at);
    const before = slices.slice(0, done).reduce((n, s) => n + s.value, 0);
    const part = (slices[done]?.value ?? 0) * easeOut(at - done);
    end = start + ((before + part) / total) * Math.PI * 2;
  }
  let a = start;
  for (const s of slices) {
    const sweep = Math.min((s.value / total) * Math.PI * 2, end - a);
    if (sweep <= 0) break;
    ctx.beginPath();
    if (donut) {
      ctx.arc(cx, cy, r, a, a + sweep);
      ctx.arc(cx, cy, inner, a + sweep, a, true);
    } else {
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a, a + sweep);
    }
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    a += sweep;
  }
  // Surface-colored gaps between slices.
  if (slices.length > 1) {
    ctx.strokeStyle = t.surface;
    ctx.lineWidth = 4;
    a = start;
    for (const s of slices) {
      if (a >= end - 0.01 && g < 1) break;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1));
      ctx.stroke();
      a += (s.value / total) * Math.PI * 2;
    }
  }

  // Shares inside slices big enough to hold them.
  if (look.showValues && fadeIn(g) > 0) {
    ctx.globalAlpha = fadeIn(g);
    const size = clamp(r * 0.11, 16, 34);
    ctx.font = sans(700, size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mid = donut ? (inner + r) / 2 : r * 0.64;
    a = -Math.PI / 2;
    for (const s of slices) {
      const sweep = (s.value / total) * Math.PI * 2;
      const text = pct(s.value);
      const w = ctx.measureText(text).width;
      // Room along the arc and across the ring.
      if (sweep * mid > w + 16 && (!donut || r - inner > size + 8)) {
        ctx.fillStyle = t.onFill(s.color);
        ctx.fillText(text, cx + Math.cos(a + sweep / 2) * mid, cy + Math.sin(a + sweep / 2) * mid);
      }
      a += sweep;
    }
    ctx.globalAlpha = 1;
  }

  if (donut) {
    const big = clamp(r * 0.26, 24, 96);
    ctx.font = sans(700, big);
    // The full total sets the size, so the number doesn't change size as it counts up.
    const scaleDown = Math.min(1, (inner * 1.6) / ctx.measureText(formatValue(total, look)).width);
    const text = formatValue(
      look.growStyle === 'oneByOne'
        ? slices.reduce((sum, s, j) => sum + s.value * growOf(g, j, slices.length, true), 0)
        : total * easeInOut(g),
      look,
    );
    ctx.font = sans(700, big * scaleDown);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, cx, cy + big * scaleDown * 0.3);
    ctx.font = sans(500, clamp(r * 0.09, 16, 30));
    ctx.fillStyle = t.ink2;
    ctx.textBaseline = 'top';
    ctx.fillText('Total', cx, cy + big * scaleDown * 0.3 + 12);
  }

  const colW = legend.w / cols;
  const picW = slices.some((s) => s.image) ? 30 : 0;
  const nameX = 32 + (picW ? picW + 10 : 0);
  slices.forEach((s, i) => {
    const col = cols === 2 ? Math.floor(i / legendRows) : 0;
    const row = cols === 2 ? i % legendRows : i;
    const x = legend.x + col * colW;
    const y = legend.y + row * rowH + rowH / 2;
    const right = x + colW - (cols === 2 && col === 0 ? 32 : 0);
    ctx.fillStyle = s.color;
    swatch(ctx, x, y - 10);
    if (s.image) picture(ctx, s.image, x + 32, y - 20, picW, 40);
    const amount = `${formatValue(s.value, look)} · ${pct(s.value)}`;
    ctx.font = sans(500, 24);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = t.ink2;
    const amountW = ctx.measureText(amount).width;
    ctx.fillText(amount, right, y);
    ctx.font = sans(600, 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = t.ink;
    ctx.fillText(fit(ctx, s.label, right - x - nameX - amountW - 16), x + nameX, y);
  });
}

// ── Bar chart race ─────────────────────────────────────────────────────────

/** Seconds before the race starts moving, and held on the last moment. */
const RACE_LEAD = 0.5;
/** Seconds held at the end (at least a moment, so the last frame is the finished chart). */
const holdOf = (look: GraphLook) => Math.max(0.1, look.holdSeconds);

export const raceSteps = (data: GraphData) => Math.max(1, data.series.length);

/** Length of the race video in seconds. */
export const raceDuration = (data: GraphData, look: GraphLook) =>
  RACE_LEAD + (raceSteps(data) - 1) * look.stepSeconds + holdOf(look);

/** Where the race is (in moments, 0 to steps − 1) `seconds` into the video. */
export const raceStepAt = (seconds: number, data: GraphData, look: GraphLook) =>
  clamp((seconds - RACE_LEAD) / look.stepSeconds, 0, raceSteps(data) - 1);

interface RaceItem {
  label: string;
  color: string;
  image?: HTMLImageElement;
  /** One per moment; a blank keeps the number before it (0 at the start). */
  values: number[];
}

function raceItems(
  data: GraphData,
  look: GraphLook,
  theme: Theme,
  pictures?: GraphPictures,
): RaceItem[] {
  const scale = unitScale(look);
  const focus = look.highlight.trim();
  return data.rows
    .filter((r) => r.label.trim() || r.values.some((v) => v.trim()))
    .map((r, i) => {
      let last = 0;
      const values = data.series.map((_, j) => {
        const v = parseValue(r.values[j] ?? '', scale);
        // Adding up: each moment's number is added to the ones before.
        if (v !== null) last = Math.max(0, look.cumulative ? last + v : v);
        return last;
      });
      const label = r.label.trim() || '—';
      const image = r.picture ? pictures?.get(r.picture) : undefined;
      const color =
        focus && label !== focus
          ? theme.muted
          : (look.posterColors && image && colorFromPicture(image, theme)) ||
            (look.colorEach
              ? (theme.series[i] ?? theme.other)
              : theme.series[look.color % theme.series.length]!);
      return { label, color, image, values };
    });
}

function raceValue(item: RaceItem, step: number): number {
  const i = Math.floor(step);
  const v0 = item.values[i] ?? 0;
  const v1 = item.values[Math.min(i + 1, item.values.length - 1)] ?? v0;
  return v0 + (v1 - v0) * (step - i);
}

/** Places (0 = first) of every item at `step`. */
function raceRanks(items: RaceItem[], step: number): number[] {
  const values = items.map((it) => raceValue(it, step));
  const order = items.map((_, i) => i).sort((a, b) => values[b]! - values[a]! || a - b);
  const ranks = new Array<number>(items.length);
  order.forEach((idx, place) => (ranks[idx] = place));
  return ranks;
}

/**
 * Bars ranked by their number at `step`, sliding to their new place when they overtake.
 * The scale follows the leader; the current moment is written large in the corner.
 */
function drawRace(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  step: number,
  pictures?: GraphPictures,
) {
  const items = raceItems(data, look, t, pictures);
  const shown = Math.max(1, Math.min(look.barsShown, items.length));

  // A place changes over a short moment rather than jumping: the average place in it.
  const window = Math.min(0.9, 0.4 / look.stepSeconds);
  const SAMPLES = 8;
  const place = new Array<number>(items.length).fill(0);
  for (let k = 0; k < SAMPLES; k++) {
    const ranks = raceRanks(items, Math.max(0, step - (window * k) / (SAMPLES - 1)));
    ranks.forEach((r, i) => (place[i]! += r / SAMPLES));
  }
  const values = items.map((it) => raceValue(it, step));
  const leader = Math.max(...values, 0) || 1;
  const biggest = Math.max(...items.flatMap((it) => it.values), 0);

  const axisH = 34;
  const plot: Box = { x: box.x, y: box.y + axisH, w: box.w, h: box.h - axisH };
  const band = plot.h / shown;
  const thick = band * 0.74;
  const labelSize = clamp(band * 0.38, 16, 30);
  ctx.font = sans(600, labelSize);
  const labelW = Math.min(
    box.w * 0.32,
    Math.max(...items.map((it) => ctx.measureText(it.label).width)),
  );
  // Pictures (3:4) ride at the bar tips, the number after them.
  const picH = items.some((it) => it.image) ? thick : 0;
  const picW = picH * 0.75;
  const tipW = picW ? picW + 8 : 0;
  // Place changes: "▲2" after the number, from the moment before to the one shown.
  const moveSize = labelSize * 0.8;
  ctx.font = sans(700, moveSize);
  const moveW = look.showChange ? ctx.measureText('▲10').width + 14 : 0;
  ctx.font = sans(600, labelSize);
  const valueW =
    (look.showValues ? ctx.measureText(formatValue(biggest, look)).width + 16 : 8) + tipW + moveW;
  const settled = Math.round(step);
  const moveAlpha =
    look.showChange && settled > 0 ? clamp(1 - (Math.abs(step - settled) - 0.25) / 0.2, 0, 1) : 0;
  const placeBefore = moveAlpha > 0 ? raceRanks(items, settled - 1) : [];
  const placeNow = moveAlpha > 0 ? raceRanks(items, settled) : [];
  const barsX = plot.x + labelW + 16;
  const barsW = plot.w - labelW - 16 - valueW;
  const xOf = (v: number) => barsX + (Math.max(0, v) / leader) * barsW;

  // Grid and the scale along the top.
  ctx.font = sans(500, 20);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const v of niceTicks(0, leader, 4)) {
    if (v > leader * 1.001) continue;
    ctx.fillStyle = t.grid;
    vline(ctx, xOf(v), plot.y, plot.y + plot.h);
    ctx.fillStyle = t.ink2;
    ctx.fillText(formatTick(v, look, leader), xOf(v), plot.y - 8);
  }

  // The moment, large, behind the bars at the bottom right: the next one slides up into
  // place halfway between them.
  const momentName = (i: number) => data.series[i]?.trim() || `${i + 1}`;
  const big = clamp(plot.h * 0.12, 40, 120);
  const from = Math.floor(step);
  const q = from + 1 < data.series.length ? clamp((step - from - 0.4) / 0.2, 0, 1) : 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.x, plot.y + plot.h - big * 1.25, plot.w, big * 1.25);
  ctx.clip();
  ctx.font = sans(800, big);
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  const baseY = plot.y + plot.h - 4;
  if (q < 1) {
    ctx.globalAlpha = 1 - q;
    ctx.fillText(fit(ctx, momentName(from), plot.w * 0.6), plot.x + plot.w, baseY - q * big * 1.2);
  }
  if (q > 0) {
    ctx.globalAlpha = q;
    ctx.fillText(
      fit(ctx, momentName(from + 1), plot.w * 0.6),
      plot.x + plot.w,
      baseY + (1 - q) * big * 1.2,
    );
  }
  ctx.restore();
  if (look.showTotal) {
    // The race's total so far, above the moment.
    const sum = items.reduce((n, it) => n + raceValue(it, step), 0);
    ctx.font = sans(600, clamp(big * 0.3, 18, 32));
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`Total ${formatValue(sum, look)}`, plot.x + plot.w, plot.y + plot.h - big * 1.2);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(plot.x - 2, plot.y, plot.w + 4, plot.h);
  ctx.clip();
  // Lower places first, so a bar overtaking passes over the one it beats.
  const order = items.map((_, i) => i).sort((a, b) => place[b]! - place[a]!);
  for (const i of order) {
    const pos = place[i]!;
    if (pos > shown) continue;
    const item = items[i]!;
    const y = plot.y + pos * band + (band - thick) / 2;
    ctx.fillStyle = item.color;
    bar(ctx, true, barsX, xOf(values[i]!), y, thick);
    if (item.image) picture(ctx, item.image, xOf(values[i]!) + 8, y, picW, picH);
    // Text fades while another bar is close, so passing bars don't print over each other.
    let nearest = Infinity;
    for (let j = 0; j < place.length; j++) {
      if (j !== i) nearest = Math.min(nearest, Math.abs(place[j]! - pos));
    }
    ctx.globalAlpha = clamp((nearest - 0.55) / 0.25, 0, 1);
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, item.label, labelW), plot.x, y + thick / 2);
    let after = xOf(values[i]!) + 10 + tipW;
    if (look.showValues) {
      const text = formatValue(values[i]!, look);
      ctx.fillText(text, after, y + thick / 2);
      after += ctx.measureText(text).width + 12;
    }
    const moved = moveAlpha > 0 ? placeBefore[i]! - placeNow[i]! : 0;
    if (moved !== 0) {
      ctx.globalAlpha *= moveAlpha;
      ctx.font = sans(700, moveSize);
      ctx.fillStyle = changeColor(t, moved);
      ctx.fillText(`${moved > 0 ? '▲' : '▼'}${Math.abs(moved)}`, after, y + thick / 2);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.fillStyle = t.axis;
  vline(ctx, barsX, plot.y, plot.y + plot.h, 2);
  // The target line appears once the leader reaches it.
  const target = targetOf(look);
  if (target !== null && target > 0 && target <= leader) {
    const x = xOf(target);
    dashed(ctx, t, x, plot.y, x, plot.y + plot.h);
    targetName(ctx, t, look, target, x - 8, plot.y + 18, 'right');
  }
}

// ── Line race ─────────────────────────────────────────────────────────────

/**
 * Lines that grow moment by moment, each with its name and number riding at its head. The
 * scale grows with the highest line so far; names that would overlap are moved apart.
 */
function drawLineRace(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  step: number,
  pictures?: GraphPictures,
) {
  const items = raceItems(data, look, t, pictures);
  const steps = raceSteps(data);
  const now = items.map((it) => raceValue(it, step));
  const highest = Math.max(
    ...items.map((it, i) => Math.max(now[i]!, ...it.values.slice(0, Math.floor(step) + 1))),
    0,
  );
  // A little above the highest line, growing smoothly with it.
  const hi = (highest || 1) * 1.08;
  const target = targetOf(look);

  const labelSize = clamp(box.h * 0.028, 18, 26);
  ctx.font = sans(500, 20);
  const tickValues = niceTicks(0, hi, 4).filter((v) => v <= hi);
  const axisW =
    Math.max(...tickValues.map((v) => ctx.measureText(formatTick(v, look, hi)).width)) + 14;
  const picW = items.some((it) => it.image) ? 30 : 0;
  ctx.font = sans(600, labelSize);
  const headText = (i: number) =>
    look.showValues ? `${items[i]!.label}  ${formatValue(now[i]!, look)}` : items[i]!.label;
  const widest = Math.max(
    ...items.map(
      (it) =>
        ctx.measureText(
          look.showValues ? `${it.label}  ${formatValue(Math.max(...it.values), look)}` : it.label,
        ).width,
    ),
  );
  const endW = Math.min(box.w * 0.42, widest + 24 + (picW ? picW + 8 : 0));
  const plot: Box = { x: box.x + axisW, y: box.y + 10, w: box.w - axisW - endW, h: box.h - 50 };
  const xOf = (s: number) => plot.x + (steps > 1 ? s / (steps - 1) : 0.5) * plot.w;
  const yOf = (v: number) => plot.y + plot.h - (Math.max(0, v) / hi) * plot.h;

  // Grid and scale.
  ctx.font = sans(500, 20);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of tickValues) {
    ctx.fillStyle = v === 0 ? t.axis : t.grid;
    hline(ctx, plot.x, plot.x + plot.w, yOf(v), v === 0 ? 2 : 1);
    ctx.fillStyle = t.ink2;
    ctx.fillText(formatTick(v, look, hi), plot.x - 14, yOf(v));
  }
  // Moments along the bottom, every few when crowded.
  ctx.font = sans(500, 20);
  const names = data.series.map((s, i) => s.trim() || `${i + 1}`);
  const stepW = steps > 1 ? plot.w / (steps - 1) : plot.w;
  const every = Math.max(
    1,
    Math.ceil((Math.max(...names.map((s) => ctx.measureText(s).width)) + 18) / stepW),
  );
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; i < steps; i += every) {
    const half = ctx.measureText(names[i]!).width / 2;
    ctx.fillText(
      names[i]!,
      clamp(xOf(i), box.x + half, box.x + box.w - half),
      plot.y + plot.h + 12,
    );
  }

  // The moment, large, at the top left (behind the lines).
  const big = clamp(plot.h * 0.1, 36, 96);
  ctx.font = sans(800, big);
  ctx.fillStyle = t.grid;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(fit(ctx, names[Math.round(step)] ?? '', plot.w * 0.6), plot.x + 16, plot.y + 4);
  if (look.showTotal) {
    ctx.font = sans(600, clamp(big * 0.32, 18, 30));
    ctx.fillStyle = t.ink2;
    ctx.fillText(
      `Total ${formatValue(
        now.reduce((a, b) => a + b, 0),
        look,
      )}`,
      plot.x + 18,
      plot.y + 8 + big * 1.05,
    );
  }

  if (target !== null && target > 0 && target <= hi) {
    const y = yOf(target);
    dashed(ctx, t, plot.x, y, plot.x + plot.w, y);
    targetName(ctx, t, look, target, plot.x + plot.w, y - 18, 'right');
  }

  // Lines, lower ones first.
  const order = items.map((_, i) => i).sort((a, b) => now[a]! - now[b]!);
  const heads: Array<{ i: number; x: number; y: number }> = [];
  for (const i of order) {
    const it = items[i]!;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(it.values[0] ?? 0));
    for (let s = 1; s <= Math.floor(step); s++) ctx.lineTo(xOf(s), yOf(it.values[s] ?? 0));
    const x = xOf(step);
    const y = yOf(now[i]!);
    ctx.lineTo(x, y);
    ctx.stroke();
    heads.push({ i, x, y });
  }
  for (const h of heads) {
    const it = items[h.i]!;
    if (it.image) {
      picture(ctx, it.image, h.x - 15, h.y - 20, 30, 40);
      continue;
    }
    ctx.beginPath();
    ctx.arc(h.x, h.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = it.color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = t.surface;
    ctx.stroke();
  }

  // Names at the heads (the top ones, up to the bars-shown count), pushed apart.
  const gap = labelSize * 1.2;
  const labelled = [...heads]
    .sort((a, b) => now[b.i]! - now[a.i]!)
    .slice(0, look.barsShown)
    .sort((a, b) => a.y - b.y);
  const ys = labelled.map((h) => h.y);
  for (let j = 1; j < ys.length; j++) ys[j] = Math.max(ys[j]!, ys[j - 1]! + gap);
  const bottom = plot.y + plot.h;
  if (ys.length && ys[ys.length - 1]! > bottom) {
    ys[ys.length - 1] = bottom;
    for (let j = ys.length - 2; j >= 0; j--) ys[j] = Math.min(ys[j]!, ys[j + 1]! - gap);
  }
  ctx.font = sans(600, labelSize);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  labelled.forEach((h, j) => {
    ctx.fillStyle = t.ink;
    ctx.fillText(
      fit(ctx, headText(h.i), box.x + box.w - h.x - 16 - (picW ? 8 : 0)),
      h.x + 16 + (items[h.i]!.image ? 8 : 0),
      ys[j]!,
    );
  });
}

// ── Counter ────────────────────────────────────────────────────────────────

/** The counter's number: the first row's numbers added up (a movie's days: its total). */
function counterOf(data: GraphData, look: GraphLook) {
  const row = data.rows.find((r) => r.label.trim() || r.values.some((v) => v.trim()));
  if (!row) return null;
  const scale = unitScale(look);
  const nums = row.values.map((v) => parseValue(v, scale)).filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  return { label: row.label.trim(), picture: row.picture, value: nums.reduce((a, b) => a + b, 0) };
}

/** One big number counting up, with its name and picture: a milestone. */
function drawCounter(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const c = counterOf(data, look)!;
  const img = c.picture ? pictures?.get(c.picture) : undefined;
  const color =
    (look.posterColors && img && colorFromPicture(img, t)) ||
    t.series[look.color % t.series.length]!;
  // The final number sets the size, so it doesn't change size while counting.
  let size = Math.min(220, box.h * 0.3);
  ctx.font = sans(800, size);
  size *= Math.min(1, (box.w * 0.92) / ctx.measureText(formatValue(c.value, look)).width);
  const labelSize = clamp(size * 0.3, 26, 48);
  const picH = img ? Math.min(box.h - size * 1.2 - labelSize * 1.6 - 60, 720) : 0;
  const picW = picH * 0.75;
  const total = (picH > 0 ? picH + 40 : 0) + size + 24 + 10 + (c.label ? labelSize * 1.5 : 0);
  let y = box.y + Math.max(0, (box.h - total) / 2);
  if (img && picH > 0) {
    picture(ctx, img, box.x + (box.w - picW) / 2, y, picW, picH);
    y += picH + 40;
  }
  const share = look.growStyle === 'oneByOne' ? easeOut(g) : easeInOut(g);
  const final = formatValue(c.value, look);
  drawDigits(
    ctx,
    t,
    final,
    formatValue(c.value * share, look),
    digitsAt(final, share),
    look.countStyle,
    box.x + box.w / 2,
    y + size * 0.92,
    size,
    800,
    'center',
    box.w,
  );
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  y += size + 24;
  // A bar under the number fills up with it.
  const barW = Math.min(box.w * 0.6, 420);
  ctx.fillStyle = t.grid;
  rounded(ctx, box.x + (box.w - barW) / 2, y, barW, 10, 5);
  ctx.fill();
  if (g > 0) {
    ctx.fillStyle = color;
    rounded(ctx, box.x + (box.w - barW) / 2, y, Math.max(10, barW * easeInOut(g)), 10, 5);
    ctx.fill();
  }
  y += 10;
  if (c.label) {
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink2;
    ctx.fillText(fit(ctx, c.label, box.w), box.x + box.w / 2, y + labelSize * 0.5);
  }
}

// ── Top table ──────────────────────────────────────────────────────────────

interface TableItem {
  label: string;
  value: number;
  image?: HTMLImageElement;
  /** Place change from the second number column: "▲2", "▼1", "NEW", "–"; '' for none. */
  move: string;
  dir: number;
}

/**
 * The table's rows, ranked by the first number column (or as typed). With a second number
 * column (last week), each row's place change from the ranking by it.
 */
function tableItems(data: GraphData, look: GraphLook, pictures?: GraphPictures): TableItem[] {
  const scale = unitScale(look);
  const rows: Array<{
    label: string;
    value: number;
    before: number | null;
    image?: HTMLImageElement;
  }> = [];
  for (const r of data.rows) {
    const value = parseValue(r.values[0] ?? '', scale);
    if (value === null) continue;
    rows.push({
      label: r.label.trim(),
      value,
      before: data.series.length > 1 ? parseValue(r.values[1] ?? '', scale) : null,
      image: r.picture ? pictures?.get(r.picture) : undefined,
    });
  }
  const dir = look.sort === 'asc' ? 1 : -1;
  const ranked = look.sort === 'none' ? rows : [...rows].sort((a, b) => dir * (a.value - b.value));
  const moves = look.showChange && data.series.length > 1;
  const placeBefore = new Map(
    rows
      .filter((r) => r.before !== null)
      .sort((a, b) => dir * (a.before! - b.before!))
      .map((r, i) => [r, i] as const),
  );
  return ranked.map((r, i) => {
    const item = { label: r.label, value: r.value, image: r.image, move: '', dir: 0 };
    if (!moves) return item;
    const was = placeBefore.get(r);
    if (was === undefined) return { ...item, move: 'NEW', dir: 1 };
    const d = was - i;
    return { ...item, move: d > 0 ? `▲${d}` : d < 0 ? `▼${-d}` : '–', dir: Math.sign(d) };
  });
}

/** Rows the table shows. */
const tableShown = (items: TableItem[], look: GraphLook) =>
  items.slice(0, Math.max(1, look.barsShown));

/**
 * A ranked list: place, picture, name with a thin bar of its size, number and place change.
 * In the video the rows come in from the bottom up, so the first place is last.
 */
function drawTable(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const items = tableShown(tableItems(data, look, pictures), look);
  const n = items.length;
  const gap = n > 8 ? 8 : 12;
  const rowH = Math.min(130, (box.h - gap * (n - 1)) / n);
  const color = t.series[look.color % t.series.length]!;
  const focus = look.highlight.trim();
  const max = Math.max(...items.map((it) => Math.abs(it.value)), 1);
  const rankSize = clamp(rowH * 0.36, 18, 44);
  const nameSize = clamp(rowH * 0.28, 16, 34);
  const valueSize = clamp(rowH * 0.28, 16, 34);
  const moveSize = valueSize * 0.78;
  ctx.font = sans(800, rankSize);
  const rankW = ctx.measureText(String(n)).width + 22;
  ctx.font = sans(700, valueSize);
  const valueW = look.showValues
    ? Math.max(...items.map((it) => ctx.measureText(formatValue(it.value, look)).width)) + 24
    : 0;
  ctx.font = sans(700, moveSize);
  const moveW = items.some((it) => it.move)
    ? Math.max(...items.map((it) => ctx.measureText(it.move).width)) + 26
    : 0;
  const pad = clamp(rowH * 0.16, 8, 18);
  const picH = items.some((it) => it.image) ? rowH - pad * 1.2 : 0;
  const picW = picH * 0.75;
  const barH = clamp(rowH * 0.07, 4, 9);
  const seq = look.growStyle === 'oneByOne';

  items.forEach((it, i) => {
    // From the bottom up: the first place comes in last.
    const grown = growOf(g, n - 1 - i, n, seq);
    if (grown <= 0) return;
    const y = box.y + i * (rowH + gap);
    const mid = y + rowH / 2;
    const lit = !!focus && it.label === focus;
    const dim = !!focus && !lit;
    ctx.save();
    ctx.translate((1 - grown) * 80, 0);
    ctx.globalAlpha = grown * (lit ? 0.3 : 0.6);
    ctx.fillStyle = lit ? color : t.grid;
    rounded(ctx, box.x, y, box.w, rowH, Math.min(16, rowH * 0.2));
    ctx.fill();
    ctx.globalAlpha = grown;

    let x = box.x + pad;
    ctx.font = sans(800, rankSize);
    ctx.fillStyle = i < 3 && !dim ? t.ink : t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x + (rankW - 22) / 2, mid);
    x += rankW;
    if (picH) {
      if (it.image) picture(ctx, it.image, x, mid - picH / 2, picW, picH);
      x += picW + 16;
    }
    const right = box.x + box.w - pad;
    const nameW = Math.max(20, right - moveW - valueW - x);
    // The name, with a thin bar of its size under it.
    const groupH = nameSize + 10 + barH;
    const top = mid - groupH / 2;
    ctx.font = sans(600, nameSize);
    ctx.fillStyle = dim ? t.ink2 : t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(fit(ctx, it.label || '—', nameW), x, top);
    ctx.fillStyle = dim
      ? t.muted
      : (look.posterColors && it.image && colorFromPicture(it.image, t)) || color;
    rounded(
      ctx,
      x,
      top + nameSize + 10,
      Math.max(barH, nameW * (Math.abs(it.value) / max) * grown),
      barH,
      barH / 2,
    );
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    if (look.showValues) {
      ctx.font = sans(700, valueSize);
      ctx.fillStyle = dim ? t.ink2 : t.ink;
      ctx.fillText(formatValue(it.value * grown, look), right - moveW, mid);
    }
    if (it.move) {
      ctx.font = sans(700, moveSize);
      ctx.fillStyle = it.move === 'NEW' ? t.up : changeColor(t, it.dir);
      ctx.fillText(it.move, right, mid);
    }
    ctx.restore();
  });
}

// ── Head to head ───────────────────────────────────────────────────────────

/**
 * Two sides face each other: the first color's bars grow left from the middle, the second's
 * right, on one scale, with the names (and pictures) of the two sides on top.
 */
function drawVersus(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  images: (HTMLImageElement | undefined)[],
) {
  const [a, b] = p.series as [Series, Series];
  const n = p.labels.length;
  const seq = look.growStyle === 'oneByOne';
  const hasPic = images.slice(0, 2).some(Boolean);
  const headH = hasPic ? clamp(box.h * 0.18, 90, 170) : 64;
  const nameSize = clamp(box.w * 0.032, 22, 34);

  const side = (s: Series, img: HTMLImageElement | undefined, left: boolean) => {
    let x = left ? box.x : box.x + box.w;
    if (img) {
      const w = headH * 0.75;
      picture(ctx, img, left ? x : x - w, box.y, w, headH);
      x += left ? w + 16 : -(w + 16);
    }
    const cy = box.y + headH / 2;
    const room = box.w / 2 - (img ? headH * 0.75 + 16 : 0) - 50;
    ctx.font = sans(700, nameSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = left ? 'left' : 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(fit(ctx, s.name, room), x, cy + 2);
    ctx.fillStyle = s.color;
    rounded(ctx, left ? x : x - 64, cy + 12, 64, 8, 4);
    ctx.fill();
  };
  side(a, images[0], true);
  side(b, images[1], false);
  ctx.font = sans(800, nameSize * 1.1);
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', box.x + box.w / 2, box.y + headH / 2);

  const top = box.y + headH + 28;
  const band = Math.min(100, (box.y + box.h - top) / n);
  const thick = band * 0.64;
  const labelSize = clamp(band * 0.3, 14, 26);
  ctx.font = sans(600, labelSize);
  const cw = clamp(
    Math.max(...p.labels.map((l) => ctx.measureText(l).width)) + 32,
    80,
    box.w * 0.28,
  );
  const x0 = box.x + (box.w - cw) / 2;
  const x1 = x0 + cw;
  const valueSize = clamp(band * 0.3, 14, 26);
  ctx.font = sans(700, valueSize);
  const values = [...a.values, ...b.values].map((v) => Math.max(0, v ?? 0));
  const max = Math.max(...values, 1);
  const valueW = look.showValues
    ? Math.max(...values.map((v) => ctx.measureText(formatValue(v, look)).width)) + 14
    : 0;
  const half = (box.w - cw) / 2 - valueW - 4;

  for (let i = 0; i < n; i++) {
    const grown = growOf(g, i, n, seq);
    const y = top + i * band + (band - thick) / 2;
    const cy = y + thick / 2;
    const va = Math.max(0, a.values[i] ?? 0);
    const vb = Math.max(0, b.values[i] ?? 0);
    const ea = x0 - 4 - (half * va * grown) / max;
    const eb = x1 + 4 + (half * vb * grown) / max;
    ctx.fillStyle = a.color;
    bar(ctx, true, x0 - 4, ea, y, thick);
    ctx.fillStyle = b.color;
    bar(ctx, true, x1 + 4, eb, y, thick);
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, p.labels[i]!, cw - 12), x0 + cw / 2, cy);
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (!look.showValues || fade <= 0) continue;
    ctx.globalAlpha = fade;
    ctx.font = sans(700, valueSize);
    // The bigger number of the row in full ink, the other quieter.
    ctx.fillStyle = va >= vb ? t.ink : t.ink2;
    ctx.textAlign = 'right';
    if (a.values[i] !== null) ctx.fillText(formatValue(va, look), ea - 10, cy);
    ctx.fillStyle = vb >= va ? t.ink : t.ink2;
    ctx.textAlign = 'left';
    if (b.values[i] !== null) ctx.fillText(formatValue(vb, look), eb + 10, cy);
    ctx.globalAlpha = 1;
  }
}

// ── Progress ring ──────────────────────────────────────────────────────────

/** A ring filling up to the target, the share in the middle: "78%, ₹780 Cr of ₹1,000 Cr". */
function drawRing(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const c = counterOf(data, look)!;
  const target = targetOf(look)!;
  const img = c.picture ? pictures?.get(c.picture) : undefined;
  const color =
    (look.posterColors && img && colorFromPicture(img, t)) ||
    t.series[look.color % t.series.length]!;
  const labelSize = clamp(box.h * 0.045, 22, 40);
  const labelH = c.label ? labelSize * 1.8 : 0;
  // Wide: the picture beside the ring; otherwise above it.
  let beside = !!img && box.w > box.h * 1.3;
  let picH = img ? (beside ? Math.min(box.h - labelH, 420) : Math.min(box.h * 0.28, 380)) : 0;
  const radius = () =>
    beside
      ? Math.min(box.w * 0.25, (box.h - labelH - 16) / 2)
      : Math.min(box.w * 0.38, (box.h - (picH ? picH + 36 : 0) - labelH - 16) / 2);
  let R = radius();
  if (img && R < 90) {
    picH = 0;
    beside = false;
    R = radius();
  }
  const picW = picH * 0.75;
  let cx: number;
  let cy: number;
  let labelY = box.y + box.h - labelH / 2;
  if (beside) {
    const groupW = picW + 48 + R * 2;
    const left = box.x + (box.w - groupW) / 2;
    const midY = box.y + (box.h - labelH) / 2;
    picture(ctx, img!, left, midY - picH / 2, picW, picH);
    cx = left + picW + 48 + R;
    cy = midY;
  } else {
    const total = (picH ? picH + 36 : 0) + R * 2 + 16 + labelH;
    let y = box.y + Math.max(0, (box.h - total) / 2);
    if (img && picH) {
      picture(ctx, img, box.x + (box.w - picW) / 2, y, picW, picH);
      y += picH + 36;
    }
    cx = box.x + box.w / 2;
    cy = y + R;
    labelY = cy + R + 16 + labelH / 2;
  }

  const eased = easeInOut(g);
  const share = (c.value / target) * eased;
  const lw = R * 0.16;
  const r = R - lw / 2;
  ctx.lineCap = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = t.grid;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (share > 0) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, share));
    ctx.stroke();
  }
  const inside = (r - lw / 2) * 1.7;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = t.ink;
  const pct = `${Math.round(Math.max(0, share) * 100)}%`;
  let size = R * 0.42;
  ctx.font = sans(800, size);
  size *= Math.min(1, inside / ctx.measureText('100%').width);
  ctx.font = sans(800, size);
  ctx.fillText(pct, cx, cy - R * 0.06);
  ctx.font = sans(600, clamp(R * 0.1, 14, 34));
  ctx.fillStyle = t.ink2;
  const of = look.targetLabel.trim() || formatValue(target, look);
  ctx.fillText(
    fit(ctx, `${formatValue(c.value * eased, look)} of ${of}`, inside),
    cx,
    cy + R * 0.3,
  );
  if (c.label) {
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.fillText(fit(ctx, c.label, box.w), box.x + box.w / 2, labelY);
  }
}

// ── Score card ─────────────────────────────────────────────────────────────

/** The card's scores: each row's first number (Story 8.5, Music 9). */
function scoreItems(data: GraphData): Array<{ label: string; value: number }> {
  const items: Array<{ label: string; value: number }> = [];
  for (const r of data.rows) {
    const value = parseValue(r.values[0] ?? '');
    if (value !== null) items.push({ label: r.label.trim() || '—', value });
  }
  return items;
}

/** 8.5, 9, 72: one decimal at most, none when it's whole. */
const scoreText = (v: number) =>
  Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1);

/** A five-pointed star path. */
function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.48 : r;
    if (i) ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    else ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/**
 * A review card: the picture with the overall score (the average) beside it, then each
 * score as a bar filling up (or stars), out of the best score.
 */
function drawScore(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const items = scoreItems(data);
  const n = items.length;
  const max = look.scoreMax > 0 ? look.scoreMax : 10;
  const img = look.poster ? pictures?.get(look.poster) : undefined;
  const color =
    (look.posterColors && img && colorFromPicture(img, t)) ||
    t.series[look.color % t.series.length]!;
  const seq = look.growStyle === 'oneByOne';
  const overall = look.showTotal ? items.reduce((a, it) => a + it.value, 0) / n : null;
  const beside = box.w > box.h * 1.3;

  // The head: the picture and the overall score.
  let rows: Box;
  const overallAt = (x: number, top: number, h: number, w: number) => {
    if (overall === null) return;
    const big = Math.min(h * 0.5, 170);
    ctx.font = sans(600, clamp(big * 0.26, 18, 34));
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const labelH = clamp(big * 0.26, 18, 34) * 1.4;
    const y = top + Math.max(0, (h - labelH - big) / 2);
    ctx.fillText('Overall', x, y);
    ctx.font = sans(800, big);
    ctx.fillStyle = t.ink;
    const text = scoreText(overall * easeInOut(g));
    const shown = fit(ctx, text, w);
    ctx.fillText(shown, x, y + labelH);
    const after = x + ctx.measureText(shown).width + 10;
    ctx.font = sans(600, big * 0.34);
    ctx.fillStyle = t.ink2;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`/${scoreText(max)}`, after, y + labelH + big * 0.92);
  };
  if (beside) {
    const picW = img ? Math.min(box.h * 0.75, box.w * 0.32) : 0;
    if (img) picture(ctx, img, box.x, box.y, picW, picW / 0.75);
    const x = box.x + (picW ? picW + 40 : 0);
    const headH = overall === null ? 0 : Math.min(150, box.h * 0.3);
    overallAt(x, box.y, headH, box.x + box.w - x);
    rows = { x, y: box.y + headH + (headH ? 16 : 0), w: box.x + box.w - x, h: 0 };
    rows.h = box.y + box.h - rows.y;
  } else {
    const headH = img ? Math.min(box.h * 0.4, 440) : overall === null ? 0 : 200;
    const picW = img ? headH * 0.75 : 0;
    if (img) picture(ctx, img, box.x, box.y, picW, headH);
    const x = box.x + (picW ? picW + 40 : 0);
    overallAt(x, box.y, headH, box.x + box.w - x);
    rows = { x: box.x, y: box.y + headH + (headH ? 36 : 0), w: box.w, h: 0 };
    rows.h = box.y + box.h - rows.y;
  }

  const rowH = Math.min(120, rows.h / Math.max(1, n));
  const nameSize = clamp(rowH * 0.3, 15, 32);
  const stars = look.scoreStyle === 'stars';
  items.forEach((it, i) => {
    const grown = growOf(g, i, n, seq);
    const share = clamp(it.value / max, 0, 1) * grown;
    const y = rows.y + i * rowH;
    ctx.font = sans(600, nameSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = sans(700, nameSize);
    const scoreW = ctx.measureText(`${scoreText(max)}.0`).width + 8;
    const cy = stars ? y + rowH / 2 : y + rowH * 0.32;
    if (look.showValues) {
      ctx.textAlign = 'right';
      ctx.fillText(scoreText(it.value * grown), rows.x + rows.w, cy);
    }
    const right = rows.x + rows.w - (look.showValues ? scoreW + 12 : 0);
    if (stars) {
      // Five stars to the left of the score, filled as far as the score goes.
      const r = Math.min(rowH * 0.28, 30);
      const step = r * 2.3;
      const left = right - step * 5 + (step - 2 * r) / 2;
      ctx.font = sans(600, nameSize);
      ctx.fillStyle = t.ink;
      ctx.textAlign = 'left';
      ctx.fillText(fit(ctx, it.label, left - rows.x - 16), rows.x, cy);
      for (let k = 0; k < 5; k++) {
        const cx = left + r + k * step;
        starPath(ctx, cx, cy, r);
        ctx.fillStyle = t.grid;
        ctx.fill();
        const fill = clamp(share * 5 - k, 0, 1);
        if (fill > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cx - r, cy - r, 2 * r * fill, 2 * r);
          ctx.clip();
          starPath(ctx, cx, cy, r);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.restore();
        }
      }
      return;
    }
    ctx.font = sans(600, nameSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, it.label, right - rows.x - 8), rows.x, cy);
    const barH = clamp(rowH * 0.16, 8, 18);
    const barY = y + rowH * 0.62;
    ctx.fillStyle = t.grid;
    rounded(ctx, rows.x, barY, rows.w, barH, barH / 2);
    ctx.fill();
    if (share > 0) {
      ctx.fillStyle = color;
      rounded(ctx, rows.x, barY, Math.max(barH, rows.w * share), barH, barH / 2);
      ctx.fill();
    }
  });
}

// ── Share blocks ───────────────────────────────────────────────────────────

/** Blocks kept at most; past this the rest are "Other". */
const MAX_BLOCKS = 20;

/** Blocks from the first series, largest first, colored like slices. */
function blocksOf(
  data: GraphData,
  look: GraphLook,
  theme: Theme,
  pictures?: GraphPictures,
): Slice[] {
  const scale = unitScale(look);
  const items = data.rows
    .map((r) => ({
      label: r.label.trim() || '—',
      value: parseValue(r.values[0] ?? '', scale) ?? 0,
      image: r.picture ? pictures?.get(r.picture) : undefined,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  const kept = items.length > MAX_BLOCKS ? items.slice(0, MAX_BLOCKS - 1) : items;
  const focus = look.highlight.trim();
  const blocks: Slice[] = kept.map((it, i) => ({
    ...it,
    color:
      focus && it.label !== focus
        ? theme.muted
        : (look.posterColors && it.image && colorFromPicture(it.image, theme)) ||
          (theme.series[i] ?? theme.other),
  }));
  if (items.length > MAX_BLOCKS) {
    const rest = items.slice(MAX_BLOCKS - 1).reduce((n, it) => n + it.value, 0);
    blocks.push({ label: 'Other', value: rest, color: theme.other });
  }
  return blocks;
}

/** Rectangles for `values` (largest first) filling `b`, kept as close to square as can be. */
function squarify(values: number[], b: Box): Box[] {
  const total = values.reduce((a, v) => a + v, 0) || 1;
  const areas = values.map((v) => (v / total) * b.w * b.h);
  const out: Box[] = [];
  let rest = { ...b };
  const worst = (row: number[], side: number) => {
    const sum = row.reduce((a, v) => a + v, 0);
    return Math.max(
      (side * side * Math.max(...row)) / (sum * sum),
      (sum * sum) / (side * side * Math.min(...row)),
    );
  };
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(rest.w, rest.h);
    const row = [areas[i]!];
    let j = i + 1;
    while (j < areas.length && worst([...row, areas[j]!], side) <= worst(row, side)) {
      row.push(areas[j]!);
      j++;
    }
    const sum = row.reduce((a, v) => a + v, 0);
    if (rest.w >= rest.h) {
      const w = sum / rest.h;
      let y = rest.y;
      for (const a of row) {
        out.push({ x: rest.x, y, w, h: a / w });
        y += a / w;
      }
      rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h };
    } else {
      const h = sum / rest.w;
      let x = rest.x;
      for (const a of row) {
        out.push({ x, y: rest.y, w: a / h, h });
        x += a / h;
      }
      rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h };
    }
    i = j;
  }
  return out;
}

/** Shares as blocks sized by their number, with name, number and share in each. */
function drawTreemap(
  ctx: CanvasRenderingContext2D,
  blocks: Slice[],
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const rects = squarify(
    blocks.map((b) => b.value),
    box,
  );
  const total = blocks.reduce((a, b) => a + b.value, 0) || 1;
  const n = blocks.length;
  const seq = look.growStyle === 'oneByOne';
  const gap = 4;
  blocks.forEach((b, i) => {
    const r = rects[i]!;
    const grown = growOf(g, i, n, seq);
    if (grown <= 0) return;
    const fullW = Math.max(0, r.w - gap);
    const fullH = Math.max(0, r.h - gap);
    const w = fullW * (0.6 + 0.4 * grown);
    const h = fullH * (0.6 + 0.4 * grown);
    const x = r.x + gap / 2 + (fullW - w) / 2;
    const y = r.y + gap / 2 + (fullH - h) / 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, grown * 1.5);
    rounded(ctx, x, y, w, h, Math.min(12, w / 4, h / 4));
    ctx.clip();
    ctx.fillStyle = b.color;
    ctx.fillRect(x, y, w, h);
    const pic = b.image && w > 70 && h > 70;
    if (pic) {
      picture(ctx, b.image!, x, y, w, h);
      const shade = ctx.createLinearGradient(0, y + h * 0.35, 0, y + h);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
      // The block's color along the bottom keeps who's who.
      ctx.fillStyle = b.color;
      ctx.fillRect(x, y + h - 8, w, 8);
    }
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (fade > 0 && fullW > 64 && fullH > 44) {
      ctx.globalAlpha = fade;
      const size = clamp(Math.min(fullW * 0.12, fullH * 0.2), 13, 40);
      const inset = clamp(size * 0.6, 8, 18);
      const ink = pic ? '#ffffff' : t.onFill(b.color);
      const share = (b.value / total) * 100;
      const lines: Array<[string, string]> = [[b.label, sans(700, size)]];
      if (look.showValues && fullH > size * 3) {
        lines.push([
          `${formatValue(b.value, look)} · ${share.toFixed(share < 10 ? 1 : 0)}%`,
          sans(500, size * 0.78),
        ]);
      }
      const lineH = size * 1.2;
      let ty = pic ? y + h - inset - 8 - lines.length * lineH : y + inset;
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (const [text, font] of lines) {
        ctx.font = font;
        ctx.fillText(fit(ctx, text, w - inset * 2), x + inset, ty);
        ty += lineH;
      }
    }
    ctx.restore();
  });
}

// ── Budget vs collection ──────────────────────────────────────────────────

interface VerdictItem {
  label: string;
  budget: number;
  gross: number;
  image?: HTMLImageElement;
  ratio: number;
  verdict: string;
  /** 1 made money, -1 lost it, 0 about even. */
  dir: number;
}

/** A rough verdict from collection ÷ budget (trade verdicts also weigh shares and costs). */
export function verdictOf(ratio: number): { text: string; dir: number } {
  if (ratio < 1) return { text: 'Flop', dir: -1 };
  if (ratio < 1.5) return { text: 'Average', dir: 0 };
  if (ratio < 2.5) return { text: 'Hit', dir: 1 };
  return { text: 'Blockbuster', dir: 1 };
}

/** Rows with both numbers: the first number column is the budget, the second the collection. */
function verdictItems(data: GraphData, look: GraphLook, pictures?: GraphPictures): VerdictItem[] {
  const scale = unitScale(look);
  const items: VerdictItem[] = [];
  for (const r of data.rows) {
    const budget = parseValue(r.values[0] ?? '', scale);
    const gross = parseValue(r.values[1] ?? '', scale);
    if (budget === null || gross === null || budget <= 0 || gross < 0) continue;
    const ratio = gross / budget;
    const v = verdictOf(ratio);
    items.push({
      label: r.label.trim() || '—',
      budget,
      gross,
      image: r.picture ? pictures?.get(r.picture) : undefined,
      ratio,
      verdict: v.text,
      dir: v.dir,
    });
  }
  return items;
}

const ratioText = (r: number) => `${r < 10 ? r.toFixed(1) : Math.round(r)}×`;

/**
 * Each film placed by its budget (across) and collection (up) on one scale, so the dashed
 * diagonal is break-even: above it made money. Each has its name and verdict beside it.
 */
function drawVerdict(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const items = verdictItems(data, look, pictures);
  const n = items.length;
  const seq = look.growStyle === 'oneByOne';
  // Each direction on its own scale (so the films spread out); break-even is still where
  // collection equals budget.
  const xTicks = niceTicks(0, Math.max(...items.map((it) => it.budget), 1) * 1.08, 4);
  const yTicks = niceTicks(0, Math.max(...items.map((it) => it.gross), 1) * 1.08, 4);
  const xHi = xTicks[xTicks.length - 1]!;
  const yHi = yTicks[yTicks.length - 1]!;
  ctx.font = sans(500, 20);
  const axisW =
    Math.max(...yTicks.map((v) => ctx.measureText(formatTick(v, look, yHi)).width)) + 14;
  const plot: Box = { x: box.x + axisW, y: box.y + 34, w: box.w - axisW, h: box.h - 34 - 74 };
  const xOf = (v: number) => plot.x + (v / xHi) * plot.w;
  const yOf = (v: number) => plot.y + plot.h - (v / yHi) * plot.h;
  const even = Math.min(xHi, yHi);
  const ex = xOf(even);
  const ey = yOf(even);

  // Above break-even, faintly tinted.
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = t.up;
  ctx.beginPath();
  ctx.moveTo(plot.x, plot.y + plot.h);
  ctx.lineTo(ex, ey);
  if (ex >= plot.x + plot.w - 0.5) ctx.lineTo(plot.x + plot.w, plot.y);
  ctx.lineTo(plot.x, plot.y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.font = sans(500, 20);
  for (const v of yTicks) {
    ctx.fillStyle = v === 0 ? t.axis : t.grid;
    hline(ctx, plot.x, plot.x + plot.w, yOf(v), v === 0 ? 2 : 1);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTick(v, look, yHi), plot.x - 14, yOf(v));
  }
  for (const v of xTicks) {
    ctx.fillStyle = v === 0 ? t.axis : t.grid;
    vline(ctx, xOf(v), plot.y, plot.y + plot.h, v === 0 ? 2 : 1);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = v === 0 ? 'left' : v === xHi ? 'right' : 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatTick(v, look, xHi), xOf(v), plot.y + plot.h + 10);
  }
  // What the two directions are.
  ctx.font = sans(600, 20);
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`↑ ${data.series[1]?.trim() || 'Collection'}`, plot.x, plot.y - 8);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(`${data.series[0]?.trim() || 'Budget'} →`, plot.x + plot.w, plot.y + plot.h + 40);
  dashed(ctx, t, plot.x, plot.y + plot.h, ex, ey);
  ctx.save();
  const angle = Math.atan2(ey - (plot.y + plot.h), ex - plot.x);
  ctx.translate(plot.x + (ex - plot.x) * 0.8, plot.y + plot.h + (ey - plot.y - plot.h) * 0.8);
  ctx.rotate(angle);
  ctx.font = sans(600, 18);
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('Break-even', 0, 6);
  ctx.restore();

  const picW = items.some((it) => it.image) ? clamp(plot.w * 0.06, 34, 60) : 0;
  const picH = picW / 0.75;
  const nameSize = clamp(plot.w * 0.024, 16, 24);
  // Where everything goes, worked out once (so labels don't jump while the video plays):
  // the dots first, then each label beside its dot where it covers the least.
  const dots: Box[] = items.map((it) => {
    const r = it.image ? picW / 2 + 3 : 10;
    const h = it.image ? picH / 2 + 3 : 10;
    return { x: xOf(it.budget) - r, y: yOf(it.gross) - h, w: r * 2, h: h * 2 };
  });
  const placed: Box[] = [...dots];
  const overlap = (b: Box) =>
    placed.reduce((sum, p) => {
      const w = Math.min(b.x + b.w, p.x + p.w) - Math.max(b.x, p.x);
      const h = Math.min(b.y + b.h, p.y + p.h) - Math.max(b.y, p.y);
      return sum + (w > 0 && h > 0 ? w * h : 0);
    }, 0);
  const labels: Box[] = new Array(n);
  const order = items.map((_, i) => i).sort((a, b) => items[b]!.gross - items[a]!.gross);
  for (const i of order) {
    const it = items[i]!;
    const dot = dots[i]!;
    ctx.font = sans(600, nameSize);
    const w =
      Math.max(
        ctx.measureText(it.label).width,
        ctx.measureText(`${it.verdict} · ${ratioText(it.ratio)}`).width,
      ) + 4;
    const h = nameSize * 2.4;
    const cy = dot.y + dot.h / 2;
    let best: Box | null = null;
    let bestCost = Infinity;
    for (const dy of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]) {
      for (const right of [true, false]) {
        const x = right ? dot.x + dot.w + 8 : dot.x - 8 - w;
        const y = clamp(cy - h / 2 + dy * h, box.y, box.y + box.h - h);
        if (x < box.x || x + w > box.x + box.w) continue;
        const b = { x, y, w, h };
        // Covering nothing wins; nearer places win among equals.
        const cost = overlap(b) * 10 + Math.abs(dy) * 50 + (right ? 0 : 20);
        if (cost < bestCost) {
          best = b;
          bestCost = cost;
        }
      }
    }
    labels[i] = best ?? { x: dot.x + dot.w + 8, y: cy - h / 2, w, h };
    placed.push(labels[i]!);
  }

  for (const i of order) {
    const it = items[i]!;
    const grown = growOf(g, i, n, seq);
    if (grown <= 0) continue;
    const x = xOf(it.budget);
    const y = yOf(it.gross);
    const color = it.dir > 0 ? t.up : it.dir < 0 ? t.down : t.ink2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, grown * 1.4);
    if (it.image) {
      const w = picW * grown;
      const h = picH * grown;
      ctx.fillStyle = color;
      rounded(ctx, x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, 8);
      ctx.fill();
      picture(ctx, it.image, x - w / 2, y - h / 2, w, h);
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 10 * grown, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = t.surface;
      ctx.stroke();
    }
    ctx.restore();
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (fade <= 0) continue;
    const label = labels[i]!;
    // A label moved away from its dot gets a thin line back to it.
    const dot = dots[i]!;
    const near = label.y + label.h > dot.y - 4 && label.y < dot.y + dot.h + 4;
    ctx.globalAlpha = fade;
    if (!near) {
      ctx.strokeStyle = t.ink2;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(label.x < x ? label.x + label.w : label.x, label.y + nameSize * 0.6);
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = t.ink;
    ctx.font = sans(600, nameSize);
    ctx.fillText(fit(ctx, it.label, label.w + 4), label.x, label.y);
    ctx.font = sans(700, nameSize * 0.9);
    ctx.fillStyle = color;
    ctx.fillText(`${it.verdict} · ${ratioText(it.ratio)}`, label.x, label.y + nameSize * 1.2);
    ctx.globalAlpha = 1;
  }
}

// ── Calendar ──────────────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** A date in a row's name ("2026-12-01", "1 Dec", "Dec 1, 2026", "01/12/2026"), or null. */
export function parseDay(text: string, year: number): Date | null {
  const s = text.trim().toLowerCase();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?$/.exec(s);
  if (m) {
    const y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : year;
    return new Date(y, Number(m[2]) - 1, Number(m[1]));
  }
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3));
  m = /(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s*(\d{4})?/.exec(s);
  if (m && month(m[2]!) >= 0) {
    return new Date(m[3] ? Number(m[3]) : year, month(m[2]!), Number(m[1]));
  }
  m = /([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?/.exec(s);
  if (m && month(m[1]!) >= 0) {
    return new Date(m[3] ? Number(m[3]) : year, month(m[1]!), Number(m[2]));
  }
  return null;
}

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The calendar's days: by the dates in the row names when they all have one, otherwise
 * one row a day from `calendarStart` (the 1st of this month when it isn't set).
 */
function calendarDays(
  data: GraphData,
  look: GraphLook,
): Array<{ date: Date; label: string; value: number | null }> {
  const scale = unitScale(look);
  const rows = data.rows.filter((r) => r.label.trim() || r.values[0]?.trim());
  const now = new Date();
  const start = /^\d{4}-\d{2}-\d{2}$/.test(look.calendarStart)
    ? parseDay(look.calendarStart, now.getFullYear())!
    : new Date(now.getFullYear(), now.getMonth(), 1);
  const dates = rows.map((r) => parseDay(r.label, start.getFullYear()));
  const dated = rows.length > 0 && dates.every((d) => d && !Number.isNaN(d.getTime()));
  return rows.map((r, i) => ({
    date: dated ? dates[i]! : new Date(start.getFullYear(), start.getMonth(), start.getDate() + i),
    label: r.label.trim(),
    value: parseValue(r.values[0] ?? '', scale),
  }));
}

/**
 * A month (or a few) of daily numbers as calendar squares, Monday first: the bigger the
 * day's number, the stronger its color. The best day is ringed.
 */
function drawCalendar(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const days = calendarDays(data, look).sort((a, b) => a.date.getTime() - b.date.getTime());
  const n = days.length;
  const color = t.series[look.color % t.series.length]!;
  const seq = look.growStyle === 'oneByOne';
  const first = days[0]!.date;
  const last = days[n - 1]!.date;
  const weekday = (d: Date) => (d.getDay() + 6) % 7;
  const gridStart = new Date(
    first.getFullYear(),
    first.getMonth(),
    first.getDate() - weekday(first),
  );
  const DAY = 86_400_000;
  const dayIndex = (d: Date) => Math.round((d.getTime() - gridStart.getTime()) / DAY);
  const weeks = Math.floor(dayIndex(last) / 7) + 1;
  const max = Math.max(...days.map((d) => d.value ?? 0), 0) || 1;
  const best = days.reduce(
    (b, d, i) => ((d.value ?? -Infinity) > (days[b]!.value ?? -Infinity) ? i : b),
    0,
  );

  const gutter = 70;
  const headH = 40;
  const legendH = 56;
  const gap = 6;
  const cell = Math.min(
    (box.w - gutter - gap * 6) / 7,
    (box.h - headH - legendH - gap * (weeks - 1)) / weeks,
    150,
  );
  const gridW = cell * 7 + gap * 6;
  const left = box.x + gutter + (box.w - gutter - gridW) / 2;
  const top = box.y + headH;
  const xAt = (col: number) => left + col * (cell + gap);
  const yAt = (row: number) => top + row * (cell + gap);

  ctx.font = sans(600, clamp(cell * 0.22, 14, 22));
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].forEach((d, i) => {
    ctx.fillText(cell < 60 ? d[0]! : d, xAt(i) + cell / 2, top - 10);
  });
  // The month's name by the week it starts in.
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = sans(700, clamp(cell * 0.24, 14, 24));
  days.forEach((d, i) => {
    if (i > 0 && d.date.getDate() !== 1) return;
    const row = Math.floor(dayIndex(d.date) / 7);
    const name = MONTH_NAMES[d.date.getMonth()]!.slice(0, 3);
    ctx.fillStyle = t.ink2;
    ctx.fillText(name, left - 14, yAt(row) + cell / 2);
  });

  const valueSize = clamp(cell * 0.24, 12, 30);
  days.forEach((d, i) => {
    const grown = growOf(g, i, n, seq);
    const idx = dayIndex(d.date);
    const x = xAt(idx % 7);
    const y = yAt(Math.floor(idx / 7));
    const k = d.value === null ? 0 : clamp(d.value / max, 0, 1);
    const radius = Math.min(10, cell * 0.16);
    ctx.fillStyle = t.grid;
    rounded(ctx, x, y, cell, cell, radius);
    ctx.fill();
    if (d.value !== null && grown > 0) {
      ctx.globalAlpha = (0.12 + 0.88 * k) * grown;
      ctx.fillStyle = color;
      rounded(ctx, x, y, cell, cell, radius);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const strong = k * grown > 0.55;
    ctx.font = sans(600, clamp(cell * 0.17, 10, 20));
    ctx.fillStyle = strong ? t.onFill(color) : t.ink2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(d.date.getDate()), x + cell * 0.1, y + cell * 0.08);
    if (look.showValues && d.value !== null && cell >= 64 && grown > 0) {
      const text = formatNumber(
        d.value * grown,
        look.numberStyle === 'full' ? 'short' : look.numberStyle,
      );
      ctx.font = sans(700, valueSize);
      ctx.fillStyle = strong ? t.onFill(color) : t.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fit(ctx, text, cell - 8), x + cell / 2, y + cell * 0.62);
    }
    if (i === best && d.value !== null && fadeIn(g) > 0) {
      ctx.globalAlpha = fadeIn(g);
      ctx.strokeStyle = t.ink;
      ctx.lineWidth = 3;
      rounded(ctx, x - 4, y - 4, cell + 8, cell + 8, radius + 3);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  });

  // Less ▢▢▢▢▢ More
  const ly = yAt(weeks - 1) + cell + 30;
  const sw = 22;
  ctx.font = sans(500, 20);
  ctx.fillStyle = t.ink2;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const lx = left + gridW - 5 * (sw + 4) - ctx.measureText('More').width - 10;
  ctx.fillText('Less', lx - 10, ly + sw / 2);
  for (let s = 0; s < 5; s++) {
    const x = lx + s * (sw + 4);
    ctx.fillStyle = t.grid;
    rounded(ctx, x, ly, sw, sw, 4);
    ctx.fill();
    ctx.globalAlpha = 0.12 + 0.88 * (s / 4);
    ctx.fillStyle = color;
    rounded(ctx, x, ly, sw, sw, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'left';
  ctx.fillText('More', lx + 5 * (sw + 4) + 6, ly + sw / 2);
  if (look.showValues && fadeIn(g) > 0 && days[best]!.value !== null) {
    ctx.globalAlpha = fadeIn(g);
    ctx.textAlign = 'left';
    ctx.font = sans(600, 20);
    ctx.fillStyle = t.ink2;
    const d = days[best]!;
    ctx.fillText(
      fit(
        ctx,
        `Best: ${d.date.getDate()} ${MONTH_NAMES[d.date.getMonth()]!.slice(0, 3)}, ${formatValue(d.value!, look)}`,
        lx - 60 - left,
      ),
      left,
      ly + sw / 2,
    );
    ctx.globalAlpha = 1;
  }
}

/** The first day of a calendar, as the rows give it ("2026-12-01"). */
export function calendarStartOf(data: GraphData, look: GraphLook): string {
  const days = calendarDays(data, look);
  return days.length ? isoDay(days[0]!.date) : '';
}

// ── The whole picture ──────────────────────────────────────────────────────

// ── Digits that roll or flip ──────────────────────────────────────────────

/** Odometer zeros (and commas) ahead of the number so far. */
const LEADING_ALPHA = 0.22;

/** How far along a counting number is, as a number made of its digits ("₹12.34 Cr" → 1234). */
const digitsAt = (text: string, share: number) => Number(text.replace(/\D/g, '') || 0) * share;

/**
 * A big number whose digits change in place. `text` is the finished number as shown (digits,
 * commas, units), `at` how far along it is as a number made of the same digits (see
 * digitsAt), `now` the number as counted so far. Count: `now`, as text. Roll: each digit turns
 * like an odometer. Flip: each digit on a card, flipping like an airport board. The finished
 * layout stays put, so nothing moves sideways while counting. `y` is the baseline; returns the
 * width drawn.
 */
function drawDigits(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  text: string,
  now: string,
  at: number,
  style: CountStyle,
  x: number,
  y: number,
  size: number,
  weight: number,
  align: 'left' | 'center',
  maxWidth = Infinity,
): number {
  ctx.textBaseline = 'alphabetic';
  if (style === 'count' || !/\d/.test(text) || text.trim().startsWith('-')) {
    ctx.font = sans(weight, size);
    const w = Math.min(maxWidth, ctx.measureText(text).width);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.fillText(fit(ctx, now, maxWidth), align === 'center' ? x - w / 2 : x, y);
    return w;
  }
  const chars = [...text];
  const flip = style === 'flip';
  const layout = (s: number) => {
    ctx.font = sans(weight, s);
    const digitW = Math.max(...'0123456789'.split('').map((d) => ctx.measureText(d).width));
    const cardW = digitW * 1.16;
    const gap = s * 0.06;
    const widths = chars.map((c) =>
      /\d/.test(c) ? (flip ? cardW + gap : digitW) : ctx.measureText(c).width + (flip ? gap : 0),
    );
    return { digitW, cardW, widths, total: widths.reduce((a, b) => a + b, 0) };
  };
  let l = layout(size);
  if (l.total > maxWidth) {
    size *= maxWidth / l.total;
    l = layout(size);
  }
  const { digitW, cardW, widths, total } = l;
  ctx.font = sans(weight, size);
  ctx.textAlign = 'center';
  const nDigits = chars.filter((c) => /\d/.test(c)).length;
  // Each digit's weight (1, 10, 100…), right to left; leading ones stay empty until reached.
  let place = nDigits;
  let shownYet = false;
  let cx = align === 'center' ? x - total / 2 : x;
  // Digits stand about 0.73 of the size above the baseline: cards and the rolling window
  // hug them, so the next digit doesn't show below.
  const top = y - size * (flip ? 0.88 : 0.8);
  const h = size * (flip ? 1.02 : 0.86);
  for (const [i, c] of chars.entries()) {
    const w = widths[i]!;
    if (!/\d/.test(c)) {
      // Commas and points before the first digit reached are faint (or, on cards, hidden).
      const faint = !shownYet && /[.,]/.test(c);
      if (!faint || !flip) {
        ctx.globalAlpha = faint ? LEADING_ALPHA : 1;
        ctx.fillStyle = t.ink;
        ctx.fillText(c, cx + (flip ? w - size * 0.06 : w) / 2, y);
        ctx.globalAlpha = 1;
      }
      cx += w;
      continue;
    }
    place--;
    const unit = 10 ** place;
    const whole = Math.floor(at / unit + 1e-9);
    const digit = whole % 10;
    const lower = at - whole * unit;
    // This digit turns while the digits after it go from 9… to 0….
    const turn = place === 0 ? lower : clamp(lower - (unit - 1), 0, 1);
    const finalDigit = Number(c);
    const leading = at < unit && finalDigit !== 0 && whole === 0;
    if (!leading || turn > 0) shownYet = true;
    const next = (digit + 1) % 10;
    const mid = cx + (flip ? cardW : digitW) / 2;
    if (flip) {
      const card = (from: number, to: number, d: number | null, squash = 1) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cx - 1, from, cardW + 2, to - from);
        ctx.clip();
        const midY = top + h / 2;
        ctx.translate(0, midY);
        ctx.scale(1, squash);
        ctx.translate(0, -midY);
        ctx.fillStyle = t.grid;
        rounded(ctx, cx, top, cardW, h, Math.min(14, size * 0.1));
        ctx.fill();
        if (d !== null) {
          ctx.fillStyle = t.ink;
          ctx.fillText(String(d), mid, y);
        }
        ctx.restore();
      };
      const midY = top + h / 2;
      const cur = leading ? null : digit;
      const nxt = leading && next === 0 ? null : next;
      if (turn <= 0) card(top, top + h, cur);
      else {
        // The next digit waits on the top half, the current one on the bottom; the flap
        // folds down over the middle.
        card(top, midY, nxt);
        card(midY, top + h, cur);
        if (turn < 0.5) card(top, midY, cur, 1 - turn * 2);
        else card(midY, top + h, nxt, turn * 2 - 1);
      }
      ctx.fillStyle = t.surface;
      hline(ctx, cx, cx + cardW, midY, Math.max(2, size * 0.015));
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 2, top, digitW + 4, h);
      ctx.clip();
      ctx.fillStyle = t.ink;
      const step = h;
      // Leading digits not reached yet show as faint zeros, like an odometer.
      ctx.globalAlpha = leading ? LEADING_ALPHA : 1;
      ctx.fillText(String(digit), mid, y - turn * step);
      ctx.globalAlpha = 1;
      if (turn > 0) ctx.fillText(String(next), mid, y + (1 - turn) * step);
      ctx.restore();
    }
    cx += w;
  }
  return total;
}

// ── Rank chart ─────────────────────────────────────────────────────────────

interface RankItem {
  label: string;
  image?: HTMLImageElement;
  color: string;
  /** Place at each moment (1 = first); null when not in the places shown. */
  places: (number | null)[];
  focus: boolean;
}

/**
 * Each row's place at each moment (number column). Typed places (1, 2, 3…, each once in a
 * column) are kept; any other numbers are ranked, biggest first.
 */
function rankItems(data: GraphData, look: GraphLook, t: Theme, pictures?: GraphPictures) {
  const scale = unitScale(look);
  const rows = data.rows.filter((r) => r.label.trim());
  const m = Math.min(data.series.length, MAX_COLUMNS);
  const values = rows.map((r) =>
    Array.from({ length: m }, (_, j) => parseValue(r.values[j] ?? '', scale)),
  );
  const columns = Array.from({ length: m }, (_, j) =>
    values.map((vs) => vs[j]).filter((v): v is number => v !== null && v !== undefined),
  );
  const typedPlaces =
    columns.some((c) => c.length) &&
    columns.every(
      (c) =>
        c.every((v) => Number.isInteger(v) && v >= 1 && v <= rows.length) &&
        new Set(c).size === c.length,
    );
  const places = values.map((vs) => vs.map(() => null as number | null));
  for (let j = 0; j < m; j++) {
    if (typedPlaces) values.forEach((vs, i) => (places[i]![j] = vs[j] ?? null));
    else {
      values
        .map((vs, i) => ({ v: vs[j] ?? null, i }))
        .filter((e): e is { v: number; i: number } => e.v !== null)
        .sort((a, b) => b.v - a.v)
        .forEach(({ i }, place) => (places[i]![j] = place + 1));
    }
  }
  const shown = Math.max(2, Math.min(look.barsShown, rows.length));
  const focus = look.highlight.trim();
  const items: RankItem[] = rows
    .map((r, i) => {
      const label = r.label.trim();
      const image = r.picture ? pictures?.get(r.picture) : undefined;
      return {
        label,
        image,
        focus: !!focus && label === focus,
        places: places[i]!.map((pl) => (pl !== null && pl <= shown ? pl : null)),
        color:
          focus && label !== focus
            ? t.muted
            : (look.posterColors && image && colorFromPicture(image, t)) ||
              (look.colorEach ? (t.series[i] ?? t.other) : t.series[look.color % t.series.length]!),
      };
    })
    .filter((it) => it.places.some((pl) => pl !== null));
  const moments = data.series.slice(0, m).map((s, j) => s.trim() || `#${j + 1}`);
  return { items, moments, shown };
}

/** Places over time as crossing lines: who climbed, who fell. */
function drawRank(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const { items, moments, shown: n } = rankItems(data, look, t, pictures);
  const m = moments.length;
  const last = m - 1;
  const labelRoom = 40;
  const rowH = (box.h - labelRoom) / n;
  const yOf = (place: number) => box.y + rowH * (place - 0.5);
  const numW = 48;
  const nameSize = clamp(rowH * 0.36, 15, 26);
  const anyPic = items.some((it) => it.image && it.places[last] !== null);
  const picH = anyPic ? clamp(rowH * 0.84, 24, 64) : 0;
  const picW = picH * 0.75;
  ctx.font = sans(600, nameSize);
  const ending = items.filter((it) => it.places[last] !== null);
  const widest = Math.max(0, ...ending.map((it) => ctx.measureText(it.label).width));
  const nameW = Math.min(box.w * 0.32, widest + (picW ? picW + 10 : 0) + 18);
  const colGuess = (box.w - numW - nameW) / Math.max(1, last);
  const r = clamp(Math.min(rowH * 0.3, colGuess * 0.26), 5, 18);
  const plot = { x: box.x + numW + r, w: box.w - numW - nameW - r * 2 - 8 };
  const xOf = (j: number) => (m === 1 ? plot.x + plot.w / 2 : plot.x + (plot.w * j) / last);
  const seq = look.growStyle === 'oneByOne';
  const reveal = seq ? g : easeInOut(g);
  const edge = plot.x + plot.w * reveal;

  // Places down the left, a faint line for each.
  ctx.font = sans(600, clamp(rowH * 0.34, 14, 24));
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let place = 1; place <= n; place++) {
    ctx.fillStyle = t.grid;
    hline(ctx, plot.x, plot.x + plot.w, yOf(place));
    ctx.fillStyle = t.ink2;
    ctx.fillText(String(place), box.x + numW - 14, yOf(place));
  }

  // Moments along the bottom, every few when crowded.
  ctx.font = sans(500, 20);
  const widestMoment = Math.max(...moments.map((s) => ctx.measureText(s).width), 1);
  const stepW = m > 1 ? plot.w / last : plot.w;
  const every = Math.max(1, Math.ceil((Math.min(widestMoment, 200) + 18) / stepW));
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let j = 0; j < m; j += every) {
    const text = fit(ctx, moments[j]!, Math.min(200, stepW * every - 12));
    const half = ctx.measureText(text).width / 2;
    ctx.fillText(text, clamp(xOf(j), box.x + half, box.x + box.w - half), box.y + n * rowH + 12);
  }

  // Lines, grown from the left: lower finishers first, so the leaders (and the highlighted
  // one) are drawn on top.
  const finish = (it: RankItem) => it.places[last] ?? n + 1;
  const order = [...items].sort(
    (a, b) => Number(a.focus) - Number(b.focus) || finish(b) - finish(a),
  );
  const lw = clamp(r * 0.55, 3, 8);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y - r - 4, edge - box.x + r + 2, box.h + r * 2);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const it of order) {
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.focus ? lw * 1.5 : lw;
    ctx.beginPath();
    let open = false;
    for (let j = 0; j < m; j++) {
      const pl = it.places[j];
      if (pl === null || pl === undefined) {
        open = false;
        continue;
      }
      const x = xOf(j);
      const y = yOf(pl);
      if (!open) ctx.moveTo(x, y);
      else {
        // An S-curve from the moment before.
        const px = xOf(j - 1);
        const py = yOf(it.places[j - 1]!);
        const mx = (px + x) / 2;
        ctx.bezierCurveTo(mx, py, mx, y, x, y);
      }
      open = true;
    }
    ctx.stroke();
  }
  // A dot at each moment, its place inside when there's room.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = sans(700, r * 1.05);
  for (const it of order) {
    it.places.forEach((pl, j) => {
      if (pl === null) return;
      const x = xOf(j);
      const y = yOf(pl);
      ctx.fillStyle = t.surface;
      ctx.beginPath();
      ctx.arc(x, y, r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = it.color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (r >= 12) {
        ctx.fillStyle = inkOn(it.color);
        ctx.fillText(String(pl), x, y + 1);
      }
    });
  }
  ctx.restore();

  // Names: at the right end for those still in, above the last dot for those that fell out.
  for (const it of items) {
    const end = it.places[last];
    if (end !== null && end !== undefined) {
      const a = clamp((reveal - 0.9) / 0.1, 0, 1);
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      let x = plot.x + plot.w + r + 10;
      const y = yOf(end);
      if (it.image) {
        const ph = Math.min(picH, rowH * 0.9);
        picture(ctx, it.image, x, y - ph / 2, ph * 0.75, ph);
      }
      if (picW) x += picW + 10;
      ctx.font = sans(it.focus ? 700 : 600, nameSize);
      ctx.fillStyle = it.focus || !look.highlight.trim() ? t.ink : t.ink2;
      ctx.textAlign = 'left';
      ctx.fillText(fit(ctx, it.label, box.x + box.w - x), x, y);
      ctx.globalAlpha = 1;
      continue;
    }
    let j = last;
    while (j >= 0 && it.places[j] === null) j--;
    if (j < 0 || xOf(j) > edge) continue;
    ctx.font = sans(500, clamp(nameSize * 0.7, 13, 18));
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    const room = Math.max(stepW - 8, 60);
    const text = fit(ctx, it.label, room);
    const half = ctx.measureText(text).width / 2;
    ctx.fillText(
      text,
      clamp(xOf(j), box.x + half, box.x + box.w - half),
      yOf(it.places[j]!) - r - 4,
    );
    ctx.textBaseline = 'middle';
  }
}

// ── World map ──────────────────────────────────────────────────────────────

interface World {
  width: number;
  height: number;
  countries: Array<{ name: string; path: string; x: number; y: number }>;
  /** Places too small for the outlines, drawn as dots. */
  points: Array<{ name: string; x: number; y: number }>;
}
let world: (World & { shapes: Path2D[] }) | null = null;
let worldLoad: Promise<void> | null = null;

/** Loads the country outlines (once, and only when a map is drawn). */
export function loadWorld(): Promise<void> {
  worldLoad ??= import('@/data/world.json')
    .then((m) => {
      const w = m.default as World;
      world = { ...w, shapes: w.countries.map((c) => new Path2D(c.path)) };
    })
    .catch(() => {
      worldLoad = null;
    });
  return worldLoad;
}

/** A place name made comparable: "U.S.A." → "usa", "Côte d'Ivoire" → "cote divoire". */
const placeKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');

const USA = 'United States of America';
const GULF = ['Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'];
/** Other names for places (and groups of them) as box office tables write them. */
const PLACE_NAMES: Record<string, string[]> = {
  usa: [USA],
  us: [USA],
  'united states': [USA],
  america: [USA],
  'north america': [USA, 'Canada'],
  'us and canada': [USA, 'Canada'],
  'usa and canada': [USA, 'Canada'],
  'us canada': [USA, 'Canada'],
  'usa canada': [USA, 'Canada'],
  uk: ['United Kingdom'],
  britain: ['United Kingdom'],
  'great britain': ['United Kingdom'],
  england: ['United Kingdom'],
  'uk and ireland': ['United Kingdom', 'Ireland'],
  'uk ireland': ['United Kingdom', 'Ireland'],
  uae: ['United Arab Emirates'],
  emirates: ['United Arab Emirates'],
  gcc: GULF,
  'gcc countries': GULF,
  gulf: GULF,
  'gulf countries': GULF,
  'middle east': GULF,
  korea: ['South Korea'],
  's korea': ['South Korea'],
  'republic of korea': ['South Korea'],
  'russian federation': ['Russia'],
  'czech republic': ['Czechia'],
  bosnia: ['Bosnia and Herz.'],
  'bosnia and herzegovina': ['Bosnia and Herz.'],
  drc: ['Dem. Rep. Congo'],
  'dr congo': ['Dem. Rep. Congo'],
  'democratic republic of the congo': ['Dem. Rep. Congo'],
  'central african republic': ['Central African Rep.'],
  'dominican republic': ['Dominican Rep.'],
  'south sudan': ['S. Sudan'],
  swaziland: ['eSwatini'],
  'north macedonia': ['Macedonia'],
  'ivory coast': ["Côte d'Ivoire"],
  'equatorial guinea': ['Eq. Guinea'],
  'solomon islands': ['Solomon Is.'],
  'falkland islands': ['Falkland Is.'],
  'western sahara': ['W. Sahara'],
  'east timor': ['Timor-Leste'],
  burma: ['Myanmar'],
  holland: ['Netherlands'],
  turkiye: ['Turkey'],
  'australia and new zealand': ['Australia', 'New Zealand'],
  'australia nz': ['Australia', 'New Zealand'],
  anz: ['Australia', 'New Zealand'],
  trinidad: ['Trinidad and Tobago'],
  macao: ['Macau'],
  hongkong: ['Hong Kong'],
  'mainland china': ['China'],
  scandinavia: ['Norway', 'Sweden', 'Denmark'],
};
/** Rows that are not a place: totals and leftovers. */
const NOT_A_PLACE =
  /^(grand )?total$|^worldwide$|^world$|^global$|^overseas$|^international$|^others?$|^rest of (the )?world$|^row$/;

let placeIndex: Map<string, { shapes: number[]; points: number[] }> | null = null;
function placeOf(label: string) {
  if (!world) return null;
  if (!placeIndex) {
    const index = new Map<string, { shapes: number[]; points: number[] }>();
    const byName = new Map<string, { shapes: number[]; points: number[] }>();
    world.countries.forEach((c, i) => byName.set(c.name, { shapes: [i], points: [] }));
    world.points.forEach((c, i) => byName.set(c.name, { shapes: [], points: [i] }));
    for (const [name, place] of byName) index.set(placeKey(name), place);
    for (const [alias, names] of Object.entries(PLACE_NAMES)) {
      const parts = names.map((n) => byName.get(n)).filter((p) => !!p);
      index.set(alias, {
        shapes: parts.flatMap((p) => p.shapes),
        points: parts.flatMap((p) => p.points),
      });
    }
    placeIndex = index;
  }
  return placeIndex.get(placeKey(label)) ?? null;
}

interface MapItem {
  label: string;
  value: number;
  shapes: number[];
  points: number[];
}

/** The map's places, biggest first (totals and "Others" left out). */
function mapItems(data: GraphData, look: GraphLook): MapItem[] {
  const scale = unitScale(look);
  return data.rows
    .map((r) => ({ label: r.label.trim(), value: parseValue(r.values[0] ?? '', scale) }))
    .filter(
      (r): r is { label: string; value: number } =>
        !!r.label && r.value !== null && r.value > 0 && !NOT_A_PLACE.test(placeKey(r.label)),
    )
    .map((r) => {
      const place = placeOf(r.label);
      return { ...r, shapes: place?.shapes ?? [], points: place?.points ?? [] };
    })
    .sort((a, b) => b.value - a.value);
}

/** Row names the map can't place (after loading its outlines). */
export async function unplacedNames(data: GraphData): Promise<string[]> {
  await loadWorld();
  if (!world) return [];
  return data.rows
    .map((r) => r.label.trim())
    .filter((l) => l && !NOT_A_PLACE.test(placeKey(l)) && !placeOf(l));
}

/**
 * Countries shaded by their number (one color, stronger for more), the top ones numbered, with
 * a ranked list beside or below.
 */
function drawMap(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  if (!world) {
    ctx.font = sans(500, 28);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Loading the map…', box.x + box.w / 2, box.y + box.h / 2);
    return;
  }
  const w = world;
  const items = mapItems(data, look);
  const n = items.length;
  const seq = look.growStyle === 'oneByOne';
  const color = t.series[look.color % t.series.length]!;
  const placed = items.filter((it) => it.shapes.length || it.points.length);
  const max = Math.max(1e-9, ...placed.map((it) => it.value));
  // One color, light to strong; square root so a few big places don't wash out the rest.
  const strength = (v: number) => 0.18 + 0.82 * Math.sqrt(v / max);
  const side = box.w / box.h > 1.5;
  const listW = side ? Math.min(400, box.w * 0.38) : box.w;
  const k = Math.min(
    (side ? box.w - listW - 32 : box.w) / w.width,
    (side ? box.h : box.h * 0.6) / w.height,
  );
  const mw = w.width * k;
  const mh = w.height * k;
  const mx = side ? box.x : box.x + (box.w - mw) / 2;
  const my = side ? box.y + (box.h - mh) / 2 : box.y;
  const grownOf = (i: number) => growOf(g, i, n, seq);

  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(k, k);
  ctx.fillStyle = t.grid;
  for (const s of w.shapes) ctx.fill(s);
  items.forEach((it, i) => {
    const a = strength(it.value) * grownOf(i);
    if (a <= 0 || !it.shapes.length) return;
    for (const si of it.shapes) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = t.surface;
      ctx.fill(w.shapes[si]!);
      ctx.globalAlpha = a;
      ctx.fillStyle = color;
      ctx.fill(w.shapes[si]!);
    }
  });
  ctx.globalAlpha = 1;
  ctx.strokeStyle = t.surface;
  ctx.lineWidth = 1 / k;
  ctx.lineJoin = 'round';
  for (const s of w.shapes) ctx.stroke(s);
  ctx.restore();

  // Small places as dots, only when they have a number.
  const dot = (x: number, y: number, a: number) => {
    ctx.fillStyle = t.surface;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  items.forEach((it, i) => {
    const a = strength(it.value) * grownOf(i);
    if (a > 0)
      for (const pi of it.points) dot(mx + w.points[pi]!.x * k, my + w.points[pi]!.y * k, a);
  });

  // The list: as many as fit, in two columns under the map when there are many.
  const rowH = 48;
  const listTop = side ? box.y : my + mh + 28;
  const listH = side ? box.h : box.y + box.h - listTop;
  const perColumn = Math.max(0, Math.floor(listH / rowH));
  const columns = !side && n > perColumn && box.w > 600 ? 2 : 1;
  const listed = items.slice(0, Math.min(10, perColumn * columns));
  const rowsUsed = Math.ceil(listed.length / columns);
  const startY = side ? box.y + (box.h - rowsUsed * rowH) / 2 : listTop;
  const colW = (side ? listW : box.w) / columns;
  const listX = side ? box.x + box.w - listW : box.x;

  // Numbered badges on the map for the listed places, nudged up when they'd overlap.
  const badges: Array<[number, number]> = [];
  const badgeR = 14;
  listed.forEach((it, i) => {
    let x: number;
    let y: number;
    if (it.shapes.length) {
      const c = w.countries[it.shapes[0]!]!;
      [x, y] = [mx + c.x * k, my + c.y * k];
    } else if (it.points.length) {
      const c = w.points[it.points[0]!]!;
      [x, y] = [mx + c.x * k, my + c.y * k - badgeR - 6];
    } else return;
    for (
      let tries = 0;
      tries < 6 && badges.some(([bx, by]) => Math.hypot(bx - x, by - y) < badgeR * 2 + 2);
      tries++
    ) {
      y -= badgeR * 1.6;
    }
    badges.push([x, y]);
    const a = seq ? clamp((grownOf(i) - 0.6) / 0.4, 0, 1) : fadeIn(g);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    badge(ctx, t, i + 1, x, y, badgeR);
    ctx.globalAlpha = 1;
  });

  // Less → more key, in the empty ocean at the map's bottom left.
  if (placed.length > 1 && fadeIn(g) > 0) {
    ctx.globalAlpha = fadeIn(g);
    ctx.font = sans(500, 18);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const ky = my + mh - 16;
    let kx = mx + 4;
    ctx.fillStyle = t.ink2;
    ctx.fillText('Less', kx, ky);
    kx += ctx.measureText('Less').width + 10;
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = t.surface;
      ctx.fillRect(kx, ky - 9, 18, 18);
      ctx.globalAlpha = fadeIn(g) * (0.18 + 0.82 * (s / 4));
      ctx.fillStyle = color;
      ctx.fillRect(kx, ky - 9, 18, 18);
      ctx.globalAlpha = fadeIn(g);
      kx += 22;
    }
    ctx.fillStyle = t.ink2;
    ctx.fillText('More', kx + 6, ky);
    ctx.globalAlpha = 1;
  }

  const big = items[0]?.value ?? 1;
  listed.forEach((it, i) => {
    const grown = grownOf(i);
    if (grown <= 0) return;
    const col = Math.floor(i / rowsUsed);
    const x = listX + col * colW;
    const y = startY + (i % rowsUsed) * rowH + rowH / 2 - 6;
    const right = x + colW - (columns > 1 && col === 0 ? 28 : 0);
    ctx.globalAlpha = clamp(grown * 2, 0, 1);
    badge(ctx, t, i + 1, x + badgeR, y, badgeR);
    ctx.font = sans(700, 24);
    const value = formatValue(it.value * grown, look);
    const valueW = ctx.measureText(formatValue(it.value, look)).width;
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, right, y);
    ctx.font = sans(600, 24);
    ctx.textAlign = 'left';
    const nameX = x + badgeR * 2 + 12;
    ctx.fillText(fit(ctx, it.label, right - valueW - 16 - nameX), nameX, y);
    // A thin bar for its size, in the map's color.
    ctx.fillStyle = t.grid;
    rounded(ctx, nameX, y + 20, right - nameX, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = color;
    rounded(ctx, nameX, y + 20, Math.max(5, (right - nameX) * (it.value / big) * grown), 5, 2.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

/** A numbered circle (the map's top places). */
function badge(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  n: number,
  x: number,
  y: number,
  r: number,
) {
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.surface;
  ctx.font = sans(700, r * 1.15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y + 1);
}

// ── Countdown ──────────────────────────────────────────────────────────────

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Days from today to the release date (the first row gives the name and picture). */
function countdownOf(data: GraphData, look: GraphLook, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(look.releaseDate.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((date.getTime() - start.getTime()) / 86_400_000);
  const row = data.rows.find((r) => r.label.trim() || r.picture);
  return { label: row?.label.trim() ?? '', picture: row?.picture, days, date };
}

const dateText = (d: Date) =>
  `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

/** Days to a release, big, with its picture: counts down in the video. */
function drawCountdown(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const c = countdownOf(data, look)!;
  const img = c.picture ? pictures?.get(c.picture) : undefined;
  const out = c.days <= 0;
  const size = Math.min(out ? 150 : 230, box.h * 0.26);
  const wordSize = clamp(size * 0.2, 24, 40);
  const lineSize = clamp(size * 0.15, 20, 30);
  const textH = size * 1.2 + 24 + wordSize * 1.4 + lineSize * 1.5 + (c.label ? lineSize * 1.5 : 0);
  const picH = img ? Math.min(box.h - textH - 40, 640) : 0;
  const picW = picH * 0.75;
  let y = box.y + Math.max(0, (box.h - textH - (picH > 0 ? picH + 40 : 0)) / 2);
  const cx = box.x + box.w / 2;
  if (img && picH > 0) {
    picture(ctx, img, cx - picW / 2, y, picW, picH);
    y += picH + 40;
  }
  if (out) {
    ctx.font = sans(800, size);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const text = c.days === 0 ? 'OUT TODAY' : 'OUT NOW';
    ctx.globalAlpha = clamp(g * 3, 0, 1);
    ctx.fillText(fit(ctx, text, box.w), cx, y + size * 0.92);
    ctx.globalAlpha = 1;
  } else {
    // Counts down to the days left, from a little more (as many digits).
    const final = String(c.days);
    const top = 10 ** final.length - 1;
    const from = Math.min(top, c.days + clamp(Math.round(c.days * 0.5), 5, 30));
    const now = from - (from - c.days) * easeOut(g);
    drawDigits(
      ctx,
      t,
      final,
      String(Math.round(now)),
      now,
      look.countStyle,
      cx,
      y + size * 0.92,
      size,
      800,
      'center',
      box.w,
    );
  }
  y += size * 1.2 + 24;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = sans(800, wordSize);
  const word = out
    ? c.days === 0
      ? 'IN CINEMAS NOW'
      : `RELEASED ${-c.days} DAY${c.days === -1 ? '' : 'S'} AGO`
    : c.days === 1
      ? 'DAY TO GO'
      : 'DAYS TO GO';
  ctx.fillStyle = t.ink;
  ctx.fillText(fit(ctx, word, box.w), cx, y);
  y += wordSize * 1.4;
  ctx.font = sans(500, lineSize);
  ctx.fillStyle = t.ink2;
  ctx.fillText(fit(ctx, dateText(c.date), box.w), cx, y);
  y += lineSize * 1.5;
  if (c.label) {
    ctx.font = sans(600, lineSize);
    ctx.fillStyle = t.ink2;
    ctx.fillText(fit(ctx, c.label, box.w), cx, y);
  }
}

// ── Videos ─────────────────────────────────────────────────────────────────

/** Grow video: a moment before it starts, and held on the finished chart. */
const GROW_LEAD = 0.3;
/** Video: the intro card's length (when there is one). */
const INTRO_SECONDS = 1.8;
const INTRO_FADE = 0.4;

/** Items a still chart grows in: its bars, columns or points, or a pie's slices. */
export function growItems(data: GraphData, look: GraphLook): number {
  const t = THEMES[look.theme];
  if (isSingle(look.type)) return 1;
  if (look.type === 'rank') return Math.max(1, rankItems(data, look, t).moments.length);
  if (look.type === 'map') return mapItems(data, look).length;
  if (look.type === 'table') return tableShown(tableItems(data, look), look).length;
  if (look.type === 'score') return scoreItems(data).length;
  if (look.type === 'verdict') return verdictItems(data, look).length;
  if (look.type === 'calendar') return calendarDays(data, look).length;
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;
  if (look.type === 'treemap') return blocksOf(still, look, t).length;
  return look.type === 'pie' || look.type === 'donut'
    ? slicesOf(still, look, t).length
    : prepare(still, look, t).labels.length;
}

/** Seconds a still chart takes to grow in. */
export const growTime = (data: GraphData, look: GraphLook) =>
  look.growStyle === 'oneByOne' && !isSingle(look.type)
    ? Math.max(0.5, growItems(data, look) * look.itemSeconds)
    : look.growSeconds;

const introTime = (look: GraphLook) => (look.intro.trim() ? INTRO_SECONDS : 0);

/** Length in seconds of the chart's video: a race, or the chart growing in. */
export const videoDuration = (data: GraphData, look: GraphLook) =>
  introTime(look) +
  (isTimeline(look.type)
    ? raceDuration(data, look)
    : GROW_LEAD + growTime(data, look) + holdOf(look));

/**
 * Draws the chart at `scale` (1 = 1080 wide), `at` seconds into its video: a race at that
 * moment, any other chart grown in that far. Left out: the finished chart (a race's end).
 * `pictures`: the rows' pictures, loaded (see loadGraphPictures); missing ones are left out.
 * `transparent`: no background color or picture (a PNG to put over a video).
 */
export function drawGraph(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  scale: number,
  at?: number,
  pictures?: GraphPictures,
  transparent = false,
): void {
  const intro = introTime(look);
  if (at === undefined || intro === 0) {
    return drawChart(ctx, data, look, scale, at, pictures, transparent);
  }
  if (at >= intro) return drawChart(ctx, data, look, scale, at - intro, pictures);
  // The intro card, fading into the chart's first frame.
  drawChart(ctx, data, look, scale, 0, pictures);
  const t = THEMES[look.theme];
  const W = GRAPH_WIDTH;
  const H = SHAPE_HEIGHT[look.shape];
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = clamp((intro - at) / INTRO_FADE, 0, 1);
  ctx.fillStyle = t.surface;
  ctx.fillRect(0, 0, W, H);
  const size = look.shape === 'wide' ? 64 : 84;
  ctx.font = toCssFont(getFont(look.fontId), size);
  const lines = wrap(ctx, look.intro.trim(), W - 160, 4);
  const lineH = size * 1.2;
  // Rises a little as it appears.
  const rise = (1 - easeOut(clamp(at / 0.5, 0, 1))) * 24;
  let y = (H - lines.length * lineH) / 2 + rise;
  ctx.fillStyle = t.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const line of lines) {
    ctx.fillText(line, W / 2, y);
    y += lineH;
  }
  // A short bar in the chart's color under the text.
  ctx.fillStyle = t.series[look.color % t.series.length]!;
  rounded(ctx, W / 2 - 40, y + 20, 80, 8, 4);
  ctx.fill();
  ctx.restore();
}

/**
 * The background picture: covering the chart, blurred, under the background color so the
 * chart stays readable (only `backgroundStrength` of the picture shows through).
 */
function drawBackground(
  ctx: CanvasRenderingContext2D,
  look: GraphLook,
  t: Theme,
  W: number,
  H: number,
  scale: number,
  pictures?: GraphPictures,
) {
  const img = look.background ? pictures?.get(look.background) : undefined;
  if (!img) return;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  // A little larger than the chart, so the blur doesn't fade at the edges.
  const s = Math.max(W / iw, H / ih) * 1.12;
  ctx.save();
  ctx.filter = `blur(${Math.round(18 * scale)}px)`;
  ctx.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s);
  ctx.filter = 'none';
  ctx.globalAlpha = 1 - clamp(look.backgroundStrength, 0, 0.6);
  ctx.fillStyle = t.surface;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** The chart itself (see drawGraph), `at` seconds into its own part of the video. */
function drawChart(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  scale: number,
  at?: number,
  pictures?: GraphPictures,
  transparent = false,
): void {
  const grow =
    at === undefined || isTimeline(look.type)
      ? 1
      : clamp((at - GROW_LEAD) / growTime(data, look), 0, 1);
  const t = THEMES[look.theme];
  const W = GRAPH_WIDTH;
  const H = SHAPE_HEIGHT[look.shape];
  const wide = look.shape === 'wide';
  const story = look.shape === 'story';
  const pad = wide ? 44 : 64;

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (!transparent) {
    ctx.fillStyle = t.surface;
    ctx.fillRect(0, 0, W, H);
    drawBackground(ctx, look, t, W, H, scale, pictures);
  }

  // 9:16: clear of the app's buttons and captions over the top and bottom of a Reel.
  let y = story ? 200 : pad;
  const inner = W - pad * 2;

  // A turned table's rows are the colors, with no bar of their own for a picture: one
  // row's picture goes beside the title, several rows' pictures in the color key.
  const turnsRows = !readsAsIs(look.type) && stillAcross(data, look) === 'columns';
  const rowImages = turnsRows
    ? data.rows.slice(0, MAX_SERIES).map((r) => (r.picture ? pictures?.get(r.picture) : undefined))
    : [];
  const headImage = rowImages.length === 1 ? rowImages[0] : undefined;
  const headH = headImage ? (wide ? 120 : story ? 230 : 170) : 0;
  const headW = headH * 0.75;
  const headTop = y;
  // Right edge of the header's text.
  const headRight = W - pad - (headImage ? headW + 28 : 0);
  if (headImage) picture(ctx, headImage, W - pad - headW, headTop, headW, headH);
  if (look.title.trim()) {
    const size = wide ? 48 : 60;
    ctx.font = toCssFont(getFont(look.fontId), size);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrap(ctx, look.title.trim(), headRight - pad, wide ? 1 : 2)) {
      ctx.fillText(line, pad, y);
      y += size * 1.18;
    }
    y += 6;
  }
  if (look.subtitle.trim()) {
    const size = wide ? 24 : 28;
    ctx.font = sans(500, size);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrap(ctx, look.subtitle.trim(), headRight - pad, wide ? 1 : 2)) {
      ctx.fillText(line, pad, y);
      y += size * 1.3;
    }
  }

  const pie = look.type === 'pie' || look.type === 'donut';
  const race = isTimeline(look.type);
  const counter = isSingle(look.type);
  const table = look.type === 'table';
  const versus = look.type === 'versus';
  const score = look.type === 'score';
  const treemap = look.type === 'treemap';
  const verdict = look.type === 'verdict';
  const calendar = look.type === 'calendar';
  const rank = look.type === 'rank';
  const map = look.type === 'map';
  // Still charts may turn the table (a race, a counter and a table read it as it is).
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;
  const p = prepare(still, look, t, pictures);
  const bars = look.type === 'bar' || look.type === 'column';
  const behind = bars && layoutOf(p, look) === 'behind';
  // Behind: the first number column in front of the second (the rest aren't drawn).
  if (behind) p.series = p.series.slice(0, 2);
  // Side by side or stacked only make sense for bars and columns.
  if (!bars && look.multi !== 'grouped') look = { ...look, multi: 'grouped' };
  const slices = pie
    ? slicesOf(still, look, t, pictures)
    : treemap
      ? blocksOf(still, look, t, pictures)
      : [];
  // Turned: each row is a color, from its picture when asked.
  if (look.posterColors) {
    p.series.forEach((s, j) => {
      const img = rowImages[j];
      const c = img && colorFromPicture(img, t);
      if (c) s.color = c;
    });
  }

  // Total: of each series (as typed, before adding up), counting up as the chart grows.
  if (look.showTotal && !race && !counter && !table && !score && !verdict && !rank) {
    const totals: Array<[string, number]> =
      pie || treemap
        ? [['', slices.reduce((n, s) => n + s.value, 0)]]
        : p.series.length === 1
          ? [['', p.series[0]!.total]]
          : p.series.map((s) => [s.name, s.total]);
    // So far: one by one, the items grown in; together, counting up with them.
    const oneByOne = look.growStyle === 'oneByOne' && grow < 1;
    const totalSoFar = (v: number, i: number) => {
      if (!oneByOne) return v * easeInOut(grow);
      const items = pie || treemap ? slices.map((s) => s.value) : (p.series[i]?.typed ?? []);
      const n = items.length;
      return items.reduce<number>((sum, x, j) => sum + (x ?? 0) * growOf(grow, j, n, true), 0);
    };
    if (totals.some(([, v]) => v !== 0)) {
      y += 8;
      const size = wide ? 30 : 36;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      let x = pad;
      const base = y + size * 0.85;
      const put = (text: string, color: string, font: string, after: number) => {
        ctx.font = font;
        if (x >= headRight) return;
        const shown = fit(ctx, text, headRight - x);
        ctx.fillStyle = color;
        ctx.fillText(shown, x, base);
        x += ctx.measureText(shown).width + after;
      };
      put('Total', t.ink2, sans(500, size * 0.75), 14);
      totals.forEach(([name, v], i) => {
        if (name) put(name, t.ink2, sans(500, size * 0.75), 10);
        const after = i < totals.length - 1 ? 28 : 0;
        if (look.countStyle === 'count' || v <= 0 || x >= headRight) {
          put(formatValue(totalSoFar(v, i), look), t.ink, sans(700, size), after);
          return;
        }
        // Rolling like an odometer (cards would be too small here).
        const final = formatValue(v, look);
        const soFar = totalSoFar(v, i);
        x +=
          drawDigits(
            ctx,
            t,
            final,
            formatValue(soFar, look),
            digitsAt(final, soFar / v),
            'roll',
            x,
            base,
            size,
            700,
            'left',
            headRight - x,
          ) + after;
      });
      y += size * 1.15;
    }
  }

  // A note with nowhere better to go (pie, race, nothing highlighted): under the title.
  const note = look.note.trim();
  if (
    note &&
    (pie ||
      race ||
      table ||
      versus ||
      score ||
      treemap ||
      verdict ||
      calendar ||
      rank ||
      map ||
      p.focus < 0)
  ) {
    y += 14;
    ctx.globalAlpha = at === undefined ? 1 : fadeIn(grow);
    pill(ctx, t, note, pad, y + PILL_H / 2, headRight - pad);
    ctx.globalAlpha = 1;
    y += PILL_H;
  }

  // Captions: a line for the item growing now (or the race's moment), in the video only.
  // The row is kept in the picture too, so pressing play doesn't move the chart.
  const raceStep = race ? (at === undefined ? raceSteps(data) - 1 : raceStepAt(at, data, look)) : 0;
  // A table comes in from the bottom up.
  const names =
    race || rank
      ? data.series
      : map
        ? mapItems(data, look).map((it) => it.label)
        : pie || treemap
          ? slices.map((s) => s.label)
          : table
            ? tableShown(tableItems(data, look), look)
                .map((it) => it.label)
                .reverse()
            : p.labels;
  const captionOf = (name: string | undefined) => (name ? look.captions[name.trim()]?.trim() : '');
  if (!counter && names.some((name) => captionOf(name))) {
    y += 14;
    let caption = '';
    if (at !== undefined) {
      const i = race
        ? Math.round(raceStep)
        : rank
          ? Math.min(names.length - 1, Math.round(easeInOut(grow) * (names.length - 1)))
          : Math.min(names.length - 1, Math.floor(grow * names.length));
      caption = captionOf(names[i]) ?? '';
    }
    if (caption) pill(ctx, t, caption, pad, y + PILL_H / 2, headRight - pad);
    y += PILL_H;
  }
  if (headImage) y = Math.max(y, headTop + headH);
  y += wide ? 20 : 32;

  // Legend: only with two or more series (a single one is named by the title).
  const legend =
    !pie &&
    !race &&
    !counter &&
    !table &&
    !versus &&
    !score &&
    !treemap &&
    !verdict &&
    !calendar &&
    !rank &&
    !map;
  if (legend && p.series.length > 1) {
    ctx.font = sans(500, 24);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    let x = pad;
    for (const [j, s] of p.series.entries()) {
      const img = rowImages[j];
      const picW = img ? 32 : 0;
      const w = 20 + 10 + picW + ctx.measureText(s.name).width;
      if (x > pad && x + w > W - pad) {
        x = pad;
        y += 36;
      }
      ctx.fillStyle = s.color;
      ctx.globalAlpha = behind && j === 1 ? BEHIND_ALPHA : 1;
      swatch(ctx, x, y + 4);
      ctx.globalAlpha = 1;
      if (img) picture(ctx, img, x + 28, y - 2, 24, 32);
      ctx.fillStyle = t.ink2;
      ctx.fillText(fit(ctx, s.name, W - pad - x - 30 - picW), x + 30 + picW, y + 15);
      x += w + 32;
    }
    y += 36 + (wide ? 12 : 20);
  }

  let bottom = H - (story ? 280 : pad);
  if (look.source.trim()) {
    ctx.font = sans(400, 22);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(fit(ctx, look.source.trim(), inner), pad, bottom);
    bottom -= 22 + (wide ? 18 : 28);
  }

  const box: Box = { x: pad, y, w: inner, h: Math.max(60, bottom - y) };
  const target = targetOf(look);
  const countdown = look.type === 'countdown';
  const hasData = countdown
    ? true
    : rank
      ? rankItems(data, look, t).items.length > 0
      : map
        ? mapItems(data, look).length > 0
        : pie || treemap
          ? slices.length > 0
          : score
            ? scoreItems(data).length > 0
            : verdict
              ? verdictItems(data, look).length > 0
              : calendar
                ? calendarDays(data, look).some((d) => d.value !== null)
                : counter
                  ? counterOf(data, look) !== null
                  : race
                    ? data.rows.some((r) => r.values.some((v) => parseValue(v) !== null))
                    : table
                      ? tableItems(data, look).length > 0
                      : p.labels.length > 0 &&
                        p.series.some((s) => s.values.some((v) => v !== null));
  const missing = countdown
    ? countdownOf(data, look)
      ? ''
      : 'Pick the release date in the Chart tab'
    : !hasData
      ? verdict
        ? 'Type each film’s budget and collection (two number columns)'
        : pie
          ? 'Add numbers above zero in the Data tab'
          : 'Add names and numbers in the Data tab'
      : look.type === 'ring' && (target === null || target <= 0)
        ? 'Set a target in the Chart tab, e.g. 1000'
        : versus && p.series.length < 2
          ? 'Head-to-head needs two rows or two number columns'
          : rank && data.series.length < 2
            ? 'Add two or more number columns (Week 1, Week 2…)'
            : '';

  if (missing) {
    ctx.font = sans(500, 28);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, missing, inner), W / 2, box.y + box.h / 2);
  } else if (look.type === 'linerace') drawLineRace(ctx, data, look, t, box, raceStep, pictures);
  else if (race) drawRace(ctx, data, look, t, box, raceStep, pictures);
  else if (verdict) drawVerdict(ctx, data, look, t, box, grow, pictures);
  else if (calendar) drawCalendar(ctx, data, look, t, box, grow);
  else if (score) drawScore(ctx, data, look, t, box, grow, pictures);
  else if (treemap) drawTreemap(ctx, slices, look, t, box, grow);
  else if (countdown) drawCountdown(ctx, data, look, t, box, grow, pictures);
  else if (rank) drawRank(ctx, data, look, t, box, grow, pictures);
  else if (map) drawMap(ctx, data, look, t, box, grow);
  else if (look.type === 'ring') drawRing(ctx, data, look, t, box, grow, pictures);
  else if (counter) drawCounter(ctx, data, look, t, box, grow, pictures);
  else if (table) drawTable(ctx, data, look, t, box, grow, pictures);
  else if (versus) drawVersus(ctx, p, look, t, box, grow, rowImages);
  else if (look.type === 'bar') drawBars(ctx, p, look, t, box, grow);
  else if (look.type === 'column') drawColumns(ctx, p, look, t, box, grow);
  else if (look.type === 'line') {
    drawLines(ctx, p, look, t, box, grow, rowImages.length > 1 ? rowImages : []);
  } else drawPie(ctx, slices, look, t, box, look.type === 'donut', grow);

  ctx.restore();
}

// ── Notes and post text from the numbers ──────────────────────────────────

/** What the items are called, from their names: "day", "week", "episode" or none. */
function unitOfItems(labels: string[]): string {
  for (const word of ['day', 'week', 'episode', 'month', 'match']) {
    const re = new RegExp(`^${word === 'episode' ? '(episode|ep)' : word}\\b`, 'i');
    if (labels.length && labels.filter((l) => re.test(l)).length >= labels.length / 2) {
      return word;
    }
  }
  return '';
}

/** Round numbers worth a note: 1, 2, 5, 10, 25, 50, 100, 200, 250, 500, 1,000… */
function milestonesUpTo(n: number): number[] {
  const out: number[] = [];
  for (let p = 1; p <= n * 10; p *= 10) {
    for (const m of [1, 2, 2.5, 5]) if (m * p <= n) out.push(m * p);
  }
  return out;
}

/**
 * Notes worked out from the numbers, by item name: the best one, the lowest, and the
 * item where the running total crossed a round number ("Crossed ₹100 Cr").
 */
export function autoNotes(data: GraphData, look: GraphLook): Record<string, string> {
  const t = THEMES[look.theme];
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;
  const p = prepare(still, look, t);
  const s = p.series[0];
  const notes: Record<string, string> = {};
  if (!s) return notes;
  const values = s.typed;
  const known = values.map((v, i) => [v, i] as const).filter(([v]) => v !== null) as Array<
    [number, number]
  >;
  if (known.length < 2) return notes;
  const unit = unitOfItems(p.labels);
  const name = (i: number) => p.labels[i]!;
  const best = known.reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  notes[name(best)] = unit === 'episode' ? 'Top episode' : unit ? `Best ${unit}` : 'Highest';
  // Running total past a round number (not for shares like %).
  if (!look.suffix.includes('%') && known.every(([v]) => v >= 0)) {
    let sum = 0;
    const running = values.map((v) => (sum += v ?? 0));
    const total = running[running.length - 1]!;
    const marks = milestonesUpTo(total).filter((m) => m >= total * 0.3 && m > values[0]!);
    const mark = marks[marks.length - 1];
    if (mark !== undefined) {
      const at = running.findIndex((r) => r >= mark);
      if (at > 0 && !notes[name(at)]) notes[name(at)] = `Crossed ${formatValue(mark, look)}`;
    }
  }
  if (known.length >= 4) {
    const low = known.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
    if (!notes[name(low)]) notes[name(low)] = unit ? `Lowest ${unit}` : 'Lowest';
  }
  return notes;
}

/** "▲ 23%" from the item before, as text. */
const changeText = (now: number, before: number | null | undefined) => {
  if (before === null || before === undefined || before === 0) return '';
  const pct = ((now - before) / Math.abs(before)) * 100;
  const abs = Math.abs(pct);
  return ` (${pct >= 0 ? '▲' : '▼'} ${abs.toFixed(abs < 10 ? 1 : 0).replace(/\.0$/, '')}%)`;
};

/**
 * A caption for the post, from the chart's numbers: the title, then the few facts worth
 * saying (the total, the best one, the latest change, the top three, the verdicts…).
 */
export function postText(data: GraphData, look: GraphLook): string {
  const t = THEMES[look.theme];
  const lines: string[] = [];
  const title = look.title.trim();
  if (title) lines.push(title);
  const fmt = (v: number) => formatValue(v, look);
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;

  if (isTimeline(look.type)) {
    const items = raceItems(data, look, t);
    const lastStep = raceSteps(data) - 1;
    const ranked = items
      .map((it) => ({ label: it.label, value: raceValue(it, lastStep) }))
      .sort((a, b) => b.value - a.value);
    const moment = data.series[lastStep]?.trim();
    ranked.slice(0, 3).forEach((it, i) => lines.push(`${i + 1}. ${it.label}: ${fmt(it.value)}`));
    if (moment && ranked[0]) lines.push(`${ranked[0].label} leads after ${moment}.`);
  } else if (look.type === 'countdown') {
    const c = countdownOf(data, look);
    if (c) lines.push(countdownLine(c));
  } else if (look.type === 'rank') {
    const { items, moments } = rankItems(data, look, t);
    const last = moments.length - 1;
    const final = items
      .filter((it) => it.places[last] !== null)
      .sort((a, b) => a.places[last]! - b.places[last]!);
    final.slice(0, 3).forEach((it) => lines.push(`${it.places[last]}. ${it.label}`));
    const climb = biggestClimb(items, last);
    if (climb) {
      lines.push(
        `Biggest climb: ${climb.item.label}, #${climb.from} → #${climb.to} (${moments[last]})`,
      );
    }
  } else if (look.type === 'map') {
    const items = mapItems(data, look);
    items.slice(0, 3).forEach((it, i) => lines.push(`${i + 1}. ${it.label}: ${fmt(it.value)}`));
    if (look.showTotal && items.length > 1) {
      lines.push(`Total: ${fmt(items.reduce((a, it) => a + it.value, 0))}`);
    }
  } else if (look.type === 'counter' || look.type === 'ring') {
    const c = counterOf(data, look);
    const target = targetOf(look);
    if (c) {
      const share =
        look.type === 'ring' && target
          ? ` (${Math.round((c.value / target) * 100)}% of ${look.targetLabel.trim() || fmt(target)})`
          : '';
      lines.push(`${c.label ? `${c.label}: ` : ''}${fmt(c.value)}${share}`);
    }
  } else if (look.type === 'table') {
    tableShown(tableItems(data, look), look)
      .slice(0, 5)
      .forEach((it, i) =>
        lines.push(
          `${i + 1}. ${it.label}: ${fmt(it.value)}${it.move && it.move !== '–' ? ` ${it.move}` : ''}`,
        ),
      );
  } else if (look.type === 'score') {
    const items = scoreItems(data);
    if (items.length) {
      const avg = items.reduce((a, it) => a + it.value, 0) / items.length;
      lines.push(`Overall: ${scoreText(avg)}/${scoreText(look.scoreMax)}`);
      lines.push(items.map((it) => `${it.label} ${scoreText(it.value)}`).join(' · '));
    }
  } else if (look.type === 'verdict') {
    for (const it of verdictItems(data, look)) {
      lines.push(
        `${it.label}: ${fmt(it.gross)} on a ${fmt(it.budget)} budget, ${it.verdict} (${ratioText(it.ratio)})`,
      );
    }
  } else if (isShare(look.type)) {
    const parts = look.type === 'treemap' ? blocksOf(still, look, t) : slicesOf(still, look, t);
    const total = parts.reduce((a, b) => a + b.value, 0) || 1;
    parts
      .slice(0, 3)
      .forEach((s) =>
        lines.push(`${s.label}: ${fmt(s.value)} (${Math.round((s.value / total) * 100)}%)`),
      );
    if (look.showTotal) lines.push(`Total: ${fmt(total)}`);
  } else {
    const p = prepare(still, look, t);
    if (look.type === 'calendar') {
      const days = calendarDays(data, look).filter((d) => d.value !== null);
      const best = days.reduce<(typeof days)[number] | null>(
        (b, d) => (!b || d.value! > b.value! ? d : b),
        null,
      );
      const total = days.reduce((a, d) => a + d.value!, 0);
      if (days.length) lines.push(`Total: ${fmt(total)} over ${days.length} days`);
      if (best)
        lines.push(
          `Best day: ${best.date.getDate()} ${MONTH_NAMES[best.date.getMonth()]}, ${fmt(best.value!)}`,
        );
    } else if (p.series.length > 1) {
      // Several colors: each one's total, biggest first.
      [...p.series]
        .sort((a, b) => b.total - a.total)
        .forEach((s) => lines.push(`${s.name}: ${fmt(s.total)}`));
    } else if (p.series[0]) {
      const typed = p.series[0].typed;
      const known = typed.map((v, i) => [v, i] as const).filter(([v]) => v !== null) as Array<
        [number, number]
      >;
      const unit = unitOfItems(p.labels);
      if (known.length > 1 && !look.suffix.includes('%')) {
        lines.push(`Total: ${fmt(known.reduce((a, [v]) => a + v, 0))}`);
      }
      if (known.length > 1) {
        const [bv, bi] = known.reduce((a, b) => (b[0] > a[0] ? b : a));
        lines.push(
          `${unit ? `Best ${unit}` : 'Highest'}: ${p.labels[bi]}, ${fmt(bv)}${changeText(bv, typed[bi - 1])}`,
        );
      }
      if (unit && known.length > 1) {
        const [lv, li] = known[known.length - 1]!;
        if (li !== known.reduce((a, b) => (b[0] > a[0] ? b : a))[1]) {
          lines.push(`Latest: ${p.labels[li]}, ${fmt(lv)}${changeText(lv, typed[li - 1])}`);
        }
      }
    }
  }
  const source = look.source.trim();
  if (source) lines.push(source);
  return lines.join('\n');
}

/** "12 days to go: Film (Friday, 25 December 2026)", or out now. */
function countdownLine(c: NonNullable<ReturnType<typeof countdownOf>>): string {
  const name = c.label ? `${c.label} ` : '';
  if (c.days < 0) return `${name}released ${-c.days} day${c.days === -1 ? '' : 's'} ago`.trim();
  if (c.days === 0) return `${name}is out today`.trim();
  return `${c.days} day${c.days === 1 ? '' : 's'} to go${c.label ? `: ${c.label}` : ''} (${dateText(c.date)})`;
}

/** The item that gained the most places from its first place to its last. */
function biggestClimb(items: RankItem[], last: number) {
  let best: { item: RankItem; from: number; to: number } | null = null;
  for (const it of items) {
    const from = it.places.find((pl) => pl !== null);
    const to = it.places[last];
    if (from === undefined || from === null || to === null || to === undefined) continue;
    if (from - to > 0 && (!best || from - to > best.from - best.to)) best = { item: it, from, to };
  }
  return best;
}

const KIND_NAME: Record<GraphType, string> = {
  bar: 'Bar chart',
  column: 'Column chart',
  line: 'Line chart',
  pie: 'Pie chart',
  donut: 'Donut chart',
  race: 'Bar chart race',
  linerace: 'Line chart race',
  counter: 'A big number',
  table: 'Ranked table',
  versus: 'Head-to-head bar chart',
  ring: 'Progress ring',
  score: 'Score card',
  treemap: 'Share blocks',
  verdict: 'Budget versus collection chart',
  calendar: 'Calendar of daily numbers',
  rank: 'Rank chart',
  map: 'World map',
  countdown: 'Countdown',
};

/**
 * A description of the picture for people who can't see it (the alt text box on X and
 * Instagram): what kind of chart, its title, and its numbers in words.
 */
export function altText(data: GraphData, look: GraphLook): string {
  const t = THEMES[look.theme];
  const fmt = (v: number) => formatValue(v, look);
  const title = look.title.trim();
  const subtitle = look.subtitle.trim();
  const parts: string[] = [
    `${KIND_NAME[look.type]}${title ? `: ${title}` : ''}.${subtitle ? ` ${subtitle}.` : ''}`,
  ];
  const list = (items: string[], most = 12) =>
    items.slice(0, most).join('; ') +
    (items.length > most ? `; and ${items.length - most} more` : '');
  const still =
    !readsAsIs(look.type) && stillAcross(data, look) === 'columns' ? turned(data) : data;

  if (look.type === 'countdown') {
    const c = countdownOf(data, look);
    if (c) parts.push(`${countdownLine(c)}.`);
  } else if (look.type === 'rank') {
    const { items, moments } = rankItems(data, look, t);
    const last = moments.length - 1;
    if (moments.length) parts.push(`Places from ${moments[0]} to ${moments[last]}.`);
    const ranked = items
      .filter((it) => it.places[last] !== null)
      .sort((a, b) => a.places[last]! - b.places[last]!);
    if (ranked.length) {
      parts.push(
        `At ${moments[last]}: ${list(ranked.map((it) => `${it.places[last]}. ${it.label}`))}.`,
      );
    }
    const climb = biggestClimb(items, last);
    if (climb) parts.push(`${climb.item.label} climbed from ${climb.from} to ${climb.to}.`);
  } else if (look.type === 'map') {
    const items = mapItems(data, look);
    if (items.length) {
      parts.push(
        `Countries shaded by their number, darker for more. ${list(items.map((it, i) => `${i + 1}. ${it.label} ${fmt(it.value)}`))}.`,
      );
    }
  } else if (isTimeline(look.type)) {
    const items = raceItems(data, look, t);
    const lastStep = raceSteps(data) - 1;
    const ranked = items
      .map((it) => ({ label: it.label, value: raceValue(it, lastStep) }))
      .sort((a, b) => b.value - a.value);
    const first = data.series[0]?.trim();
    const lastName = data.series[lastStep]?.trim();
    if (first && lastName && lastStep > 0) parts.push(`It plays from ${first} to ${lastName}.`);
    if (ranked.length) {
      parts.push(
        `Final standings: ${list(
          ranked.map((it, i) => `${i + 1}. ${it.label} ${fmt(it.value)}`),
          10,
        )}.`,
      );
    }
  } else if (isShare(look.type)) {
    const shares = look.type === 'treemap' ? blocksOf(still, look, t) : slicesOf(still, look, t);
    const total = shares.reduce((a, b) => a + b.value, 0) || 1;
    parts.push(
      `${list(shares.map((x) => `${x.label} ${fmt(x.value)} (${Math.round((x.value / total) * 100)}%)`))}.`,
    );
  } else if (
    look.type === 'counter' ||
    look.type === 'ring' ||
    look.type === 'table' ||
    look.type === 'score' ||
    look.type === 'verdict' ||
    look.type === 'calendar'
  ) {
    const body = postText(data, { ...look, title: '', source: '' }).trim();
    if (body) parts.push(body.split('\n').join('. ').replace(/\.\./g, '.') + '.');
  } else {
    const p = prepare(still, look, t);
    const names = p.labels;
    if (p.series.length === 1) {
      const vs = p.series[0]!.values;
      parts.push(
        `${list(names.map((n, i) => `${n} ${vs[i] === null || vs[i] === undefined ? 'no number' : fmt(vs[i]!)}`))}.`,
      );
      const known = vs.filter((v): v is number => v !== null);
      if (known.length > 1) {
        const hi = vs.indexOf(Math.max(...known));
        const lo = vs.indexOf(Math.min(...known));
        parts.push(`Highest: ${names[hi]}. Lowest: ${names[lo]}.`);
      }
    } else {
      parts.push(`${p.series.length} colors: ${p.series.map((x) => x.name).join(', ')}.`);
      parts.push(
        `${list(
          names.map(
            (n, i) =>
              `${n}: ${p.series
                .map(
                  (x) =>
                    `${x.name} ${x.values[i] === null || x.values[i] === undefined ? '–' : fmt(x.values[i]!)}`,
                )
                .join(', ')}`,
          ),
          8,
        )}.`,
      );
    }
    const target = targetOf(look);
    if (target !== null)
      parts.push(`A dashed line marks ${look.targetLabel.trim() || fmt(target)}.`);
  }
  const source = look.source.trim();
  if (source) parts.push(source.endsWith('.') ? source : `${source}.`);
  return parts.join(' ');
}

/** A better chart type for this table, with why; null when the current one suits it. */
export function chartSuggestion(
  data: GraphData,
  look: GraphLook,
): { type: GraphType; label: string; why: string } | null {
  const rows = data.rows.filter((r) => r.label.trim() || r.values.some((v) => v.trim())).length;
  const columns = data.series.length;
  const along = stillAcross(data, look) === 'columns' ? columns : rows;
  if (look.type === 'column' && along > 16) {
    return {
      type: 'bar',
      label: 'Bars',
      why: `${along} names is a lot for columns: bars have room to write each one in full.`,
    };
  }
  if ((look.type === 'pie' || look.type === 'donut') && rows > MAX_SLICES) {
    return {
      type: 'treemap',
      label: 'Share blocks',
      why: `A pie keeps ${MAX_SLICES} slices and puts the other ${rows - MAX_SLICES} in “Other”: share blocks show up to ${MAX_BLOCKS}.`,
    };
  }
  if (look.type === 'line' && along <= 2 && along > 0) {
    return {
      type: 'column',
      label: 'Columns',
      why: `A line needs a few points to show a trend: ${along === 1 ? 'one item reads' : 'two items read'} better as columns.`,
    };
  }
  if ((isTimeline(look.type) || look.type === 'rank') && columns < 2 && rows > 1) {
    return {
      type: 'bar',
      label: 'Bars',
      why: 'This chart moves through number columns (Day 1, Day 2…) and there is only one: bars show it as it is.',
    };
  }
  if ((look.type === 'bar' || look.type === 'column') && rows === 1 && columns === 1) {
    return {
      type: 'counter',
      label: 'Counter',
      why: 'One number on its own makes a bigger splash as a counter.',
    };
  }
  return null;
}

export interface SoundCue {
  /** Seconds into the video. */
  at: number;
  kind: 'tick' | 'ding';
}

/** Sound effects: a tick as each item lands (or a race reaches each moment), a ding at the end. */
export function soundCues(data: GraphData, look: GraphLook): SoundCue[] {
  const start = introTime(look);
  const cues: SoundCue[] = [];
  if (isTimeline(look.type)) {
    const steps = raceSteps(data);
    for (let i = 1; i < steps; i++) {
      cues.push({
        at: start + RACE_LEAD + i * look.stepSeconds,
        kind: i === steps - 1 ? 'ding' : 'tick',
      });
    }
    return cues;
  }
  const grow = growTime(data, look);
  if (look.growStyle === 'oneByOne' && !isSingle(look.type)) {
    const n = growItems(data, look);
    for (let i = 0; i < n; i++) {
      cues.push({
        at: start + GROW_LEAD + (i + 1) * look.itemSeconds,
        kind: i === n - 1 ? 'ding' : 'tick',
      });
    }
    return cues;
  }
  return [{ at: start + GROW_LEAD + grow, kind: 'ding' }];
}

/** Waits for the chart's fonts so the first drawing uses them. */
export async function loadGraphFonts(look: GraphLook): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all([
    document.fonts.load(toCssFont(getFont(look.fontId), 40), look.title || 'A'),
    document.fonts.load(sans(400, 20), 'A'),
    document.fonts.load(sans(500, 20), 'A'),
    document.fonts.load(sans(600, 20), 'A'),
    document.fonts.load(sans(700, 20), 'A'),
    document.fonts.load(sans(800, 20), 'A'),
  ]).catch(() => undefined);
}

/** The chart as a canvas `width` pixels wide (a race: its last moment). */
export async function renderGraph(
  data: GraphData,
  look: GraphLook,
  width: number,
  transparent = false,
): Promise<HTMLCanvasElement> {
  const [, pictures] = await Promise.all([loadGraphFonts(look), loadGraphPictures(data, look)]);
  const height = SHAPE_HEIGHT[look.shape];
  let scale = width / GRAPH_WIDTH;
  if (height * scale > MAX_CANVAS_SIDE) scale = MAX_CANVAS_SIDE / height;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(GRAPH_WIDTH * scale);
  canvas.height = Math.round(height * scale);
  drawGraph(canvas.getContext('2d')!, data, look, scale, undefined, pictures, transparent);
  return canvas;
}
