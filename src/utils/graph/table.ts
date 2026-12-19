/** Chart maker: top table. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type Theme,
  clamp,
  colorFromPicture,
  formatValue,
  parseValue,
  unitScale,
} from './core';
import { type Box, changeColor, fit, growOf, picture, rounded, sans } from './draw';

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
export function tableItems(
  data: GraphData,
  look: GraphLook,
  pictures?: GraphPictures,
): TableItem[] {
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

/** Rows the table shows: the first `barsShown`, or a carousel slide's (see GraphData.slide). */
export const tableShown = (items: TableItem[], look: GraphLook, slide?: GraphData['slide']) =>
  slide ? items.slice(slide.from, slide.to) : items.slice(0, Math.max(1, look.barsShown));

/**
 * A ranked list: place, picture, name with a thin bar of its size, number and place change.
 * In the video the rows come in from the bottom up, so the first place is last.
 */
export function drawTable(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  pictures?: GraphPictures,
) {
  const all = tableItems(data, look, pictures);
  const items = tableShown(all, look, data.slide);
  const n = items.length;
  // A carousel slide carries on the places (11, 12…) and the bars' scale of the whole table.
  const first = data.slide?.from ?? 0;
  const gap = n > 8 ? 8 : 12;
  const rowH = Math.min(130, (box.h - gap * (n - 1)) / n);
  const color = t.series[look.color % t.series.length]!;
  const focus = look.highlight.trim();
  const max = Math.max(...(data.slide ? all : items).map((it) => Math.abs(it.value)), 1);
  const rankSize = clamp(rowH * 0.36, 18, 44);
  const nameSize = clamp(rowH * 0.28, 16, 34);
  const valueSize = clamp(rowH * 0.28, 16, 34);
  const moveSize = valueSize * 0.78;
  ctx.font = sans(800, rankSize);
  const rankW = ctx.measureText(String(first + n)).width + 22;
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
    ctx.fillStyle = first + i < 3 && !dim ? t.ink : t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(first + i + 1), x + (rankW - 22) / 2, mid);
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
