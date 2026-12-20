/** Chart maker: bars, columns, lines, pies and donuts, and notes pinned on them. */
import {
  type GraphLook,
  type MultiLayout,
  type Prepared,
  type Slice,
  type Theme,
  clamp,
  formatTick,
  formatValue,
  niceTicks,
} from './core';
import {
  type Box,
  PILL_H,
  TARGET_ROOM,
  bar,
  changeColor,
  changeOf,
  dashed,
  domainOf,
  drawPins,
  easeInOut,
  easeOut,
  fadeIn,
  fit,
  growOf,
  hline,
  markColor,
  picture,
  pill,
  pillWidth,
  pinsHeight,
  placePins,
  sans,
  swatch,
  targetName,
  targetOf,
  vline,
  wrap,
} from './draw';

/** Opacity of the "behind" bar (the one compared with). */
export const BEHIND_ALPHA = 0.35;

interface Mark {
  /** Value span (from the baseline, or from the segment below when stacked). */
  from: number;
  to: number;
  color: string;
  alpha: number;
  /** Place across the band (side by side), from 0. */
  slot: number;
  /** Half as thick, centered: the front bar when another is behind it. */
  narrow: boolean;
  /** Rounded at its data end (stacked: only the outermost). */
  round: boolean;
}

/** The layout a chart with these series uses (one series: side by side, trivially). */
export const layoutOf = (p: Prepared, look: GraphLook): MultiLayout =>
  p.series.length > 1 ? look.multi : 'grouped';

/** The marks of item `i`. */
function marksOf(p: Prepared, i: number, layout: MultiLayout, t: Theme): Mark[] {
  const color = (j: number) =>
    markColor(p, i, (p.series.length === 1 && p.itemColors[i]) || p.series[j]!.color, t);
  const at = (j: number) => p.series[j]?.values[i] ?? null;
  if (layout === 'behind') {
    const out: Mark[] = [];
    const back = at(1);
    const front = at(0);
    const base = { from: 0, slot: 0, round: true };
    if (back !== null)
      out.push({ ...base, to: back, color: color(1), alpha: BEHIND_ALPHA, narrow: false });
    if (front !== null) out.push({ ...base, to: front, color: color(0), alpha: 1, narrow: true });
    return out;
  }
  if (layout === 'stacked') {
    let pos = 0;
    let neg = 0;
    const out: Mark[] = [];
    p.series.forEach((_, j) => {
      const v = at(j);
      if (v === null || v === 0) return;
      const from = v > 0 ? pos : neg;
      if (v > 0) pos += v;
      else neg += v;
      out.push({
        from,
        to: from + v,
        color: color(j),
        alpha: 1,
        slot: 0,
        narrow: false,
        round: false,
      });
    });
    // Only the ends of the stack are rounded.
    const lastPos = out.filter((m) => m.to > m.from).pop();
    const lastNeg = out.filter((m) => m.to < m.from).pop();
    if (lastPos) lastPos.round = true;
    if (lastNeg) lastNeg.round = true;
    return out;
  }
  return p.series.flatMap((_, j) => {
    const v = at(j);
    return v === null
      ? []
      : [{ from: 0, to: v, color: color(j), alpha: 1, slot: j, narrow: false, round: true }];
  });
}

/** An item's number as shown: its stack's total, the front one, or (side by side) each. */
interface Shown {
  value: number;
  /** Where the number goes (the far end of what it labels). */
  end: number;
  slot: number;
  /** "vs 40" after it, when one is behind. */
  versus: number | null;
}

function shownOf(p: Prepared, i: number, layout: MultiLayout): Shown[] {
  const at = (j: number) => p.series[j]?.values[i] ?? null;
  if (layout === 'stacked') {
    const vals = p.series.map((_, j) => at(j)).filter((v): v is number => v !== null);
    if (vals.length === 0) return [];
    const pos = vals.filter((v) => v > 0).reduce((a, b) => a + b, 0);
    const neg = vals.filter((v) => v < 0).reduce((a, b) => a + b, 0);
    const total = pos + neg;
    return [{ value: total, end: pos > 0 ? pos : neg, slot: 0, versus: null }];
  }
  if (layout === 'behind') {
    const front = at(0);
    if (front === null) return [];
    const back = at(1);
    const end =
      back !== null && Math.abs(back) > Math.abs(front) && Math.sign(back) === Math.sign(front)
        ? back
        : front;
    return [{ value: front, end, slot: 0, versus: back }];
  }
  return p.series.flatMap((_, j) => {
    const v = at(j);
    return v === null ? [] : [{ value: v, end: v, slot: j, versus: null }];
  });
}

