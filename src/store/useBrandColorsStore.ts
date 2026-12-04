import { create } from 'zustand';

/**
 * "My colors": colors the user saved (e.g. their page's brand colors). Kept in this
 * browser, so they're there in every design and after a reload.
 */
const STORAGE_KEY = 'koma-brand-colors';
const MAX_COLORS = 16;

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(saved)
      ? saved.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))
      : [];
  } catch {
    return [];
  }
}

interface BrandColorsStore {
  colors: string[];
  /** Adds a color at the front (moves it there if it's already saved). */
  add: (color: string) => void;
  remove: (color: string) => void;
}

export const useBrandColorsStore = create<BrandColorsStore>()((set) => ({
  colors: read(),
  add: (color) =>
    set((s) => {
      const c = color.toLowerCase();
      return { colors: [c, ...s.colors.filter((x) => x !== c)].slice(0, MAX_COLORS) };
    }),
  remove: (color) => set((s) => ({ colors: s.colors.filter((x) => x !== color.toLowerCase()) })),
}));

useBrandColorsStore.subscribe((s) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s.colors));
  } catch {
    // Storage blocked or full: the colors last for this visit only.
  }
});
