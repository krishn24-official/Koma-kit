/**
 * Manga bubbles and effects: speech, thought and shout bubbles, a caption box, speed
 * lines and focus lines.
 *
 * Every shape is built as SVG path data in the element's own pixels (0…w × 0…h, the tail
 * may reach outside). The preview draws the paths with SVG and the download with
 * `Path2D`, so both are exactly the same shape. Random parts (spikes, lines) come from
 * the element's seed, so they don't change between redraws.
 */
import { TEXT_LINE_HEIGHT } from '@/constants/editor';
import { getFont, toCssFont } from '@/constants/fonts';
import type { MangaElement, MangaKind } from '@/types';

export interface MangaShape {
  /** Outlines: drawn first, twice as thick, so the visible outline sits outside the fill. */
  strokes: string[];
  /** Filled on top of the outlines. */
  fills: string[];
  /** Lines and effects are cut off at the element's box. */
  clip: boolean;
}

export const MANGA_KINDS: Array<{ id: MangaKind; label: string }> = [
  { id: 'speech', label: 'Speech' },
  { id: 'thought', label: 'Thought' },
  { id: 'shout', label: 'Shout' },
  { id: 'caption', label: 'Caption' },
  { id: 'speed', label: 'Speed lines' },
  { id: 'focus', label: 'Focus lines' },
];

/** Bubbles hold text and have an outline; effects are only lines. */
export const isBubble = (kind: MangaKind): boolean => kind !== 'speed' && kind !== 'focus';

/** Bubbles that can point at a speaker. */
export const hasTail = (kind: MangaKind): boolean =>
  kind === 'speech' || kind === 'thought' || kind === 'shout';

/** Same numbers for the same seed (mulberry32). */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

const n = (v: number) => Math.round(v * 100) / 100;
const polygon = (points: Array<[number, number]>) =>
  `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)}` +
  `A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)}Z`;
const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

function roundRect(w: number, h: number, r: number): string {
  return (
    `M${n(r)} 0H${n(w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(w)} ${n(r)}V${n(h - r)}` +
    `A${n(r)} ${n(r)} 0 0 1 ${n(w - r)} ${n(h)}H${n(r)}A${n(r)} ${n(r)} 0 0 1 0 ${n(h - r)}` +
    `V${n(r)}A${n(r)} ${n(r)} 0 0 1 ${n(r)} 0Z`
  );
}

/**
 * The bubble's shapes for a box of `w` × `h` pixels. `stroke` is the outline width in
 * pixels (bubbles only).
 */
