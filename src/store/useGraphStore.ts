/**
 * Chart maker: bar, column, line, pie and donut charts of numbers (box office, views…).
 * A tool of its own (like the tier list). Several charts are kept in this browser
 * (IndexedDB), one of them open.
 */
import { create } from 'zustand';
import { createId } from '@/utils/id';
import { runDb } from '@/utils/db';
import {
  DEFAULT_LOOK,
  MAX_COLUMNS,
  MAX_ROWS,
  type GraphData,
  type GraphLook,
  type GraphRow,
  unitScale,
  withTotalColumn,
} from '@/utils/graph';
import { cleanData, cleanLook } from '@/utils/graphLook';
import { starterById } from '@/utils/graphStarters';
import type { GraphMusic } from '@/utils/graphVideo';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

const STORAGE_KEY = 'graph-charts';
/** Where the one chart was kept before there could be several. */
const OLD_KEY = 'koma-graph';
/** Charts kept at most (the oldest go first). */
const MAX_CHARTS = 50;
const STYLE_KEY = 'graph-style';

/** What "My style" keeps: how a chart looks, not what it says. */
const STYLE_FIELDS = [
  'shape',
  'theme',
  'color',
  'colorEach',
  'fontId',
  'background',
  'backgroundStrength',
  'sounds',
  'source',
] as const satisfies ReadonlyArray<keyof GraphLook>;
export type GraphStyle = Pick<GraphLook, (typeof STYLE_FIELDS)[number]>;

const styleOf = (look: GraphLook): GraphStyle =>
  Object.fromEntries(STYLE_FIELDS.map((k) => [k, look[k]])) as GraphStyle;

export interface SavedChart {
  id: string;
  data: GraphData;
  look: GraphLook;
  /** Last changed (ms). */
  updated: number;
}

interface Saved {
  currentId: string;
  charts: SavedChart[];
}

const chartFrom = (starterId: string): SavedChart => ({
  id: createId(),
  ...starterById(starterId).make(),
  updated: Date.now(),
});

const valid = (c: Partial<SavedChart> | undefined): c is SavedChart =>
  !!c?.id && !!c.data?.series?.length && Array.isArray(c.data.rows);

/** The chart kept before several could be: becomes the first of the list. */
function readOld(): SavedChart | null {
  try {
    const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? 'null') as {
      data?: GraphData;
      look?: Partial<GraphLook>;
    } | null;
    if (old?.data?.series?.length && Array.isArray(old.data.rows)) {
      return {
        id: createId(),
        data: old.data,
        look: cleanLook(old.look),
        updated: Date.now(),
      };
    }
  } catch {
    // Nothing kept, or storage unavailable.
  }
  return null;
}

/** Steps undo goes back, at most. */
const MAX_UNDO = 50;
/** Changes closer together than this are one step (typing a word). */
const UNDO_MERGE_MS = 800;

interface Snapshot {
  data: GraphData;
  look: GraphLook;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastRecorded = 0;
let loading: Promise<void> | null = null;

interface GraphStore {
  active: boolean;
  /** Download opens on this (the "Chart carousel" tool); read once. */
  downloadAs: 'carousel' | null;
  /** The kept charts are read (until then the list is just the open one). */
  loaded: boolean;
  /** Every kept chart; the open one's data and look are `data` and `look`. */
  charts: SavedChart[];
  currentId: string;
  data: GraphData;
  look: GraphLook;
  /** Music for the MP4 (this visit only: songs are too big to keep). */
  music: GraphMusic | null;
  /** The look kept as "My style", to put on any chart in one tap. */
  style: GraphStyle | null;
  /** Earlier states of the open chart, for undo (newest last), and undone ones for redo. */
  past: Snapshot[];
  future: Snapshot[];

