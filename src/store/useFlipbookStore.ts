/**
 * Flipbook maker: pages (cut from part of a video, or the user's own pictures) turned one
 * after another in a little book, so the pictures move. A tool of its own, like the GIF
 * maker. Pages stay in memory only.
 */
import { create } from 'zustand';
import type { FlipLook, FlipShape } from '@/utils/flipbook';
import { createId } from '@/utils/id';
import { readVideoInfo } from '@/utils/media';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

/** Most pages in one flipbook: a whole minute of video at 15–20 pages a second. */
export const MAX_PAGES = 1200;

export interface FlipPage {
  id: string;
  blob: Blob;
  /** Object URL of `blob`, for the page list. */
  url: string;
  width: number;
  height: number;
}

export interface FlipVideo {
  file: File;
  src: string;
  name: string;
  width: number;
  height: number;
  duration: number;
}

export interface FlipOptions extends FlipLook {
  /** Pages cut from each second of video (the flip speed, `speed`, can differ). */
  perSecond: number;
  shape: FlipShape;
  format: 'mp4' | 'gif';
  /** MP4 short side. */
  resolution: 1080 | 720;
  /** GIF short side. */
  gifSize: number;
  gifFps: number;
  fileName: string;
}

const OPTIONS_KEY = 'koma-flipbook-options';
const DEFAULT_OPTIONS: FlipOptions = {
  speed: 12,
  perSecond: 12,
  paper: 'white',
  desk: '#3b2f2a',
  numbers: true,
  shape: 'fit',
  format: 'mp4',
  resolution: 1080,
  gifSize: 480,
  gifFps: 15,
  fileName: 'flipbook',
};

