/** Chart maker: world map. */
import {
  type GraphData,
  type GraphLook,
  type Theme,
  clamp,
  formatValue,
  parseValue,
  unitScale,
} from './core';
import { type Box, fadeIn, fit, growOf, rounded, sans } from './draw';

// ── World map ──────────────────────────────────────────────────────────────

interface World {
  width: number;
  height: number;
  countries: Array<{ name: string; path: string; x: number; y: number }>;
  /** Places too small for the outlines, drawn as dots. */
  points: Array<{ name: string; x: number; y: number }>;
}
let world: (World & { shapes: Path2D[] }) | null = null;
let worldLoad: Promise<void> | null = null;

/** Loads the country outlines (once, and only when a map is drawn). */
export function loadWorld(): Promise<void> {
  worldLoad ??= import('@/data/world.json')
    .then((m) => {
      const w = m.default as World;
      world = { ...w, shapes: w.countries.map((c) => new Path2D(c.path)) };
    })
    .catch(() => {
      worldLoad = null;
    });
  return worldLoad;
}

/** A place name made comparable: "U.S.A." → "usa", "Côte d'Ivoire" → "cote divoire". */
const placeKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.'’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');

const USA = 'United States of America';
const GULF = ['Saudi Arabia', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain', 'Oman'];
/** Other names for places (and groups of them) as box office tables write them. */
const PLACE_NAMES: Record<string, string[]> = {
  usa: [USA],
  us: [USA],
  'united states': [USA],
  america: [USA],
  'north america': [USA, 'Canada'],
  'us and canada': [USA, 'Canada'],
  'usa and canada': [USA, 'Canada'],
  'us canada': [USA, 'Canada'],
  'usa canada': [USA, 'Canada'],
  uk: ['United Kingdom'],
  britain: ['United Kingdom'],
  'great britain': ['United Kingdom'],
  england: ['United Kingdom'],
  'uk and ireland': ['United Kingdom', 'Ireland'],
  'uk ireland': ['United Kingdom', 'Ireland'],
  uae: ['United Arab Emirates'],
  emirates: ['United Arab Emirates'],
  gcc: GULF,
  'gcc countries': GULF,
  gulf: GULF,
  'gulf countries': GULF,
  'middle east': GULF,
  korea: ['South Korea'],
  's korea': ['South Korea'],
  'republic of korea': ['South Korea'],
  'russian federation': ['Russia'],
  'czech republic': ['Czechia'],
  bosnia: ['Bosnia and Herz.'],
  'bosnia and herzegovina': ['Bosnia and Herz.'],
  drc: ['Dem. Rep. Congo'],
  'dr congo': ['Dem. Rep. Congo'],
  'democratic republic of the congo': ['Dem. Rep. Congo'],
  'central african republic': ['Central African Rep.'],
  'dominican republic': ['Dominican Rep.'],
  'south sudan': ['S. Sudan'],
  swaziland: ['eSwatini'],
  'north macedonia': ['Macedonia'],
  'ivory coast': ["Côte d'Ivoire"],
  'equatorial guinea': ['Eq. Guinea'],
  'solomon islands': ['Solomon Is.'],
  'falkland islands': ['Falkland Is.'],
  'western sahara': ['W. Sahara'],
  'east timor': ['Timor-Leste'],
  burma: ['Myanmar'],
  holland: ['Netherlands'],
  turkiye: ['Turkey'],
  'australia and new zealand': ['Australia', 'New Zealand'],
  'australia nz': ['Australia', 'New Zealand'],
  anz: ['Australia', 'New Zealand'],
  trinidad: ['Trinidad and Tobago'],
  macao: ['Macau'],
  hongkong: ['Hong Kong'],
  'mainland china': ['China'],
  scandinavia: ['Norway', 'Sweden', 'Denmark'],
};
/** Rows that are not a place: totals and leftovers. */
const NOT_A_PLACE =
  /^(grand )?total$|^worldwide$|^world$|^global$|^overseas$|^international$|^others?$|^rest of (the )?world$|^row$/;

let placeIndex: Map<string, { shapes: number[]; points: number[] }> | null = null;
function placeOf(label: string) {
  if (!world) return null;
  if (!placeIndex) {
    const index = new Map<string, { shapes: number[]; points: number[] }>();
    const byName = new Map<string, { shapes: number[]; points: number[] }>();
    world.countries.forEach((c, i) => byName.set(c.name, { shapes: [i], points: [] }));
    world.points.forEach((c, i) => byName.set(c.name, { shapes: [], points: [i] }));
    for (const [name, place] of byName) index.set(placeKey(name), place);
    for (const [alias, names] of Object.entries(PLACE_NAMES)) {
      const parts = names.map((n) => byName.get(n)).filter((p) => !!p);
      index.set(alias, {
        shapes: parts.flatMap((p) => p.shapes),
        points: parts.flatMap((p) => p.points),
      });
    }
    placeIndex = index;
  }
  return placeIndex.get(placeKey(label)) ?? null;
}

interface MapItem {
  label: string;
  value: number;
  shapes: number[];
  points: number[];
}

/** The map's places, biggest first (totals and "Others" left out). */
export function mapItems(data: GraphData, look: GraphLook): MapItem[] {
  const scale = unitScale(look);
  return data.rows
    .map((r) => ({ label: r.label.trim(), value: parseValue(r.values[0] ?? '', scale) }))
    .filter(
      (r): r is { label: string; value: number } =>
        !!r.label && r.value !== null && r.value > 0 && !NOT_A_PLACE.test(placeKey(r.label)),
    )
    .map((r) => {
      const place = placeOf(r.label);
      return { ...r, shapes: place?.shapes ?? [], points: place?.points ?? [] };
    })
    .sort((a, b) => b.value - a.value);
}

/** Row names the map can't place (after loading its outlines). */
export async function unplacedNames(data: GraphData): Promise<string[]> {
  await loadWorld();
  if (!world) return [];
  return data.rows
    .map((r) => r.label.trim())
    .filter((l) => l && !NOT_A_PLACE.test(placeKey(l)) && !placeOf(l));
}

/**
 * Countries shaded by their number (one color, stronger for more), the top ones numbered, with
 * a ranked list beside or below.
 */
export function drawMap(
  ctx: CanvasRenderingContext2D,
  data: GraphData,
  look: GraphLook,
  t: Theme,
  box: Box,
  g: number,
) {
  if (!world) {
    ctx.font = sans(500, 28);
    ctx.fillStyle = t.ink2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Loading the map…', box.x + box.w / 2, box.y + box.h / 2);
    return;
  }
  const w = world;
  const items = mapItems(data, look);
  const n = items.length;
  const seq = look.growStyle === 'oneByOne';
  const color = t.series[look.color % t.series.length]!;
  const placed = items.filter((it) => it.shapes.length || it.points.length);
  const max = Math.max(1e-9, ...placed.map((it) => it.value));
  // One color, light to strong; square root so a few big places don't wash out the rest.
  const strength = (v: number) => 0.18 + 0.82 * Math.sqrt(v / max);
  const side = box.w / box.h > 1.5;
  const listW = side ? Math.min(400, box.w * 0.38) : box.w;
  const k = Math.min(
    (side ? box.w - listW - 32 : box.w) / w.width,
    (side ? box.h : box.h * 0.6) / w.height,
  );
  const mw = w.width * k;
  const mh = w.height * k;
  const mx = side ? box.x : box.x + (box.w - mw) / 2;
  const my = side ? box.y + (box.h - mh) / 2 : box.y;
  const grownOf = (i: number) => growOf(g, i, n, seq);

  ctx.save();
  ctx.translate(mx, my);
  ctx.scale(k, k);
  ctx.fillStyle = t.grid;
  for (const s of w.shapes) ctx.fill(s);
  items.forEach((it, i) => {
    const a = strength(it.value) * grownOf(i);
    if (a <= 0 || !it.shapes.length) return;
    for (const si of it.shapes) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = t.surface;
      ctx.fill(w.shapes[si]!);
      ctx.globalAlpha = a;
      ctx.fillStyle = color;
      ctx.fill(w.shapes[si]!);
    }
  });
  ctx.globalAlpha = 1;
  ctx.strokeStyle = t.surface;
  ctx.lineWidth = 1 / k;
  ctx.lineJoin = 'round';
  for (const s of w.shapes) ctx.stroke(s);
  ctx.restore();

  // Small places as dots, only when they have a number.
  const dot = (x: number, y: number, a: number) => {
    ctx.fillStyle = t.surface;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  items.forEach((it, i) => {
    const a = strength(it.value) * grownOf(i);
    if (a > 0)
      for (const pi of it.points) dot(mx + w.points[pi]!.x * k, my + w.points[pi]!.y * k, a);
  });

  // The list: as many as fit, in two columns under the map when there are many.
  const rowH = 48;
  const listTop = side ? box.y : my + mh + 28;
  const listH = side ? box.h : box.y + box.h - listTop;
  const perColumn = Math.max(0, Math.floor(listH / rowH));
  const columns = !side && n > perColumn && box.w > 600 ? 2 : 1;
  const listed = items.slice(0, Math.min(10, perColumn * columns));
  const rowsUsed = Math.ceil(listed.length / columns);
  const startY = side ? box.y + (box.h - rowsUsed * rowH) / 2 : listTop;
  const colW = (side ? listW : box.w) / columns;
  const listX = side ? box.x + box.w - listW : box.x;

  // Numbered badges on the map for the listed places, nudged up when they'd overlap.
  const badges: Array<[number, number]> = [];
  const badgeR = 14;
  listed.forEach((it, i) => {
    let x: number;
    let y: number;
    if (it.shapes.length) {
      const c = w.countries[it.shapes[0]!]!;
      [x, y] = [mx + c.x * k, my + c.y * k];
    } else if (it.points.length) {
      const c = w.points[it.points[0]!]!;
      [x, y] = [mx + c.x * k, my + c.y * k - badgeR - 6];
    } else return;
    for (
      let tries = 0;
      tries < 6 && badges.some(([bx, by]) => Math.hypot(bx - x, by - y) < badgeR * 2 + 2);
      tries++
    ) {
      y -= badgeR * 1.6;
    }
    badges.push([x, y]);
    const a = seq ? clamp((grownOf(i) - 0.6) / 0.4, 0, 1) : fadeIn(g);
    if (a <= 0) return;
    ctx.globalAlpha = a;
    badge(ctx, t, i + 1, x, y, badgeR);
    ctx.globalAlpha = 1;
  });

  // Less → more key, in the empty ocean at the map's bottom left.
  if (placed.length > 1 && fadeIn(g) > 0) {
    ctx.globalAlpha = fadeIn(g);
    ctx.font = sans(500, 18);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const ky = my + mh - 16;
    let kx = mx + 4;
    ctx.fillStyle = t.ink2;
    ctx.fillText('Less', kx, ky);
    kx += ctx.measureText('Less').width + 10;
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = t.surface;
      ctx.fillRect(kx, ky - 9, 18, 18);
      ctx.globalAlpha = fadeIn(g) * (0.18 + 0.82 * (s / 4));
      ctx.fillStyle = color;
      ctx.fillRect(kx, ky - 9, 18, 18);
      ctx.globalAlpha = fadeIn(g);
      kx += 22;
    }
    ctx.fillStyle = t.ink2;
    ctx.fillText('More', kx + 6, ky);
    ctx.globalAlpha = 1;
  }

  const big = items[0]?.value ?? 1;
  listed.forEach((it, i) => {
    const grown = grownOf(i);
    if (grown <= 0) return;
    const col = Math.floor(i / rowsUsed);
    const x = listX + col * colW;
    const y = startY + (i % rowsUsed) * rowH + rowH / 2 - 6;
    const right = x + colW - (columns > 1 && col === 0 ? 28 : 0);
    ctx.globalAlpha = clamp(grown * 2, 0, 1);
    badge(ctx, t, i + 1, x + badgeR, y, badgeR);
    ctx.font = sans(700, 24);
    const value = formatValue(it.value * grown, look);
    const valueW = ctx.measureText(formatValue(it.value, look)).width;
    ctx.fillStyle = t.ink;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(value, right, y);
    ctx.font = sans(600, 24);
    ctx.textAlign = 'left';
    const nameX = x + badgeR * 2 + 12;
    ctx.fillText(fit(ctx, it.label, right - valueW - 16 - nameX), nameX, y);
    // A thin bar for its size, in the map's color.
    ctx.fillStyle = t.grid;
    rounded(ctx, nameX, y + 20, right - nameX, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = color;
    rounded(ctx, nameX, y + 20, Math.max(5, (right - nameX) * (it.value / big) * grown), 5, 2.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

/** A numbered circle (the map's top places). */
function badge(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  n: number,
  x: number,
  y: number,
  r: number,
) {
  ctx.fillStyle = t.ink;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = t.surface;
  ctx.font = sans(700, r * 1.15);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), x, y + 1);
}