/** Values that set the scale: stacks' ends, or every value. */
function scaleValues(p: Prepared, layout: MultiLayout): (number | null)[] {
  if (layout === 'stacked') {
    return p.labels.flatMap((_, i) => {
      const vals = p.series.map((s) => s.values[i] ?? 0);
      return [
        vals.filter((v) => v > 0).reduce((a, b) => a + b, 0),
        vals.filter((v) => v < 0).reduce((a, b) => a + b, 0),
      ];
    });
  }
  return p.series.flatMap((s) => s.values);
}

/** Change labels: from one item to the next, of a single series or of the stacks' totals. */
function changesOf(p: Prepared, look: GraphLook, layout: MultiLayout) {
  if (!look.showChange) return [];
  const values =
    p.series.length === 1
      ? p.series[0]!.values
      : layout === 'stacked'
        ? p.labels.map((_, i) => shownOf(p, i, layout)[0]?.value ?? null)
        : null;
  return values ? values.map((_, i) => changeOf(values, i)) : [];
}

/** Horizontal bars: names on the left, best for rankings and long names. */
export function drawBars(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const n = p.labels.length;
  const k = p.series.length;
  const layout = layoutOf(p, look);
  const seq = look.growStyle === 'oneByOne';
  const target = targetOf(look);
  const [min, max] = domainOf([...scaleValues(p.whole ?? p, layout), target]);
  // Room above the bars for the target line's name.
  if (target !== null) box = { ...box, y: box.y + TARGET_ROOM, h: box.h - TARGET_ROOM };
  const band = box.h / n;
  const labelSize = clamp(band * 0.4, 18, 30);
  const valueSize = labelSize;
  const changes = changesOf(p, look, layout);
  const changeSize = Math.round(valueSize * 0.8);
  const shown = p.labels.map((_, i) => shownOf(p, i, layout));

  // Pictures (3:4) left of the names.
  const axisH = look.showValues ? 0 : 36;
  const picH = p.images.some(Boolean) ? Math.min(((box.h - axisH) / n) * 0.86, 120) : 0;
  const picW = picH * 0.75;
  const picGap = picW ? 14 : 0;

  ctx.font = sans(600, labelSize);
  const labelW = Math.min(
    box.w * 0.38 - picW,
    Math.max(0, ...p.labels.map((l) => ctx.measureText(l).width)),
  );
  const gap = labelW > 0 ? 20 : 0;
  ctx.font = sans(600, changeSize);
  const changeW = Math.max(0, ...changes.map((c) => (c ? ctx.measureText(c.text).width + 12 : 0)));
  const versusW = Math.max(
    0,
    ...shown
      .flat()
      .map((s) =>
        s.versus === null ? 0 : ctx.measureText(`vs ${formatValue(s.versus, look)}`).width + 10,
      ),
  );
  ctx.font = sans(600, valueSize);
  const valueW = look.showValues
    ? Math.max(0, ...shown.flat().map((s) => ctx.measureText(formatValue(s.value, look)).width)) +
      14 +
      changeW +
      versusW
    : 0;
  const left = box.x + picW + picGap;
  const plot: Box = {
    x: left + labelW + gap + (min < 0 ? valueW : 0),
    y: box.y,
    w: box.x + box.w - left - labelW - gap - valueW - (min < 0 ? valueW : 0),
    h: box.h - axisH,
  };
  const bandH = plot.h / n;
  const ticks = look.showValues ? [] : niceTicks(min, max);
  const lo = ticks.length ? Math.min(min, ticks[0]!) : min;
  const hi = ticks.length ? Math.max(max, ticks[ticks.length - 1]!) : max;
  const xOf = (v: number) => plot.x + ((v - lo) / (hi - lo || 1)) * plot.w;
  const maxAbs = Math.max(Math.abs(min), Math.abs(max));

  if (ticks.length) {
    ctx.font = sans(500, 20);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const v of ticks) {
      ctx.fillStyle = t.grid;
      vline(ctx, xOf(v), plot.y, plot.y + plot.h);
      ctx.fillStyle = t.ink2;
      ctx.fillText(formatTick(v, look, maxAbs), xOf(v), plot.y + plot.h + 10);
    }
  }

  const slots = layout === 'grouped' ? k : 1;
  const groupT = Math.min(bandH * 0.72, slots === 1 ? 72 : 36 * slots);
  const thick = (groupT - 2 * (slots - 1)) / slots;
  for (let i = 0; i < n; i++) {
    const top = plot.y + i * bandH;
    const slotY = (slot: number) => top + (bandH - groupT) / 2 + slot * (thick + 2);
    const img = p.images[i];
    if (img) picture(ctx, img, box.x, top + (bandH - picH) / 2, picW, picH);
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, p.labels[i]!, labelW), left, top + bandH / 2);

    const grown = growOf(g, i, n, seq);
    for (const m of marksOf(p, i, layout, t)) {
      const th = m.narrow ? thick * 0.5 : thick;
      const y = slotY(m.slot) + (thick - th) / 2;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      bar(ctx, true, xOf(m.from * grown), xOf(m.to * grown), y, th, m.round);
      ctx.globalAlpha = 1;
      // A gap of background between stacked pieces.
      if (m.from !== 0 && grown > 0) {
        ctx.fillStyle = t.surface;
        vline(ctx, xOf(m.from * grown), y, y + th, 2);
      }
    }

    shown[i]!.forEach((s, idx) => {
      const y = slotY(s.slot);
      const v = s.value * grown;
      const tip = s.end * grown;
      let end = xOf(tip) + (tip < 0 ? -10 : 10);
      const size = Math.min(valueSize, thick * 0.9);
      if (look.showValues && grown > 0 && size >= 11) {
        ctx.font = sans(600, size);
        ctx.fillStyle = t.ink;
        ctx.textAlign = tip < 0 ? 'right' : 'left';
        const text = formatValue(v, look);
        ctx.fillText(text, end, y + thick / 2);
        end += (tip < 0 ? -1 : 1) * ctx.measureText(text).width;
        const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
        const change = idx === 0 ? changes[i] : null;
        if (tip >= 0 && fade > 0 && (change || s.versus !== null)) {
          ctx.globalAlpha = fade;
          ctx.font = sans(600, Math.min(changeSize, size));
          ctx.textAlign = 'left';
          if (s.versus !== null) {
            ctx.fillStyle = t.ink2;
            const vs = `vs ${formatValue(s.versus, look)}`;
            ctx.fillText(vs, end + 10, y + thick / 2);
            end += 10 + ctx.measureText(vs).width;
          }
          if (change) {
            ctx.fillStyle = changeColor(t, change.dir);
            ctx.fillText(change.text, end + 12, y + thick / 2);
            end += 12 + ctx.measureText(change.text).width;
          }
          ctx.globalAlpha = 1;
        }
      }
      // The note by the highlighted bar: after its number, or inside the bar's end.
      if (i === p.focus && idx === 0 && look.note.trim() && fadeIn(g) > 0 && tip >= 0) {
        ctx.globalAlpha = fadeIn(g);
        const w = Math.min(pillWidth(ctx, look.note.trim()), box.w * 0.6);
        const right = box.x + box.w;
        const x = end + 14 + w <= right ? end + 14 : Math.max(xOf(0) + 8, xOf(tip) - 10 - w);
        pill(ctx, t, look.note.trim(), x, y + thick / 2, Math.min(w, right - x));
        ctx.globalAlpha = 1;
      }
    });
  }
  ctx.fillStyle = t.axis;
  vline(ctx, xOf(0), plot.y, plot.y + plot.h, 2);
  if (target !== null) {
    const x = xOf(target);
    dashed(ctx, t, x, plot.y - 6, x, plot.y + plot.h);
    const right = x > plot.x + plot.w * 0.7;
    targetName(
      ctx,
      t,
      look,
      target,
      right ? x + 10 : x - 10,
      plot.y - TARGET_ROOM / 2 - 4,
      right ? 'right' : 'left',
    );
  }
}

