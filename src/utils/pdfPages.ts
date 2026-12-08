/**
 * PDF pages as pictures. pdf.js is big, so it is only downloaded when someone opens a PDF.
 */

/** Pages are drawn this wide (sharp enough to zoom into a panel for a 1080p video). */
const PAGE_WIDTH = 1800;
/** Most pages one PDF may add, so a whole volume doesn't fill a phone's memory. */
export const MAX_PDF_PAGES = 60;

export interface PdfPage {
  name: string;
  blob: Blob;
  width: number;
  height: number;
}

/**
 * Draws the pages of a PDF as JPEGs, one after another (`onPage` gets each as it is
 * ready). Stops after MAX_PDF_PAGES; returns how many pages the PDF has.
 */
export async function readPdfPages(
  file: File,
  onPage: (page: PdfPage, index: number, total: number) => void,
  signal?: AbortSignal,
): Promise<number> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const base = file.name.replace(/\.pdf$/i, '');
  try {
    const total = Math.min(doc.numPages, MAX_PDF_PAGES);
    for (let n = 1; n <= total; n++) {
      if (signal?.aborted) break;
      const page = await doc.getPage(n);
      const first = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_WIDTH / first.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      page.cleanup();
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Couldn't draw a PDF page"))),
          'image/jpeg',
          0.9,
        ),
      );
      onPage(
        { name: `${base} p${n}`, blob, width: canvas.width, height: canvas.height },
        n - 1,
        total,
      );
      canvas.width = canvas.height = 0;
    }
    return doc.numPages;
  } finally {
    await task.destroy();
  }
}
