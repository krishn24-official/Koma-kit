/**
 * Device frames for a screen: a TV, an old CRT TV, a monitor, a laptop, a tablet or a
 * phone, drawn by the app (plain generic shapes, no brands). Each has its own shape and a
 * screen inside it where the clip plays. The device is drawn flat, the clip goes in its
 * screen, and the whole thing is stretched onto the element's corners like a bare screen,
 * so a device can be tilted in perspective too.
 *
 * Every size here is in the device's own units; the drawing functions are called with the
 * canvas scaled so those units fit the size it's drawn at. The preview draws the frame
 * with these same functions (on a canvas), so it matches the download.
 */
import type { DeviceKind } from '@/types';

type Ctx = CanvasRenderingContext2D;

export interface DeviceRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius. */
  r: number;
}

export interface DeviceShape {
  label: string;
  width: number;
  height: number;
  /** Where the clip plays. */
  screen: DeviceRect;
}

export const DEVICE_SHAPES: Record<Exclude<DeviceKind, 'none'>, DeviceShape> = {
  tv: { label: 'TV', width: 1640, height: 1030, screen: { x: 20, y: 20, w: 1600, h: 900, r: 2 } },
  crt: {
    label: 'Old TV',
    width: 1440,
    height: 1000,
    screen: { x: 90, y: 95, w: 1000, h: 770, r: 60 },
  },
  monitor: {
    label: 'Monitor',
    width: 1656,
    height: 1196,
    screen: { x: 28, y: 28, w: 1600, h: 900, r: 2 },
  },
  laptop: {
    label: 'Laptop',
    width: 1840,
    height: 1084,
    screen: { x: 180, y: 56, w: 1480, h: 925, r: 4 },
  },
  tablet: {
    label: 'Tablet',
    width: 1600,
    height: 1140,
    screen: { x: 64, y: 64, w: 1472, h: 1012, r: 26 },
  },
  phone: {
    label: 'Phone',
    width: 880,
    height: 1820,
    screen: { x: 34, y: 34, w: 812, h: 1752, r: 100 },
  },
  'phone-wide': {
    label: 'Phone sideways',
    width: 1820,
    height: 880,
    screen: { x: 34, y: 34, w: 1752, h: 812, r: 100 },
  },
};

export const DEVICE_KINDS = Object.keys(DEVICE_SHAPES) as Array<Exclude<DeviceKind, 'none'>>;

/** The color each device starts in. */
export const DEVICE_DEFAULT_COLOR: Record<Exclude<DeviceKind, 'none'>, string> = {
  tv: '#17171a',
  crt: '#8a6f4e',
  monitor: '#2b2b30',
  laptop: '#c9ccd1',
  tablet: '#3b3b40',
  phone: '#17171a',
  'phone-wide': '#17171a',
};

/** Body colors offered for devices. */
export const DEVICE_COLORS = [
  '#17171a',
  '#3b3b40',
  '#c9ccd1',
  '#f1f1f3',
  '#8a6f4e',
  '#1e3a5f',
  '#e8b4c0',
];

// ─── Colors ─────────────────────────────────────────────────────────────────

function toRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return Number.isNaN(n) ? [23, 23, 26] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `hex` lighter (amount > 0, towards white) or darker (amount < 0, towards black). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = toRgb(hex);
  const mix = (v: number) => Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount));
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

const isLight = (hex: string) => {
  const [r, g, b] = toRgb(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
};

// ─── Paths ──────────────────────────────────────────────────────────────────

/** A rectangle with its own radius at each corner: top left, top right, bottom right, bottom left. */
export function roundRectPath(
  ctx: Ctx | Path2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number | [number, number, number, number],
): void {
  const max = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = (
    typeof radius === 'number' ? [radius, radius, radius, radius] : radius
  ).map((r) => Math.max(0, Math.min(r, max))) as [number, number, number, number];
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + bl, y + h);
  ctx.arcTo(x, y + h, x, y + h - bl, bl);
  ctx.lineTo(x, y + tl);
  ctx.arcTo(x, y, x + tl, y, tl);
  ctx.closePath();
}

function fillRound(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number],
  fill: string | CanvasGradient,
  stroke?: { color: string; width: number },
) {
  ctx.beginPath();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = stroke.width;
    ctx.strokeStyle = stroke.color;
    ctx.stroke();
  }
}

/** The glass around the screen: black, a little bigger than the screen. */
function glass(ctx: Ctx, s: DeviceRect, margin: number) {
  fillRound(
    ctx,
    s.x - margin,
    s.y - margin,
    s.w + margin * 2,
    s.h + margin * 2,
    s.r + margin,
    '#060607',
  );
}

/** A soft lighter band along the top of a body, so it doesn't look flat. */
function sheen(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, color: string) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, shade(color, 0.14));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shade(color, -0.12));
  // Light bodies get a darker edge; dark ones a lighter metal rim, so a black device
  // still shows on a dark background.
  return fillRound(ctx, x, y, w, h, r, g, {
    color: shade(color, isLight(color) ? -0.25 : 0.28),
    width: 4,
  });
}

// ─── Drawing ────────────────────────────────────────────────────────────────

/**
 * The device itself, drawn under the clip: the body, the stand or base, and the black
 * glass around the screen. `ctx` is scaled to the device's units, origin at its top left.
 */
