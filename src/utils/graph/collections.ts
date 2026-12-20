/**
 * Day-wise collections worked out from the typed numbers: each day's change from the day
 * before, the total so far, the overall total, the average and the best day.
 *
 * With several number columns, each row is a movie and the columns are its days
 * (Movie · Day 1 · Day 2…). With one number column, the rows are the days of one movie.
 */
import { parseValue, type GraphData } from './core';

export interface CollectionDay {
  name: string;
  /** That day's number; null when empty or not a number. */
  value: number | null;
  /** Change from the last day with a number, as a share (-0.455 = 45.5% less). */
  change: number | null;
  /** Added up to this day. */
  soFar: number;
}

export interface Collection {
  name: string;
  days: CollectionDay[];
  total: number;
  /** Days with a number. */
  counted: number;
  /** Per day with a number. */
  average: number;
  best: { name: string; value: number } | null;
}

/** True when each row is a movie and the number columns are its days. */
export const daysAreColumns = (data: GraphData) => data.series.length > 1;

/** A number column holding totals (not a day): "Total", "Grand total". */
export const isTotalColumn = (name: string) => /\btotal\b/i.test(name.trim());

function collect(name: string, days: Array<{ name: string; text: string }>, scale: number) {
  let soFar = 0;
  let counted = 0;
  let last: number | null = null;
  let best: Collection['best'] = null;
  const out: CollectionDay[] = days.map((day) => {
    const value = parseValue(day.text, scale);
    let change: number | null = null;
    if (value !== null) {
      if (last !== null && last !== 0) change = (value - last) / Math.abs(last);
      last = value;
      soFar += value;
      counted += 1;
      if (!best || value > best.value) best = { name: day.name, value };
    }
    return { name: day.name, value, change, soFar };
  });
  return {
    name,
    days: out,
    total: soFar,
    counted,
    average: counted ? soFar / counted : 0,
    best,
  } satisfies Collection;
}

/** Each movie's collections, day by day. Rows without a name or any number are left out. */
export function collections(data: GraphData, scale = 1): Collection[] {
  if (daysAreColumns(data)) {
    return data.rows
      .filter((r) => r.label.trim() || r.values.some((v) => v.trim()))
      .map((r, i) =>
        collect(
          r.label.trim() || `Row ${i + 1}`,
          data.series
            .map((name, j) => ({ name: name.trim() || `Column ${j + 1}`, text: r.values[j] ?? '' }))
            .filter((day) => !isTotalColumn(day.name)),
          scale,
        ),
      );
  }
  const rows = data.rows.filter((r) => r.label.trim() || (r.values[0] ?? '').trim());
  if (rows.length === 0) return [];
  return [
    collect(
      data.series[0]?.trim() || 'Total',
      rows.map((r, i) => ({ name: r.label.trim() || `Row ${i + 1}`, text: r.values[0] ?? '' })),
      scale,
    ),
  ];
}

/** A number written back into the table: plain, at most 2 decimals ("196.2"). */
export const typedNumber = (n: number) => String(Math.round(n * 100) / 100);

/** The table with a "Total" number column added at the end (days as columns only). */
export function withTotalColumn(data: GraphData, scale = 1, name = 'Total'): GraphData {
  const totals = collections(data, scale);
  let at = 0;
  return {
    series: [...data.series, name],
    rows: data.rows.map((r) => {
      const named = r.label.trim() || r.values.some((v) => v.trim());
      const c = named ? totals[at++] : undefined;
      return { ...r, values: [...r.values, c && c.counted ? typedNumber(c.total) : ''] };
    }),
  };
}

/** A change as text: "▲ 12%", "▼ 45.5%". */
export function changeText(change: number): string {
  const pct = Math.abs(change * 100);
  const digits = pct >= 100 ? 0 : 1;
  return `${change >= 0 ? '▲' : '▼'} ${pct.toFixed(digits).replace(/\.0$/, '')}%`;
}

/** The collections as text to paste in a caption. */
export function collectionsText(list: Collection[], format: (n: number) => string): string {
  return list
    .map((c) => {
      const lines = c.days
        .filter((d) => d.value !== null)
        .map(
          (d) =>
            `${d.name}: ${format(d.value!)}${d.change === null ? '' : ` (${changeText(d.change)})`}`,
        );
      return [c.name, ...lines, `Total: ${format(c.total)}`].join('\n');
    })
    .join('\n\n');
}
