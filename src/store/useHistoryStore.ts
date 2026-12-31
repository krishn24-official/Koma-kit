/**
 * Undo / redo for the design (layout, canvas, style, pictures, elements, sounds).
 *
 * Every change to the design saves the design as it was before, so it can be brought
 * back. Changes that come quickly one after another (a drag, a slider) count as one
 * step. Selection, swap mode and download settings aren't part of the history.
 *
 * Picture, video and sound URLs are freed here, once no step uses them any more (the
 * editor store doesn't free them itself, so an undone delete still has its picture).
 */
import { create } from 'zustand';
import { countCells } from '@/utils/layoutTree';
import type { Selection } from '@/types';
import { useEditorStore, type EditorState } from './useEditorStore';
import { postPictures } from '@/utils/post';

const DOC_KEYS = [
  'layoutRoot',
  'presetId',
  'canvasSize',
  'style',
  'cells',
  'boxFades',
  'boxEffects',
  'elements',
  'sounds',
] as const satisfies readonly (keyof EditorState)[];

/** The parts of the editor state that undo brings back. */
export type EditorDoc = Pick<EditorState, (typeof DOC_KEYS)[number]>;

/** Most steps kept. */
const LIMIT = 50;
/** Changes closer together than this (ms) are one step. */
const MERGE_MS = 600;

export const pickDoc = (s: EditorState): EditorDoc => ({
  layoutRoot: s.layoutRoot,
  presetId: s.presetId,
  canvasSize: s.canvasSize,
  style: s.style,
  cells: s.cells,
  boxFades: s.boxFades,
  boxEffects: s.boxEffects,
  elements: s.elements,
  sounds: s.sounds,
});

/** True if the design itself changed (the store never edits in place). */
export const docChanged = (a: EditorState, b: EditorState): boolean =>
  DOC_KEYS.some((key) => a[key] !== b[key]);

interface HistoryStore {
  /** Earlier designs, oldest first. */
  past: EditorDoc[];
  /** Undone designs, the next redo last. */
  future: EditorDoc[];
}

export const useHistoryStore = create<HistoryStore>()(() => ({ past: [], future: [] }));

/** True while undo/redo writes to the editor, so that write isn't recorded as a change. */
let applying = false;
let lastChange = 0;

useEditorStore.subscribe((state, prev) => {
  if (applying || !docChanged(state, prev)) return;
  const now = performance.now();
  if (now - lastChange > MERGE_MS) {
    const { past } = useHistoryStore.getState();
    useHistoryStore.setState({ past: [...past, pickDoc(prev)].slice(-LIMIT), future: [] });
  }
  lastChange = now;
  scheduleFreeUnused();
});

/** Keeps the selection if what it points at is still there after undo/redo. */
function keepSelection(selection: Selection, doc: EditorDoc): Selection {
  if (selection?.kind === 'element') {
    return doc.elements.some((el) => el.id === selection.id) ? selection : null;
  }
  if (selection?.kind === 'cell') {
    return selection.index < countCells(doc.layoutRoot) ? selection : null;
  }
  return null;
}

function step(direction: 'undo' | 'redo'): boolean {
  const { past, future } = useHistoryStore.getState();
  const source = direction === 'undo' ? past : future;
  const doc = source[source.length - 1];
  if (!doc) return false;

  const current = pickDoc(useEditorStore.getState());
  applying = true;
  try {
    useEditorStore.setState((s) => ({
      ...doc,
      selection: keepSelection(s.selection, doc),
      swapSource: null,
    }));
  } finally {
    applying = false;
  }
  useHistoryStore.setState(
    direction === 'undo'
      ? { past: past.slice(0, -1), future: [...future, current] }
      : { past: [...past, current], future: future.slice(0, -1) },
  );
  // The next change is a new step, even if it comes right away.
  lastChange = 0;
  freeUnused();
  return true;
}

export const undo = (): boolean => step('undo');
export const redo = (): boolean => step('redo');

/** Forgets every step (e.g. after another design is loaded in place of this one). */
export function clearHistory(): void {
  useHistoryStore.setState({ past: [], future: [] });
  lastChange = 0;
  freeUnused();
}

export const useCanUndo = () => useHistoryStore((s) => s.past.length > 0);
export const useCanRedo = () => useHistoryStore((s) => s.future.length > 0);

// ─── Freeing URLs ────────────────────────────────────────────────────────────

/** Object URLs the design has used and that are still alive. */
const tracked = new Set<string>();
let freeTimer: ReturnType<typeof setTimeout> | undefined;

function addUrls(doc: EditorDoc, into: Set<string>): void {
  for (const items of Object.values(doc.cells)) for (const item of items) into.add(item.src);
  if (doc.style.backgroundImage) into.add(doc.style.backgroundImage.src);
  for (const el of doc.elements) {
    if (el.type === 'sticker' && el.src) into.add(el.src);
    if (el.type === 'post') {
      for (const [, picture] of postPictures(el)) into.add(picture.src);
      if (el.clip) into.add(el.clip.src);
    }
    if (el.type === 'screen' && el.media) into.add(el.media.src);
    if (el.type === 'screen' && el.mask) into.add(el.mask.src);
    if (el.type === 'screen' && el.scene) into.add(el.scene.picture.src);
  }
  for (const sound of doc.sounds) into.add(sound.src);
}

/** Frees the URLs that neither the design nor any undo/redo step uses. */
function freeUnused(): void {
  clearTimeout(freeTimer);
  const { past, future } = useHistoryStore.getState();
  const used = new Set<string>();
  addUrls(pickDoc(useEditorStore.getState()), used);
  past.forEach((doc) => addUrls(doc, used));
  future.forEach((doc) => addUrls(doc, used));

  for (const url of tracked) {
    if (!used.has(url)) {
      URL.revokeObjectURL(url);
      tracked.delete(url);
    }
  }
  for (const url of used) if (url.startsWith('blob:')) tracked.add(url);
}

/** Runs `freeUnused` once things settle, not on every frame of a drag. */
function scheduleFreeUnused(): void {
  clearTimeout(freeTimer);
  freeTimer = setTimeout(freeUnused, 1000);
}
