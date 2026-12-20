import { describe, expect, it } from 'vitest';
import {
  changeText,
  collections,
  collectionsText,
  withTotalColumn,
} from '@/utils/graph/collections';
import { DEFAULT_LOOK, THEMES, prepare, type GraphData } from '@/utils/graph/core';

const row = (label: string, values: string[]) => ({ id: label, label, values });

// The screenshot's table: a movie per row, a column per day.
const movies: GraphData = {
  series: ['Day 1', 'Day 2'],
  rows: [
    row('Avengers Doomsday', ['127', '69.2']),
    row('Spider-man Brand New Day', ['66.60', '49.35']),
  ],
};

describe('collections', () => {
  it('works out each movie day by day', () => {
    const [a, b] = collections(movies);
    expect(a!.name).toBe('Avengers Doomsday');
    expect(a!.total).toBeCloseTo(196.2);
    expect(a!.average).toBeCloseTo(98.1);
    expect(a!.best).toEqual({ name: 'Day 1', value: 127 });
    expect(a!.days.map((d) => d.soFar)).toEqual([127, 196.2]);
    expect(a!.days[0]!.change).toBeNull();
    expect(a!.days[1]!.change).toBeCloseTo(-0.455, 3);
    expect(b!.total).toBeCloseTo(115.95);
  });

  it('reads one number column as the days of one movie', () => {
    const one: GraphData = {
      series: ['Collection'],
      rows: [row('Day 1', ['52.5']), row('Day 2', ['']), row('Day 3', ['48.1'])],
    };
    const [c] = collections(one);
    expect(c!.counted).toBe(2);
    expect(c!.total).toBeCloseTo(100.6);
    // An empty day is skipped: Day 3 is compared with Day 1.
    expect(c!.days[2]!.change).toBeCloseTo((48.1 - 52.5) / 52.5);
  });

  it('counts units in the chart unit (" Cr")', () => {
    const data: GraphData = {
      series: ['Day 1', 'Day 2'],
      rows: [row('Film', ['50 Cr', '50,00 L'])],
    };
    expect(collections(data, 1e7)[0]!.total).toBeCloseTo(100);
  });

  it('adds a Total column, and never counts it as a day', () => {
    const withTotal = withTotalColumn(movies);
    expect(withTotal.series).toEqual(['Day 1', 'Day 2', 'Total']);
    expect(withTotal.rows.map((r) => r.values[2])).toEqual(['196.2', '115.95']);
    expect(collections(withTotal)[0]!.total).toBeCloseTo(196.2);
  });

  it('writes a caption', () => {
    const text = collectionsText(collections(movies).slice(0, 1), (n) => `₹${n} Cr`);
    expect(text).toBe(
      'Avengers Doomsday\nDay 1: ₹127 Cr\nDay 2: ₹69.2 Cr (▼ 45.5%)\nTotal: ₹196.2 Cr',
    );
    expect(changeText(0.12)).toBe('▲ 12%');
    expect(changeText(1.5)).toBe('▲ 150%');
  });
});

describe('adding up as it goes', () => {
  const look = {
    ...DEFAULT_LOOK,
    type: 'column' as const,
    cumulative: true,
    sort: 'none' as const,
  };

  it('adds each movie’s days along its row, not one movie onto the next', () => {
    const p = prepare(movies, look, THEMES.dark);
    const values = p.series.map((s) => s.values);
    // Series are the days; Avengers: 127 then 196.2; Spider-man: 66.6 then 115.95.
    expect(values[0]).toEqual([127, 66.6]);
    expect(values[1]![0]).toBeCloseTo(196.2);
    expect(values[1]![1]).toBeCloseTo(115.95);
  });

  it('still adds down the rows when the rows are the days', () => {
    const one: GraphData = {
      series: ['Collection'],
      rows: [row('Day 1', ['10']), row('Day 2', ['5'])],
    };
    expect(prepare(one, look, THEMES.dark).series[0]!.values).toEqual([10, 15]);
  });
});
