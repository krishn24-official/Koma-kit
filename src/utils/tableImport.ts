/**
 * Tables for the chart maker from a file (CSV, TSV, Excel .xlsx) or a Google Sheets link.
 * Each comes back as text in the pasting format (tab-separated lines), so it's read the
 * same way as cells pasted from a spreadsheet (see parsePasted).
 */
import { readStreamCapped, TooBigError } from './readCapped';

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

/**
 * A cell as CSV: quoted when it holds commas, quotes or line breaks. Text a spreadsheet
 * would run as a formula ("=…", "@…", "+cmd") starts with ' instead; numbers such as
 * "-3.5" and "+12%" stay as they are.
 */
function csvCell(value: string): string {
  let text = value;
  if (/^[=@\t\r]/.test(text) || /^[+-](?![\d.,\s₹$€£¥%])/.test(text)) text = `'${text}`;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Cells as a CSV file's text (with a byte order mark, so Excel reads ₹, € and accents). */
export const toCsv = (cells: string[][]): string =>
  '\uFEFF' + cells.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';

// ── Excel (.xlsx: a zip of XML files) ──────────────────────────────────────

/** Table files bigger than this aren't read. */
const MAX_FILE_BYTES = 50 * 1024 * 1024;
/** Unpacked, the parts of a workbook read may be at most this big in all. */
const MAX_UNPACKED_BYTES = 100 * 1024 * 1024;
/** Rows and columns read from a sheet (far more than a chart can show). */
const MAX_SHEET_ROWS = 10_000;
const MAX_SHEET_COLUMNS = 1_000;

const tooBig = () => new Error('That file is too big to read');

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
  let unpacked = 0;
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
      try {
        data = await readStreamCapped(stream, MAX_UNPACKED_BYTES - unpacked);
      } catch (error) {
        throw error instanceof TooBigError ? tooBig() : error;
      }
    } else continue;
    unpacked += data.byteLength;
    if (unpacked > MAX_UNPACKED_BYTES) throw tooBig();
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
    const r = Number(row.getAttribute('r')) - 1;
    if (r >= MAX_SHEET_ROWS || rows.length >= MAX_SHEET_ROWS) break;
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
      if (col >= MAX_SHEET_COLUMNS) continue;
      while (cells.length < col) cells.push('');
      cells[col] = text;
    }
    while (rows.length < r) rows.push([]);
    rows.push(cells);
  }
  return rows;
}

/** A table file (CSV, TSV, TXT or .xlsx) as pasting text. */
export async function readTableFile(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > MAX_FILE_BYTES) throw tooBig();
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

// ── Wikipedia ─────────────────────────────────────────────────────────────

/** The page in a Wikipedia link (any language, phone or desktop), or null. */
export function wikipediaPageOf(link: string): { lang: string; title: string } | null {
  const m = /^https?:\/\/([a-z0-9-]+)(?:\.m)?\.wikipedia\.org\/wiki\/([^?#]+)/i.exec(link.trim());
  if (!m) return null;
  let title = m[2]!;
  try {
    title = decodeURIComponent(title);
  } catch {
    // Already plain.
  }
  return { lang: m[1]!.toLowerCase(), title };
}

export interface WikiTable {
  /** Its caption, or its first column names. */
  name: string;
  cells: string[][];
}

/** A cell's text without footnote marks ([1], [a]) and daggers. */
const cellText = (text: string) =>
  text
    .replace(/\[[^\]]{1,12}\]/g, '')
    .replace(/[\u00a0\s]+/g, ' ')
    .replace(/^[†‡*§#]+\s*|\s*[†‡*§#]+$/g, '')
    .trim();

/** A table's cells, with cells spanning several rows or columns repeated in each. */
function gridOf(table: HTMLTableElement): string[][] {
  const grid: string[][] = [];
  Array.from(table.rows).forEach((tr, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of Array.from(tr.cells)) {
      while (grid[r]![c] !== undefined) c++;
      const text = cellText(cell.textContent ?? '');
      const rows = Math.min(cell.rowSpan || 1, 60);
      const cols = Math.min(cell.colSpan || 1, 20);
      for (let dr = 0; dr < rows; dr++) {
        const row = (grid[r + dr] ??= []);
        for (let dc = 0; dc < cols; dc++) row[c + dc] = text;
      }
      c += cols;
    }
  });
  return grid.map((row) => Array.from(row, (v) => v ?? ''));
}

/**
 * The tables on a Wikipedia page (its "wikitable" ones), read through Wikipedia's own
 * public page API, which allows apps to read pages from the browser.
 */
export async function fetchWikipediaTables(
  link: string,
  signal?: AbortSignal,
): Promise<WikiTable[]> {
  const page = wikipediaPageOf(link);
  if (!page) throw new Error('That isn’t a Wikipedia page link');
  const url =
    `https://${page.lang}.wikipedia.org/w/api.php?action=parse&prop=text&format=json` +
    `&formatversion=2&redirects=1&origin=*&page=${encodeURIComponent(page.title)}`;
  let json: { parse?: { text?: string }; error?: unknown };
  try {
    const res = await fetch(url, { signal, credentials: 'omit' });
    json = (await res.json()) as typeof json;
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Couldn’t reach Wikipedia. Check the connection and try again.');
  }
  if (!json.parse?.text) throw new Error('Couldn’t find that page on Wikipedia');
  const tables = wikiTablesIn(json.parse.text);
  if (tables.length === 0) throw new Error('No tables on that page');
  return tables;
}

/** The "wikitable" tables in a Wikipedia page's HTML (only their text is kept). */
export function wikiTablesIn(html: string): WikiTable[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll(
      'sup.reference, style, script, .sortkey, .mw-editsection, .reference, [style*="display:none"]',
    )
    .forEach((el) => el.remove());
  return Array.from(doc.querySelectorAll<HTMLTableElement>('table.wikitable'))
    .map((table) => {
      const cells = gridOf(table);
      const caption = cellText(table.caption?.textContent ?? '');
      const heads = (cells[0] ?? []).filter(Boolean).slice(0, 3).join(' · ');
      return { name: caption || heads || 'Table', cells };
    })
    .filter((t) => t.cells.length >= 2 && Math.max(...t.cells.map((r) => r.length)) >= 2);
}
