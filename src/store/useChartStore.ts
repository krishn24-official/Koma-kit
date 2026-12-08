/**
 * Season chart: a season's anime from AniList as a chart of covers, by weekday or as a
 * grid. A tool of its own (like the photo mosaic), separate from the design.
 */
import { create } from 'zustand';
import { chartSeasonFor, fetchSeason, type ChartShow, type Season } from '@/utils/animeSeason';
import { DEFAULT_CHART_OPTIONS, type ChartOptions } from '@/utils/seasonChart';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

const OPTIONS_KEY = 'koma-chart-options';

/** The look is remembered between visits (season and hidden shows are not). */
function readOptions(): ChartOptions {
  try {
    const saved = JSON.parse(
      localStorage.getItem(OPTIONS_KEY) ?? 'null',
    ) as Partial<ChartOptions> | null;
    // Headings follow the season unless typed in this visit.
    return { ...DEFAULT_CHART_OPTIONS, ...saved, heading: null, subheading: null };
  } catch {
    return { ...DEFAULT_CHART_OPTIONS };
  }
}

function saveOptions(options: ChartOptions) {
  try {
    localStorage.setItem(
      OPTIONS_KEY,
      JSON.stringify({ ...options, heading: null, subheading: null }),
    );
  } catch {
    // Private mode: not remembered.
  }
}

/** Seasons already fetched in this visit. */
const seasonCache = new Map<string, ChartShow[]>();

interface ChartStore {
  active: boolean;
  season: Season;
  year: number;
  status: 'idle' | 'loading' | 'error' | 'ready';
  error: string | null;
  shows: ChartShow[];
  /** AniList ids of shows taken off the chart. */
  hidden: number[];
  options: ChartOptions;

  open: () => void;
  close: () => void;
  setSeason: (season: Season, year: number) => void;
  load: () => Promise<void>;
  update: (patch: Partial<ChartOptions>) => void;
  toggleHidden: (id: number) => void;
  showAll: () => void;
}

let controller: AbortController | null = null;

export const useChartStore = create<ChartStore>()((set, get) => ({
  active: false,
  ...chartSeasonFor(),
  status: 'idle',
  error: null,
  shows: [],
  hidden: [],
  options: readOptions(),

  open: () => {
    useEditorStore.getState().clearSelection();
    usePlaybackStore.getState().pause();
    useUiStore.getState().closeMobilePanel();
    set({ active: true });
    if (get().status === 'idle' || get().status === 'error') void get().load();
  },

  close: () => set({ active: false }),

  setSeason: (season, year) => {
    if (season === get().season && year === get().year) return;
    set({ season, year, hidden: [] });
    void get().load();
  },

  load: async () => {
    const { season, year } = get();
    const key = `${season}-${year}`;
    controller?.abort();
    const cached = seasonCache.get(key);
    if (cached) {
      set({ shows: cached, status: 'ready', error: null });
      return;
    }
    const own = new AbortController();
    controller = own;
    set({ status: 'loading', error: null });
    try {
      const shows = await fetchSeason(season, year, own.signal);
      seasonCache.set(key, shows);
      if (controller === own) set({ shows, status: 'ready' });
    } catch (error) {
      if (own.signal.aborted) return;
      set({
        status: 'error',
        error: error instanceof Error ? error.message : "Couldn't load the season",
      });
    }
  },

  update: (patch) => {
    const options = { ...get().options, ...patch };
    set({ options });
    saveOptions(options);
  },

  toggleHidden: (id) =>
    set((s) => ({
      hidden: s.hidden.includes(id) ? s.hidden.filter((h) => h !== id) : [...s.hidden, id],
    })),

  showAll: () => set({ hidden: [] }),
}));