function readOptions(): FlipOptions {
  try {
    const saved = JSON.parse(
      localStorage.getItem(OPTIONS_KEY) ?? 'null',
    ) as Partial<FlipOptions> | null;
    return { ...DEFAULT_OPTIONS, ...saved };
  } catch {
    return DEFAULT_OPTIONS;
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface FlipbookStore {
  active: boolean;
  pages: FlipPage[];
  /** The page picked in the list (to move or delete it). */
  selectedId: string | null;
  video: FlipVideo | null;
  /** Opening a video. */
  loading: boolean;
  /** The part of the video to cut into pages, in seconds. */
  from: number;
  to: number;
  /** What the main area shows: the part of the video to use, or the book. */
  view: 'video' | 'book';
  /** While a video is being cut into pages. */
  cutting: { done: number; total: number; cancel: () => void } | null;
  options: FlipOptions;

  open: () => void;
  close: () => void;
  setVideo: (file: File) => Promise<void>;
  /** Keeps the part inside the video and no longer than MAX_PAGES pages. */
  setRange: (from: number, to: number, keep?: 'from' | 'to') => void;
  /** Cuts the chosen part into pages, added after the pages already there. */
  cutVideo: () => Promise<void>;
  addPictures: (files: File[]) => Promise<void>;
  movePage: (id: string, by: number) => void;
  removePage: (id: string) => void;
  clearPages: () => void;
  select: (id: string | null) => void;
  setView: (view: 'video' | 'book') => void;
  updateOptions: (patch: Partial<FlipOptions>) => void;
}

/** Longest part of a video, at `perSecond` pages a second. */
export const maxSeconds = (perSecond: number) => MAX_PAGES / perSecond;

export const useFlipbookStore = create<FlipbookStore>()((set, get) => ({
  active: false,
  pages: [],
  selectedId: null,
  video: null,
  loading: false,
  from: 0,
  to: 2,
  view: 'book',
  cutting: null,
  options: readOptions(),

  open: () => {
    useEditorStore.getState().clearSelection();
    usePlaybackStore.getState().pause();
    useUiStore.getState().closeMobilePanel();
    set({ active: true });
  },

  close: () => {
    get().cutting?.cancel();
    set({ active: false });
  },

  setVideo: async (file) => {
    set({ loading: true });
    const src = URL.createObjectURL(file);
    try {
      const info = await readVideoInfo(src);
      const old = get().video;
      if (old) URL.revokeObjectURL(old.src);
      set({
        video: { file, src, name: file.name, ...info },
        from: 0,
        // The whole video, or as much as fits.
        to: Math.min(info.duration, maxSeconds(get().options.perSecond)),
        view: 'video',
      });
    } catch {
      URL.revokeObjectURL(src);
      useUiStore
        .getState()
        .showToast("This browser can't open that video. MP4 or WebM work best", 'error');
    } finally {
      set({ loading: false });
    }
  },

  setRange: (from, to, keep) => {
    const duration = get().video?.duration ?? 0;
    const longest = maxSeconds(get().options.perSecond);
    const shortest = Math.min(duration, 2 / get().options.perSecond);
    let a = clamp(from, 0, duration);
    let b = clamp(to, 0, duration);
    if (b - a < shortest) {
      if (keep === 'to') a = Math.max(0, b - shortest);
      else b = Math.min(duration, a + shortest);
    }
    if (b - a > longest) {
      if (keep === 'to') a = b - longest;
      else b = a + longest;
    }
    set({ from: a, to: b });
  },

  cutVideo: async () => {
    const { video, from, to, options, pages } = get();
    if (!video || get().cutting) return;
    const { showToast } = useUiStore.getState();
    const room = MAX_PAGES - pages.length;
    if (room <= 0) {
      showToast(`A flipbook can have up to ${MAX_PAGES} pages`, 'info');
      return;
    }
    const controller = new AbortController();
    const cancel = () => controller.abort();
    set({ cutting: { done: 0, total: 1, cancel } });
    try {
      const { cutVideo } = await import('@/utils/flipbookVideo');
      const end = Math.min(to, from + room / options.perSecond);
      const cut = await cutVideo(
        video.file,
        from,
        end,
        options.perSecond,
        (done, total) => set({ cutting: { done, total, cancel } }),
        controller.signal,
      );
      const added = cut.map((c) => ({ ...c, id: createId(), url: URL.createObjectURL(c.blob) }));
      // A new book flips at the video's own pace; after that the speed is the user's.
      if (pages.length === 0) get().updateOptions({ speed: options.perSecond });
      set((s) => ({ pages: [...s.pages, ...added], view: 'book', selectedId: null }));
      if (end < to) showToast(`Stopped at ${MAX_PAGES} pages`, 'info');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.error(error);
      showToast(error instanceof Error ? error.message : "Couldn't read the video", 'error');
    } finally {
      set({ cutting: null });
    }
  },

  addPictures: async (files) => {
    const { showToast } = useUiStore.getState();
    const room = MAX_PAGES - get().pages.length;
    const pictures = files.filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, room));
    if (pictures.length === 0) {
      showToast(
        room <= 0 ? `A flipbook can have up to ${MAX_PAGES} pages` : 'Please choose pictures',
        'info',
      );
      return;
    }
    const added: FlipPage[] = [];
    for (const file of pictures) {
      try {
        const bitmap = await createImageBitmap(file);
        added.push({
          id: createId(),
          blob: file,
          url: URL.createObjectURL(file),
          width: bitmap.width,
          height: bitmap.height,
        });
        bitmap.close();
      } catch {
        showToast(`Couldn't open "${file.name}"`, 'error');
      }
    }
    set((s) => ({ pages: [...s.pages, ...added], view: 'book' }));
    if (files.length > pictures.length && room < files.length) {
      showToast(`A flipbook can have up to ${MAX_PAGES} pages`, 'info');
    }
  },

  movePage: (id, by) =>
    set((s) => {
      const i = s.pages.findIndex((p) => p.id === id);
      const j = clamp(i + by, 0, s.pages.length - 1);
      if (i < 0 || i === j) return s;
      const pages = [...s.pages];
      const [page] = pages.splice(i, 1);
      pages.splice(j, 0, page!);
      return { pages };
    }),

  removePage: (id) =>
    set((s) => {
      const page = s.pages.find((p) => p.id === id);
      if (page) URL.revokeObjectURL(page.url);
      return { pages: s.pages.filter((p) => p.id !== id), selectedId: null };
    }),

  clearPages: () =>
    set((s) => {
      s.pages.forEach((p) => URL.revokeObjectURL(p.url));
      return { pages: [], selectedId: null, view: s.video ? 'video' : 'book' };
    }),

  select: (selectedId) => set({ selectedId }),
  setView: (view) => set({ view }),

  updateOptions: (patch) =>
    set((s) => {
      const options = { ...s.options, ...patch };
      try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
      } catch {
        // Private mode: the options last for this visit only.
      }
      return { options };
    }),
}));
