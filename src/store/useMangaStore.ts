/**
 * Manga pages to video: pages (pictures or PDF pages), the panels found on each, and how
 * the video moves through them. Pages stay in memory only (a chapter can be big).
 */
import { create } from 'zustand';
import {
  detectPanels,
  orderPanels,
  type PanelRect,
  type ReadingDirection,
} from '@/utils/panelDetect';
import { createId } from '@/utils/id';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

export interface MangaPage {
  id: string;
  name: string;
  blob: Blob;
  /** Object URL of `blob`, for showing it. */
  url: string;
  width: number;
  height: number;
  /** In reading order. */
  panels: PanelRect[];
  /** In the video and the panel pictures. */
  include: boolean;
  detecting: boolean;
}

export type MangaShape = '9:16' | '4:5' | '1:1' | '16:9';

export interface MangaVideoOptions {
  shape: MangaShape;
  /** Seconds on each panel. */
  hold: number;
  /** Show the whole page before its panels. */
  showPage: boolean;
  /** Darken the rest of the page around the panel. */
  dim: boolean;
  resolution: 1080 | 720;
  fileName: string;
}

const OPTIONS_KEY = 'koma-manga-options';
const DEFAULT_OPTIONS: MangaVideoOptions = {
  shape: '9:16',
  hold: 1.8,
  showPage: true,
  dim: true,
  resolution: 1080,
  fileName: 'manga-panels',
};

