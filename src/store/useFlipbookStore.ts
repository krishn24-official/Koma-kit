/**
 * Flipbook maker: pages (cut from part of a video, or the user's own pictures) turned one
 * after another in a little book, so the pictures move. A tool of its own, like the GIF
 * maker. Pages stay in memory only.
 */
import { create } from 'zustand';
import { decodeAudioFile } from '@/utils/audio';
import { LEAD, type FlipLook, type FlipShape } from '@/utils/flipbook';
import type { FlipSound } from '@/utils/flipbookSound';
import { createId } from '@/utils/id';
import { readVideoInfo } from '@/utils/media';
import { formatTime } from '@/utils/timeline';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

/**
 * Most pages in one flipbook: a 3-minute clip at 24 pages a second, or a 6-minute one at
 * 12. Pages cut from long clips are kept smaller so they all fit in a phone's memory.
 */
export const MAX_PAGES = 4500;

/** The "pages per second of video" choices, most first. */
export const PAGES_PER_SECOND = [24, 15, 12, 8, 6] as const;
const FEWEST_PER_SECOND = 6;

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
  /** A soft paper sound as each page is let go. */
  rustle: boolean;
  /** 0–1. */
  rustleVolume: number;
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
  rustle: false,
  rustleVolume: 0.6,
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
  /** Music or the video's sound under the book (in the preview and the MP4). */
  sound: FlipSound | null;
  /** Opening a sound. */
  soundLoading: boolean;
  /** The part of the video the book's first pages were cut from, for its sound. */
  firstCut: { from: number; to: number; perSecond: number } | null;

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
  setSoundFile: (file: File) => Promise<void>;
  /** Puts the sound of the part of the video the pages came from under the book. */
  takeVideoSound: () => Promise<void>;
  updateSound: (patch: Partial<FlipSound>) => void;
  removeSound: () => void;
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
  sound: null,
  soundLoading: false,
  firstCut: null,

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
      // A long clip: fewer pages a second, so the whole clip still fits in one book.
      const chosen = get().options.perSecond;
      const perSecond =
        info.duration <= maxSeconds(chosen)
          ? chosen
          : (PAGES_PER_SECOND.find((n) => n < chosen && info.duration <= maxSeconds(n)) ??
            FEWEST_PER_SECOND);
      if (perSecond !== chosen) {
        get().updateOptions({ perSecond });
        useUiStore
          .getState()
          .showToast(
            info.duration <= maxSeconds(perSecond)
              ? `Long clip: ${perSecond} pages a second, so all of it fits`
              : `Long clip: the first ${formatTime(maxSeconds(perSecond))} fits in one book`,
            'info',
          );
      }
      set({
        video: { file, src, name: file.name, ...info },
        from: 0,
        // The whole video, or as much as fits.
        to: Math.min(info.duration, maxSeconds(perSecond)),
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
      if (pages.length === 0) {
        get().updateOptions({ speed: options.perSecond });
        set({ firstCut: { from, to: end, perSecond: options.perSecond } });
      }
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
      return { pages: [], selectedId: null, firstCut: null, view: s.video ? 'video' : 'book' };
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

  setSoundFile: async (file) => {
    set({ soundLoading: true });
    try {
      const buffer = await decodeAudioFile(file);
      set({
        sound: {
          name: file.name,
          buffer,
          fromVideo: false,
          pace: null,
          offset: 0,
          delay: 0,
          volume: 1,
          fadeIn: false,
          fadeOut: true,
        },
      });
    } catch {
      useUiStore
        .getState()
        .showToast("This browser can't play that sound. Try an MP3 or M4A file", 'error');
    } finally {
      set({ soundLoading: false });
    }
  },

  takeVideoSound: async () => {
    const { video, firstCut } = get();
    if (!video || !firstCut) return;
    set({ soundLoading: true });
    try {
      const { readVideoSound } = await import('@/utils/flipbookVideo');
      // The first page shows for a moment before the flipping starts, so the sound
      // starts that much earlier in the video (or comes in a little late).
      const start = Math.max(0, firstCut.from - LEAD);
      const end = Math.min(video.duration, firstCut.to + 2);
      const buffer = await readVideoSound(video.file, start, end);
      set({
        sound: {
          name: `Sound of ${video.name}`,
          buffer,
          fromVideo: true,
          pace: firstCut.perSecond,
          offset: 0,
          delay: start - (firstCut.from - LEAD),
          volume: 1,
          fadeIn: false,
          fadeOut: false,
        },
      });
    } catch (error) {
      console.error(error);
      useUiStore
        .getState()
        .showToast(error instanceof Error ? error.message : "Couldn't read the sound", 'error');
    } finally {
      set({ soundLoading: false });
    }
  },

  updateSound: (patch) => set((s) => (s.sound ? { sound: { ...s.sound, ...patch } } : s)),
  removeSound: () => set({ sound: null }),
}));
