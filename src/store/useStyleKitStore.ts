import { create } from 'zustand';
import { DEFAULT_FONT_ID, FONTS } from '@/constants/fonts';

/**
 * "My style kit": the user's own look, saved once and used in any design: a title
 * font, text and outline colors, an accent color (badges, boxes behind text) and their
 * handle (e.g. "@yourpage"). Kept in this browser, like My colors.
 */
export interface StyleKit {
  fontId: string;
  textColor: string;
  outlineColor: string;
  accent: string;
  handle: string;
}

const STORAGE_KEY = 'koma-style-kit';
const HEX = /^#[0-9a-f]{6}$/i;

function read(): StyleKit | null {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null',
    ) as Partial<StyleKit> | null;
    if (!saved || typeof saved !== 'object') return null;
    const color = (v: unknown, fallback: string) =>
      typeof v === 'string' && HEX.test(v) ? v : fallback;
    return {
      fontId: FONTS.some((f) => f.id === saved.fontId) ? saved.fontId! : DEFAULT_FONT_ID,
      textColor: color(saved.textColor, '#ffffff'),
      outlineColor: color(saved.outlineColor, '#000000'),
      accent: color(saved.accent, '#e11d48'),
      handle: typeof saved.handle === 'string' ? saved.handle.slice(0, 60) : '',
    };
  } catch {
    return null;
  }
}

interface StyleKitStore {
  kit: StyleKit | null;
  /** Creates or changes the kit. */
  update: (patch: Partial<StyleKit>, base?: StyleKit) => void;
  clear: () => void;
}

export const DEFAULT_KIT: StyleKit = {
  fontId: DEFAULT_FONT_ID,
  textColor: '#ffffff',
  outlineColor: '#000000',
  accent: '#e11d48',
  handle: '',
};

export const useStyleKitStore = create<StyleKitStore>()((set) => ({
  kit: read(),
  update: (patch, base) => set((s) => ({ kit: { ...(s.kit ?? base ?? DEFAULT_KIT), ...patch } })),
  clear: () => set({ kit: null }),
}));

useStyleKitStore.subscribe((s) => {
  try {
    if (s.kit) localStorage.setItem(STORAGE_KEY, JSON.stringify(s.kit));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked or full: the kit lasts for this visit only.
  }
});
