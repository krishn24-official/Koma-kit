/** Chart maker: one big number (counter, progress ring, countdown) and rolling or flipping digits. */
import { MONTH_NAMES } from './calendar';
import {
  type CountStyle,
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
import { type Box, easeInOut, easeOut, fit, hline, picture, rounded, sans, targetOf } from './draw';

// ── Counter ────────────────────────────────────────────────────────────────

/** The counter's number: the first row's numbers added up (a movie's days: its total). */
export function counterOf(data: GraphData, look: GraphLook) {
  const row = data.rows.find((r) => r.label.trim() || r.values.some((v) => v.trim()));
  if (!row) return null;
  const scale = unitScale(look);
  const nums = row.values.map((v) => parseValue(v, scale)).filter((v): v is number => v !== null);
  if (nums.length === 0) return null;
  return { label: row.label.trim(), picture: row.picture, value: nums.reduce((a, b) => a + b, 0) };
}

/** One big number counting up, with its name and picture: a milestone. */
export function drawCounter(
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

// ── Progress ring ──────────────────────────────────────────────────────────

/** A ring filling up to the target, the share in the middle: "78%, ₹780 Cr of ₹1,000 Cr". */
export function drawRing(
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

// ── The whole picture ──────────────────────────────────────────────────────

// ── Digits that roll or flip ──────────────────────────────────────────────

/** Odometer zeros (and commas) ahead of the number so far. */
const LEADING_ALPHA = 0.22;

/** How far along a counting number is, as a number made of its digits ("₹12.34 Cr" → 1234). */
export const digitsAt = (text: string, share: number) =>
  Number(text.replace(/\D/g, '') || 0) * share;

/**
 * A big number whose digits change in place. `text` is the finished number as shown (digits,
 * commas, units), `at` how far along it is as a number made of the same digits (see
 * digitsAt), `now` the number as counted so far. Count: `now`, as text. Roll: each digit turns
 * like an odometer. Flip: each digit on a card, flipping like an airport board. The finished
 * layout stays put, so nothing moves sideways while counting. `y` is the baseline; returns the
 * width drawn.
 */
export function drawDigits(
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

// ── Countdown ──────────────────────────────────────────────────────────────

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Days from today to the release date (the first row gives the name and picture). */
export function countdownOf(data: GraphData, look: GraphLook, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(look.releaseDate.trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = Math.round((date.getTime() - start.getTime()) / 86_400_000);
  const row = data.rows.find((r) => r.label.trim() || r.picture);
  return { label: row?.label.trim() ?? '', picture: row?.picture, days, date };
}

export const dateText = (d: Date) =>
  `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

/** Days to a release, big, with its picture: counts down in the video. */
export function drawCountdown(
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
