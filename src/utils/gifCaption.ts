/**
 * The GIF maker's caption, meme style: big letters with a thick outline, at the top or
 * bottom. The preview and the GIF both draw it with this, so they match.
 */
import { getFont, toCssFont } from '@/constants/fonts';
import type { GifCaption } from '@/store/useGifStore';

/** The CSS font of a caption (also to load it before making the GIF). */
export const captionFont = (caption: GifCaption, width: number): string =>
  toCssFont(getFont(caption.fontId), Math.max(1, caption.size * width));

/** Breaks `text` into lines no wider than `maxWidth` (typed line breaks are kept). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Draws the caption on a frame of `width` × `height` pixels. */
export function drawGifCaption(
  ctx: CanvasRenderingContext2D,
  caption: GifCaption,
  width: number,
  height: number,
): void {
  if (!caption.text.trim()) return;
  const size = Math.max(1, caption.size * width);
  ctx.save();
  ctx.font = captionFont(caption, width);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const lines = wrap(ctx, caption.text.trim(), width * 0.92);
  const lineHeight = size * 1.12;
  const margin = Math.min(width, height) * 0.05;
  const top =
    caption.position === 'top'
      ? margin + lineHeight / 2
      : height - margin - lineHeight * (lines.length - 0.5);
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = caption.outline;
  ctx.fillStyle = caption.color;
  lines.forEach((line, i) => {
    const y = top + i * lineHeight;
    ctx.strokeText(line, width / 2, y);
    ctx.fillText(line, width / 2, y);
  });
  ctx.restore();
}
