/** Chart maker: bar chart race and line race. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type Theme,
  clamp,
  colorFromPicture,
  formatTick,
  formatValue,
  niceTicks,
  parseValue,
  unitScale,
} from './core';
import {
  type Box,
  bar,
  changeColor,
  dashed,
  fit,
  hline,
  picture,
  sans,
  targetName,
  targetOf,
  vline,
} from './draw';

// ── Bar chart race ─────────────────────────────────────────────────────────

/** Seconds before the race starts moving, and held on the last moment. */
export const RACE_LEAD = 0.5;
/** Seconds held at the end (at least a moment, so the last frame is the finished chart). */
export const holdOf = (look: GraphLook) => Math.max(0.1, look.holdSeconds);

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

export function raceItems(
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

export function raceValue(item: RaceItem, step: number): number {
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
export function drawRace(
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
export function drawLineRace(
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
