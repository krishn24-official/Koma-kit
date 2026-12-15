/**
 * Every chart type, theme, shape and moment of the video drawn into a recording canvas:
 * it must not throw, and every canvas call (with its numbers) is fingerprinted. The
 * fingerprints are kept in a snapshot, so a change that draws anything differently, for
 * example while moving code between files, shows up here. When a drawing change is meant,
 * update the snapshot with `npx vitest run -u` and say so in the commit.
 */
import { createHash, type Hash } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_LOOK,
  drawGraph,
  loadWorld,
  type GraphData,
  type GraphLook,
  type GraphType,
} from '@/utils/graph';
import { GRAPH_STARTERS } from '@/utils/graphStarters';

const THEMES = ['dark', 'light', 'gold', 'neon', 'paper'] as const;
const SHAPES = ['square', 'portrait', 'wide', 'story'] as const;
const TYPES: GraphType[] = [
  'bar', 'column', 'line', 'pie', 'donut', 'race', 'linerace', 'counter', 'table', 'versus',
  'ring', 'score', 'treemap', 'verdict', 'calendar', 'rank', 'map', 'countdown',
]; // prettier-ignore

/** Numbers as text with 3 decimals, so tiny float differences don't count. */
const fmt = (v: unknown): string => {
  if (typeof v === 'number') return Number.isFinite(v) ? v.toFixed(3) : String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (v && typeof v === 'object' && 'tag' in v) return String((v as { tag: string }).tag);
  if (Array.isArray(v)) return `[${v.map(fmt).join(',')}]`;
  return typeof v;
};

/** Stands in for Path2D (the world map's shapes): known by what it was made from. */
class FakePath2D {
  tag: string;
  constructor(from?: string | FakePath2D) {
    const text = typeof from === 'string' ? from : (from?.tag ?? '');
    this.tag = `path:${createHash('sha1').update(text).digest('hex').slice(0, 10)}`;
  }
  addPath() {}
}

/**
 * A 2D context that records every call and property set into `hash`. Text is measured
 * as 0.55 × the font size per character, so text layout is the same on every machine.
 */
function recordingContext(hash: Hash): CanvasRenderingContext2D {
  const state: Record<string, unknown> = {
    font: '10px sans-serif',
    globalAlpha: 1,
    lineWidth: 1,
    canvas: { width: 1080, height: 1080 },
  };
  let gradients = 0;
  const fontSize = () => Number(/(\d+(?:\.\d+)?)px/.exec(String(state.font))?.[1] ?? 10);
  const special: Record<string, (...args: unknown[]) => unknown> = {
    measureText: (text) => {
      const width = String(text).length * fontSize() * 0.55;
      return {
        width,
        actualBoundingBoxAscent: fontSize() * 0.75,
        actualBoundingBoxDescent: fontSize() * 0.25,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: width,
        fontBoundingBoxAscent: fontSize() * 0.8,
        fontBoundingBoxDescent: fontSize() * 0.2,
      };
    },
    createLinearGradient: () => gradient(),
    createRadialGradient: () => gradient(),
    createConicGradient: () => gradient(),
    createPattern: () => ({ tag: 'pattern', setTransform() {} }),
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Number(w) * Number(h) * 4) }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
    getLineDash: () => [],
  };
  function gradient() {
    const tag = `gradient${gradients++}`;
    return {
      tag,
      addColorStop: (o: number, c: string) => hash.update(`${tag}.stop(${fmt(o)},${fmt(c)})\n`),
    };
  }
  return new Proxy({} as CanvasRenderingContext2D, {
    get(_target, prop: string) {
      if (prop in state) return state[prop];
      return (...args: unknown[]) => {
        hash.update(`${prop}(${args.map(fmt).join(',')})\n`);
        return special[prop]?.(...args);
      };
    },
    set(_target, prop: string, value: unknown) {
      state[prop] = value;
      hash.update(`${prop}=${fmt(value)}\n`);
      return true;
    },
  });
}

/** The fingerprint of one drawing (throws if drawing throws). */
function fingerprint(data: GraphData, look: GraphLook, at?: number): string {
  const hash = createHash('sha1');
  drawGraph(recordingContext(hash), data, look, 0.5, at);
  return hash.digest('hex').slice(0, 16);
}

let starters: Array<{ id: string; data: GraphData; look: GraphLook }> = [];

