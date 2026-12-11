/** Chart maker: budget vs collection. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type Theme,
  clamp,
  formatTick,
  niceTicks,
  parseValue,
  unitScale,
} from './core';
import {
  type Box,
  dashed,
  fadeIn,
  fit,
  growOf,
  hline,
  picture,
  rounded,
  sans,
  vline,
} from './draw';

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
export function verdictItems(
  data: GraphData,
  look: GraphLook,
  pictures?: GraphPictures,
): VerdictItem[] {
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

export const ratioText = (r: number) => `${r < 10 ? r.toFixed(1) : Math.round(r)}×`;

/**
 * Each film placed by its budget (across) and collection (up) on one scale, so the dashed
 * diagonal is break-even: above it made money. Each has its name and verdict beside it.
 */
export function drawVerdict(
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
