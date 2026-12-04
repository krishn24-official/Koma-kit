/**
 * GIF maker: turn a moment of a clip or an episode into a GIF, with a caption. A tool of
 * its own (like the photo mosaic), separate from the design.
 */
import { create } from 'zustand';
import { GIF_FPS } from '@/constants/editor';
import type { GifQuality } from '@/utils/gifSize';
import { readVideoInfo } from '@/utils/media';
import { useEditorStore } from './useEditorStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

/** Longer GIFs get too big to share. */
export const MAX_GIF_SECONDS = 30;
/** Shortest GIF. */
export const MIN_GIF_SECONDS = 0.2;
/** Length of the moment picked when a video is opened. */
const START_LENGTH = 3;

export interface GifSource {
  file: File;
  src: string;
  name: string;
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
}

export interface GifCaption {
  text: string;
  position: 'top' | 'bottom';
  /** Letter height as a share of the GIF's width. */
  size: number;
  fontId: string;
  color: string;
  outline: string;
}

export const DEFAULT_GIF_CAPTION: GifCaption = {
  text: '',
  position: 'bottom',
  size: 0.075,
  fontId: 'anton',
  color: '#ffffff',
  outline: '#000000',
};

interface GifStore {
  active: boolean;
  source: GifSource | null;
  /** Opening a video (reading its length and size). */
  loading: boolean;
  /** The moment, in seconds into the video. */
  from: number;
  to: number;
  caption: GifCaption;
  quality: GifQuality;
  /** Lower size or speed as needed to stay under X's 15 MB. */
  fit: boolean;
  fileName: string;

  /** Opens the GIF maker, with `file` if given, starting at `at` seconds. */
  open: (file?: File, at?: number) => Promise<void>;
  close: () => void;
  setSource: (file: File, at?: number) => Promise<void>;
  /** Sets the moment; keeps it inside the video and between the shortest and longest. */
  setRange: (from: number, to: number, keep?: 'from' | 'to') => void;
  updateCaption: (patch: Partial<GifCaption>) => void;
  updateOutput: (patch: Partial<GifQuality & { fit: boolean; fileName: string }>) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const useGifStore = create<GifStore>()((set, get) => ({
  active: false,
  source: null,
  loading: false,
  from: 0,
  to: START_LENGTH,
  caption: { ...DEFAULT_GIF_CAPTION },
  quality: { resolution: 480, fps: GIF_FPS },
  fit: true,
  fileName: 'koma-kit-gif',

  open: async (file, at) => {
    useEditorStore.getState().clearSelection();
    usePlaybackStore.getState().pause();
    useUiStore.getState().closeMobilePanel();
    set({ active: true });
    if (file) await get().setSource(file, at);
  },

  close: () => set({ active: false }),

  setSource: async (file, at = 0) => {
    set({ loading: true });
    const src = URL.createObjectURL(file);
    try {
      const info = await readVideoInfo(src);
      const old = get().source;
      if (old) URL.revokeObjectURL(old.src);
      const from = clamp(at, 0, Math.max(0, info.duration - MIN_GIF_SECONDS));
      set({
        source: { file, src, name: file.name, ...info },
        from,
        to: Math.min(info.duration, from + START_LENGTH),
        fileName: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'koma-kit-gif',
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
    const duration = get().source?.duration ?? 0;
    let a = clamp(from, 0, duration);
    let b = clamp(to, 0, duration);
    if (b - a < MIN_GIF_SECONDS) {
      if (keep === 'to') a = Math.max(0, b - MIN_GIF_SECONDS);
      else b = Math.min(duration, a + MIN_GIF_SECONDS);
    }
    if (b - a > MAX_GIF_SECONDS) {
      if (keep === 'to') a = b - MAX_GIF_SECONDS;
      else b = a + MAX_GIF_SECONDS;
    }
    set({ from: a, to: b });
  },

  updateCaption: (patch) => set((s) => ({ caption: { ...s.caption, ...patch } })),

  updateOutput: ({ fit, fileName, ...quality }) =>
    set((s) => ({
      quality: {
        resolution: quality.resolution ?? s.quality.resolution,
        fps: quality.fps ?? s.quality.fps,
      },
      fit: fit ?? s.fit,
      fileName: fileName ?? s.fileName,
    })),
}));
