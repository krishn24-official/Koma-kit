/**
 * Tables for the chart maker from a file (CSV, TSV, Excel .xlsx) or a Google Sheets link.
 * Each comes back as text in the pasting format (tab-separated lines), so it's read the
 * same way as cells pasted from a spreadsheet (see parsePasted).
 */

/** Cells as tab-separated lines (tabs and line breaks inside cells become spaces). */
export const toPastedText = (cells: string[][]): string =>
  cells
    .map((row) => {
      const clean = row.map((c) => c.replace(/[\t\r\n]+/g, ' ').trim());
      // Sheets pad rows with empty cells: they'd become empty columns.
      while (clean.length && !clean[clean.length - 1]) clean.pop();
      return clean.join('\t');
    })
    .filter((line) => line.replace(/\t/g, '').trim())
    .join('\n');

/** CSV (or semicolon- or tab-separated) text as cells, with "quoted, cells" kept whole. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^\uFEFF/, ''); // byte order mark
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const sep = count('\t') > 0 ? '\t' : count(';') > count(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ── Excel (.xlsx: a zip of XML files) ──────────────────────────────────────

/** The files of a zip whose names `want` accepts, as text. */
async function unzip(buffer: ArrayBuffer, want: (name: string) => boolean) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  // End of the central directory: the last 22+ bytes.
  let end = -1;
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("That file isn't an Excel workbook");
  const entries = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names = new TextDecoder();
  const files = new Map<string, string>();
  for (let e = 0; e < entries; e++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extraLength + commentLength;
    if (!want(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const packed = bytes.slice(start, start + size);
    let data: Uint8Array;
    if (method === 0) data = packed;
    else if (method === 8) {
      const stream = new Blob([packed])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else continue;
    files.set(name, new TextDecoder().decode(data));
  }
  return files;
}

const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml');
const all = (node: Document | Element, tag: string) =>
  Array.from(node.getElementsByTagNameNS('*', tag));

/** "C12" → 2 (the column, from 0). */
function columnOf(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** The first sheet of an Excel workbook as cells. */
export async function readXlsx(file: Blob): Promise<string[][]> {
  const files = await unzip(await file.arrayBuffer(), (name) => name.startsWith('xl/'));
  const workbook = files.get('xl/workbook.xml');
  if (!workbook) throw new Error("That file isn't an Excel workbook");
  // The first sheet's file, through the workbook's links.
  const firstSheet = all(xml(workbook), 'sheet')[0];
  const relId =
    firstSheet?.getAttribute('r:id') ??
    firstSheet?.getAttributeNS(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'id',
    );
  const rels = files.get('xl/_rels/workbook.xml.rels');
  const target = rels
    ? all(xml(rels), 'Relationship')
        .find((r) => r.getAttribute('Id') === relId)
        ?.getAttribute('Target')
    : null;
  const path = target
    ? target.startsWith('/')
      ? target.slice(1)
      : `xl/${target.replace(/^\.\//, '')}`
    : 'xl/worksheets/sheet1.xml';
  const sheet = files.get(path) ?? files.get('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error("Couldn't find a sheet in that workbook");

  const shared = files.get('xl/sharedStrings.xml');
  const strings = shared
    ? all(xml(shared), 'si').map((si) =>
        all(si, 't')
          .map((t) => t.textContent ?? '')
          .join(''),
      )
    : [];

  const rows: string[][] = [];
  for (const row of all(xml(sheet), 'row')) {
    const cells: string[] = [];
    for (const c of all(row, 'c')) {
      const type = c.getAttribute('t');
      const value = all(c, 'v')[0]?.textContent ?? '';
      const text =
        type === 's'
          ? (strings[Number(value)] ?? '')
          : type === 'inlineStr'
            ? all(c, 't')
                .map((t) => t.textContent ?? '')
                .join('')
            : type === 'b'
              ? value === '1'
                ? 'TRUE'
                : 'FALSE'
              : value;
      const col = c.getAttribute('r') ? columnOf(c.getAttribute('r')!) : cells.length;
      while (cells.length < col) cells.push('');
      cells[col] = text;
    }
    const r = Number(row.getAttribute('r')) - 1;
    while (rows.length < r) rows.push([]);
    rows.push(cells);
  }
  return rows;
}

/** A table file (CSV, TSV, TXT or .xlsx) as pasting text. */
export async function readTableFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xls')) {
    throw new Error('Old .xls files can’t be read: save it as .xlsx or CSV first');
  }
  if (name.endsWith('.xlsx') || file.type.includes('spreadsheetml')) {
    return toPastedText(await readXlsx(file));
  }
  return toPastedText(parseCsv(await file.text()));
}

/** Accepted by the file picker. */
export const TABLE_FILES = '.csv,.tsv,.txt,.xlsx,text/csv,text/plain';

/** The sheet in a Google Sheets link, or null when it isn't one. */
export function googleSheetOf(link: string): { id: string; gid: string } | null {
  const id = /docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/.exec(link)?.[1];
  if (!id) return null;
  const gid = /[#&?]gid=(\d+)/.exec(link)?.[1] ?? '0';
  return { id, gid };
}

/** A Google Sheet (shared as "anyone with the link can view") as pasting text. */
export async function fetchGoogleSheet(link: string, signal?: AbortSignal): Promise<string> {
  const sheet = googleSheetOf(link);
  if (!sheet) throw new Error('That isn’t a Google Sheets link');
  const url = `https://docs.google.com/spreadsheets/d/${sheet.id}/gviz/tq?tqx=out:csv&gid=${sheet.gid}`;
  let res: Response;
  try {
    res = await fetch(url, { signal, credentials: 'omit' });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(
      'Couldn’t open the sheet. In Google Sheets, tap Share and set "Anyone with the link" can view.',
    );
  }
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || type.includes('text/html')) {
    throw new Error(
      'That sheet isn’t shared. In Google Sheets, tap Share and set "Anyone with the link" can view.',
    );
  }
  return toPastedText(parseCsv(await res.text()));
}
