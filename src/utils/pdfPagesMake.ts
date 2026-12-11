/**
 * Turning photos of pages into PDF pages: turned the right way, straightened a little,
 * given the scan look, and saved as JPEG.
 */
import { canvasToBlob } from './download';
import { makePdf, type PdfPageSize } from './pdfWrite';
import { applyScanLook, type ScanLook } from './scanFilter';

export interface PdfPageSource {
  id: string;
  image: HTMLImageElement;
  /** Quarter turns clockwise. */
  turns: number;
  /** Small straightening, degrees (−10…10). */
  tilt: number;
}

/**
 * The page drawn at most `maxSide` on its longest side. A tilt is drawn zoomed in just
 * enough that no blank corners show.
 */
export function drawPage(page: PdfPageSource, maxSide: number, look: ScanLook): HTMLCanvasElement {
  const w0 = page.image.naturalWidth;
  const h0 = page.image.naturalHeight;
  const sideways = page.turns % 2 === 1;
  const w = sideways ? h0 : w0;
  const h = sideways ? w0 : h0;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const a = (page.tilt * Math.PI) / 180;
  const cover = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)) * Math.max(w / h, h / w);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((page.turns * Math.PI) / 2 + a);
  ctx.scale(k * cover, k * cover);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(page.image, -w0 / 2, -h0 / 2);
  applyScanLook(canvas, look);
  return canvas;
}

export interface PdfOptions {
  look: ScanLook;
  size: PdfPageSize;
  /** Smaller file: fewer pixels and a lower JPEG quality. */
  small: boolean;
}

/** The PDF of all pages. `onProgress` gets 0–1. */
export async function pagesToPdf(
  pages: PdfPageSource[],
  options: PdfOptions,
  onProgress: (p: number) => void,
): Promise<Blob> {
  const pictures = [];
  for (const [i, page] of pages.entries()) {
    const canvas = drawPage(page, options.small ? 1400 : 2200, options.look);
    const blob = await canvasToBlob(canvas, 'image/jpeg', options.small ? 0.6 : 0.85);
    pictures.push({
      jpeg: new Uint8Array(await blob.arrayBuffer()),
      width: canvas.width,
      height: canvas.height,
    });
    canvas.width = canvas.height = 0;
    onProgress((i + 1) / pages.length);
  }
  const pdf = makePdf(pictures, options.size);
  return new Blob([pdf], { type: 'application/pdf' });
}
