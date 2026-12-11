/** Chart maker: head to head. */
import { type GraphLook, type Prepared, type Series, type Theme, clamp, formatValue } from './core';
import { type Box, bar, fadeIn, fit, growOf, picture, rounded, sans } from './draw';

// ── Head to head ───────────────────────────────────────────────────────────

/**
 * Two sides face each other: the first color's bars grow left from the middle, the second's
 * right, on one scale, with the names (and pictures) of the two sides on top.
 */
export function drawVersus(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  images: (HTMLImageElement | undefined)[],
) {
  const [a, b] = p.series as [Series, Series];
  const n = p.labels.length;
  const seq = look.growStyle === 'oneByOne';
  const hasPic = images.slice(0, 2).some(Boolean);
  const headH = hasPic ? clamp(box.h * 0.18, 90, 170) : 64;
  const nameSize = clamp(box.w * 0.032, 22, 34);

  const side = (s: Series, img: HTMLImageElement | undefined, left: boolean) => {
    let x = left ? box.x : box.x + box.w;
    if (img) {
      const w = headH * 0.75;
      picture(ctx, img, left ? x : x - w, box.y, w, headH);
      x += left ? w + 16 : -(w + 16);
    }
    const cy = box.y + headH / 2;
    const room = box.w / 2 - (img ? headH * 0.75 + 16 : 0) - 50;
    ctx.font = sans(700, nameSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = left ? 'left' : 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(fit(ctx, s.name, room), x, cy + 2);
    ctx.fillStyle = s.color;
    rounded(ctx, left ? x : x - 64, cy + 12, 64, 8, 4);
    ctx.fill();
  };
  side(a, images[0], true);
  side(b, images[1], false);
  ctx.font = sans(800, nameSize * 1.1);
  ctx.fillStyle = t.ink2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', box.x + box.w / 2, box.y + headH / 2);

  const top = box.y + headH + 28;
  const band = Math.min(100, (box.y + box.h - top) / n);
  const thick = band * 0.64;
  const labelSize = clamp(band * 0.3, 14, 26);
  ctx.font = sans(600, labelSize);
  const cw = clamp(
    Math.max(...p.labels.map((l) => ctx.measureText(l).width)) + 32,
    80,
    box.w * 0.28,
  );
  const x0 = box.x + (box.w - cw) / 2;
  const x1 = x0 + cw;
  const valueSize = clamp(band * 0.3, 14, 26);
  ctx.font = sans(700, valueSize);
  const values = [...a.values, ...b.values].map((v) => Math.max(0, v ?? 0));
  const max = Math.max(...values, 1);
  const valueW = look.showValues
    ? Math.max(...values.map((v) => ctx.measureText(formatValue(v, look)).width)) + 14
    : 0;
  const half = (box.w - cw) / 2 - valueW - 4;

  for (let i = 0; i < n; i++) {
    const grown = growOf(g, i, n, seq);
    const y = top + i * band + (band - thick) / 2;
    const cy = y + thick / 2;
    const va = Math.max(0, a.values[i] ?? 0);
    const vb = Math.max(0, b.values[i] ?? 0);
    const ea = x0 - 4 - (half * va * grown) / max;
    const eb = x1 + 4 + (half * vb * grown) / max;
    ctx.fillStyle = a.color;
    bar(ctx, true, x0 - 4, ea, y, thick);
    ctx.fillStyle = b.color;
    bar(ctx, true, x1 + 4, eb, y, thick);
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, p.labels[i]!, cw - 12), x0 + cw / 2, cy);
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (!look.showValues || fade <= 0) continue;
    ctx.globalAlpha = fade;
    ctx.font = sans(700, valueSize);
    // The bigger number of the row in full ink, the other quieter.
    ctx.fillStyle = va >= vb ? t.ink : t.ink2;
    ctx.textAlign = 'right';
    if (a.values[i] !== null) ctx.fillText(formatValue(va, look), ea - 10, cy);
    ctx.fillStyle = vb >= va ? t.ink : t.ink2;
    ctx.textAlign = 'left';
    if (b.values[i] !== null) ctx.fillText(formatValue(vb, look), eb + 10, cy);
    ctx.globalAlpha = 1;
  }
}
