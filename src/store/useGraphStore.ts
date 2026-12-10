/**
 * Chart maker: bar, column, line, pie and donut charts of numbers (box office, views…).
 * A tool of its own (like the tier list), kept in this browser between visits.
 */
import { create } from 'zustand';
import { createId } from '@/utils/id';
import {
  DEFAULT_LOOK,
  MAX_ROWS,
  MAX_SERIES,
  type GraphData,
  type GraphLook,
  type GraphRow,
} from '@/utils/graph';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

const STORAGE_KEY = 'koma-graph';

const SAMPLE: Array<[string, string]> = [
  ['Episode 1', '1.2M'],
  ['Episode 2', '980K'],
  ['Episode 3', '1.05M'],
  ['Episode 4', '1.4M'],
  ['Episode 5', '1.65M'],
  ['Episode 6', '2.1M'],
];

const sampleData = (): GraphData => ({
  series: ['Views'],
  rows: SAMPLE.map(([label, value]) => ({ id: createId(), label, values: [value] })),
});

function read(): { data: GraphData; look: GraphLook } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      data?: GraphData;
      look?: Partial<GraphLook>;
    } | null;
    if (saved?.data?.series?.length && Array.isArray(saved.data.rows)) {
      return { data: saved.data, look: { ...DEFAULT_LOOK, ...saved.look } };
    }
  } catch {
    // Nothing kept, or storage unavailable.
  }
  return { data: sampleData(), look: { ...DEFAULT_LOOK } };
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

interface GraphStore {
  active: boolean;
  data: GraphData;
  look: GraphLook;

  open: () => void;
  close: () => void;
  updateLook: (patch: Partial<GraphLook>) => void;
  setSeriesName: (index: number, name: string) => void;
  addSeries: () => void;
  removeSeries: (index: number) => void;
  addRow: () => void;
  setLabel: (rowId: string, label: string) => void;
  setValue: (rowId: string, index: number, value: string) => void;
  moveRow: (rowId: string, by: -1 | 1) => void;
  removeRow: (rowId: string) => void;
  /** Replaces the rows (and the series names, when given). */
  replaceRows: (rows: Array<{ label: string; values: string[] }>, series: string[] | null) => void;
  clearRows: () => void;
}

export const useGraphStore = create<GraphStore>()((set, get) => {
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const { data, look } = get();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ data, look }));
      } catch {
        // Private mode: not kept.
      }
    }, 400);
  };
  const changeData = (fn: (d: GraphData) => GraphData) => {
    set((s) => ({ data: fn(s.data) }));
    save();
  };
  const mapRows = (fn: (r: GraphRow) => GraphRow) =>
    changeData((d) => ({ ...d, rows: d.rows.map(fn) }));

  return {
    active: false,
    ...read(),

    open: () => {
      useEditorStore.getState().clearSelection();
      usePlaybackStore.getState().pause();
      useUiStore.getState().closeMobilePanel();
      set({ active: true });
    },

    close: () => set({ active: false }),

    updateLook: (patch) => {
      set((s) => ({ look: { ...s.look, ...patch } }));
      save();
    },

    setSeriesName: (index, name) =>
      changeData((d) => ({ ...d, series: d.series.map((s, i) => (i === index ? name : s)) })),

    addSeries: () =>
      changeData((d) =>
        d.series.length >= MAX_SERIES
          ? d
          : {
              series: [...d.series, `Series ${d.series.length + 1}`],
              rows: d.rows.map((r) => ({ ...r, values: [...r.values, ''] })),
            },
      ),

    removeSeries: (index) =>
      changeData((d) =>
        d.series.length <= 1
          ? d
          : {
              series: d.series.filter((_, i) => i !== index),
              rows: d.rows.map((r) => ({ ...r, values: r.values.filter((_, i) => i !== index) })),
            },
      ),

    addRow: () =>
      changeData((d) =>
        d.rows.length >= MAX_ROWS
          ? d
          : {
              ...d,
              rows: [...d.rows, { id: createId(), label: '', values: d.series.map(() => '') }],
            },
      ),

    setLabel: (rowId, label) => mapRows((r) => (r.id === rowId ? { ...r, label } : r)),

    setValue: (rowId, index, value) =>
      mapRows((r) =>
        r.id === rowId ? { ...r, values: r.values.map((v, i) => (i === index ? value : v)) } : r,
      ),

    moveRow: (rowId, by) =>
      changeData((d) => {
        const i = d.rows.findIndex((r) => r.id === rowId);
        const j = i + by;
        if (i < 0 || j < 0 || j >= d.rows.length) return d;
        const rows = [...d.rows];
        [rows[i], rows[j]] = [rows[j]!, rows[i]!];
        return { ...d, rows };
      }),

    removeRow: (rowId) => changeData((d) => ({ ...d, rows: d.rows.filter((r) => r.id !== rowId) })),

    replaceRows: (rows, series) =>
      changeData((d) => {
        const width = Math.max(1, series?.length ?? 0, ...rows.map((r) => r.values.length));
        const names = Array.from(
          { length: Math.min(MAX_SERIES, width) },
          (_, i) => series?.[i] || d.series[i] || `Series ${i + 1}`,
        );
        return {
          series: names,
          rows: rows.slice(0, MAX_ROWS).map((r) => ({
            id: createId(),
            label: r.label,
            values: names.map((_, i) => r.values[i] ?? ''),
          })),
        };
      }),

    clearRows: () =>
      changeData((d) => ({
        ...d,
        rows: [{ id: createId(), label: '', values: d.series.map(() => '') }],
      })),
  };
});
