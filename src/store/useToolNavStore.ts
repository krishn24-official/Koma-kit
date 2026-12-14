/** The side menu: what Home shows, and whether the menu (phones) or search is open. */
import { create } from 'zustand';
import type { Tool } from '@/constants/tools';
import { closeScreens } from './navigation';
import { useUiStore } from './useUiStore';

export type HomeView = 'home' | 'all';

interface ToolNavState {
  view: HomeView;
  /** The side menu as a drawer (phones, and on every screen but Home on computers). */
  drawerOpen: boolean;
  searchOpen: boolean;
  setView: (view: HomeView) => void;
  setDrawerOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
}

export const useToolNavStore = create<ToolNavState>((set) => ({
  view: 'home',
  drawerOpen: false,
  searchOpen: false,
  setView: (view) => set({ view }),
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
}));

/** Opens a tool from anywhere: closes the screen that's open, the menu and search. */
export function openTool(tool: Tool): void {
  const nav = useToolNavStore.getState();
  nav.setDrawerOpen(false);
  nav.setSearchOpen(false);
  closeScreens();
  useUiStore.getState().setHome(false);
  tool.open();
}

/** Shows Home on one of its views (Home or All tools). */
export function showHomeView(view: HomeView): void {
  const nav = useToolNavStore.getState();
  nav.setView(view);
  nav.setDrawerOpen(false);
  closeScreens();
  useUiStore.getState().setHome(true);
}