  undo: () => void;
  redo: () => void;
  /** Keeps the open chart's look as "My style". */
  saveStyle: () => void;
  /** Puts "My style" on the open chart. */
  applyStyle: () => void;
  setMusic: (music: GraphMusic | null) => void;
  /** Opens the chart maker; resolves once the kept charts are read. */
  open: () => Promise<void>;
  close: () => void;
  /** Starts a new chart from a starter (see graphStarters) and opens it. */
  newChart: (starterId: string) => void;
  switchChart: (id: string) => void;
  duplicateChart: () => void;
  /** Adds a chart (opened from a file) and opens it. */
  addChart: (data: GraphData, look: Partial<GraphLook>) => void;
  deleteChart: (id: string) => void;
  updateLook: (patch: Partial<GraphLook>) => void;
  setSeriesName: (index: number, name: string) => void;
  addSeries: () => void;
  /** Adds a "Total" number column: each row's days added up (see withTotalColumn). */
  addTotalColumn: () => void;
  removeSeries: (index: number) => void;
  addRow: () => void;
  setLabel: (rowId: string, label: string) => void;
  setValue: (rowId: string, index: number, value: string) => void;
  /** A picture (data URL) by the row's name; undefined takes it away. */
  setPicture: (rowId: string, picture: string | undefined) => void;
  moveRow: (rowId: string, by: -1 | 1) => void;
  removeRow: (rowId: string) => void;
  /** Replaces the rows (and the series names, when given). Pictures stay by name. */
  replaceRows: (rows: Array<{ label: string; values: string[] }>, series: string[] | null) => void;
  clearRows: () => void;
  /** Rows become number columns and number columns rows. */
  swapRowsColumns: () => void;
  /** Starts a new chart with a made-up race to try. */
  fillRaceExample: () => void;
}

export const useGraphStore = create<GraphStore>()((set, get) => {
  /** The list with the open chart's latest data and look in it. */
  const synced = (): SavedChart[] => {
    const { charts, currentId, data, look } = get();
    return charts.map((c) => (c.id === currentId ? { ...c, data, look } : c));
  };
  const writeNow = () => {
    clearTimeout(saveTimer);
    if (!get().loaded) return;
    const saved: Saved = { currentId: get().currentId, charts: synced() };
    runDb('kv', 'readwrite', (store) => store.put(saved, STORAGE_KEY)).catch(() => {
      useUiStore.getState().showToast("Couldn't keep the chart in this browser", 'error');
    });
  };
  const save = () => {
    // The open chart moves to the top of the list as it changes.
    set((s) => ({
      charts: s.charts.map((c) => (c.id === s.currentId ? { ...c, updated: Date.now() } : c)),
    }));
    clearTimeout(saveTimer);
    saveTimer = setTimeout(writeNow, 400);
  };
  /** Keeps the state before a change, for undo (quick changes in a row make one step). */
  const record = () => {
    const now = Date.now();
    const { data, look, past } = get();
    if (now - lastRecorded > UNDO_MERGE_MS) {
      set({ past: [...past.slice(-(MAX_UNDO - 1)), { data, look }], future: [] });
    } else set({ future: [] });
    lastRecorded = now;
  };
  const changeData = (fn: (d: GraphData) => GraphData) => {
    record();
    set((s) => ({ data: fn(s.data) }));
    save();
  };
  /** Opens `chart` (already in `charts`) and keeps the list. */
  const show = (charts: SavedChart[], chart: SavedChart) => {
    set({ charts, currentId: chart.id, data: chart.data, look: chart.look, past: [], future: [] });
    writeNow();
  };

  const load = async () => {
    try {
      const style = (await runDb('kv', 'readonly', (store) => store.get(STYLE_KEY))) as
        Partial<GraphStyle> | undefined;
      if (style) set({ style: styleOf(cleanLook({ ...styleOf(DEFAULT_LOOK), ...style })) });
    } catch {
      // No style kept.
    }
    try {
      const saved = (await runDb('kv', 'readonly', (store) => store.get(STORAGE_KEY))) as
        Saved | undefined;
      const charts = (saved?.charts ?? [])
        .filter(valid)
        .map((c) => ({ ...c, look: cleanLook(c.look) }));
      if (charts.length) {
        const current = charts.find((c) => c.id === saved!.currentId) ?? charts[0]!;
        set({
          charts,
          currentId: current.id,
          data: current.data,
          look: current.look,
          past: [],
          future: [],
        });
      } else {
        // First visit since several charts: the one kept before (or the open sample) is first.
        const old = readOld();
        if (old)
          set({
            charts: [old],
            currentId: old.id,
            data: old.data,
            look: old.look,
            past: [],
            future: [],
          });
      }
    } catch {
      // Storage unavailable: start with the sample.
    }
    set({ loaded: true });
    writeNow();
  };

  const first = chartFrom('views');
  const mapRows = (fn: (r: GraphRow) => GraphRow) =>
    changeData((d) => ({ ...d, rows: d.rows.map(fn) }));

  return {
    active: false,
    downloadAs: null,
    loaded: false,
    charts: [first],
    currentId: first.id,
    data: first.data,
    look: first.look,
    music: null,
    style: null,
    past: [],
    future: [],

    undo: () => {
      const { past, future, data, look } = get();
      const prev = past[past.length - 1];
      if (!prev) return;
      set({ past: past.slice(0, -1), future: [...future, { data, look }], ...prev });
      lastRecorded = 0;
      save();
    },

    redo: () => {
      const { past, future, data, look } = get();
      const next = future[future.length - 1];
      if (!next) return;
      set({ future: future.slice(0, -1), past: [...past, { data, look }], ...next });
      lastRecorded = 0;
      save();
    },

    setMusic: (music) => set({ music }),

    saveStyle: () => {
      const style = styleOf(get().look);
      set({ style });
      runDb('kv', 'readwrite', (store) => store.put(style, STYLE_KEY)).catch(() => {
        useUiStore.getState().showToast("Couldn't keep the style in this browser", 'error');
      });
    },

    applyStyle: () => {
      const { style } = get();
      if (style) get().updateLook(style);
    },

    open: () => {
      useEditorStore.getState().clearSelection();
      usePlaybackStore.getState().pause();
      useUiStore.getState().closeMobilePanel();
      set({ active: true });
      loading ??= load();
      return loading;
    },

    close: () => {
      writeNow();
      set({ active: false });
    },

    newChart: (starterId) => {
      const chart = chartFrom(starterId);
      const charts = [chart, ...synced()]
        .sort((a, b) => b.updated - a.updated)
        .slice(0, MAX_CHARTS);
      show(charts, chart);
    },

    addChart: (data, look) => {
      const chart: SavedChart = {
        id: createId(),
        data: cleanData(data),
        look: cleanLook(look),
        updated: Date.now(),
      };
      const charts = [chart, ...synced()]
        .sort((a, b) => b.updated - a.updated)
        .slice(0, MAX_CHARTS);
      show(charts, chart);
    },

    switchChart: (id) => {
      const chart = synced().find((c) => c.id === id);
      if (chart) show(synced(), chart);
    },

    duplicateChart: () => {
      const { data, look } = get();
      const copy: SavedChart = {
        id: createId(),
        data: { ...data, rows: data.rows.map((r) => ({ ...r, id: createId() })) },
        look: { ...look, title: look.title.trim() ? `${look.title.trim()} (copy)` : '' },
        updated: Date.now(),
      };
      show([copy, ...synced()].slice(0, MAX_CHARTS), copy);
    },

    deleteChart: (id) => {
      const rest = synced().filter((c) => c.id !== id);
      if (rest.length === 0) {
        const fresh = chartFrom('blank');
        show([fresh], fresh);
        return;
      }
      const next = id === get().currentId ? rest[0]! : rest.find((c) => c.id === get().currentId)!;
      show(rest, next);
    },

    updateLook: (patch) => {
      record();
      set((s) => ({ look: { ...s.look, ...patch } }));
      save();
    },

    setSeriesName: (index, name) =>
      changeData((d) => ({ ...d, series: d.series.map((s, i) => (i === index ? name : s)) })),

    addSeries: () =>
      changeData((d) =>
        d.series.length >= MAX_COLUMNS
          ? d
          : {
              series: [...d.series, `Series ${d.series.length + 1}`],
              rows: d.rows.map((r) => ({ ...r, values: [...r.values, ''] })),
            },
      ),

    addTotalColumn: () =>
      changeData((d) =>
        d.series.length >= MAX_COLUMNS ? d : withTotalColumn(d, unitScale(get().look)),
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

    setPicture: (rowId, picture) =>
      mapRows((r) => {
        if (r.id !== rowId) return r;
        const next = { ...r, picture };
        if (!picture) delete next.picture;
        return next;
      }),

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
          { length: Math.min(MAX_COLUMNS, width) },
          (_, i) => series?.[i] || d.series[i] || `Series ${i + 1}`,
        );
        const pictures = new Map(
          d.rows.flatMap((r) => (r.picture ? [[r.label.trim(), r.picture] as const] : [])),
        );
        return {
          series: names,
          rows: rows.slice(0, MAX_ROWS).map((r) => {
            const picture = pictures.get(r.label.trim());
            return {
              id: createId(),
              label: r.label,
              values: names.map((_, i) => r.values[i] ?? ''),
              ...(picture ? { picture } : {}),
            };
          }),
        };
      }),

    swapRowsColumns: () =>
      changeData((d) => {
        const rows = d.rows.slice(0, MAX_COLUMNS);
        if (rows.length === 0) return d;
        return {
          series: rows.map((r, i) => r.label.trim() || `Row ${i + 1}`),
          rows: d.series.slice(0, MAX_ROWS).map((name, j) => ({
            id: createId(),
            label: name,
            values: rows.map((r) => r.values[j] ?? ''),
          })),
        };
      }),

    fillRaceExample: () => get().newChart('race'),

    clearRows: () =>
      changeData((d) => ({
        ...d,
        rows: [{ id: createId(), label: '', values: d.series.map(() => '') }],
      })),
  };
});
