/**
 * Tier list maker: rows (S, A, B…) of pictures from AniList or your own, dragged into
 * place. A tool of its own (like the season chart), kept in this browser between visits.
 */
import { create } from 'zustand';
import { runDb } from '@/utils/db';
import { createId } from '@/utils/id';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

export interface TierItem {
  id: string;
  name: string;
  /** Picture URL: AniList, or an object URL made from `blob`. */
  image: string;
  /** Your own picture (kept in this browser). */
  blob?: Blob;
  /** e.g. "anime-21" for AniList pictures, to avoid adding one twice. */
  key?: string;
}

export interface TierRow {
  id: string;
  label: string;
  color: string;
  items: string[];
}

export type TierShape = 'cover' | 'square';

export interface TierLook {
  title: string;
  shape: TierShape;
  /** Pictures across each row. */
  perRow: number;
  showNames: boolean;
  background: string;
  text: string;
  fontId: string;
}

/** Where an item is: a row, or the unranked tray. */
export const POOL = 'pool';

export const TIER_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  rows: ReadonlyArray<{ label: string; color: string }>;
}> = [
  {
    id: 'sd',
    label: 'S to D',
    rows: [
      { label: 'S', color: '#ff7f7f' },
      { label: 'A', color: '#ffbf7f' },
      { label: 'B', color: '#ffdf7f' },
      { label: 'C', color: '#ffff7f' },
      { label: 'D', color: '#bfff7f' },
    ],
  },
  {
    id: 'sf',
    label: 'S to F',
    rows: [
      { label: 'S', color: '#ff7f7f' },
      { label: 'A', color: '#ffbf7f' },
      { label: 'B', color: '#ffdf7f' },
      { label: 'C', color: '#ffff7f' },
      { label: 'D', color: '#bfff7f' },
      { label: 'E', color: '#7fff7f' },
      { label: 'F', color: '#7fbfff' },
    ],
  },
  {
    id: 'watch',
    label: 'Verdict',
    rows: [
      { label: 'Peak', color: '#ff7f7f' },
      { label: 'Great', color: '#ffbf7f' },
      { label: 'Good', color: '#ffdf7f' },
      { label: 'Mid', color: '#bfff7f' },
      { label: 'Dropped', color: '#9aa4b2' },
    ],
  },
];

export const TIER_COLORS = [
  '#ff7f7f',
  '#ffbf7f',
  '#ffdf7f',
  '#ffff7f',
  '#bfff7f',
  '#7fff7f',
  '#7fffff',
  '#7fbfff',
  '#7f7fff',
  '#ff7fff',
  '#bf7fbf',
  '#9aa4b2',
];

const DEFAULT_LOOK: TierLook = {
  title: 'My anime tier list',
  shape: 'cover',
  perRow: 8,
  showNames: false,
  background: '#1a1a1d',
  text: '#ffffff',
  fontId: 'anton',
};

const rowsFromPreset = (presetId: string): TierRow[] =>
  (TIER_PRESETS.find((p) => p.id === presetId) ?? TIER_PRESETS[0]!).rows.map((r) => ({
    id: createId(),
    label: r.label,
    color: r.color,
    items: [],
  }));

interface TierStore {
  active: boolean;
  /** Read from storage. */
  loaded: boolean;
  rows: TierRow[];
  pool: string[];
  items: Record<string, TierItem>;
  look: TierLook;
  /** Picture tapped on a phone, waiting for a tap on a row. */
  selected: string | null;

  open: () => void;
  close: () => void;
  addItems: (items: Omit<TierItem, 'id'>[]) => number;
  /** Moves a picture to a row (or the tray) at `index` (the end if left out). */
  moveItem: (itemId: string, to: string, index?: number) => void;
  removeItem: (itemId: string) => void;
  select: (itemId: string | null) => void;
  addRow: () => void;
  updateRow: (rowId: string, patch: Partial<Pick<TierRow, 'label' | 'color'>>) => void;
  moveRow: (rowId: string, by: -1 | 1) => void;
  removeRow: (rowId: string) => void;
  applyPreset: (presetId: string) => void;
  /** Puts every picture back in the tray. */
  unrankAll: () => void;
  /** Removes every picture. */
  clearAll: () => void;
  updateLook: (patch: Partial<TierLook>) => void;
}

const STORAGE_KEY = 'tier-list';

