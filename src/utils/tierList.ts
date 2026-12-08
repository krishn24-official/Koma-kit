/**
 * Tier list measurements and drawing. The board on screen and the downloaded picture
 * use the same measurements (design units, 1080 wide), so they look the same.
 */
import { getFont, toCssFont } from '@/constants/fonts';
import type { TierItem, TierLook, TierRow } from '@/store/useTierStore';
import { loadCover } from './seasonChart';

export const TIER_WIDTH = 1080;
const PAD = 24;
const LABEL_WIDTH = 150;
const GAP = 6;
const TITLE_SIZE = 64;
const MAX_CANVAS_SIDE = 16_000;

export interface TierMetrics {
  pad: number;
  labelWidth: number;
  gap: number;
  itemWidth: number;
  itemHeight: number;
}

export function tierMetrics(look: TierLook): TierMetrics {
  const perRow = Math.max(3, Math.min(14, Math.round(look.perRow)));
  const area = TIER_WIDTH - PAD * 2 - LABEL_WIDTH;
  const itemWidth = (area - GAP * (perRow + 1)) / perRow;
  return {
    pad: PAD,
    labelWidth: LABEL_WIDTH,
    gap: GAP,
    itemWidth,
    itemHeight: look.shape === 'cover' ? itemWidth * 1.42 : itemWidth,
  };
}

/** Height of a row holding `count` pictures. */
export function rowHeight(look: TierLook, count: number): number {
  const m = tierMetrics(look);
  const perRow = Math.max(3, Math.min(14, Math.round(look.perRow)));
  const lines = Math.max(1, Math.ceil(count / perRow));
  return lines * (m.itemHeight + m.gap) + m.gap;
}

/** Size that fits the label in its box (shorter for long labels). */
export function labelFontSize(label: string, rowH: number): number {
  const length = Math.max(1, label.length);
  return Math.max(16, Math.min(rowH * 0.42, 64, (LABEL_WIDTH * 1.5) / length));
}

/** Black or white, whichever reads better on `hex`. */
export function readableOn(hex: string): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
}

type Picture = CanvasImageSource & { width: number; height: number };

function drawPicture(
  ctx: CanvasRenderingContext2D,
  image: Picture | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#2a2a2e';
  ctx.fillRect(x, y, w, h);
  if (image && image.width > 0) {
    const k = Math.max(w / image.width, h / image.height);
    ctx.drawImage(
      image,
      x + (w - image.width * k) / 2,
      y + (h - image.height * k) / 2,
      image.width * k,
      image.height * k,
    );
  }
  ctx.restore();
}

/** The name on the bottom of a picture, over a dark fade. */
function drawName(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const size = Math.max(11, w * 0.12);
  const band = size * 2.6;
  const fade = ctx.createLinearGradient(0, y + h - band, 0, y + h);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = fade;
  ctx.fillRect(x, y + h - band, w, band);
  ctx.font = `700 ${size}px "Inter", "Noto Sans JP", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  let text = name;
  while (text.length > 1 && ctx.measureText(text).width > w - 6) text = text.slice(0, -1);
  if (text !== name) text = `${text.trimEnd()}…`;
  ctx.fillText(text, x + w / 2, y + h - size * 0.55);
}

export interface TierModel {
  rows: TierRow[];
  items: Record<string, TierItem>;
  look: TierLook;
}

/** Draws the tier list at `scale` and returns its height in design units. */
export function drawTierList(
  ctx: CanvasRenderingContext2D,
  model: TierModel,
  scale: number,
  images: Map<string, Picture>,
  measure = false,
): number {
  const { look, rows, items } = model;
  const m = tierMetrics(look);
  const perRow = Math.max(3, Math.min(14, Math.round(look.perRow)));
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  let y = m.pad;

  if (look.title.trim()) {
    if (!measure) {
      ctx.font = toCssFont(getFont(look.fontId), TITLE_SIZE);
      ctx.fillStyle = look.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      let title = look.title.trim();
      while (title.length > 1 && ctx.measureText(title).width > TIER_WIDTH - m.pad * 2) {
        title = title.slice(0, -1);
      }
      ctx.fillText(title, TIER_WIDTH / 2, y + TITLE_SIZE * 0.9);
    }
    y += TITLE_SIZE * 1.25;
  }

  for (const row of rows) {
    const h = rowHeight(look, row.items.length);
    if (!measure) {
      // Row background, a touch lighter than the page.
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(m.pad, y, TIER_WIDTH - m.pad * 2, h);
      ctx.fillStyle = row.color;
      ctx.fillRect(m.pad, y, m.labelWidth, h);
      const size = labelFontSize(row.label, h);
      ctx.font = toCssFont(getFont(look.fontId), size);
      ctx.fillStyle = readableOn(row.color);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.label, m.pad + m.labelWidth / 2, y + h / 2, m.labelWidth - 10);
      ctx.textBaseline = 'alphabetic';
      row.items.forEach((id, i) => {
        const item = items[id];
        if (!item) return;
        const x = m.pad + m.labelWidth + m.gap + (i % perRow) * (m.itemWidth + m.gap);
        const top = y + m.gap + Math.floor(i / perRow) * (m.itemHeight + m.gap);
        drawPicture(ctx, images.get(item.image), x, top, m.itemWidth, m.itemHeight);
        if (look.showNames && item.name)
          drawName(ctx, item.name, x, top, m.itemWidth, m.itemHeight);
      });
    }
    y += h + 2;
  }
  y += m.pad - 2;
  ctx.restore();
  return Math.ceil(y);
}

/** The tier list as a picture `width` pixels wide. */
export async function renderTierList(model: TierModel, width: number): Promise<HTMLCanvasElement> {
  const { look } = model;
  if ('fonts' in document) {
    const labels = model.rows.map((r) => r.label).join('') + look.title;
    await Promise.all([
      document.fonts.load(toCssFont(getFont(look.fontId), 40), labels || 'S'),
      document.fonts.load('700 20px "Inter"', 'A'),
    ]).catch(() => undefined);
  }
  const probe = document.createElement('canvas').getContext('2d')!;
  const height = drawTierList(probe, model, 1, new Map(), true);
  let scale = width / TIER_WIDTH;
  if (height * scale > MAX_CANVAS_SIDE) scale = MAX_CANVAS_SIDE / height;
  const images = new Map<string, Picture>();
  const used = model.rows.flatMap((r) =>
    r.items.map((id) => model.items[id]?.image).filter(Boolean),
  );
  await Promise.all(
    [...new Set(used as string[])].map(async (url) => {
      const image = await loadCover(url);
      if (image) images.set(url, image);
    }),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(TIER_WIDTH * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawTierList(ctx, model, scale, images);
  return canvas;
}

/** Your own picture made small for the tier list (keeps the browser's storage light). */
export async function shrinkPicture(file: File, maxSide = 600): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Couldn't read that picture"))),
      'image/jpeg',
      0.88,
    ),
  );
}
