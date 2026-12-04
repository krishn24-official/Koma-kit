/**
 * Draws the season chart: a heading, then the shows as cover cards, either grouped by
 * the weekday they air on or as one grid. Measured and drawn in design units 1080 wide,
 * then scaled, so the preview and the download look the same.
 */
import { getFont, toCssFont } from '@/constants/fonts';
import {
  airingMinutes,
  airingTime,
  airingWeekday,
  showTitle,
  startLabel,
  timeZoneLabel,
  type ChartShow,
  type ChartTimeZone,
  type ShowKind,
} from './animeSeason';

export const CHART_WIDTH = 1080;
/** Canvases taller than this fail on some phones. */
const MAX_CANVAS_SIDE = 16_000;

export type ChartView = 'weekday' | 'grid';
export type ChartSort = 'popularity' | 'date' | 'title';
export type TitleLanguage = 'english' | 'romaji' | 'native';

export interface ChartOptions {
  view: ChartView;
  /** Most shows on the chart (most popular first); 0 for all. */
  limit: number;
  kinds: ShowKind[];
  columns: number;
  language: TitleLanguage;
  zone: ChartTimeZone;
  sort: ChartSort;
  /** Null: made from the season (e.g. "Winter 2027 Anime"). */
  heading: string | null;
  /** Null: made from the view (e.g. "Airing times in JST"). */
  subheading: string | null;
  fontId: string;
  background: string;
  text: string;
  accent: string;
  showStudio: boolean;
  showCredit: boolean;
}

export const CHART_THEMES = [
  { id: 'night', label: 'Night', background: '#0f1115', text: '#f5f5f5', accent: '#f43f5e' },
  { id: 'paper', label: 'Paper', background: '#f6f1e7', text: '#1f1d1a', accent: '#e4572e' },
  { id: 'sakura', label: 'Sakura', background: '#fff0f4', text: '#3b1f2b', accent: '#e84a7f' },
  { id: 'ocean', label: 'Ocean', background: '#0b1d33', text: '#eaf2ff', accent: '#4cc9f0' },
] as const;

export const DEFAULT_CHART_OPTIONS: ChartOptions = {
  view: 'weekday',
  limit: 30,
  kinds: ['tv', 'ona'],
  columns: 5,
  language: 'english',
  zone: 'japan',
  sort: 'popularity',
  heading: null,
  subheading: null,
  fontId: 'anton',
  background: CHART_THEMES[0].background,
  text: CHART_THEMES[0].text,
  accent: CHART_THEMES[0].accent,
  showStudio: true,
  showCredit: true,
};

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export interface ChartSection {
  /** Null for the grid view's single section. */
  label: string | null;
  shows: ChartShow[];
}

/** The shows that go on the chart, most popular first: right kind, not hidden, top N. */
export function chartShows(
  shows: ChartShow[],
  hidden: number[],
  options: ChartOptions,
): ChartShow[] {
  const hide = new Set(hidden);
  const kept = shows.filter((s) => options.kinds.includes(s.kind) && !hide.has(s.id));
  return options.limit > 0 ? kept.slice(0, options.limit) : kept;
}

const dateKey = (s: ChartShow) =>
  (s.startDate.year ?? 9999) * 10_000 + (s.startDate.month ?? 99) * 100 + (s.startDate.day ?? 99);

