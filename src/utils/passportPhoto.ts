/**
 * Passport and visa photos: the right size for a country, the head the right size and
 * in the right place, a plain background, and a sheet of copies to print.
 */
import type { Face } from './faceDetect';
import type { Framing } from './formPhoto';

export interface PassportSize {
  id: string;
  label: string;
  /** Where it's used. */
  hint: string;
  widthMm: number;
  heightMm: number;
  /** Head height (chin to top of the hair) as a share of the photo's height. */
  head: number;
}

export const PASSPORT_SIZES: PassportSize[] = [
  {
    id: '35x45',
    label: '35 × 45 mm',
    hint: 'India, UK, Europe, Australia',
    widthMm: 35,
    heightMm: 45,
    head: 0.74,
  },
  {
    id: '2x2',
    label: '2 × 2 in',
    hint: 'USA, India visa',
    widthMm: 50.8,
    heightMm: 50.8,
    head: 0.6,
  },
  { id: '50x70', label: '50 × 70 mm', hint: 'Canada', widthMm: 50, heightMm: 70, head: 0.48 },
  { id: '33x48', label: '33 × 48 mm', hint: 'China', widthMm: 33, heightMm: 48, head: 0.63 },
  {
    id: '25x35',
    label: '25 × 35 mm',
    hint: 'PAN card, ID cards',
    widthMm: 25,
    heightMm: 35,
    head: 0.7,
  },
];

export const PASSPORT_BACKGROUNDS = [
  { value: '#ffffff', label: 'White' },
  { value: '#f1f1ee', label: 'Off-white' },
  { value: '#cfe3f5', label: 'Light blue' },
  { value: '#e6e6e6', label: 'Light grey' },
] as const;

/** Printing sharpness for the photo and the sheet. */
export const PASSPORT_DPI = 300;

export const mmToPx = (mm: number, dpi = PASSPORT_DPI) => Math.round((mm / 25.4) * dpi);

/** Top of the head, as a share of the photo's height (the rest of the space is below the chin). */
export const headTop = (size: PassportSize) => (1 - size.head) * 0.38;

/**
 * The framing that puts the face in the middle with the head the size the country
 * asks for. The face finder's box runs from the eyebrows' top to the chin, so the whole
 * head (with hair) is about 1.28 times as tall, and its top is above the box.
 */
export function framingForFace(
  face: Face,
  picture: { width: number; height: number },
  size: PassportSize,
  frame: { width: number; height: number },
): Framing {
  const faceH = face.h * picture.height;
  const faceX = (face.x + face.w / 2) * picture.width;
  const headH = faceH * 1.28;
  const headTopY = face.y * picture.height + faceH - headH;

  // Pixels of the photo per pixel of the picture, so the head is the right height.
  const scale = (size.head * frame.height) / headH;
  // drawFormPicture fills the frame (cover) and multiplies by zoom.
  const cover = Math.max(frame.width / picture.width, frame.height / picture.height);
  const zoom = scale / cover;

  const drawnW = picture.width * scale;
  const drawnH = picture.height * scale;
  // Centre of the face to the middle, top of the head to its line.
  const left = frame.width / 2 - faceX * scale;
  const top = headTop(size) * frame.height - headTopY * scale;
  return {
    zoom,
    x: (left - (frame.width - drawnW) / 2) / frame.width,
    y: (top - (frame.height - drawnH) / 2) / frame.height,
  };
}

export type SheetPaper = '4x6' | 'a4';

export const SHEET_PAPERS: Record<
  SheetPaper,
  { label: string; widthMm: number; heightMm: number }
> = {
  '4x6': { label: '4 × 6 in photo', widthMm: 152.4, heightMm: 101.6 },
  a4: { label: 'A4 paper', widthMm: 210, heightMm: 297 },
};

/** How many copies fit, as columns × rows, with a 3 mm gap and 4 mm margins. */
export function sheetGrid(size: PassportSize, paper: SheetPaper) {
  const sheet = SHEET_PAPERS[paper];
  const gap = 3;
  const margin = 4;
  const fit = (room: number, item: number) =>
    Math.max(1, Math.floor((room - margin * 2 + gap) / (item + gap)));
  return {
    columns: fit(sheet.widthMm, size.widthMm),
    rows: fit(sheet.heightMm, size.heightMm),
    gap,
  };
}

/**
 * A sheet of copies of `photo` (already at 300 DPI), evenly spaced in the middle, with
 * thin grey lines around each one to cut along.
 */
export function drawSheet(
  photo: HTMLCanvasElement,
  size: PassportSize,
  paper: SheetPaper,
): HTMLCanvasElement {
  const sheet = SHEET_PAPERS[paper];
  const { columns, rows, gap } = sheetGrid(size, paper);
  const canvas = document.createElement('canvas');
  canvas.width = mmToPx(sheet.widthMm);
  canvas.height = mmToPx(sheet.heightMm);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const w = mmToPx(size.widthMm);
  const h = mmToPx(size.heightMm);
  const g = mmToPx(gap);
  const left = Math.round((canvas.width - (columns * w + (columns - 1) * g)) / 2);
  const top = Math.round((canvas.height - (rows * h + (rows - 1) * g)) / 2);
  ctx.imageSmoothingQuality = 'high';
  ctx.strokeStyle = '#b8b8b8';
  ctx.lineWidth = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const x = left + c * (w + g);
      const y = top + r * (h + g);
      ctx.drawImage(photo, x, y, w, h);
      ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
    }
  }
  return canvas;
}