export function mangaShape(el: MangaElement, w: number, h: number, stroke: number): MangaShape {
  const random = seededRandom(el.seed);
  const cx = w / 2;
  const cy = h / 2;
  // Leave room for the outline inside the box.
  const rx = Math.max(1, w / 2 - stroke);
  const ry = Math.max(1, h / 2 - stroke);
  const tip: [number, number] | null =
    el.tail && hasTail(el.kind) ? [cx + el.tail.x * w, cy + el.tail.y * h] : null;
  // Direction of the tail, measured on a circle (so it points the same way on any oval).
  const tailAngle = tip ? Math.atan2((tip[1] - cy) / ry, (tip[0] - cx) / rx) : 0;
  const onEllipse = (a: number, k = 1): [number, number] => [
    cx + rx * k * Math.cos(a),
    cy + ry * k * Math.sin(a),
  ];

  switch (el.kind) {
    case 'caption': {
      const d = roundRect(w, h, Math.min(w, h) * 0.06);
      return { strokes: [d], fills: [d], clip: false };
    }

    case 'speech': {
      const body = ellipse(cx, cy, rx, ry);
      if (!tip) return { strokes: [body], fills: [body], clip: false };
      // Tail: a curved wedge from the edge of the oval to the tip.
      const spread = 0.22;
      const b1 = onEllipse(tailAngle - spread, 0.9);
      const b2 = onEllipse(tailAngle + spread, 0.9);
      const mid1: [number, number] = [(b1[0] + tip[0]) / 2, (b1[1] + tip[1]) / 2];
      const mid2: [number, number] = [(b2[0] + tip[0]) / 2, (b2[1] + tip[1]) / 2];
      const bend = (p: [number, number]): [number, number] => [
        p[0] + (cx - tip[0]) * 0.06,
        p[1] + (cy - tip[1]) * 0.06,
      ];
      const [q1, q2] = [bend(mid1), bend(mid2)];
      const tail =
        `M${n(b1[0])} ${n(b1[1])}Q${n(q1[0])} ${n(q1[1])} ${n(tip[0])} ${n(tip[1])}` +
        `Q${n(q2[0])} ${n(q2[1])} ${n(b2[0])} ${n(b2[1])}Z`;
      return { strokes: [body, tail], fills: [body, tail], clip: false };
    }

    case 'thought': {
      // Cloud: circles along a slightly smaller oval, plus that oval to fill the middle.
      const perimeter = Math.PI * (rx + ry);
      const count = Math.max(8, Math.min(20, Math.round(perimeter / (Math.min(rx, ry) * 0.6))));
      const bumps: string[] = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + random() * 0.15;
        const [x, y] = onEllipse(a, 0.8);
        const r = (perimeter / count) * (0.5 + random() * 0.12);
        // Keep bumps inside the box.
        const rr = Math.min(r, rx * 0.35, ry * 0.45);
        bumps.push(circle(x, y, rr));
      }
      const middle = ellipse(cx, cy, rx * 0.84, ry * 0.84);
      const dots: string[] = [];
      if (tip) {
        const start = onEllipse(tailAngle, 1);
        const size = Math.min(rx, ry) * 0.22;
        [0.3, 0.6, 0.88].forEach((t, i) => {
          const x = start[0] + (tip[0] - start[0]) * t;
          const y = start[1] + (tip[1] - start[1]) * t;
          dots.push(circle(x, y, size * [0.6, 0.42, 0.28][i]!));
        });
      }
      return { strokes: [...bumps, ...dots], fills: [middle, ...bumps, ...dots], clip: false };
    }

    case 'shout': {
      // Burst: spikes around an oval; the spike nearest the tail reaches the tip.
      const spikes = Math.max(8, Math.round(el.density));
      const points: Array<[number, number]> = [];
      let nearest = 0;
      let nearestGap = Infinity;
      for (let i = 0; i < spikes; i++) {
        const a = (i / spikes) * Math.PI * 2 + (random() - 0.5) * (Math.PI / spikes) * 0.6;
        points.push(onEllipse(a, 0.86 + random() * 0.14));
        const b = a + (Math.PI / spikes) * (0.8 + random() * 0.4);
        points.push(onEllipse(b, 0.62 + random() * 0.08));
        const gap = Math.abs(Math.atan2(Math.sin(a - tailAngle), Math.cos(a - tailAngle)));
        if (gap < nearestGap) {
          nearestGap = gap;
          nearest = i * 2;
        }
      }
      if (tip) points[nearest] = tip;
      const d = polygon(points);
      return { strokes: [d], fills: [d], clip: false };
    }

    case 'speed': {
      // Thin pointed streaks across the box, in its own direction (rotate the element).
      const lines = Math.max(4, Math.round(el.density));
      const fills: string[] = [];
      const thick = h * 0.012 + 2;
      for (let i = 0; i < lines; i++) {
        const y = random() * h;
        const length = w * (0.25 + random() * 0.75);
        const x = random() * (w - length);
        const t = thick * (0.3 + random() * 0.9);
        fills.push(
          polygon([
            [x, y],
            [x + length * 0.45, y - t / 2],
            [x + length, y],
            [x + length * 0.45, y + t / 2],
          ]),
        );
      }
      return { strokes: [], fills, clip: true };
    }

    case 'focus': {
      // Lines from beyond the edges toward the middle, leaving the middle clear.
      const lines = Math.max(12, Math.round(el.density));
      const reach = Math.hypot(w, h) / 2 + 4;
      const innerX = (w / 2) * el.inner;
      const innerY = (h / 2) * el.inner;
      const fills: string[] = [];
      for (let i = 0; i < lines; i++) {
        const a = (i / lines) * Math.PI * 2 + (random() - 0.5) * ((Math.PI * 2) / lines);
        const start = 1 + random() * 0.4;
        const tipPoint: [number, number] = [
          cx + innerX * start * Math.cos(a),
          cy + innerY * start * Math.sin(a),
        ];
        const half = ((Math.PI * 2) / lines) * (0.12 + random() * 0.3);
        fills.push(
          polygon([
            [cx + reach * Math.cos(a - half), cy + reach * Math.sin(a - half)],
            tipPoint,
            [cx + reach * Math.cos(a + half), cy + reach * Math.sin(a + half)],
          ]),
        );
      }
      return { strokes: [], fills, clip: true };
    }
  }
}

export interface MangaTextStyle {
  cssFont: string;
  family: string;
  weight: number;
  fontSize: number;
  lineHeight: number;
  lines: string[];
}

export function mangaTextStyle(el: MangaElement, unit: number): MangaTextStyle {
  const font = getFont(el.fontId);
  const fontSize = el.fontSize * unit;
  return {
    cssFont: toCssFont(font, fontSize),
    family: font.family,
    weight: font.weight,
    fontSize,
    lineHeight: fontSize * TEXT_LINE_HEIGHT,
    lines: el.text.split('\n'),
  };
}

/** Draws the element centred on the origin (the canvas is already moved and rotated). */
export function drawManga(ctx: CanvasRenderingContext2D, el: MangaElement, unit: number): void {
  const w = el.width * unit;
  const h = el.height * unit;
  const stroke = el.strokeWidth * unit;
  const shape = mangaShape(el, w, h, stroke);
  ctx.save();
  ctx.translate(-w / 2, -h / 2);
  if (shape.clip) {
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
  }
  if (stroke > 0 && shape.strokes.length > 0) {
    ctx.lineWidth = stroke * 2;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = el.strokeColor;
    for (const d of shape.strokes) ctx.stroke(new Path2D(d));
  }
  ctx.fillStyle = el.fill;
  for (const d of shape.fills) ctx.fill(new Path2D(d));

  if (isBubble(el.kind) && el.text) {
    const s = mangaTextStyle(el, unit);
    ctx.font = s.cssFont;
    ctx.fillStyle = el.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const top = h / 2 - (s.lineHeight * s.lines.length) / 2;
    s.lines.forEach((line, i) => ctx.fillText(line, w / 2, top + s.lineHeight * (i + 0.5)));
  }
  ctx.restore();
}