/** The chart's sections, in order, each with its shows in order. */
export function chartSections(shows: ChartShow[], options: ChartOptions): ChartSection[] {
  if (options.view === 'grid') {
    const sorted = [...shows];
    if (options.sort === 'date') sorted.sort((a, b) => dateKey(a) - dateKey(b) || a.rank - b.rank);
    if (options.sort === 'title') {
      sorted.sort((a, b) =>
        showTitle(a, options.language).localeCompare(showTitle(b, options.language)),
      );
    }
    return [{ label: null, shows: sorted }];
  }
  const days: ChartShow[][] = WEEKDAYS.map(() => []);
  const other: ChartShow[] = [];
  for (const show of shows) {
    const day = airingWeekday(show, options.zone);
    if (day === null || day < 0) other.push(show);
    else days[day]!.push(show);
  }
  const byTime = (a: ChartShow, b: ChartShow) =>
    airingMinutes(a, options.zone) - airingMinutes(b, options.zone) || a.rank - b.rank;
  const sections = days.flatMap((list, i) =>
    list.length ? [{ label: WEEKDAYS[i]!, shows: list.sort(byTime) }] : [],
  );
  if (other.length) sections.push({ label: 'No weekly slot', shows: other });
  return sections;
}

const SEASON_NAMES = { WINTER: 'Winter', SPRING: 'Spring', SUMMER: 'Summer', FALL: 'Fall' };

export function chartHeading(
  options: ChartOptions,
  season: keyof typeof SEASON_NAMES,
  year: number,
) {
  return options.heading ?? `${SEASON_NAMES[season]} ${year} Anime`;
}

export function chartSubheading(options: ChartOptions, count: number) {
  if (options.subheading !== null) return options.subheading;
  return options.view === 'weekday'
    ? `Weekly airing times in ${timeZoneLabel(options.zone)}`
    : `${count} shows`;
}

/** What the drawing needs. */
export interface ChartModel {
  heading: string;
  subheading: string;
  sections: ChartSection[];
  options: ChartOptions;
}

/** Covers already loaded, by URL. */
export type CoverImages = Map<string, CanvasImageSource & { width: number; height: number }>;

const PAD = 56;
const GAP = 20;
const BODY_FAMILY = '"Inter", "Noto Sans JP", sans-serif';
const bodyFont = (weight: number, size: number) => `${weight} ${size}px ${BODY_FAMILY}`;

/** Card size for a column count. */
export function cardWidth(columns: number): number {
  return (CHART_WIDTH - PAD * 2 - GAP * (columns - 1)) / columns;
}

