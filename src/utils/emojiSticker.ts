/**
 * Emoji as pictures: an emoji drawn big with the device's emoji font, trimmed to its
 * edges, as a PNG. On the canvas it's a picture like any other: sharp at any size,
 * with the picture effects (sticker outline, glow, shadow).
 */
import { createSticker } from '@/constants/elements';
import type { StickerElement } from '@/types';
import { canvasToBlob } from './download';

/** Drawing size of the emoji, in px (sharp up to a full-width design). */
const SIZE = 512;
const EMOJI_FONT =
  '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", sans-serif';

/** True for text made only of emoji (and their joiners and modifiers). */
export function isEmoji(text: string): boolean {
  const t = text.trim();
  return (
    t.length > 0 &&
    /^(\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️|\p{Regional_Indicator})+$/u.test(t)
  );
}

/** The emoji drawn and cut to its own edges, or null if nothing showed (no emoji font). */
async function drawEmoji(emoji: string): Promise<{ file: File; w: number; h: number } | null> {
  const pad = SIZE * 0.25;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE + pad * 2;
  canvas.height = SIZE + pad * 2;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = `${SIZE * 0.86}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, canvas.width / 2, canvas.height / 2);

  // Trim to the drawn pixels.
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3]! > 8) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return null;
  const margin = 2;
  left = Math.max(0, left - margin);
  top = Math.max(0, top - margin);
  const w = Math.min(width, right + margin + 1) - left;
  const h = Math.min(height, bottom + margin + 1) - top;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d')!.drawImage(canvas, left, top, w, h, 0, 0, w, h);
  const blob = await canvasToBlob(out, 'image/png');
  return { file: new File([blob], 'emoji.png', { type: 'image/png' }), w, h };
}

/** A picture element showing the emoji, or null if this device can't draw it. */
export async function createEmojiSticker(emoji: string): Promise<StickerElement | null> {
  const drawn = await drawEmoji(emoji);
  if (!drawn) return null;
  return createSticker({
    src: URL.createObjectURL(drawn.file),
    file: drawn.file,
    naturalWidth: drawn.w,
    naturalHeight: drawn.h,
    width: 220,
    label: `Emoji ${emoji}`,
  });
}
