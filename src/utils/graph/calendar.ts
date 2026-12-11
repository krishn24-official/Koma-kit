/** Chart maker: calendar. */
import {
  type GraphData,
  type GraphLook,
  type Theme,
  clamp,
  formatNumber,
  formatValue,
  parseValue,
  unitScale,
} from './core';
import { type Box, fadeIn, fit, growOf, rounded, sans } from './draw';

// ── Calendar ──────────────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const MONTH_NAMES = [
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
export function calendarDays(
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
export function drawCalendar(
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