beforeAll(async () => {
  // The countdown and calendar count from today: a fixed day keeps them the same.
  // Starters are built after the clock is frozen. The countdown starter reads the date
  // while it is created, so building it at import time would follow the real day.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 11, 12, 0, 0));
  vi.stubGlobal('Path2D', FakePath2D);
  await loadWorld();
  starters = GRAPH_STARTERS.filter((s) => s.id !== 'blank').map((s) => ({
    id: s.id,
    ...s.make(),
  }));
});

describe('chart drawing', () => {
  it('draws every starter in every theme and shape, through the video', () => {
    const prints: Record<string, string> = {};
    for (const s of starters) {
      for (const theme of THEMES) {
        for (const shape of SHAPES) {
          for (const at of [undefined, 0, 0.6, 1.5, 4, 30]) {
            const look = { ...s.look, theme, shape };
            prints[`${s.id} ${theme} ${shape} at=${at}`] = fingerprint(s.data, look, at);
          }
        }
      }
    }
    expect(prints).toMatchSnapshot();
  }, 20_000); // Hundreds of drawings: slow when all the test files run at once.

  it('draws every chart type with every starter’s rows', () => {
    const prints: Record<string, string> = {};
    for (const s of starters) {
      for (const type of TYPES) {
        for (const at of [undefined, 1]) {
          prints[`${type} with ${s.id} at=${at}`] = fingerprint(s.data, { ...s.look, type }, at);
        }
      }
    }
    expect(prints).toMatchSnapshot();
  });

  it('draws the look options of every starter', () => {
    const prints: Record<string, string> = {};
    for (const s of starters) {
      const first = s.data.rows[0]?.label ?? '';
      const options: Record<string, Partial<GraphLook>> = {
        change: { showChange: true },
        cumulative: { cumulative: true },
        highlight: { highlight: first, note: 'Look here' },
        stacked: { multi: 'stacked' },
        behind: { multi: 'behind' },
        columns: { across: 'columns' },
        rows: { across: 'rows' },
        desc: { sort: 'desc' },
        asc: { sort: 'asc' },
        indian: { numberStyle: 'indian', prefix: '₹', suffix: ' Cr' },
        full: { numberStyle: 'full', showValues: false },
        target: { target: '50', targetLabel: 'Goal' },
        total: { showTotal: true },
        roll: { countStyle: 'roll' },
        flip: { countStyle: 'flip' },
        intro: { intro: 'Coming up: the numbers' },
        oneColor: { colorEach: false, color: 3 },
        oneByOne: { growStyle: 'oneByOne' },
        stars: { scoreStyle: 'stars', scoreMax: 5 },
        pins: { pins: { [first]: 'Best week' } },
        captions: { captions: { [first]: 'It starts here' } },
        source: { source: 'Source: Koma Kit', title: '', subtitle: '' },
        long: { title: 'A very long title that has to wrap onto more than one line, maybe three' },
        bars5: { barsShown: 5 },
      };
      for (const [name, option] of Object.entries(options)) {
        for (const at of [undefined, 0.7, 2.5]) {
          const look = { ...s.look, ...option };
          prints[`${s.id} ${name} at=${at}`] = fingerprint(s.data, look, at);
        }
      }
    }
    expect(prints).toMatchSnapshot();
  });

  it('copes with empty and odd tables in every chart type', () => {
    const tables: Record<string, GraphData> = {
      empty: { series: ['Views'], rows: [] },
      blank: { series: ['Views'], rows: [{ id: 'a', label: '', values: [''] }] },
      words: { series: ['Views'], rows: [{ id: 'a', label: 'A', values: ['lots'] }] },
      negative: {
        series: ['Change'],
        rows: [
          { id: 'a', label: 'Up', values: ['12'] },
          { id: 'b', label: 'Down', values: ['-30'] },
          { id: 'c', label: 'Zero', values: ['0'] },
        ],
      },
      huge: { series: ['N'], rows: [{ id: 'a', label: 'Big', values: ['1e300'] }] },
    };
    for (const [name, data] of Object.entries(tables)) {
      for (const type of TYPES) {
        expect(
          () => fingerprint(data, { ...DEFAULT_LOOK, type }, 1),
          `${type} ${name}`,
        ).not.toThrow();
      }
    }
  });
});
