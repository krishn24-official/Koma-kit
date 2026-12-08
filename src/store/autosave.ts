/**
 * Keeps the open design in this browser (IndexedDB), so a reload, a closed tab or a
 * phone dropping the page in the background doesn't lose work. It's saved shortly after
 * every change and right away when the page is hidden, and put back when the app opens.
 *
 * Pictures, clips and sounds are stored once each, under their own key, and the design
 * refers to them by that key, so a big video isn't written again on every small edit.
 */
import type { VoiceNote } from '@/types';
import { isQuotaError, requestPersistence, runTx } from '@/utils/db';
import { createId } from '@/utils/id';
import { captureDesign, restoreDesign } from '@/utils/savedTemplates';
import { useEditorStore, type EditorState, type TemplateDesign } from './useEditorStore';
import { clearHistory, docChanged } from './useHistoryStore';
import { useSheetStore } from './useSheetStore';
import { useUiStore } from './useUiStore';

const DESIGN_KEY = 'editor';
const FILE_PREFIX = 'editor-file:';
const VERSION = 1;
/** Wait this long (ms) after the last change before saving. */
const SAVE_DELAY = 800;

interface SavedEditor {
  version: number;
  savedAt: number;
  /** TemplateDesign with every file replaced by a FileRef. */
  design: unknown;
  /** VoiceNote without its URL, files replaced by FileRefs; or null. */
  voiceNote: unknown;
}

interface FileRef {
  $file: string;
}

const fileRange = () => IDBKeyRange.bound(FILE_PREFIX, `${FILE_PREFIX}￿`);

/** Storage key of every file seen so far. */
const fileKeys = new WeakMap<Blob, string>();
/** Keys of the files that are in storage now. */
const written = new Set<string>();

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && Object.getPrototypeOf(v) === Object.prototype;

const isFileRef = (v: unknown): v is FileRef =>
  isPlainObject(v) && typeof v.$file === 'string' && Object.keys(v).length === 1;

/** Copy of `value` with every file replaced by a FileRef; `used` collects the files. */
function encode(value: unknown, used: Map<string, Blob>): unknown {
  if (value instanceof Blob) {
    let key = fileKeys.get(value);
    if (!key) {
      key = createId();
      fileKeys.set(value, key);
    }
    used.set(key, value);
    return { $file: key } satisfies FileRef;
  }
  if (Array.isArray(value)) return value.map((v) => encode(v, used));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v, used)]));
  }
  return value;
}

function decode(value: unknown, files: Map<string, Blob>): unknown {
  if (isFileRef(value)) {
    const file = files.get(value.$file);
    if (!file) throw new Error('A saved file is missing');
    return file;
  }
  if (Array.isArray(value)) return value.map((v) => decode(v, files));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v, files)]));
  }
  return value;
}

async function writeDesign(design: TemplateDesign, voiceNote: VoiceNote | null): Promise<void> {
  const used = new Map<string, Blob>();
  const record: SavedEditor = {
    version: VERSION,
    savedAt: Date.now(),
    design: encode(design, used),
    voiceNote: voiceNote ? encode({ ...voiceNote, src: '' }, used) : null,
  };
  const removed: string[] = [];
  await runTx('kv', 'readwrite', (store) => {
    for (const [key, file] of used) {
      if (!written.has(key)) store.put(file, FILE_PREFIX + key);
    }
    store.put(record, DESIGN_KEY);
    // Files the design no longer uses (including any left by an earlier, broken save).
    const keys = store.getAllKeys(fileRange());
    keys.onsuccess = () => {
      for (const storageKey of keys.result) {
        const key = String(storageKey).slice(FILE_PREFIX.length);
        if (!used.has(key)) {
          store.delete(storageKey);
          removed.push(key);
        }
      }
    };
  });
  removed.forEach((key) => written.delete(key));
  for (const key of used.keys()) written.add(key);
}