function readOptions(): MangaVideoOptions {
  try {
    const saved = JSON.parse(
      localStorage.getItem(OPTIONS_KEY) ?? 'null',
    ) as Partial<MangaVideoOptions> | null;
    return { ...DEFAULT_OPTIONS, ...saved };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

const DIRECTION_KEY = 'koma-manga-direction';

interface MangaStore {
  active: boolean;
  pages: MangaPage[];
  currentId: string | null;
  /** Index of the picked panel on the current page. */
  selected: number | null;
  direction: ReadingDirection;
  options: MangaVideoOptions;
  /** While pages are being read (a PDF can take a while). */
  reading: { done: number; total: number } | null;
  /** The video preview is open. */
  previewing: boolean;

  open: () => void;
  close: () => void;
  addFiles: (files: File[]) => Promise<void>;
  setCurrent: (id: string) => void;
  updatePage: (id: string, patch: Partial<Pick<MangaPage, 'include'>>) => void;
  movePage: (id: string, by: -1 | 1) => void;
  removePage: (id: string) => void;
  clearPages: () => void;
  /** Replaces a page's panels (put back in reading order); `select` picks one after. */
  setPanels: (id: string, panels: PanelRect[], select?: PanelRect | null) => void;
  selectPanel: (index: number | null) => void;
  removeSelectedPanel: () => void;
  addPanel: () => void;
  /** Finds the panels again (the current page, or every page). */
  detect: (which: 'current' | 'all') => Promise<void>;
  setDirection: (direction: ReadingDirection) => void;
  updateOptions: (patch: Partial<MangaVideoOptions>) => void;
  setPreviewing: (previewing: boolean) => void;
}

let readController: AbortController | null = null;

export const useMangaStore = create<MangaStore>()((set, get) => {
  const patchPage = (id: string, patch: Partial<MangaPage>) =>
    set((s) => ({ pages: s.pages.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  const detectPage = async (id: string) => {
    const page = get().pages.find((p) => p.id === id);
    if (!page) return;
    patchPage(id, { detecting: true });
    try {
      const panels = await detectPanels(page.blob, get().direction);
      patchPage(id, { panels, detecting: false });
    } catch {
      patchPage(id, { panels: [{ x: 0, y: 0, w: 1, h: 1 }], detecting: false });
    }
    if (get().currentId === id) set({ selected: null });
  };

  const addPage = (name: string, blob: Blob, width: number, height: number) => {
    const page: MangaPage = {
      id: createId(),
      name,
      blob,
      url: URL.createObjectURL(blob),
      width,
      height,
      panels: [],
      include: true,
      detecting: true,
    };
    set((s) => ({ pages: [...s.pages, page], currentId: s.currentId ?? page.id }));
    return page.id;
  };

  return {
    active: false,
    pages: [],
    currentId: null,
    selected: null,
    direction: localStorage.getItem(DIRECTION_KEY) === 'ltr' ? 'ltr' : 'rtl',
    options: readOptions(),
    reading: null,
    previewing: false,

    open: () => {
      useEditorStore.getState().clearSelection();
      usePlaybackStore.getState().pause();
      useUiStore.getState().closeMobilePanel();
      set({ active: true });
    },

    close: () => set({ active: false, selected: null, previewing: false }),

    addFiles: async (files) => {
      const { showToast } = useUiStore.getState();
      const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      const pictures = files.filter((f) => f.type.startsWith('image/') && !pdfs.includes(f));
      if (pdfs.length === 0 && pictures.length === 0) {
        showToast('Choose manga pages (pictures) or a PDF', 'error');
        return;
      }
      // Pages read in file-name order (page 01, 02…), like a folder of scans.
      pictures.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const added: string[] = [];
      for (const file of pictures) {
        try {
          const bitmap = await createImageBitmap(file);
          added.push(addPage(file.name.replace(/\.[^.]+$/, ''), file, bitmap.width, bitmap.height));
          bitmap.close();
        } catch {
          showToast(`Couldn't open "${file.name}"`, 'error');
        }
      }
      for (const id of added) await detectPage(id);

      if (pdfs.length) {
        readController?.abort();
        const controller = new AbortController();
        readController = controller;
        try {
          const { readPdfPages, MAX_PDF_PAGES } = await import('@/utils/pdfPages');
          for (const file of pdfs) {
            set({ reading: { done: 0, total: 0 } });
            const total = await readPdfPages(
              file,
              (page, index, count) => {
                const id = addPage(page.name, page.blob, page.width, page.height);
                set({ reading: { done: index + 1, total: count } });
                void detectPage(id);
              },
              controller.signal,
            );
            if (total > MAX_PDF_PAGES) {
              showToast(
                `Added the first ${MAX_PDF_PAGES} of ${total} pages. Split the PDF for the rest`,
                'info',
              );
            }
          }
        } catch (error) {
          console.error(error);
          showToast(
            error instanceof Error && /password/i.test(error.message)
              ? "This PDF has a password, so it can't be opened"
              : "Couldn't read that PDF",
            'error',
          );
        } finally {
          if (readController === controller) set({ reading: null });
        }
      }
    },

    setCurrent: (currentId) => set({ currentId, selected: null }),

    updatePage: (id, patch) => patchPage(id, patch),

    movePage: (id, by) =>
      set((s) => {
        const i = s.pages.findIndex((p) => p.id === id);
        const j = i + by;
        if (i < 0 || j < 0 || j >= s.pages.length) return {};
        const pages = [...s.pages];
        [pages[i], pages[j]] = [pages[j]!, pages[i]!];
        return { pages };
      }),

    removePage: (id) =>
      set((s) => {
        const i = s.pages.findIndex((p) => p.id === id);
        const page = s.pages[i];
        if (!page) return {};
        URL.revokeObjectURL(page.url);
        const pages = s.pages.filter((p) => p.id !== id);
        const currentId =
          s.currentId === id ? (pages[Math.min(i, pages.length - 1)]?.id ?? null) : s.currentId;
        return { pages, currentId, selected: null };
      }),

    clearPages: () => {
      readController?.abort();
      get().pages.forEach((p) => URL.revokeObjectURL(p.url));
      set({ pages: [], currentId: null, selected: null, reading: null });
    },

    setPanels: (id, panels, select) => {
      const ordered = orderPanels(panels, get().direction);
      patchPage(id, { panels: ordered });
      if (select !== undefined) set({ selected: select ? ordered.indexOf(select) : null });
    },

    selectPanel: (selected) => set({ selected }),

    removeSelectedPanel: () => {
      const { pages, currentId, selected } = get();
      const page = pages.find((p) => p.id === currentId);
      if (!page || selected === null) return;
      get().setPanels(
        page.id,
        page.panels.filter((_, i) => i !== selected),
        null,
      );
    },

    addPanel: () => {
      const page = get().pages.find((p) => p.id === get().currentId);
      if (!page) return;
      const box = { x: 0.3, y: 0.35, w: 0.4, h: 0.3 };
      get().setPanels(page.id, [...page.panels, box], box);
    },

    detect: async (which) => {
      const { pages, currentId } = get();
      const ids = which === 'all' ? pages.map((p) => p.id) : currentId ? [currentId] : [];
      for (const id of ids) await detectPage(id);
    },

    setDirection: (direction) => {
      localStorage.setItem(DIRECTION_KEY, direction);
      set((s) => ({
        direction,
        selected: null,
        pages: s.pages.map((p) => ({ ...p, panels: orderPanels(p.panels, direction) })),
      }));
    },

    updateOptions: (patch) =>
      set((s) => {
        const options = { ...s.options, ...patch };
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
        return { options };
      }),

    setPreviewing: (previewing) => set({ previewing, selected: null }),
  };
});
