/** Chart maker: rank chart. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  MAX_COLUMNS,
  type Theme,
  clamp,
  colorFromPicture,
  inkOn,
  parseValue,
  unitScale,
} from './core';
import { type Box, easeInOut, fit, hline, picture, sans } from './draw';

// ── Rank chart ─────────────────────────────────────────────────────────────

export interface RankItem {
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
export function rankItems(data: GraphData, look: GraphLook, t: Theme, pictures?: GraphPictures) {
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
export function drawRank(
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
