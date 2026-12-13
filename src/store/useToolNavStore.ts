/**
 * The side menu: which tools were used lately and which are starred (both kept on this
 * device), what Home shows, and whether the menu (phones) or search is open.
 */
import { create } from 'zustand';
import { toolById, type Tool } from '@/constants/tools';
import { closeScreens } from './navigation';
import { useUiStore } from './useUiStore';

const RECENT_KEY = 'koma-recent-tools';
const FAVORITES_KEY = 'koma-favorite-tools';
/** Most tools kept in Recent. */
export const MAX_RECENT = 8;

export type HomeView = 'home' | 'all' | 'recent' | 'favorites';

function readIds(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === 'string' && Boolean(toolById(id)))
      : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Private mode or storage full: it's only remembered for now.
  }
}

interface ToolNavState {
  /** Tool ids, last used first. */
  recent: string[];
  /** Starred tool ids, in the order they were starred. */
  favorites: string[];
  view: HomeView;
  /** The side menu as a drawer (phones, and on every screen but Home on computers). */
  drawerOpen: boolean;
  searchOpen: boolean;
  setView: (view: HomeView) => void;
  setDrawerOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  toggleFavorite: (id: string) => void;
  markUsed: (id: string) => void;
  clearRecent: () => void;
}

export const useToolNavStore = create<ToolNavState>((set, get) => ({
  recent: readIds(RECENT_KEY),
  favorites: readIds(FAVORITES_KEY),
  view: 'home',
  drawerOpen: false,
  searchOpen: false,
  setView: (view) => set({ view }),
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
  toggleFavorite: (id) => {
    const { favorites } = get();
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    writeIds(FAVORITES_KEY, next);
    set({ favorites: next });
  },
  markUsed: (id) => {
    const next = [id, ...get().recent.filter((r) => r !== id)].slice(0, MAX_RECENT);
    writeIds(RECENT_KEY, next);
    set({ recent: next });
  },
  clearRecent: () => {
    writeIds(RECENT_KEY, []);
    set({ recent: [] });
  },
}));

/** Opens a tool from anywhere: closes the screen that's open, the menu and search. */
export function openTool(tool: Tool): void {
  const nav = useToolNavStore.getState();
  nav.markUsed(tool.id);
  nav.setDrawerOpen(false);
  nav.setSearchOpen(false);
  closeScreens();
  useUiStore.getState().setHome(false);
  tool.open();
}

/** Shows Home on one of its views (Home, All tools, Recent, Favorites). */
export function showHomeView(view: HomeView): void {
  const nav = useToolNavStore.getState();
  nav.setView(view);
  nav.setDrawerOpen(false);
  closeScreens();
  useUiStore.getState().setHome(true);
}
