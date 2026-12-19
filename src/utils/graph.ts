/**
 * Number charts (bar, column, line, pie, donut) drawn on a canvas: the same drawing makes
 * the preview and the download. Sizes are in chart units (1080 wide), scaled by the caller.
 *
 * Colors are a fixed-order categorical palette, stepped separately for the dark and light
 * themes and checked for color-blind separation. Text never takes a series color.
 *
 * The chart types are drawn in ./graph/ (one file each); this file puts a chart together
 * (title, background, the chart, the intro card), renders it, and keeps the old imports
 * working: everything that was exported from here still is.
 */
import { getFont, toCssFont } from '@/constants/fonts';
import { BEHIND_ALPHA, drawBars, drawColumns, drawLines, drawPie, layoutOf } from './graph/basic';
import { MONTH_NAMES, calendarDays, drawCalendar } from './graph/calendar';
import {
  GRAPH_WIDTH,
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type GraphType,
  MAX_CANVAS_SIDE,
  MAX_SERIES,
  MAX_SLICES,
  SHAPE_HEIGHT,
  THEMES,
  type Theme,
  clamp,
  colorFromPicture,
  formatValue,
  graphPictureUrls,
  isShare,
  isSingle,
  isTimeline,
  parseValue,
  pictureCache,
  prepare,
  readsAsIs,
  slicesOf,
  stillAcross,
  turned,
} from './graph/core';
import {
  countdownOf,
  counterOf,
  dateText,
  digitsAt,
  drawCountdown,
  drawCounter,
  drawDigits,
  drawRing,
} from './graph/counter';
import {
  type Box,
  PILL_H,
  easeInOut,
  easeOut,
  fadeIn,
  fit,
  growOf,
  picture,
  pill,
  rounded,
  sans,
  swatch,
  targetOf,
  wrap,
} from './graph/draw';
import { drawMap, loadWorld, mapItems } from './graph/map';
import {
  RACE_LEAD,
  drawLineRace,
  drawRace,
  holdOf,
  raceDuration,
  raceItems,
  raceStepAt,
  raceSteps,
  raceValue,
} from './graph/race';
import { type RankItem, drawRank, rankItems } from './graph/rank';
import { drawScore, scoreItems, scoreText } from './graph/score';
import { drawTable, tableItems, tableShown } from './graph/table';
import { MAX_BLOCKS, blocksOf, drawTreemap } from './graph/treemap';
import { drawVerdict, ratioText, verdictItems } from './graph/verdict';
import { drawVersus } from './graph/versus';
export { calendarStartOf, parseDay } from './graph/calendar';
export {
  DEFAULT_LOOK,
  GRAPH_WIDTH,
  MAX_COLUMNS,
  MAX_ROWS,
  MAX_SERIES,
  SHAPE_HEIGHT,
  THEMES,
  categoriesOf,
  colorFromPicture,
  formatNumber,
  formatValue,
  graphPictureUrls,
  isShare,
  isSingle,
  isTimeline,
  parsePasted,
  parseValue,
  readsAsIs,
  stillAcross,
  unitScale,
  type Across,
  type CountStyle,
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type GraphRow,
  type GraphShape,
  type GraphSort,
  type GraphTheme,
  type GraphType,
  type GrowStyle,
  type MultiLayout,
  type NumberStyle,
} from './graph/core';
export { loadWorld, unplacedNames } from './graph/map';
export { raceDuration, raceStepAt, raceSteps } from './graph/race';
export { verdictOf } from './graph/verdict';
export {
  changeText,
  collections,
  collectionsText,
  daysAreColumns,
  isTotalColumn,
  withTotalColumn,
  type Collection,
} from './graph/collections';
export {
  canSlide,
  chartSlides,
  MAX_CHART_SLIDES,
  slideItemCount,
  slideWindows,
  type ChartSlide,
} from './graph/slides';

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
  if (look.type === 'table') return tableShown(tableItems(data, look), look, data.slide).length;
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
  // Poster-shaped (3:4); bigger on request, but always leaving room for the title.
  const headH = headImage
    ? Math.min((wide ? 120 : story ? 230 : 170) * (look.posterSize || 1), (inner * 0.45) / 0.75)
    : 0;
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
  if (behind) {
    p.series = p.series.slice(0, 2);
    if (p.whole) p.whole.series = p.whole.series.slice(0, 2);
  }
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
    // Each item's total (a movie's days added up), leaving out a "Total" column.
    const byItems = look.totalBy === 'items' && !pie && !treemap && p.series.length > 1;
    const counted = p.series.filter((s) => !/\btotal\b/i.test(s.name.trim()));
    const totals: Array<[string, number, string | undefined]> = byItems
      ? p.labels.map((label, i) => [
          label,
          counted.reduce((n, s) => n + (s.typed[i] ?? 0), 0),
          p.itemColors[i],
        ])
      : pie || treemap
        ? [['', slices.reduce((n, s) => n + s.value, 0), undefined]]
        : p.series.length === 1
          ? [['', p.series[0]!.total, undefined]]
          : p.series.map((s) => [s.name, s.total, s.color]);
    // So far: one by one, the items grown in; together, counting up with them.
    const oneByOne = look.growStyle === 'oneByOne' && grow < 1;
    const totalSoFar = (v: number, i: number) => {
      if (!oneByOne) return v * easeInOut(grow);
      if (byItems) return v * growOf(grow, i, totals.length, true);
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
      let base = y + size * 0.85;
      const labelFont = sans(500, size * 0.75);
      const put = (text: string, color: string, font: string, after: number) => {
        ctx.font = font;
        if (x >= headRight) return;
        const shown = fit(ctx, text, headRight - x);
        ctx.fillStyle = color;
        ctx.fillText(shown, x, base);
        x += ctx.measureText(shown).width + after;
      };
      const dot = size * 0.42;
      /** Width of one name and its number, to start a new line when it won't fit. */
      const entryWidth = (name: string, v: number, color: string | undefined) => {
        ctx.font = labelFont;
        const label = name ? ctx.measureText(name).width + 10 : 0;
        ctx.font = sans(700, size);
        return (
          (byItems && color && name ? dot + 8 : 0) +
          label +
          ctx.measureText(formatValue(v, look)).width
        );
      };
      put('Total', t.ink2, labelFont, 14);
      totals.forEach(([name, v, color], i) => {
        // Too long for what's left of the line: carry on under it.
        // (Each item's total only: movie names are long; the other totals stay on one line.)
        if (byItems && x > pad && x + entryWidth(name, v, color) > headRight) {
          x = pad;
          base += size * 1.2;
          y += size * 1.2;
        }
        if (byItems && color && name) {
          ctx.fillStyle = color;
          rounded(ctx, x, base - size * 0.55, dot, dot, dot * 0.25);
          ctx.fill();
          x += dot + 8;
        }
        if (name) put(name, t.ink2, labelFont, 10);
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
            ? tableShown(tableItems(data, look), look, data.slide)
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