interface Saved {
  rows: TierRow[];
  pool: string[];
  items: (Omit<TierItem, 'image'> & { image?: string })[];
  look: TierLook;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export const useTierStore = create<TierStore>()((set, get) => {
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const { rows, pool, items, look } = get();
      const saved = {
        rows,
        pool,
        // Object URLs don't outlive the page: own pictures are kept as their blob.
        items: Object.values(items).map(({ image, ...rest }) =>
          rest.blob ? rest : { ...rest, image },
        ),
        look,
      };
      runDb('kv', 'readwrite', (store) => store.put(saved, STORAGE_KEY)).catch(() => {
        useUiStore.getState().showToast("Couldn't keep the tier list in this browser", 'error');
      });
    }, 400);
  };
  /** Sets state and keeps it. */
  const change = (patch: Partial<TierStore> | ((s: TierStore) => Partial<TierStore>)) => {
    set(patch);
    save();
  };

  const load = async () => {
    try {
      const saved = (await runDb('kv', 'readonly', (store) => store.get(STORAGE_KEY))) as
        Saved | undefined;
      if (saved) {
        const items: Record<string, TierItem> = {};
        for (const item of saved.items) {
          items[item.id] = {
            ...item,
            image: item.blob ? URL.createObjectURL(item.blob) : (item.image ?? ''),
          };
        }
        set({
          rows: saved.rows,
          pool: saved.pool,
          items,
          look: { ...DEFAULT_LOOK, ...saved.look },
        });
      }
    } catch {
      // Nothing kept, or storage unavailable: start fresh.
    }
    set({ loaded: true });
  };

  return {
    active: false,
    loaded: false,
    rows: rowsFromPreset('sd'),
    pool: [],
    items: {},
    look: DEFAULT_LOOK,
    selected: null,

    open: () => {
      useEditorStore.getState().clearSelection();
      usePlaybackStore.getState().pause();
      useUiStore.getState().closeMobilePanel();
      set({ active: true });
      if (!get().loaded) void load();
    },

    close: () => set({ active: false, selected: null }),

    addItems: (incoming) => {
      const known = new Set(Object.values(get().items).flatMap((i) => (i.key ? [i.key] : [])));
      const fresh = incoming
        .filter((i) => !i.key || !known.has(i.key))
        .map((i) => ({ ...i, id: createId() }));
      if (fresh.length === 0) return 0;
      change((s) => ({
        items: { ...s.items, ...Object.fromEntries(fresh.map((i) => [i.id, i])) },
        pool: [...s.pool, ...fresh.map((i) => i.id)],
      }));
      return fresh.length;
    },

    moveItem: (itemId, to, index) =>
      change((s) => {
        const without = (list: string[]) => list.filter((id) => id !== itemId);
        const insert = (list: string[]) => {
          const next = without(list);
          // The index was counted with the item still in place.
          const from = list.indexOf(itemId);
          let at = index ?? next.length;
          if (from >= 0 && from < at) at -= 1;
          next.splice(Math.max(0, Math.min(next.length, at)), 0, itemId);
          return next;
        };
        return {
          pool: to === POOL ? insert(s.pool) : without(s.pool),
          rows: s.rows.map((r) => ({
            ...r,
            items: r.id === to ? insert(r.items) : without(r.items),
          })),
          selected: null,
        };
      }),

    removeItem: (itemId) =>
      change((s) => {
        const item = s.items[itemId];
        if (item?.blob) URL.revokeObjectURL(item.image);
        const items = { ...s.items };
        delete items[itemId];
        return {
          items,
          pool: s.pool.filter((id) => id !== itemId),
          rows: s.rows.map((r) => ({ ...r, items: r.items.filter((id) => id !== itemId) })),
          selected: s.selected === itemId ? null : s.selected,
        };
      }),

    select: (selected) => set({ selected }),

    addRow: () =>
      change((s) => ({
        rows: [
          ...s.rows,
          {
            id: createId(),
            label: 'New',
            color: TIER_COLORS[s.rows.length % TIER_COLORS.length]!,
            items: [],
          },
        ],
      })),

    updateRow: (rowId, patch) =>
      change((s) => ({ rows: s.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) })),

    moveRow: (rowId, by) =>
      change((s) => {
        const i = s.rows.findIndex((r) => r.id === rowId);
        const j = i + by;
        if (i < 0 || j < 0 || j >= s.rows.length) return {};
        const rows = [...s.rows];
        [rows[i], rows[j]] = [rows[j]!, rows[i]!];
        return { rows };
      }),

    removeRow: (rowId) =>
      change((s) => {
        const row = s.rows.find((r) => r.id === rowId);
        return {
          rows: s.rows.filter((r) => r.id !== rowId),
          // Its pictures go back to the tray.
          pool: [...s.pool, ...(row?.items ?? [])],
        };
      }),

    applyPreset: (presetId) =>
      change((s) => {
        const rows = rowsFromPreset(presetId);
        // Pictures keep their place by row number; extra rows' pictures go to the tray.
        const extra: string[] = [];
        s.rows.forEach((r, i) => {
          if (rows[i]) rows[i]!.items = r.items;
          else extra.push(...r.items);
        });
        return { rows, pool: [...s.pool, ...extra] };
      }),

    unrankAll: () =>
      change((s) => ({
        pool: [...s.pool, ...s.rows.flatMap((r) => r.items)],
        rows: s.rows.map((r) => ({ ...r, items: [] })),
      })),

    clearAll: () =>
      change((s) => {
        Object.values(s.items).forEach((i) => i.blob && URL.revokeObjectURL(i.image));
        return {
          items: {},
          pool: [],
          rows: s.rows.map((r) => ({ ...r, items: [] })),
          selected: null,
        };
      }),

    updateLook: (patch) => change((s) => ({ look: { ...s.look, ...patch } })),
  };
});
