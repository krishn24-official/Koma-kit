/** Chart maker: types, themes, defaults, numbers, pasting and preparing the rows. */

export const GRAPH_WIDTH = 1080;
export const MAX_CANVAS_SIDE = 16_000;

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
export const MAX_SLICES = 8;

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
  /** Set on a still chart's turned copy (see turned): its rows are the number columns. */
  turned?: boolean;
  /**
   * One slide of a carousel (see graph/slides): only the items along the bottom from
   * `from` up to `to` are drawn, sorted, added up and scaled as in the whole chart.
   */
  slide?: { from: number; to: number };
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
  /** One row's picture beside the title: its size, 1 = normal (0.5–1.8). */
  posterSize: number;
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
  /**
   * With several number columns: the total of each color (each number column, e.g. Day 1,
   * Day 2), or of each item along the bottom (each movie, its days added up).
   */
  totalBy: 'colors' | 'items';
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

export interface Theme {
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
export function inkOn(color: string): string {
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
  posterSize: 1,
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
  totalBy: 'colors',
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

export const fmt = (n: number, digits: number, locale = 'en-US') =>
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
export function formatTick(n: number, look: GraphLook, maxAbs: number): string {
  const style = look.numberStyle === 'full' && maxAbs >= 10_000 ? 'short' : look.numberStyle;
  const suffix = look.suffix.trim().length <= 3 ? look.suffix : '';
  const sign = n < 0 ? '-' : '';
  return sign + look.prefix + formatNumber(Math.abs(n), style) + suffix;
}

/** Round tick values covering min..max. */
export function niceTicks(min: number, max: number, count = 5): number[] {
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

export interface Series {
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

export interface Prepared {
  labels: string[];
  images: (HTMLImageElement | undefined)[];
  /** One color: each item's color from its picture (see posterColors). */
  itemColors: (string | undefined)[];
  series: Series[];
  /** Place of the highlighted item, or -1. */
  focus: number;
  /** On a carousel slide: the whole chart, so every slide uses the same scale. */
  whole?: Prepared;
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
export function turned(data: GraphData): GraphData {
  return {
    turned: true,
    ...(data.slide ? { slide: data.slide } : {}),
    series: data.rows.map((r, i) => r.label.trim() || `Row ${i + 1}`),
    rows: data.series.slice(0, MAX_ROWS).map((name, j) => ({
      id: `column-${j}`,
      label: name,
      values: data.rows.map((r) => r.values[j] ?? ''),
    })),
  };
}

export function prepare(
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
  if (look.cumulative && k > 1 && !data.turned) {
    // Each row is a movie and the columns its days: add up along the row (Day 1, Day 2…).
    // A "Total" column already holds the sum.
    const days = data.series.slice(0, k).map((name) => !/\btotal\b/i.test(name.trim()));
    rows = rows.map((r) => {
      let sum = 0;
      return {
        ...r,
        values: r.values.map((v, i) => (v === null || !days[i] ? v : (sum += v))),
      };
    });
  } else if (look.cumulative) {
    // The rows are the days (one number column, or the table turned): add up down them.
    const sums = new Array<number>(k).fill(0);
    rows = rows.map((r) =>
      /\btotal\b/i.test(r.label)
        ? r
        : { ...r, values: r.values.map((v, i) => (v === null ? null : (sums[i]! += v))) },
    );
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
  const whole: Prepared = {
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
  return data.slide ? slideOf(whole, data.slide) : whole;
}

/** The items of one carousel slide; totals stay the whole chart's. */
function slideOf(whole: Prepared, { from, to }: { from: number; to: number }): Prepared {
  const cut = <T>(list: T[]) => list.slice(from, to);
  return {
    labels: cut(whole.labels),
    images: cut(whole.images),
    itemColors: cut(whole.itemColors),
    focus: whole.focus >= from && whole.focus < to ? whole.focus - from : -1,
    series: whole.series.map((s) => ({ ...s, values: cut(s.values), typed: cut(s.typed) })),
    whole,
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

export const pictureCache = new Map<string, Promise<HTMLImageElement | null>>();

export interface Slice {
  label: string;
  value: number;
  color: string;
  image?: HTMLImageElement;
}

/** Pie slices from the first series, largest first; past 8 the rest are "Other". */
export function slicesOf(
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
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ── Charts ─────────────────────────────────────────────────────────────────

/** How an item's number columns share its space: side by side, stacked, or the second behind. */
export type MultiLayout = 'grouped' | 'stacked' | 'behind';