/** Vertical columns with names underneath. */
export function drawColumns(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  const n = p.labels.length;
  const k = p.series.length;
  const layout = layoutOf(p, look);
  const slots = layout === 'grouped' ? k : 1;
  const seq = look.growStyle === 'oneByOne';
  const target = targetOf(look);
  const shown = p.labels.map((_, i) => shownOf(p, i, layout));
  // Values that would be too small to read on narrow columns: show the axis instead.
  if (look.showValues) {
    const bandW = box.w / n;
    const thickness =
      (Math.min(bandW * 0.72, slots === 1 ? 140 : 56 * slots) - 2 * (slots - 1)) / slots;
    const room = slots === 1 ? bandW - 4 : thickness + 6;
    const size = clamp(Math.min(26, bandW * 0.24), 11, 26);
    ctx.font = sans(600, size);
    const readable = shown
      .flat()
      .every(
        (s) =>
          Math.min(size, (size * room) / ctx.measureText(formatValue(s.value, look)).width) >= 13,
      );
    if (!readable) look = { ...look, showValues: false };
  }
  const [min, max] = domainOf([...scaleValues(p.whole ?? p, layout), target]);
  const maxAbs = Math.max(Math.abs(min), Math.abs(max));
  const ticks = look.showValues ? [] : niceTicks(min, max);

  ctx.font = sans(500, 20);
  const axisW = ticks.length
    ? Math.max(...ticks.map((v) => ctx.measureText(formatTick(v, look, maxAbs)).width)) + 14
    : 0;
  const plotX = box.x + axisW;
  const plotW = box.w - axisW;
  const bandW = plotW / n;

  // Names: up to two lines under each column, with a picture (3:4) above and the change
  // from the column before (or "vs" the one behind) below.
  let labelSize = clamp(bandW * 0.26, 15, 26);
  ctx.font = sans(600, labelSize);
  const labelLines = p.labels.map((l) => wrap(ctx, l, bandW - 8, 2));
  // Names that don't fit under their column are slanted instead of cut short, and when even
  // slanted names would touch, every few are shown.
  const slant = labelLines.some(
    (ls, i) => ls.join(' ') !== p.labels[i]!.trim().split(/\s+/).join(' '),
  );
  let every = 1;
  let slantLen = 0;
  if (slant) {
    labelSize = clamp(bandW * 0.62, 14, 22);
    ctx.font = sans(600, labelSize);
    every = Math.max(1, Math.ceil((labelSize * 1.2) / (bandW * Math.SQRT1_2)));
    slantLen = Math.min(
      Math.max(...p.labels.map((l) => ctx.measureText(l).width), 1),
      Math.max(120, box.h * 0.26),
    );
  }
  const lines = slant ? 0 : Math.max(1, ...labelLines.map((l) => l.length));
  const picW = p.images.some(Boolean) ? Math.min(bandW * 0.7, 96, box.h * 0.16) : 0;
  const picH = picW * (4 / 3);
  const changes = changesOf(p, look, layout);
  const versus = shown.map((s) => s[0]?.versus ?? null);
  const changeSize = Math.round(clamp(bandW * 0.22, 13, 22));
  const underCount =
    (changes.some(Boolean) ? 1 : 0) + (versus.some((v) => v !== null) && look.showValues ? 1 : 0);
  const changeH = underCount * (changeSize * 1.3 + 4);
  const labelH =
    (slant ? slantLen * Math.SQRT1_2 + labelSize : lines * labelSize * 1.2) +
    14 +
    (picH ? picH + 12 : 0) +
    changeH;
  const noteH = p.focus >= 0 && look.note.trim() ? PILL_H + 14 : 0;
  const pins = placePins(ctx, look, p.labels, (i) => plotX + i * bandW + bandW / 2, box);
  const pinsH = pinsHeight(pins);

  const groupW = Math.min(bandW * 0.72, slots === 1 ? 140 : 56 * slots);
  const thick = (groupW - 2 * (slots - 1)) / slots;
  const valueSize = clamp(Math.min(26, bandW * 0.24), 11, 26);
  ctx.font = sans(600, valueSize);
  const sizeFor = (text: string) => {
    const w = ctx.measureText(text).width;
    const room = slots === 1 ? bandW - 4 : thick + 6;
    return w <= room ? valueSize : (valueSize * room) / w;
  };
  const room = look.showValues ? valueSize + 12 : 0;
  const plot: Box = {
    x: plotX,
    y: box.y + pinsH + (max > 0 ? room : 0) + noteH,
    w: plotW,
    h: box.h - pinsH - labelH - (max > 0 ? room : 0) - (min < 0 ? room : 0) - noteH,
  };
  const lo = ticks.length ? Math.min(min, ticks[0]!) : min;
  const hi = ticks.length ? Math.max(max, ticks[ticks.length - 1]!) : max;
  const yOf = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo || 1)) * plot.h;

  if (ticks.length) {
    ctx.font = sans(500, 20);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const v of ticks) {
      ctx.fillStyle = t.grid;
      hline(ctx, plot.x, plot.x + plot.w, yOf(v));
      ctx.fillStyle = t.ink2;
      ctx.fillText(formatTick(v, look, maxAbs), plot.x - 14, yOf(v));
    }
  }

  for (let i = 0; i < n; i++) {
    const left = plot.x + i * bandW;
    const slotX = (slot: number) => left + (bandW - groupW) / 2 + slot * (thick + 2);
    const grown = growOf(g, i, n, seq);
    for (const m of marksOf(p, i, layout, t)) {
      const th = m.narrow ? thick * 0.5 : thick;
      const x = slotX(m.slot) + (thick - th) / 2;
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.color;
      bar(ctx, false, yOf(m.from * grown), yOf(m.to * grown), x, th, m.round);
      ctx.globalAlpha = 1;
      if (m.from !== 0 && grown > 0) {
        ctx.fillStyle = t.surface;
        hline(ctx, x, x + th, yOf(m.from * grown), 2);
      }
    }
    shown[i]!.forEach((s, idx) => {
      const x = slotX(s.slot);
      const v = s.value * grown;
      const tip = s.end * grown;
      if (i === p.focus && idx === 0 && look.note.trim() && fadeIn(g) > 0) {
        // The note above the highlighted column (and its number), kept inside the picture.
        ctx.globalAlpha = fadeIn(g);
        const top = Math.min(yOf(tip), yOf(0)) - (look.showValues && tip >= 0 ? room : 0);
        const w = Math.min(pillWidth(ctx, look.note.trim()), box.w);
        const cx = left + bandW / 2;
        const px = clamp(cx - w / 2, box.x, box.x + box.w - w);
        pill(ctx, t, look.note.trim(), px, top - 8 - PILL_H / 2, w);
        ctx.globalAlpha = 1;
      }
      if (!look.showValues || grown === 0) return;
      const text = formatValue(v, look);
      const size = Math.min(valueSize, sizeFor(text));
      if (size < 11) return;
      ctx.font = sans(600, size);
      ctx.fillStyle = t.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = tip < 0 ? 'top' : 'bottom';
      ctx.fillText(text, x + thick / 2, yOf(tip) + (tip < 0 ? 8 : -8));
      ctx.font = sans(600, valueSize);
    });
    ctx.font = sans(600, labelSize);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let below = Math.max(yOf(0), yOf(lo)) + (min < 0 ? room : 0) + 12;
    const img = p.images[i];
    if (img) picture(ctx, img, left + (bandW - picW) / 2, below, picW, picH);
    if (picH) below += picH + 12;
    if (slant) {
      if (i % every === 0) {
        // Ends under the column, running down to the left; kept inside the picture.
        const cx = left + bandW / 2;
        const room = Math.min(slantLen, (cx - (box.x - 36)) / Math.SQRT1_2);
        ctx.save();
        ctx.translate(cx, below + labelSize * 0.5);
        ctx.rotate(-Math.PI / 4);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(fit(ctx, p.labels[i]!, room), 0, 0);
        ctx.restore();
        ctx.textAlign = 'center';
      }
      below += slantLen * Math.SQRT1_2 + labelSize + 4;
    } else {
      labelLines[i]!.forEach((line, li) => {
        ctx.fillText(line, left + bandW / 2, below + li * labelSize * 1.2);
      });
      below += lines * labelSize * 1.2 + 4;
    }
    const fade = seq ? clamp((grown - 0.85) / 0.15, 0, 1) : fadeIn(g);
    if (fade > 0) {
      ctx.globalAlpha = fade;
      ctx.font = sans(600, changeSize);
      const vs = versus[i];
      if (vs !== null && vs !== undefined && look.showValues) {
        ctx.fillStyle = t.ink2;
        ctx.fillText(fit(ctx, `vs ${formatValue(vs, look)}`, bandW - 4), left + bandW / 2, below);
        below += changeSize * 1.3 + 4;
      }
      const change = changes[i];
      if (change) {
        ctx.fillStyle = changeColor(t, change.dir);
        ctx.fillText(fit(ctx, change.text, bandW - 4), left + bandW / 2, below);
      }
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = t.axis;
  hline(ctx, plot.x, plot.x + plot.w, yOf(0), 2);
  if (target !== null) {
    const y = yOf(target);
    dashed(ctx, t, plot.x, y, plot.x + plot.w, y);
    targetName(ctx, t, look, target, plot.x + plot.w, y - 18, 'right');
  }
  drawPins(
    ctx,
    t,
    pins,
    box.y,
    (i) => {
      const end = Math.max(0, ...shown[i]!.map((s) => s.end));
      const note = i === p.focus && look.note.trim() ? PILL_H + 8 : 0;
      return yOf(end) - (look.showValues && end > 0 ? room : 0) - note;
    },
    (i) => (seq ? clamp((growOf(g, i, n, true) - 0.85) / 0.15, 0, 1) : fadeIn(g)),
  );
}

/** Lines over time (or any order): one line per series, values at the ends. */
export function drawLines(
  ctx: CanvasRenderingContext2D,
  p: Prepared,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
  /** A picture for each line, ridden at its end. */
  images: (HTMLImageElement | undefined)[] = [],
) {
  const n = p.labels.length;
  // A carousel slide: scaled like the whole chart, so the slides line up.
  const all = (p.whole ?? p).series.flatMap((s) => s.values);
  const nums = all.filter((v): v is number => v !== null);
  const target = targetOf(look);
  const dataMin = Math.min(...nums, ...(target === null ? [] : [target]));
  const dataMax = Math.max(...nums, ...(target === null ? [] : [target]));
  // Lines don't need zero: start near the data unless it's close to zero anyway.
  const min = dataMin >= 0 && dataMin < (dataMax - dataMin) * 1.5 ? 0 : dataMin;
  const ticks = niceTicks(min, dataMax);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const maxAbs = Math.max(Math.abs(lo), Math.abs(hi));

  ctx.font = sans(500, 20);
  const axisW =
    Math.max(...ticks.map((v) => ctx.measureText(formatTick(v, look, maxAbs)).width)) + 14;
  const valueSize = 24;
  ctx.font = sans(700, valueSize);
  const ends = p.series.map((s) => {
    const last = [...s.values].reverse().find((v) => v !== null);
    return last === undefined || last === null ? '' : formatValue(last, look);
  });
  const endPic = images.some(Boolean) ? 36 : 0;
  const endW =
    (look.showValues ? Math.max(0, ...ends.map((e) => ctx.measureText(e).width)) + 24 : 12) +
    endPic;
  const labelSize = 20;
  const note = p.focus >= 0 ? look.note.trim() : '';
  const noteH = note ? PILL_H + 10 : 0;
  const plotX = box.x + axisW;
  const plotW = box.w - axisW - endW;
  const pins = placePins(
    ctx,
    look,
    p.labels,
    (i) => (n === 1 ? plotX + plotW / 2 : plotX + (plotW * i) / (n - 1)),
    box,
  );
  const pinsH = pinsHeight(pins);
  const plot: Box = {
    x: plotX,
    y: box.y + noteH + pinsH + (look.showValues ? valueSize + 20 : 8),
    w: plotW,
    h: box.h - 40 - noteH - pinsH - (look.showValues ? valueSize + 20 : 8),
  };
  const xOf = (i: number) => (n === 1 ? plot.x + plot.w / 2 : plot.x + (plot.w * i) / (n - 1));
  const yOf = (v: number) => plot.y + plot.h - ((v - lo) / (hi - lo || 1)) * plot.h;

  ctx.font = sans(500, 20);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const v of ticks) {
    ctx.fillStyle = v === 0 ? t.axis : t.grid;
    hline(ctx, plot.x, plot.x + plot.w, yOf(v), v === 0 ? 2 : 1);
    ctx.fillStyle = t.ink2;
    ctx.fillText(formatTick(v, look, maxAbs), plot.x - 14, yOf(v));
  }

  // Names along the bottom, every few when crowded.
  ctx.font = sans(500, labelSize);
  const widest = Math.max(...p.labels.map((l) => ctx.measureText(l).width), 1);
  const stepW = n > 1 ? plot.w / (n - 1) : plot.w;
  const every = Math.max(1, Math.ceil((Math.min(widest, 220) + 18) / stepW));
  ctx.fillStyle = t.ink2;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  for (let i = 0; i < n; i += every) {
    const text = fit(ctx, p.labels[i]!, Math.min(220, stepW * every - 12));
    // Centered under its point, but kept inside the picture.
    const half = ctx.measureText(text).width / 2;
    const x = clamp(xOf(i), box.x + half, box.x + box.w - half);
    ctx.fillText(text, x, plot.y + plot.h + 12);
  }

  if (target !== null) {
    const y = yOf(target);
    dashed(ctx, t, plot.x, y, plot.x + plot.w, y);
    targetName(ctx, t, look, target, plot.x + 8, y - 18, 'left');
  }

  // The highlighted point: a guide line up to its note.
  if (p.focus >= 0) {
    const x = xOf(p.focus);
    ctx.fillStyle = t.ink2;
    vline(ctx, x, box.y + (note ? PILL_H : 0), plot.y + plot.h, 2);
    if (note && fadeIn(g) > 0) {
      ctx.globalAlpha = fadeIn(g);
      const w = Math.min(pillWidth(ctx, note), box.w);
      pill(ctx, t, note, clamp(x - w / 2, box.x, box.x + box.w - w), box.y + PILL_H / 2, w);
      ctx.globalAlpha = 1;
    }
  }

  const markers = n <= 24;
  // Growing: the lines draw themselves from left to right.
  ctx.save();
  if (g < 1) {
    ctx.beginPath();
    ctx.rect(
      box.x,
      box.y - 20,
      plot.x - box.x + plot.w * (look.growStyle === 'oneByOne' ? g : easeInOut(g)) + 10,
      box.h + 40,
    );
    ctx.clip();
  }
  p.series.forEach((s) => {
    // Runs of values without gaps.
    const runs: Array<Array<[number, number]>> = [];
    let run: Array<[number, number]> = [];
    s.values.forEach((v, i) => {
      if (v === null) {
        if (run.length) runs.push(run);
        run = [];
      } else run.push([xOf(i), yOf(v)]);
    });
    if (run.length) runs.push(run);

    if (p.series.length === 1) {
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = s.color;
      for (const r of runs) {
        if (r.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(r[0]![0], yOf(Math.max(lo, Math.min(0, hi))));
        r.forEach(([x, y]) => ctx.lineTo(x, y));
        ctx.lineTo(r[r.length - 1]![0], yOf(Math.max(lo, Math.min(0, hi))));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const r of runs) {
      ctx.beginPath();
      r.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    const points = runs.flat();
    const dots = markers ? points : points.slice(-1);
    for (const [x, y] of dots) {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = t.surface;
      ctx.stroke();
    }
  });
  ctx.restore();

  drawPins(
    ctx,
    t,
    pins,
    box.y + noteH,
    (i) =>
      Math.min(
        ...p.series.map((s) => {
          const v = s.values[i];
          return v === null || v === undefined ? plot.y + plot.h : yOf(v) - 8;
        }),
      ),
    () => fadeIn(g),
  );

  // Line ends: each line's picture and number beside its last point, moved apart so none
  // covers another (a short line joins a moved one to its point).
  const fade = fadeIn(g);
  if (fade > 0 && (look.showValues || endPic)) {
    const endH = Math.max(look.showValues ? valueSize * 1.15 : 0, endPic ? 44 : 0);
    const heads = p.series
      .flatMap((s, j) => {
        const i = s.values
          .map((v, idx) => (v === null ? -1 : idx))
          .filter((idx) => idx >= 0)
          .pop();
        return i === undefined ? [] : [{ j, x: xOf(i), y: yOf(s.values[i]!) }];
      })
      .sort((a, b) => a.y - b.y);
    const ys = heads.map((h) => h.y);
    for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k]!, ys[k - 1]! + endH);
    const lowest = plot.y + plot.h + 10;
    if (ys.length && ys[ys.length - 1]! > lowest) {
      ys[ys.length - 1] = lowest;
      for (let k = ys.length - 2; k >= 0; k--) ys[k] = Math.min(ys[k]!, ys[k + 1]! - endH);
    }
    ctx.save();
    ctx.globalAlpha = fade;
    heads.forEach((h, k) => {
      const ly = ys[k]!;
      const lx = h.x + 16;
      if (Math.abs(ly - h.y) > 3) {
        ctx.strokeStyle = t.ink2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(h.x + 9, h.y);
        ctx.lineTo(lx, ly);
        ctx.stroke();
      }
      let x = lx + 2;
      const img = images[h.j];
      if (img) {
        picture(ctx, img, x, ly - 20, 30, 40);
        x += 36;
      }
      if (look.showValues) {
        ctx.font = sans(700, valueSize);
        ctx.fillStyle = t.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ends[h.j]!, x, ly);
      }
    });
    ctx.restore();
  }

  if (!look.showValues || fade === 0) return;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.font = sans(700, valueSize);
  ctx.fillStyle = t.ink;
  // One series: also the highest point, if it isn't the last.
  if (p.series.length === 1) {
    const values = p.series[0]!.values;
    let top = -1;
    values.forEach((v, i) => {
      if (v !== null && (top < 0 || v > values[top]!)) top = i;
    });
    const lastIdx = values
      .map((v, i) => (v === null ? -1 : i))
      .filter((i) => i >= 0)
      .pop();
    if (top >= 0 && top !== lastIdx) {
      ctx.textAlign = top === 0 ? 'left' : 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatValue(values[top]!, look), xOf(top), yOf(values[top]!) - 14);
    }
  }
  ctx.restore();
}

