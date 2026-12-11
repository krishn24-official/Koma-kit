/** Chart maker: share blocks. */
import {
  type GraphData,
  type GraphLook,
  type GraphPictures,
  type Slice,
  type Theme,
  clamp,
  colorFromPicture,
  formatValue,
  parseValue,
  unitScale,
} from './core';
import { type Box, fadeIn, fit, growOf, picture, rounded, sans } from './draw';

// ── Share blocks ───────────────────────────────────────────────────────────

/** Blocks kept at most; past this the rest are "Other". */
export const MAX_BLOCKS = 20;

/** Blocks from the first series, largest first, colored like slices. */
export function blocksOf(
  data: GraphData,
  look: GraphLook,
  theme: Theme,
  pictures?: GraphPictures,
): Slice[] {
  const scale = unitScale(look);
  const items = data.rows
    .map((r) => ({
      label: r.label.trim() || '—',
      value: parseValue(r.values[0] ?? '', scale) ?? 0,
      image: r.picture ? pictures?.get(r.picture) : undefined,
    }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  const kept = items.length > MAX_BLOCKS ? items.slice(0, MAX_BLOCKS - 1) : items;
  const focus = look.highlight.trim();
  const blocks: Slice[] = kept.map((it, i) => ({
    ...it,
    color:
      focus && it.label !== focus
        ? theme.muted
        : (look.posterColors && it.image && colorFromPicture(it.image, theme)) ||
          (theme.series[i] ?? theme.other),
  }));
  if (items.length > MAX_BLOCKS) {
    const rest = items.slice(MAX_BLOCKS - 1).reduce((n, it) => n + it.value, 0);
    blocks.push({ label: 'Other', value: rest, color: theme.other });
  }
  return blocks;
}

/** Rectangles for `values` (largest first) filling `b`, kept as close to square as can be. */
function squarify(values: number[], b: Box): Box[] {
  const total = values.reduce((a, v) => a + v, 0) || 1;
  const areas = values.map((v) => (v / total) * b.w * b.h);
  const out: Box[] = [];
  let rest = { ...b };
  const worst = (row: number[], side: number) => {
    const sum = row.reduce((a, v) => a + v, 0);
    return Math.max(
      (side * side * Math.max(...row)) / (sum * sum),
      (sum * sum) / (side * side * Math.min(...row)),
    );
  };
  let i = 0;
  while (i < areas.length) {
    const side = Math.min(rest.w, rest.h);
    const row = [areas[i]!];
    let j = i + 1;
    while (j < areas.length && worst([...row, areas[j]!], side) <= worst(row, side)) {
      row.push(areas[j]!);
      j++;
    }
    const sum = row.reduce((a, v) => a + v, 0);
    if (rest.w >= rest.h) {
      const w = sum / rest.h;
      let y = rest.y;
      for (const a of row) {
        out.push({ x: rest.x, y, w, h: a / w });
        y += a / w;
      }
      rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h };
    } else {
      const h = sum / rest.w;
      let x = rest.x;
      for (const a of row) {
        out.push({ x, y: rest.y, w: a / h, h });
        x += a / h;
      }
      rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h };
    }
    i = j;
  }
  return out;
}

/** Shares as blocks sized by their number, with name, number and share in each. */
export function drawTreemap(
  ctx: CanvasRenderingContext2D,
  blocks: Slice[],
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const rects = squarify(
    blocks.map((b) => b.value),
    box,
  );
  const total = blocks.reduce((a, b) => a + b.value, 0) || 1;
  const n = blocks.length;
  const seq = look.growStyle === 'oneByOne';
  const gap = 4;
  blocks.forEach((b, i) => {
    const r = rects[i]!;
    const grown = growOf(g, i, n, seq);
    if (grown <= 0) return;
    const fullW = Math.max(0, r.w - gap);
    const fullH = Math.max(0, r.h - gap);
    const w = fullW * (0.6 + 0.4 * grown);
    const h = fullH * (0.6 + 0.4 * grown);
    const x = r.x + gap / 2 + (fullW - w) / 2;
    const y = r.y + gap / 2 + (fullH - h) / 2;
    ctx.save();
    ctx.globalAlpha = Math.min(1, grown * 1.5);
    rounded(ctx, x, y, w, h, Math.min(12, w / 4, h / 4));
    ctx.clip();
    ctx.fillStyle = b.color;
    ctx.fillRect(x, y, w, h);
    const pic = b.image && w > 70 && h > 70;
    if (pic) {
      picture(ctx, b.image!, x, y, w, h);
      const shade = ctx.createLinearGradient(0, y + h * 0.35, 0, y + h);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.78)');
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, w, h);
      // The block's color along the bottom keeps who's who.
      ctx.fillStyle = b.color;
      ctx.fillRect(x, y + h - 8, w, 8);
    }
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (fade > 0 && fullW > 64 && fullH > 44) {
      ctx.globalAlpha = fade;
      const size = clamp(Math.min(fullW * 0.12, fullH * 0.2), 13, 40);
      const inset = clamp(size * 0.6, 8, 18);
      const ink = pic ? '#ffffff' : t.onFill(b.color);
      const share = (b.value / total) * 100;
      const lines: Array<[string, string]> = [[b.label, sans(700, size)]];
      if (look.showValues && fullH > size * 3) {
        lines.push([
          `${formatValue(b.value, look)} · ${share.toFixed(share < 10 ? 1 : 0)}%`,
          sans(500, size * 0.78),
        ]);
      }
      const lineH = size * 1.2;
      let ty = pic ? y + h - inset - 8 - lines.length * lineH : y + inset;
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      for (const [text, font] of lines) {
        ctx.font = font;
        ctx.fillText(fit(ctx, text, w - inset * 2), x + inset, ty);
        ty += lineH;
      }
    }
    ctx.restore();
  });
}
