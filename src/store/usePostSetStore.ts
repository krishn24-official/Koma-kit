/**
 * A post set: several separate designs made together (e.g. one post per pick in Today
 * in anime). One of them is open in the editor at a time, with every tool; the bar
 * above the canvas switches between them, and "Download all" saves every post.
 *
 * The others wait here as saved designs (files kept, page-only URLs dropped), including
 * each post's voice note. The set is kept in this browser, so a reload brings it back
 * with the open post (that one is kept by the editor's own autosave).
 */
import { create } from 'zustand';
import { getExactScale, toDesignSize } from '@/constants/canvasSizes';
import { EXPORT_MIME } from '@/constants/editor';
import { runDb } from '@/utils/db';
import { canvasToBlob, downloadBlob, sanitizeFileName } from '@/utils/download';
import { createId } from '@/utils/id';
import { resolveLayout } from '@/utils/layoutTree';
import { renderStill, type TemplateSnapshot } from '@/utils/renderToCanvas';
import { captureDesign, restoreDesign } from '@/utils/savedTemplates';
import { getTemplateSnapshot } from './selectors';
import { useEditorStore, type TemplateDesign } from './useEditorStore';
import { clearHistory } from './useHistoryStore';
import { usePlaybackStore } from './usePlaybackStore';
import { useUiStore } from './useUiStore';

export interface SetPost {
  id: string;
  name: string;
  /** Saved design (the open post's is updated when switching away from it). */
  design: TemplateDesign;
}

interface PostSetStore {
  posts: SetPost[];
  /** Which post is open in the editor. */
  current: number;
  busy: string | null;

  /** Starts a set and opens its first post (replacing the design; Undo can't go back). */
  start: (posts: Array<{ name: string; design: TemplateDesign }>) => void;
  /** Opens another post (the open one is kept as it is). */
  open: (index: number) => void;
  /** Saves every post: one file, or a Save button per file. */
  downloadAll: () => Promise<void>;
  /** Ends the set; the open post stays in the editor. */
  leave: () => void;
}

const KV_KEY = 'post-set';

interface StoredSet {
  posts: SetPost[];
  current: number;
}

const persist = (posts: SetPost[], current: number): void => {
  const value: StoredSet = { posts, current };
  const write =
    posts.length > 0
      ? runDb('kv', 'readwrite', (store) => store.put(value, KV_KEY))
      : runDb('kv', 'readwrite', (store) => store.delete(KV_KEY));
  void write.catch(() =>
    useUiStore.getState().showToast("Couldn't keep the posts in this browser", 'error'),
  );
};

/** Puts a saved design into the editor as a fresh start (no undo into another post). */
function loadIntoEditor(design: TemplateDesign) {
  usePlaybackStore.getState().pause();
  usePlaybackStore.getState().seek(0);
  useEditorStore.getState().loadTemplate(restoreDesign(design));
  clearHistory();
}

const capture = () => captureDesign(useEditorStore.getState(), true);

/** What renderStill needs, from a saved design (new page URLs; `free` lets them go). */
function snapshotOf(design: TemplateDesign): { snapshot: TemplateSnapshot; free: () => void } {
  // Missing parts (never in sets made here) fall back to the editor's.
  const s = useEditorStore.getState();
  const r = restoreDesign(design);
  const d = {
    layoutRoot: r.layoutRoot ?? s.layoutRoot,
    canvasSize: r.canvasSize ?? s.canvasSize,
    style: r.style ?? s.style,
    elements: r.elements ?? [],
    cells: r.cells ?? {},
    boxFades: r.boxFades ?? {},
    boxEffects: r.boxEffects ?? {},
  };
  const urls: string[] = [];
  Object.values(d.cells).forEach((items) => items.forEach((i) => urls.push(i.src)));
  d.elements.forEach((el) => {
    if (el.type === 'sticker' && el.src) urls.push(el.src);
  });
  if (d.style.backgroundImage?.src) urls.push(d.style.backgroundImage.src);
  if (r.voiceNote?.src.startsWith('blob:')) urls.push(r.voiceNote.src);
  return {
    snapshot: {
      layout: resolveLayout(d.layoutRoot),
      aspectRatio: toDesignSize(d.canvasSize),
      style: d.style,
      cells: d.cells,
      elements: d.elements,
      boxFades: d.boxFades,
      boxEffects: d.boxEffects,
    },
    free: () => urls.forEach((u) => u.startsWith('blob:') && URL.revokeObjectURL(u)),
  };
}

export const usePostSetStore = create<PostSetStore>()((set, get) => ({
  posts: [],
  current: 0,
  busy: null,

  start: (list) => {
    if (list.length === 0) return;
    const posts = list.map((p) => ({ id: createId(), name: p.name, design: p.design }));
    loadIntoEditor(posts[0]!.design);
    set({ posts, current: 0 });
    persist(posts, 0);
  },

  open: (index) => {
    const { posts, current, busy } = get();
    if (busy || index === current || !posts[index]) return;
    const next = posts.map((p, i) => (i === current ? { ...p, design: capture() } : p));
    loadIntoEditor(next[index]!.design);
    useEditorStore.getState().select(null);
    set({ posts: next, current: index });
    persist(next, index);
  },

  downloadAll: async () => {
    const { posts, current, busy } = get();
    if (busy || posts.length === 0) return;
    const ui = useUiStore.getState();
    const { canvasSize, exportOptions } = useEditorStore.getState();
    const jpeg = exportOptions.format === 'jpeg';
    const type = jpeg ? EXPORT_MIME.jpeg : EXPORT_MIME.png;
    const base = sanitizeFileName(exportOptions.fileName);
    const files: File[] = [];
    try {
      for (const [i, post] of posts.entries()) {
        set({ busy: `Making post ${i + 1} of ${posts.length}…` });
        // The open post as it is now; the others from their saved designs.
        const live = i === current;
        const { snapshot, free } = live
          ? { snapshot: getTemplateSnapshot(), free: () => undefined }
          : snapshotOf(post.design);
        try {
          const size = live ? canvasSize : post.design.canvasSize;
          const canvas = await renderStill(snapshot, getExactScale(size ?? canvasSize), 0);
          const blob = await canvasToBlob(canvas, type, jpeg ? exportOptions.quality : undefined);
          files.push(new File([blob], `${base}-${i + 1}.${jpeg ? 'jpg' : 'png'}`, { type }));
        } finally {
          free();
        }
      }
      if (files.length === 1) {
        downloadBlob(files[0]!, files[0]!.name);
        ui.showToast('Post downloaded', 'success', files[0]);
      } else {
        // Each file gets its own Save button: browsers block many downloads at once.
        ui.setReadyToShare(files);
      }
    } catch (error) {
      console.error(error);
      ui.showToast("Couldn't make the posts. Please try again", 'error');
    } finally {
      set({ busy: null });
    }
  },

  leave: () => {
    if (get().posts.length === 0) return;
    set({ posts: [], current: 0 });
    persist([], 0);
  },
}));

/**
 * Brings a set back after a reload (call once the last design is restored: the open
 * post itself comes back with the autosave).
 */
export async function restorePostSet(): Promise<void> {
  try {
    const saved = (await runDb('kv', 'readonly', (store) => store.get(KV_KEY))) as
      StoredSet | undefined;
    if (saved?.posts?.length && usePostSetStore.getState().posts.length === 0) {
      usePostSetStore.setState({
        posts: saved.posts,
        current: Math.min(saved.current, saved.posts.length - 1),
      });
    }
  } catch {
    // Storage can't be read: the set is gone, the open post is still in the editor.
  }
}
