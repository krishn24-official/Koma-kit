/**
 * A PDF of JPEG pages, written by hand: each page is one picture (DCTDecode, so the JPEG
 * goes in as it is), on an A4 page with a margin, or on a page the picture's own shape.
 */

/** A4 in PDF points (1/72 inch). */
export const A4 = { width: 595.28, height: 841.89 };
/** Margin around a picture on an A4 page, in points (about 1 cm). */
const MARGIN = 28;
/** Longest side of a "fit" page, in points (as tall as A4). */
const FIT_SIDE = 841.89;

export type PdfPageSize = 'a4' | 'fit';

export interface PdfPicture {
  jpeg: Uint8Array;
  width: number;
  height: number;
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

/** Where a picture goes on its page, in points. */
export function placePicture(picture: { width: number; height: number }, size: PdfPageSize) {
  const ratio = picture.width / picture.height;
  if (size === 'fit') {
    const width = ratio >= 1 ? FIT_SIDE : FIT_SIDE * ratio;
    const height = ratio >= 1 ? FIT_SIDE / ratio : FIT_SIDE;
    return { page: { width, height }, x: 0, y: 0, width, height };
  }
  // Landscape pictures get a landscape A4 page.
  const page = ratio > 1 ? { width: A4.height, height: A4.width } : A4;
  const roomW = page.width - 2 * MARGIN;
  const roomH = page.height - 2 * MARGIN;
  const width = Math.min(roomW, roomH * ratio);
  const height = width / ratio;
  return { page, x: (page.width - width) / 2, y: (page.height - height) / 2, width, height };
}

/** The PDF file. Throws for no pages. */
export function makePdf(pictures: PdfPicture[], size: PdfPageSize, title = 'Scan'): Uint8Array {
  if (pictures.length === 0) throw new Error('No pages');
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (part: string | Uint8Array) => {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    push(`${id} 0 obj\n${body}\n`);
    if (stream) {
      push('stream\n');
      push(stream);
      push('\nendstream\n');
    }
    push('endobj\n');
  };

  // 1: catalog, 2: page list, 3: info; then per page: page, image, contents.
  const pageIds = pictures.map((_, i) => 4 + i * 3);
  push('%PDF-1.4\n%âãÏÓ\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pictures.length} >>`,
  );
  const safeTitle = title.replace(/[()\\]/g, '').slice(0, 80);
  object(3, `<< /Title (${safeTitle}) /Producer (Koma Kit) >>`);
  pictures.forEach((picture, i) => {
    const pageId = pageIds[i]!;
    const place = placePicture(picture, size);
    const draw = `q ${n(place.width)} 0 0 ${n(place.height)} ${n(place.x)} ${n(place.y)} cm /Im0 Do Q`;
    object(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(place.page.width)} ${n(place.page.height)}] ` +
        `/Resources << /XObject << /Im0 ${pageId + 1} 0 R >> >> /Contents ${pageId + 2} 0 R >>`,
    );
    object(
      pageId + 1,
      `<< /Type /XObject /Subtype /Image /Width ${picture.width} /Height ${picture.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${picture.jpeg.length} >>`,
      picture.jpeg,
    );
    object(pageId + 2, `<< /Length ${draw.length} >>`, encoder.encode(draw));
  });

  const count = 4 + pictures.length * 3;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