async function readDesign(): Promise<{
  design: TemplateDesign;
  voiceNote: VoiceNote | null;
} | null> {
  let record: SavedEditor | undefined;
  let keys: IDBValidKey[] = [];
  let blobs: Blob[] = [];
  await runTx('kv', 'readonly', (store) => {
    const r = store.get(DESIGN_KEY);
    r.onsuccess = () => (record = r.result as SavedEditor | undefined);
    const k = store.getAllKeys(fileRange());
    k.onsuccess = () => (keys = k.result);
    const f = store.getAll(fileRange());
    f.onsuccess = () => (blobs = f.result as Blob[]);
  });
  if (!record || record.version !== VERSION) return null;

  const files = new Map<string, Blob>();
  keys.forEach((storageKey, i) => {
    const blob = blobs[i];
    if (!blob) return;
    const key = String(storageKey).slice(FILE_PREFIX.length);
    files.set(key, blob);
    // Already stored: the next save doesn't write these again.
    fileKeys.set(blob, key);
    written.add(key);
  });
  const decoded = decode(record.design, files) as TemplateDesign;
  // Older saves keep the note only on the record. Newer ones also keep it on the
  // design. One page URL is enough; loadTemplate would make a second from the design.
  const embedded = decoded.voiceNote?.file ? decoded.voiceNote : null;
  const stored = record.voiceNote ? (decode(record.voiceNote, files) as VoiceNote) : null;
  const note = stored ?? embedded;
  return {
    design: restoreDesign({ ...decoded, voiceNote: null }),
    voiceNote: note?.file ? { ...note, src: URL.createObjectURL(note.file) } : null,
  };
}

// ─── When to save ────────────────────────────────────────────────────────────

/** True once the saved design has been put back (or there was none). */
let ready = false;
/** The design changed before it was put back: keep that instead. */
let touched = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let pending = false;
let saving = false;
let again = false;
let warned = false;
let persistenceAsked = false;

/**
 * What to write. While the card sheet is open, or one of its cards is in the editor,
 * the editor is not the user's design: that design is the sheet's stash. Writing the
 * editor then would replace the saved design with the card.
 */
function snapshotToSave(): { design: TemplateDesign; voiceNote: VoiceNote | null } | null {
  const editor = useEditorStore.getState();
  const sheet = useSheetStore.getState();
  if (sheet.active || sheet.editingId !== null) {
    if (!sheet.stash) return null;
    return { design: sheet.stash, voiceNote: sheet.stash.voiceNote ?? null };
  }
  return { design: captureDesign(editor, true), voiceNote: editor.voiceNote };
}

async function save(): Promise<void> {
  clearTimeout(timer);
  pending = false;
  if (saving) {
    again = true;
    return;
  }
  const snapshot = snapshotToSave();
  if (!snapshot) {
    // A card is open and the design was never stashed. Keep the save pending so it
    // still runs once there is a design to write (and when the page is hidden).
    pending = true;
    return;
  }
  saving = true;
  try {
    await writeDesign(snapshot.design, snapshot.voiceNote);
    if (!persistenceAsked) {
      persistenceAsked = true;
      requestPersistence();
    }
  } catch (e) {
    if (!warned) {
      warned = true;
      useUiStore
        .getState()
        .showToast(
          isQuotaError(e)
            ? 'Not enough space on this device to keep your design after closing'
            : "Couldn't save your design on this device",
          'error',
        );
    }
  } finally {
    saving = false;
  }
  if (again) {
    again = false;
    void save();
  }
}

function schedule(): void {
  pending = true;
  clearTimeout(timer);
  timer = setTimeout(() => void save(), SAVE_DELAY);
}

useEditorStore.subscribe((state, prev) => {
  if (!docChanged(state, prev)) return;
  if (ready) schedule();
  else touched = true;
});

// Phones may close a page in the background without warning: save as it's hidden.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && pending) void save();
});

const hasWork = (s: EditorState) =>
  Object.keys(s.cells).length > 0 || s.elements.length > 0 || s.voiceNote !== null;

/** Resolves once the last design is back in the editor (or there was none to restore). */
export const lastDesignRestored: Promise<void> = (async () => {
  try {
    const saved = await readDesign();
    if (saved && !touched) {
      const editor = useEditorStore.getState();
      editor.loadTemplate(saved.design);
      editor.setVoiceNote(saved.voiceNote);
      // Undo starts here: it shouldn't step back into the empty start screen.
      clearHistory();
      if (hasWork(useEditorStore.getState())) {
        useUiStore.getState().showToast('Your last design is back', 'info');
      }
      touched = false;
    }
  } catch {
    // Storage can't be read (private mode, blocked): start with an empty design.
  } finally {
    ready = true;
    if (touched) schedule();
  }
})();