/** Splits `text` into at most `maxLines` lines no wider than `maxWidth`, with "…" if cut. */
function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  // Words, or single characters for Japanese (no spaces between words).
  const tokens =
    text.match(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+|\s+/g) ?? [];
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const next = line + token;
    if (ctx.measureText(next.trimEnd()).width <= maxWidth || !line.trim()) {
      line = next;
      // A single word wider than the card is cut by letters.
      if (ctx.measureText(line.trimEnd()).width > maxWidth) {
        let cut = line;
        while (cut.length > 1 && ctx.measureText(cut).width > maxWidth) cut = cut.slice(0, -1);
        lines.push(cut);
        line = line.slice(cut.length);
      }
    } else {
      lines.push(line.trim());
      line = token.trimStart();
    }
    if (lines.length === maxLines) {
      const rest = (line + tokens.slice(i + 1).join('')).trim();
      if (rest) lines[maxLines - 1] = ellipsize(ctx, `${lines[maxLines - 1]} ${rest}`, maxWidth);
      return lines;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines.slice(0, maxLines);
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draws a cover cropped to fill the box. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: (CanvasImageSource & { width: number; height: number }) | undefined,
  show: ChartShow,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  roundRect(ctx, x, y, w, h, w * 0.06);
  ctx.clip();
  ctx.fillStyle = show.color ?? '#3a3a3a';
  ctx.fillRect(x, y, w, h);
  if (image && image.width > 0) {
    const k = Math.max(w / image.width, h / image.height);
    const iw = image.width * k;
    const ih = image.height * k;
    ctx.drawImage(image, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
  }
  ctx.restore();
}

/** Which cover picture to use when a card is `pixels` wide. */
export const coverUrl = (show: ChartShow, pixels: number): string | null =>
  pixels <= 230 ? (show.coverSmall ?? show.cover) : (show.cover ?? show.coverSmall);

/**
 * Draws the chart at `scale` (pixels per design unit) and returns its height in design
 * units. With `measure` set nothing is drawn (to size the canvas first).
 */
export function drawChart(
  ctx: CanvasRenderingContext2D,
  model: ChartModel,
  scale: number,
  covers: CoverImages,
  measure = false,
): number {
  const { options } = model;
  const W = CHART_WIDTH;
  const headingFont = getFont(options.fontId);
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.textBaseline = 'alphabetic';
  // The page is filled once its height is known (after measuring).
  let y = PAD;

  // Heading
  if (model.heading.trim()) {
    const size = 76;
    ctx.font = toCssFont(headingFont, size);
    const lines = wrapLines(ctx, model.heading.trim(), W - PAD * 2, 2);
    for (const line of lines) {
      y += size;
      if (!measure) {
        ctx.fillStyle = options.text;
        ctx.textAlign = 'left';
        ctx.fillText(line, PAD, y);
      }
      y += size * 0.12;
    }
  }
  if (model.subheading.trim()) {
    const size = 30;
    y += size + 8;
    if (!measure) {
      ctx.font = bodyFont(600, size);
      ctx.fillStyle = options.accent;
      ctx.textAlign = 'left';
      ctx.fillText(ellipsize(ctx, model.subheading.trim(), W - PAD * 2), PAD, y);
    }
  }
  y += 40;

  const columns = Math.max(2, Math.min(8, Math.round(options.columns)));
  const cw = cardWidth(columns);
  const coverH = cw * 1.415;
  const titleSize = Math.min(28, Math.max(15, cw * 0.105));
  const lineH = titleSize * 1.22;
  const metaSize = titleSize * 0.8;
  const hasMeta = options.showStudio || options.view === 'grid';
  const cardH = coverH + titleSize * 0.55 + lineH * 2 + (hasMeta ? metaSize * 1.5 : 0);
  const coverPixels = cw * scale;

  for (const section of model.sections) {
    if (section.label) {
      const size = 34;
      if (!measure) {
        ctx.fillStyle = options.accent;
        roundRect(ctx, PAD, y, 8, size + 6, 4);
        ctx.fill();
        ctx.font = toCssFont(headingFont, size);
        ctx.fillStyle = options.text;
        ctx.textAlign = 'left';
        const label = section.label.toUpperCase();
        ctx.fillText(label, PAD + 22, y + size);
        const labelWidth = ctx.measureText(label).width;
        ctx.font = bodyFont(500, 20);
        ctx.globalAlpha = 0.55;
        ctx.fillText(String(section.shows.length), PAD + 22 + labelWidth + 14, y + size - 2);
        ctx.globalAlpha = 1;
      }
      y += size + 6 + 18;
    }

    section.shows.forEach((show, i) => {
      const col = i % columns;
      const row = Math.floor(i / columns);
      const x = PAD + col * (cw + GAP);
      const top = y + row * (cardH + GAP * 1.2);
      if (measure) return;
      const url = coverUrl(show, coverPixels);
      drawCover(ctx, url ? covers.get(url) : undefined, show, x, top, cw, coverH);

      // Weekly time on the cover, or the start date in the grid view.
      const badge = options.view === 'weekday' ? airingTime(show, options.zone) : startLabel(show);
      if (badge) {
        const size = Math.max(13, titleSize * 0.8);
        ctx.font = bodyFont(700, size);
        const bw = ctx.measureText(badge).width + size * 0.9;
        const bh = size * 1.55;
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        roundRect(ctx, x + 8, top + 8, bw, bh, bh / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(badge, x + 8 + bw / 2, top + 8 + bh / 2 + size * 0.36);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = options.text;
      ctx.font = bodyFont(700, titleSize);
      const lines = wrapLines(ctx, showTitle(show, options.language), cw, 2);
      lines.forEach((line, n) => {
        ctx.fillText(line, x, top + coverH + titleSize * 0.55 + titleSize + n * lineH);
      });
      if (hasMeta) {
        const parts =
          options.view === 'grid'
            ? [
                options.showStudio ? show.studio : null,
                show.episodes ? `${show.episodes} eps` : null,
              ]
            : [show.studio];
        const meta = parts.filter(Boolean).join(' · ');
        if (meta) {
          ctx.font = bodyFont(500, metaSize);
          ctx.globalAlpha = 0.6;
          ctx.fillText(
            ellipsize(ctx, meta, cw),
            x,
            top + coverH + titleSize * 0.55 + lineH * 2 + metaSize * 1.05,
          );
          ctx.globalAlpha = 1;
        }
      }
    });
    const rows = Math.ceil(section.shows.length / columns);
    y += rows * cardH + (rows - 1) * GAP * 1.2 + 44;
  }

  if (options.showCredit) {
    const size = 18;
    y += size;
    if (!measure) {
      ctx.font = bodyFont(500, size);
      ctx.fillStyle = options.text;
      ctx.globalAlpha = 0.45;
      ctx.textAlign = 'left';
      ctx.fillText('Data: AniList', PAD, y);
      ctx.globalAlpha = 1;
    }
    y += 4;
  }
  y += PAD - 20;
  ctx.restore();
  return Math.ceil(y);
}

/** All cover URLs the chart needs at `scale`. */
export function chartCoverUrls(model: ChartModel, scale: number): string[] {
  const pixels = cardWidth(model.options.columns) * scale;
  return model.sections.flatMap((s) =>
    s.shows.flatMap((show) => {
      const url = coverUrl(show, pixels);
      return url ? [url] : [];
    }),
  );
}

const coverCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * Loads a cover picture (kept for later), or null if it can't be loaded. If a copy the
 * browser cached without permission to draw it gets in the way, it's asked for afresh.
 */
export function loadCover(url: string): Promise<HTMLImageElement | null> {
  let promise = coverCache.get(url);
  if (!promise) {
    promise = loadImage(url).then(
      (image) => image ?? loadImage(`${url}${url.includes('?') ? '&' : '?'}draw=1`),
    );
    void promise.then((image) => image || coverCache.delete(url));
    coverCache.set(url, promise);
  }
  return promise;
}

/** Loads the fonts the chart uses (Japanese ones too when titles are in Japanese). */
export async function loadChartFonts(model: ChartModel): Promise<void> {
  if (!('fonts' in document)) return;
  const sample = model.sections[0]?.shows.map((s) => showTitle(s, model.options.language)).join('');
  await Promise.all([
    document.fonts.load(toCssFont(getFont(model.options.fontId), 40), model.heading || 'A'),
    document.fonts.load(bodyFont(700, 20), sample || 'A'),
    document.fonts.load(bodyFont(500, 20), 'A'),
    document.fonts.load(bodyFont(600, 20), 'A'),
    document.fonts.load('900 20px "Noto Sans JP"', sample || 'あ'),
  ]).catch(() => undefined);
}

/** Draws the whole chart on a new canvas `width` pixels wide (for downloads). */
export async function renderChart(model: ChartModel, width: number): Promise<HTMLCanvasElement> {
  await loadChartFonts(model);
  const probe = document.createElement('canvas').getContext('2d')!;
  const height = drawChart(probe, model, 1, new Map(), true);
  let scale = width / CHART_WIDTH;
  // Very tall charts are drawn a bit narrower so phones can make them.
  if (height * scale > MAX_CANVAS_SIDE) scale = MAX_CANVAS_SIDE / height;
  const urls = chartCoverUrls(model, scale);
  const covers: CoverImages = new Map();
  await Promise.all(
    urls.map(async (url) => {
      const image = await loadCover(url);
      if (image) covers.set(url, image);
    }),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CHART_WIDTH * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = model.options.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawChart(ctx, model, scale, covers);
  return canvas;
}
