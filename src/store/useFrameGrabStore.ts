/**
 * Frame grabber: step through a clip or an episode and grab exact frames as pictures, to
 * fill the design's boxes or to save and share. Or see every frame of a part at once and
 * save only the ones picked. Opens over the editor.
 */
import { create } from 'zustand';
import { readVideoInfo } from '@/utils/media';
import { createId } from '@/utils/id';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

/** Most frames kept in the tray at once. */
export const MAX_FRAMES = 24;
/** Frame rate used for frame steps until the real one is known (most anime is 23.976). */
const DEFAULT_FPS = 24;

export interface GrabSource {
  file: File;
  src: string;
  name: string;
  width: number;
  height: number;
  duration: number;
}

export interface GrabbedFrame {
  id: string;
  file: File;
  url: string;
  /** Seconds into the video. */
  time: number;
}

/** One frame at a time, or every frame of a part as a sheet to pick from. */
export type GrabMode = 'grab' | 'all';

interface FrameGrabStore {
  open: boolean;
  mode: GrabMode;
  source: GrabSource | null;
  loading: boolean;
  /** Frames per second of the video (for one-frame steps). */
  fps: number;
  /** Where the video starts when opened. */
  startAt: number;
  frames: GrabbedFrame[];

  show: (file?: File, at?: number, mode?: GrabMode) => Promise<void>;
  hide: () => void;
  setMode: (mode: GrabMode) => void;
  setSource: (file: File, at?: number) => Promise<void>;
  addFrame: (file: File, time: number) => void;
  removeFrame: (id: string) => void;
  /** Takes the first `count` frames out of the tray (they're now used elsewhere). */
  takeFrames: (count: number) => GrabbedFrame[];
}

/** Reads the video's real frame rate (best effort; Mediabunny is loaded on demand). */
async function readFps(file: File): Promise<number> {
  try {
    const { ALL_FORMATS, BlobSource, Input } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    try {
      const track = await input.getPrimaryVideoTrack();
      const stats = await track?.computePacketStats(60);
      const rate = stats?.averagePacketRate ?? 0;
      return rate > 5 && rate < 121 ? rate : DEFAULT_FPS;
    } finally {
      input.dispose();
    }
  } catch {
    return DEFAULT_FPS;
  }
}

export const useFrameGrabStore = create<FrameGrabStore>()((set, get) => ({
  open: false,
  mode: 'grab',
  source: null,
  loading: false,
  fps: DEFAULT_FPS,
  startAt: 0,
  frames: [],

  show: async (file, at, mode = 'grab') => {
    usePlaybackStore.getState().pause();
    useUiStore.getState().closeMobilePanel();
    set({ open: true, mode });
    if (file) await get().setSource(file, at);
  },

  hide: () => set({ open: false }),
  setMode: (mode) => set({ mode }),

  setSource: async (file, at = 0) => {
    set({ loading: true });
    const src = URL.createObjectURL(file);
    try {
      const info = await readVideoInfo(src);
      const old = get().source;
      if (old) URL.revokeObjectURL(old.src);
      set({
        source: { file, src, name: file.name, ...info },
        startAt: Math.min(Math.max(0, at), info.duration),
        fps: DEFAULT_FPS,
      });
      void readFps(file).then((fps) => get().source?.src === src && set({ fps }));
    } catch {
      URL.revokeObjectURL(src);
      useUiStore
        .getState()
        .showToast("This browser can't open that video. MP4 or WebM work best", 'error');
    } finally {
      set({ loading: false });
    }
  },

  addFrame: (file, time) => {
    if (get().frames.length >= MAX_FRAMES) {
      useUiStore.getState().showToast(`Up to ${MAX_FRAMES} frames at a time`, 'info');
      return;
    }
    const frame = { id: createId(), file, url: URL.createObjectURL(file), time };
    set((s) => ({ frames: [...s.frames, frame].sort((a, b) => a.time - b.time) }));
  },

  removeFrame: (id) =>
    set((s) => {
      const frame = s.frames.find((f) => f.id === id);
      if (frame) URL.revokeObjectURL(frame.url);
      return { frames: s.frames.filter((f) => f.id !== id) };
    }),

  takeFrames: (count) => {
    const taken = get().frames.slice(0, count);
    taken.forEach((f) => URL.revokeObjectURL(f.url));
    set((s) => ({ frames: s.frames.slice(count) }));
    return taken;
  },
}));