export function drawDeviceBody(ctx: Ctx, kind: Exclude<DeviceKind, 'none'>, color: string): void {
  const shape = DEVICE_SHAPES[kind];
  const s = shape.screen;
  const W = shape.width;
  const dark = shade(color, -0.3);
  ctx.save();
  switch (kind) {
    case 'tv': {
      fillRound(ctx, W / 2 - 70, 930, 140, 70, 6, shade(color, -0.15));
      fillRound(ctx, W / 2 - 360, 994, 720, 32, 16, dark);
      sheen(ctx, 0, 0, W, 940, 14, color);
      glass(ctx, s, 6);
      break;
    }
    case 'monitor': {
      const neck = ctx.createLinearGradient(W / 2 - 70, 0, W / 2 + 70, 0);
      neck.addColorStop(0, shade(color, -0.25));
      neck.addColorStop(0.5, shade(color, 0.05));
      neck.addColorStop(1, shade(color, -0.25));
      fillRound(ctx, W / 2 - 70, 980, 140, 190, 8, neck);
      fillRound(ctx, W / 2 - 290, 1152, 580, 40, 20, dark);
      sheen(ctx, 0, 0, W, 996, 18, color);
      glass(ctx, s, 8);
      break;
    }
    case 'crt': {
      // Feet, the box, the sunk-in glass, knobs and a speaker grill on the right.
      fillRound(ctx, 170, 950, 170, 46, 10, dark);
      fillRound(ctx, W - 340, 950, 170, 46, 10, dark);
      sheen(ctx, 0, 0, W, 960, 80, color);
      fillRound(ctx, 66, 70, s.w + 48, s.h + 50, s.r + 22, shade(color, -0.4));
      glass(ctx, s, 10);
      const knob = (cx: number, cy: number, r: number, angle: number) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = shade(color, -0.25);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
        ctx.fillStyle = shade(color, -0.1);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(angle) * r * 0.7, cy + Math.sin(angle) * r * 0.7);
        ctx.lineWidth = r * 0.16;
        ctx.lineCap = 'round';
        ctx.strokeStyle = shade(color, -0.55);
        ctx.stroke();
      };
      knob(1265, 250, 62, -1.1);
      knob(1265, 420, 46, 0.6);
      for (let i = 0; i < 7; i++) {
        fillRound(ctx, 1190, 560 + i * 40, 150, 14, 7, shade(color, -0.35));
      }
      break;
    }
    case 'laptop': {
      // The base, seen from the front: wider at the bottom, with the thumb notch.
      const base = ctx.createLinearGradient(0, 1016, 0, 1084);
      base.addColorStop(0, shade(color, isLight(color) ? 0.05 : 0.2));
      base.addColorStop(1, shade(color, -0.2));
      ctx.beginPath();
      ctx.moveTo(70, 1016);
      ctx.lineTo(W - 70, 1016);
      ctx.lineTo(W, 1064);
      ctx.quadraticCurveTo(W, 1084, W - 30, 1084);
      ctx.lineTo(30, 1084);
      ctx.quadraticCurveTo(0, 1084, 0, 1064);
      ctx.closePath();
      ctx.fillStyle = base;
      ctx.fill();
      fillRound(ctx, W / 2 - 150, 1016, 300, 18, [0, 0, 12, 12], shade(color, -0.2));
      sheen(ctx, 120, 0, 1600, 1022, 40, color);
      // Laptops have a wide black glass border.
      fillRound(ctx, 146, 22, 1548, 980, 26, '#060607');
      break;
    }
    case 'tablet': {
      sheen(ctx, 0, 0, W, shape.height, 80, color);
      glass(ctx, s, 6);
      ctx.beginPath();
      ctx.arc(W / 2, 32, 9, 0, Math.PI * 2);
      ctx.fillStyle = isLight(color) ? '#55555a' : '#2a2a2e';
      ctx.fill();
      break;
    }
    case 'phone':
    case 'phone-wide': {
      const tall = kind === 'phone';
      // Buttons on the side, then the body and the glass.
      const button = tall
        ? (y: number, h: number) => fillRound(ctx, -6, y, 12, h, 4, shade(color, -0.2))
        : (x: number, w: number) => fillRound(ctx, x, -6, w, 12, 4, shade(color, -0.2));
      button(320, 110);
      button(470, 170);
      sheen(ctx, 0, 0, shape.width, shape.height, 130, color);
      glass(ctx, s, 8);
      break;
    }
  }
  ctx.restore();
}

/**
 * What lies on top of the clip: the phone's camera hole, the old TV's lines and darker
 * curved edges. Same units as drawDeviceBody.
 */
export function drawDeviceOverlay(ctx: Ctx, kind: Exclude<DeviceKind, 'none'>): void {
  const shape = DEVICE_SHAPES[kind];
  const s = shape.screen;
  ctx.save();
  if (kind === 'phone' || kind === 'phone-wide') {
    const cx = kind === 'phone' ? s.x + s.w / 2 : s.x + 52;
    const cy = kind === 'phone' ? s.y + 52 : s.y + s.h / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#050506';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 6, cy - 6, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(90, 110, 160, 0.5)';
    ctx.fill();
  }
  if (kind === 'crt') {
    ctx.beginPath();
    roundRectPath(ctx, s.x, s.y, s.w, s.h, s.r);
    ctx.clip();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let y = s.y; y < s.y + s.h; y += 6) ctx.fillRect(s.x, y, s.w, 2);
    const g = ctx.createRadialGradient(
      s.x + s.w / 2,
      s.y + s.h / 2,
      Math.min(s.w, s.h) * 0.35,
      s.x + s.w / 2,
      s.y + s.h / 2,
      Math.hypot(s.w, s.h) * 0.55,
    );
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x, s.y, s.w, s.h);
  }
  ctx.restore();
}

/** True if this device draws anything over the clip. */
export const hasDeviceOverlay = (kind: DeviceKind): boolean =>
  kind === 'phone' || kind === 'phone-wide' || kind === 'crt';
