import qrcode from 'qrcode-generator';

/** A UPI ID (VPA): name@bank, e.g. shop.name@okaxis or 9876543210@ybl. */
const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export const isUpiId = (id: string): boolean => UPI_ID.test(id.trim());

/** Money as UPI wants it: rupees with two decimals, or '' when it is not a sensible amount. */
export function upiAmount(text: string): string {
  const clean = text.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return '';
  const value = Number(clean);
  if (!(value > 0) || value > 1_00_000) return '';
  return value.toFixed(2);
}

export interface UpiPayment {
  /** UPI ID that receives the money. */
  id: string;
  /** Name shown in the payer's app. */
  name: string;
  /** Fixed amount, or empty for "payer types it". */
  amount?: string;
  note?: string;
}

/** The upi://pay link every UPI app understands. */
export function upiLink({ id, name, amount, note }: UpiPayment): string {
  const parts = [`pa=${encodeURIComponent(id.trim())}`];
  if (name.trim()) parts.push(`pn=${encodeURIComponent(name.trim())}`);
  const am = amount ? upiAmount(amount) : '';
  if (am) parts.push(`am=${am}`);
  parts.push('cu=INR');
  if (note?.trim()) parts.push(`tn=${encodeURIComponent(note.trim().slice(0, 50))}`);
  return `upi://pay?${parts.join('&')}`;
}

/** Which squares of the QR code are dark. */
export interface QrMatrix {
  size: number;
  dark: (row: number, col: number) => boolean;
}

/**
 * The QR code for some text. Error correction M: still scans with a small
 * smudge or a crease in a printed poster, without making the code too dense.
 */
export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  return { size: qr.getModuleCount(), dark: (r, c) => qr.isDark(r, c) };
}

/** Draws the code with its quiet zone (4 squares of white all round) into a square. */
export function drawQr(
  ctx: CanvasRenderingContext2D,
  matrix: QrMatrix,
  x: number,
  y: number,
  side: number,
): void {
  const cells = matrix.size + 8;
  const cell = Math.floor(side / cells);
  // Whole pixels only: squares on half pixels leave faint seams in print.
  const left = Math.round(x + (side - cell * matrix.size) / 2);
  const top = Math.round(y + (side - cell * matrix.size) / 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, side, side);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < matrix.size; r += 1) {
    // Runs of dark squares in a row as one rectangle.
    let c = 0;
    while (c < matrix.size) {
      if (!matrix.dark(r, c)) {
        c += 1;
        continue;
      }
      const from = c;
      while (c < matrix.size && matrix.dark(r, c)) c += 1;
      ctx.fillRect(left + from * cell, top + r * cell, (c - from) * cell, cell);
    }
  }
}

export interface PosterText {
  title: string;
  line: string;
  under: string;
  amount: string;
  footer: string;
}

/** A4 at 150 dpi. */
export const POSTER = { width: 1240, height: 1754 };

const FONT = 'system-ui, "Baloo 2", "Noto Sans Devanagari", sans-serif';

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  max: number,
) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (s > 18 && ctx.measureText(text).width > max) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
}

/** The printable poster: name on a coloured band, the big code, the ID under it. */
export function drawPoster(matrix: QrMatrix, text: PosterText, color: string): HTMLCanvasElement {
  const { width, height } = POSTER;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, 330);
  ctx.fillRect(0, height - 120, width, 120);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  fitText(ctx, text.title, 800, 104, width - 140);
  ctx.fillText(text.title, width / 2, 145);
  fitText(ctx, text.line, 600, 50, width - 140);
  ctx.fillText(text.line, width / 2, 255);

  const side = 960;
  const top = 400;
  ctx.fillStyle = color;
  ctx.fillRect((width - side) / 2 - 12, top - 12, side + 24, side + 24);
  drawQr(ctx, matrix, (width - side) / 2, top, side);

  let y = top + side + 90;
  ctx.fillStyle = '#111111';
  if (text.amount) {
    fitText(ctx, text.amount, 800, 84, width - 140);
    ctx.fillText(text.amount, width / 2, y);
    y += 90;
  }
  if (text.under) {
    fitText(ctx, text.under, 600, 52, width - 140);
    ctx.fillStyle = '#333333';
    ctx.fillText(text.under, width / 2, y);
  }

  ctx.fillStyle = '#ffffff';
  fitText(ctx, text.footer, 600, 38, width - 140);
  ctx.fillText(text.footer, width / 2, height - 60);
  return canvas;
}

/** Just the code, large, for pasting into other designs. */
export function drawQrOnly(matrix: QrMatrix): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1200;
  drawQr(canvas.getContext('2d')!, matrix, 0, 0, 1200);
  return canvas;
}
