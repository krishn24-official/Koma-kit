/** Chart maker: score card. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type Theme,
  clamp,
  colorFromPicture,
  parseValue,
} from './core';
import { type Box, easeInOut, fit, growOf, picture, rounded, sans } from './draw';

// ── Score card ─────────────────────────────────────────────────────────────

/** The card's scores: each row's first number (Story 8.5, Music 9). */
export function scoreItems(data: GraphData): Array<{ label: string; value: number }> {
  const items: Array<{ label: string; value: number }> = [];
  for (const r of data.rows) {
    const value = parseValue(r.values[0] ?? '');
    if (value !== null) items.push({ label: r.label.trim() || '—', value });
  }
  return items;
}

/** 8.5, 9, 72: one decimal at most, none when it's whole. */
export const scoreText = (v: number) =>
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
export function drawScore(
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