/** Pie or donut with a legend of names, amounts and shares. */
export function drawPie(
  ctx: CanvasRenderingContext2D,
  slices: Slice[],
  look: GraphLook,
  t: Theme,
  box: Box,
  donut: boolean,
  g: number,
) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const pct = (v: number) => {
    const p = (v / total) * 100;
    return `${p < 10 && p !== 0 ? p.toFixed(1).replace(/\.0$/, '') : Math.round(p)}%`;
  };
  const side = look.shape === 'wide';
  const cols = !side && slices.length > 4 ? 2 : 1;
  const rowH = 46;
  const legendRows = Math.ceil(slices.length / cols);
  const legendH = legendRows * rowH;

  let cx: number, cy: number, r: number;
  let legend: Box;
  if (side) {
    r = Math.min(box.h / 2, box.w * 0.22);
    cx = box.x + r;
    cy = box.y + box.h / 2;
    const lx = box.x + r * 2 + 56;
    legend = { x: lx, y: cy - legendH / 2, w: box.x + box.w - lx, h: legendH };
  } else {
    r = Math.min(box.w / 2, (box.h - legendH - 40) / 2);
    cx = box.x + box.w / 2;
    cy = box.y + r;
    legend = { x: box.x, y: box.y + r * 2 + 40, w: box.w, h: legendH };
  }

  const inner = donut ? r * 0.58 : 0;
  // Growing: the slices sweep round from the top.
  const start = -Math.PI / 2;
  // One by one: each slice sweeps in its own turn.
  let end = start + Math.PI * 2 * easeInOut(g);
  if (look.growStyle === 'oneByOne' && g < 1) {
    const at = g * slices.length;
    const done = Math.floor(at);
    const before = slices.slice(0, done).reduce((n, s) => n + s.value, 0);
    const part = (slices[done]?.value ?? 0) * easeOut(at - done);
    end = start + ((before + part) / total) * Math.PI * 2;
  }
  let a = start;
  for (const s of slices) {
    const sweep = Math.min((s.value / total) * Math.PI * 2, end - a);
    if (sweep <= 0) break;
    ctx.beginPath();
    if (donut) {
      ctx.arc(cx, cy, r, a, a + sweep);
      ctx.arc(cx, cy, inner, a + sweep, a, true);
    } else {
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a, a + sweep);
    }
    ctx.closePath();
    ctx.fillStyle = s.color;
    ctx.fill();
    a += sweep;
  }
  // Surface-colored gaps between slices.
  if (slices.length > 1) {
    ctx.strokeStyle = t.surface;
    ctx.lineWidth = 4;
    a = start;
    for (const s of slices) {
      if (a >= end - 0.01 && g < 1) break;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1));
      ctx.stroke();
      a += (s.value / total) * Math.PI * 2;
    }
  }

  // Shares inside slices big enough to hold them.
  if (look.showValues && fadeIn(g) > 0) {
    ctx.globalAlpha = fadeIn(g);
    const size = clamp(r * 0.11, 16, 34);
    ctx.font = sans(700, size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const mid = donut ? (inner + r) / 2 : r * 0.64;
    a = -Math.PI / 2;
    for (const s of slices) {
      const sweep = (s.value / total) * Math.PI * 2;
      const text = pct(s.value);
      const w = ctx.measureText(text).width;
      // Room along the arc and across the ring.
      if (sweep * mid > w + 16 && (!donut || r - inner > size + 8)) {
        ctx.fillStyle = t.onFill(s.color);
        ctx.fillText(text, cx + Math.cos(a + sweep / 2) * mid, cy + Math.sin(a + sweep / 2) * mid);
      }
      a += sweep;
    }
    ctx.globalAlpha = 1;
  }

  if (donut) {
    const big = clamp(r * 0.26, 24, 96);
    ctx.font = sans(700, big);
    // The full total sets the size, so the number doesn't change size as it counts up.
    const scaleDown = Math.min(1, (inner * 1.6) / ctx.measureText(formatValue(total, look)).width);
    const text = formatValue(
      look.growStyle === 'oneByOne'
        ? slices.reduce((sum, s, j) => sum + s.value * growOf(g, j, slices.length, true), 0)
        : total * easeInOut(g),
      look,
    );
    ctx.font = sans(700, big * scaleDown);
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, cx, cy + big * scaleDown * 0.3);
    ctx.font = sans(500, clamp(r * 0.09, 16, 30));
    ctx.fillStyle = t.ink2;
    ctx.textBaseline = 'top';
    ctx.fillText('Total', cx, cy + big * scaleDown * 0.3 + 12);
  }

  const colW = legend.w / cols;
  const picW = slices.some((s) => s.image) ? 30 : 0;
  const nameX = 32 + (picW ? picW + 10 : 0);
  slices.forEach((s, i) => {
    const col = cols === 2 ? Math.floor(i / legendRows) : 0;
    const row = cols === 2 ? i % legendRows : i;
    const x = legend.x + col * colW;
    const y = legend.y + row * rowH + rowH / 2;
    const right = x + colW - (cols === 2 && col === 0 ? 32 : 0);
    ctx.fillStyle = s.color;
    swatch(ctx, x, y - 10);
    if (s.image) picture(ctx, s.image, x + 32, y - 20, picW, 40);
    const amount = `${formatValue(s.value, look)} · ${pct(s.value)}`;
    ctx.font = sans(500, 24);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = t.ink2;
    const amountW = ctx.measureText(amount).width;
    ctx.fillText(amount, right, y);
    ctx.font = sans(600, 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = t.ink;
    ctx.fillText(fit(ctx, s.label, right - x - nameX - amountW - 16), x + nameX, y);
  });
}
