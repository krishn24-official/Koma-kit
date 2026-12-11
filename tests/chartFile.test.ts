import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, MAX_COLUMNS, MAX_ROWS } from '@/utils/graph';
import { cleanLook, readChartFile } from '@/utils/graphLook';
import { GRAPH_STARTERS } from '@/utils/graphStarters';

const file = (over: Record<string, unknown> = {}) => ({
  app: 'koma-kit',
  kind: 'chart',
  version: 1,
  data: { series: ['Views'], rows: [{ id: 'x', label: 'Ep 1', values: ['100'] }] },
  look: { ...DEFAULT_LOOK, title: 'My chart' },
  ...over,
});

describe('readChartFile', () => {
  it('reads a saved chart', () => {
    const chart = readChartFile(file());
    expect(chart?.look.title).toBe('My chart');
    expect(chart?.data.series).toEqual(['Views']);
    expect(chart?.data.rows[0]).toMatchObject({ label: 'Ep 1', values: ['100'] });
  });

  it("refuses files that aren't Koma Kit charts", () => {
    expect(readChartFile(null)).toBeNull();
    expect(readChartFile([])).toBeNull();
    expect(readChartFile(file({ app: 'other' }))).toBeNull();
    expect(readChartFile(file({ kind: 'design' }))).toBeNull();
    expect(readChartFile(file({ data: { series: 'x', rows: [] } }))).toBeNull();
    expect(readChartFile(file({ data: null }))).toBeNull();
  });

  it('keeps rows and columns within the limits, as text', () => {
    const rows = Array.from({ length: MAX_ROWS + 10 }, (_, i) => ({
      label: i,
      values: Array.from({ length: MAX_COLUMNS + 5 }, () => 7),
    }));
    const chart = readChartFile(
      file({ data: { series: Array(MAX_COLUMNS + 5).fill('S'), rows: [null, 5, ...rows] } }),
    )!;
    expect(chart.data.series).toHaveLength(MAX_COLUMNS);
    expect(chart.data.rows.length).toBeLessThanOrEqual(MAX_ROWS);
    expect(chart.data.rows[0]!.label).toBe('0');
    expect(chart.data.rows[0]!.values).toHaveLength(MAX_COLUMNS);
    expect(chart.data.rows[0]!.values[0]).toBe('7');
  });

  it('keeps only picture data links on rows', () => {
    const chart = readChartFile(
      file({
        data: {
          series: ['V'],
          rows: [
            { label: 'a', values: ['1'], picture: 'data:image/png;base64,AAAA' },
            { label: 'b', values: ['1'], picture: 'https://tracker.example/pixel.png' },
          ],
        },
      }),
    )!;
    expect(chart.data.rows[0]!.picture).toBe('data:image/png;base64,AAAA');
    expect(chart.data.rows[1]!.picture).toBeUndefined();
  });

  it('gives a chart with a broken look the default look instead of crashing', () => {
    const chart = readChartFile(file({ look: { theme: 'xyz', type: 'nope', shape: 3 } }))!;
    expect(chart.look.theme).toBe(DEFAULT_LOOK.theme);
    expect(chart.look.type).toBe(DEFAULT_LOOK.type);
    expect(chart.look.shape).toBe(DEFAULT_LOOK.shape);
  });
});

describe('cleanLook', () => {
  it('leaves every starter chart exactly as it is', () => {
    for (const starter of GRAPH_STARTERS) {
      const { look } = starter.make();
      expect(cleanLook(look), starter.id).toEqual(look);
    }
  });

  it('keeps valid choices', () => {
    const look = cleanLook({ type: 'linerace', theme: 'neon', countStyle: 'flip', across: 'rows' });
    expect(look).toMatchObject({
      type: 'linerace',
      theme: 'neon',
      countStyle: 'flip',
      across: 'rows',
    });
  });

  it('falls back for unknown choices and wrong types', () => {
    const look = cleanLook({
      type: '__proto__',
      theme: 'toString',
      showValues: 'yes',
      title: 42,
      sheetColumns: { name: 'x' },
    });
    expect(look.type).toBe(DEFAULT_LOOK.type);
    expect(look.theme).toBe(DEFAULT_LOOK.theme);
    expect(look.showValues).toBe(DEFAULT_LOOK.showValues);
    expect(look.title).toBe(DEFAULT_LOOK.title);
    expect(look.sheetColumns).toBeNull();
  });

  it('keeps numbers in range, and ignores ones that are not numbers', () => {
    const look = cleanLook({
      stepSeconds: 0,
      backgroundStrength: 9,
      barsShown: NaN,
      holdSeconds: Infinity,
    });
    expect(look.stepSeconds).toBe(0.1);
    expect(look.backgroundStrength).toBe(1);
    expect(look.barsShown).toBe(DEFAULT_LOOK.barsShown);
    expect(look.holdSeconds).toBe(DEFAULT_LOOK.holdSeconds);
  });

  it('keeps only data-link pictures and text notes', () => {
    const look = cleanLook({
      poster: 'javascript:alert(1)',
      background: 'data:image/jpeg;base64,AA',
      captions: { 'Ep 1': 'Peak', 'Ep 2': 5 },
    });
    expect(look.poster).toBe('');
    expect(look.background).toBe('data:image/jpeg;base64,AA');
    expect(look.captions).toEqual({ 'Ep 1': 'Peak' });
  });

  it('drops fields it does not know', () => {
    expect(cleanLook({ extra: 1 })).not.toHaveProperty('extra');
  });

  it('gives the default look for anything that is not an object', () => {
    for (const raw of [null, undefined, 'x', 5, []]) expect(cleanLook(raw)).toEqual(DEFAULT_LOOK);
  });
});
