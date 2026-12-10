/**
 * Choosing the columns of a table copied from a web page, a file or a sheet: which one has
 * the names and which have the numbers, and cutting long names ("Day 1 Fri 4 Dec · 8,727
 * shows" → "Day 1"). Plain tables (names, then numbers) need no choosing.
 */
import { parseValue } from './graph';

export interface TableChoice {
  /** The column with the names. */
  name: number;
  /** The columns with the numbers, in order. */
  numbers: number[];
  /** The first row names the columns. */
  header: boolean;
  /** Names cut to "Day 1", or to the part before " · ". */
  shorten: boolean;
}

/** Tab-separated lines as cells. */
export const splitGrid = (text: string): string[][] =>
  text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => line.split('\t').map((c) => c.trim()));

/**
 * A number cell made readable: without what's in brackets ("(US$210 million)"), the first
 * figure of a range ("₹1,968–2,054 crore" → "₹1,968 crore"), and marks like ~, + and est.
 */
export const cleanNumber = (cell: string) =>
  cell
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/(\d)\s*[–—-]\s*[\d.,]+/g, '$1')
    .replace(/^\s*(c\.|ca\.|approx\.?|est\.?)\s*/i, '')
    .replace(/\s*est\.?\s*$/i, '')
    .replace(/[~≈+*†‡]/g, '')
    .trim();

const isNumber = (cell: string) => parseValue(cleanNumber(cell)) !== null;

/** "Day 1 Fri 4 Dec · 8,727 shows" → "Day 1"; "Film A · 2024" → "Film A". */
export function shortName(name: string): string {
  const text = name.trim();
  const counted = /^((?:day|week|weekend|episode|ep|match|month)\s*\d+)\b/i.exec(text);
  if (counted) return counted[1]!;
  return text.split(/\s+[·•|]\s+/)[0]!.trim();
}

export const widthOf = (grid: string[][]) => Math.max(0, ...grid.map((r) => r.length));

/** Share (0–1) of the filled cells in a column that are numbers. */
function numberShare(rows: string[][], col: number): number {
  const filled = rows.map((r) => r[col] ?? '').filter((c) => c.trim());
  return filled.length ? filled.filter(isNumber).length / filled.length : 0;
}

/** A place column (1, 2, 3…) or a year: numbers, but not ones to chart. */
function notToChart(rows: string[][], head: string, col: number): boolean {
  if (/^(rank|#|no\.?|pos(ition)?|sl\.?\s*no\.?|s\.?\s*no\.?|year|ref(s|erence)?)$/i.test(head)) {
    return true;
  }
  const nums = rows.map((r) => parseValue(cleanNumber(r[col] ?? ''))).filter((v) => v !== null);
  if (nums.length < 2) return false;
  const places = nums.every((v, i) => v === i + 1);
  const years = nums.every((v) => Number.isInteger(v) && v >= 1900 && v <= 2100);
  return places || years;
}

/** What a column counts: money, a share (%), or plain numbers (shows, views). */
function kindOf(rows: string[][], col: number): 'money' | 'share' | 'plain' {
  const cells = rows.map((r) => r[col] ?? '').filter((c) => isNumber(c));
  const has = (re: RegExp) => cells.filter((c) => re.test(c)).length > cells.length / 2;
  if (has(/%/)) return 'share';
  if (has(/[₹$€£¥]|\b(cr|crores?|lakhs?|lacs?|million|billion|mn|bn)\b/i)) return 'money';
  return 'plain';
}

/** A first guess: the first column of words has the names, columns of numbers the numbers. */
export function guessChoice(grid: string[][]): TableChoice {
  const width = widthOf(grid);
  const firstRow = grid[0] ?? [];
  const header =
    grid.length > 1 && firstRow.filter((c) => c.trim() && !isNumber(c)).length >= width / 2;
  const rows = header ? grid.slice(1) : grid;
  const shares = Array.from({ length: width }, (_, c) => numberShare(rows, c));
  let name = shares.findIndex((s, c) => s < 0.5 && rows.some((r) => r[c]?.trim()));
  if (name < 0) name = 0;
  const numeric = shares
    .map((_, c) => c)
    .filter((c) => c !== name && shares[c]! >= 0.6)
    .filter((c) => !notToChart(rows, header ? (firstRow[c] ?? '') : '', c));
  // Only numbers like the first ones (₹ with ₹, % with %): shows and occupancy aren't money.
  const kind = numeric.length ? kindOf(rows, numeric[0]!) : 'plain';
  const numbers = numeric.filter((c) => kindOf(rows, c) === kind);
  const shorten = rows.some((r) => {
    const n = r[name] ?? '';
    return n.trim() !== shortName(n);
  });
  return { name, numbers, header, shorten };
}

/** A plain table (names first, then only numbers) is used as it is, without asking. */
export function needsChoice(grid: string[][]): boolean {
  if (grid.length < 2) return false;
  const width = widthOf(grid);
  const choice = guessChoice(grid);
  const plain =
    choice.name === 0 && choice.numbers.length === width - 1 && !choice.shorten && width > 1;
  return !plain;
}

/** The chosen columns as tab-separated text, for the chart's table. */
export function applyChoice(grid: string[][], choice: TableChoice): string {
  const rows = choice.header ? grid.slice(1) : grid;
  const lines: string[][] = [];
  if (choice.header) {
    const head = grid[0] ?? [];
    lines.push([
      head[choice.name] ?? '',
      ...choice.numbers.map((c) => {
        const h = head[c]?.trim() ?? '';
        // A column name that reads as a number would be taken for a row.
        return h && !isNumber(h) ? h : `Column ${c + 1}`;
      }),
    ]);
  }
  for (const r of rows) {
    const name = r[choice.name] ?? '';
    const values = choice.numbers.map((c) => cleanNumber(r[c] ?? ''));
    if (!name.trim() && values.every((v) => !v)) continue;
    lines.push([choice.shorten ? shortName(name) : name.trim(), ...values]);
  }
  return lines.map((l) => l.map((c) => c.replace(/\t/g, ' ')).join('\t')).join('\n');
}

/** A saved choice still fits the table (after the sheet changed). */
export const choiceFits = (grid: string[][], choice: TableChoice) => {
  const width = widthOf(grid);
  return choice.name < width && choice.numbers.every((c) => c < width);
};

/**
 * The units the numbers are written in, for a chart that has none yet: "₹6.00 Cr" and
 * "₹1,968 crore" → ₹ and Cr; "$2.9 billion" → $ in short style; "16%" → %.
 */
export function unitsOf(
  values: string[],
): { prefix: string; suffix: string; numberStyle: 'full' | 'short' } | null {
  const cells = values.map((v) => v.trim().toLowerCase()).filter(Boolean);
  if (cells.length === 0) return null;
  const most = (re: RegExp) => cells.filter((c) => re.test(c)).length > cells.length / 2;
  const prefix = most(/₹|\brs\.?/)
    ? '₹'
    : most(/\$/)
      ? '$'
      : most(/€/)
        ? '€'
        : most(/£/)
          ? '£'
          : '';
  if (most(/\d\s*(cr|crores?)\b/)) return { prefix, suffix: ' Cr', numberStyle: 'full' };
  if (most(/\d\s*(l|lakhs?|lacs?)\b/)) return { prefix, suffix: ' L', numberStyle: 'full' };
  if (most(/%$/)) return { prefix: '', suffix: '%', numberStyle: 'full' };
  if (prefix) return { prefix, suffix: '', numberStyle: 'short' };
  return null;
}
