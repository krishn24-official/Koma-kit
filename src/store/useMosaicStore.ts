import { create } from 'zustand';
import { cutoutModelMb, isCutoutModelSaved, type CutoutKind } from '@/constants/cutoutModel';
import { FULL_CROP } from '@/constants/elements';
import type { CellRect } from '@/types';
import { isQuotaError, requestPersistence, runDb } from '@/utils/db';
import { createId } from '@/utils/id';
import { loadImage } from '@/utils/media';
import {
  analyzeTarget,
  averageDifference,
  characterLayer,
  hiddenCells,
  keptMask,
  shapesMask,
  DEFAULT_MOSAIC_SETTINGS,
  fitTileBrightness,
  matchTiles,
  matchTilesFairly,
  MAX_TILES,
  prepareTile,
  restoreTile,
  saveTile,
  suggestBlend,
  suggestCols,
  type BrushStroke,
  type CharacterMode,
  type MosaicGrid,
  type MosaicShape,
  type MosaicSettings,
  type MosaicTarget,
  type MosaicTile,
  type SavedTile,
} from '@/utils/mosaic';
import { useEditorStore } from './useEditorStore';
import { useUiStore } from './useUiStore';
import { stripMetadata } from '@/utils/stripMetadata';

type Status =
  | { kind: 'idle' }
  | { kind: 'loading'; done: number; total: number }
  | { kind: 'matching'; progress: number }
  /** Finding the character: `progress` while the model downloads, null while it runs. */
  | { kind: 'finding'; progress: number | null };

interface MosaicStore {
  active: boolean;
  /** Saved pictures have been read back from storage. */
  loaded: boolean;
  target: MosaicTarget | null;
  tiles: MosaicTile[];
  settings: MosaicSettings;
  /** Colors of the main picture's cells, for the current target and column count. */
  grid: MosaicGrid | null;
  /** Tile index per cell (null until built). */
  assignment: Int32Array | null;
  /** The tiles as drawn: with their brightness fit (same order as `tiles`). */
  fitted: MosaicTile[] | null;
  /** The character found in the main picture (its transparency is the mask), or null. */
  characterMask: HTMLCanvasElement | null;
  /** The part of the main picture drawn over the tiles (character mode), or null. */
  layer: HTMLCanvasElement | null;
  /** Shapes drawn by hand on the main picture (the kept part when `settings.area` is 'drawn'). */
  shapes: MosaicShape[];
  /** Drawing shapes on the preview. */
  drawing: boolean;
  /** Brush fixes on top of the found character / the drawn shapes. */
  strokes: Record<MosaicSettings['area'], BrushStroke[]>;
  /** Fixing the kept part with the brush on the preview. */
  brushing: boolean;
  /** The kept part's mask over the whole picture (with the brush fixes), or null. */
  keptMask: HTMLCanvasElement | null;
  /** Height of the bar over the preview while drawing or brushing (the mosaic fits below it). */
  barHeight: number;
  status: Status;
  /** Crop frame while cropping the main picture (fractions), or null. */
  cropDraft: CellRect | null;

  open: () => Promise<void>;
  close: () => void;
  setTarget: (file: File) => Promise<void>;
  addTiles: (files: File[]) => Promise<void>;
  clearTiles: () => void;
  updateSettings: (patch: Partial<MosaicSettings>) => void;
  /** Picks the grid size, brightness fit and color match for these pictures. */
  autoFit: () => Promise<void>;
  /**
   * Tiles everywhere, around the character or only on it. Finds the character first
   * (the cut-out model, `kind`) when needed; returns false if that didn't work.
   */
  setCharacterMode: (mode: CharacterMode, kind: CutoutKind) => Promise<boolean>;
  /** The kept part is drawn by hand: starts drawing if nothing is drawn yet. */
  drawArea: () => void;
  setDrawing: (drawing: boolean) => void;
  addShape: (shape: MosaicShape) => void;
  undoShape: () => void;
  clearShapes: () => void;
  setBrushing: (brushing: boolean) => void;
  addStroke: (stroke: BrushStroke) => void;
  undoStroke: () => void;
  /** Removes every brush fix of the current kept part. */
  clearStrokes: () => void;
  startCrop: () => void;
  setCropDraft: (rect: CellRect) => void;
  applyCrop: () => void;
  cancelCrop: () => void;
}

/** What's kept in storage (the main picture's original file, tiles as small JPEGs). */
interface SavedMosaic {
  /** `mask`: the character found in it (PNG, transparency = mask). */
  target: {
    file: File;
    crop: CellRect;
    mask?: Blob;
    shapes?: MosaicShape[];
    strokes?: MosaicStore['strokes'];
  } | null;
  tiles: SavedTile[];
  settings: MosaicSettings;
}

const STORAGE_KEY = 'mosaic';

const toast = (message: string, tone: 'info' | 'error' = 'error') =>
  useUiStore.getState().showToast(message, tone);

let targetImage: HTMLImageElement | null = null;
/** The character mask as saved (PNG), kept so saving doesn't encode it again. */
let maskBlob: Blob | null = null;
/** Which model found the character (finding again with the other one is allowed). */
let maskKind: CutoutKind | null = null;

/**
 * Makes the character mask firmer: the models are often only half sure inside a
 * character (grey), which would show tiles through it. Below 0.25 is background, above
 * 0.6 is character, smoothly in between (soft edges stay). Returns the share of the
 * picture that is character.
 */
function firmMask(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  let kept = 0;
  for (let i = 3; i < d.length; i += 4) {
    const t = Math.min(1, Math.max(0, (d[i]! / 255 - 0.25) / 0.35));
    const a = t * t * (3 - 2 * t);
    d[i] = Math.round(a * 255);
    kept += a;
  }
  ctx.putImageData(image, 0, 0);
  return kept / (d.length / 4);
}

const canvasOf = (source: CanvasImageSource & { width: number; height: number }) => {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  canvas.getContext('2d')!.drawImage(source, 0, 0);
  return canvas;
};
let rebuildTimer: ReturnType<typeof setTimeout> | undefined;
let currentJob: { canceled: boolean } | null = null;

/** Opens a main picture file: its URL, size and decoded image. */
async function readTarget(file: File, crop: CellRect) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const target: MosaicTarget = {
      file,
      url,
      width: img.naturalWidth,
      height: img.naturalHeight,
      crop,
    };
    return { target, img };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}

export const useMosaicStore = create<MosaicStore>()((set, get) => {
  /** Re-measures the main picture and re-picks tiles (shortly after changes). */
  const scheduleRebuild = () => {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => void rebuild(), 250);
  };

  /** Returns true when a new mosaic was built (not canceled or failed). */
  const rebuild = async (): Promise<boolean> => {
    clearTimeout(rebuildTimer);
    const { target, tiles, settings } = get();
    if (currentJob) currentJob.canceled = true;
    if (!target || !targetImage || tiles.length === 0) {
      set({ assignment: null, fitted: null, layer: null, status: { kind: 'idle' } });
      return false;
    }
    const job = { canceled: false };
    currentJob = job;
    set({ status: { kind: 'matching', progress: 0 } });
    try {
      const grid = analyzeTarget(targetImage, target, settings.cols);
      // The character (or its background) kept as it is: its cells need no tiles.
      const { characterMask, shapes, strokes } = get();
      const base =
        settings.area === 'drawn'
          ? shapes.length
            ? shapesMask(shapes, target)
            : null
          : characterMask;
      const fixes = strokes[settings.area];
      const mask = base || fixes.length ? keptMask(base, target, fixes) : null;
      const layer =
        settings.character !== 'all' && mask
          ? characterLayer(targetImage, mask, target, settings.character)
          : null;
      const hidden = layer ? hiddenCells(layer, grid.cols, grid.rows) : undefined;
      const fitted = fitTileBrightness(grid, tiles, settings.brightnessFit, hidden);
      const assignment = await (settings.useAll ? matchTilesFairly : matchTiles)(
        grid,
        fitted,
        settings.avoidRepeats,
        (progress) => !job.canceled && set({ status: { kind: 'matching', progress } }),
        job,
        hidden,
      );
      if (job.canceled) return false;
      set({ grid, assignment, fitted, layer, keptMask: mask, status: { kind: 'idle' } });
      return true;
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        console.error(e);
        toast("Couldn't build the mosaic");
        set({ status: { kind: 'idle' } });
      }
      return false;
    } finally {
      if (currentJob === job) currentJob = null;
    }
  };

  /** Reads saved pictures and settings back (once per page load). */
  const load = async () => {
    try {
      const saved = await runDb<SavedMosaic | undefined>('kv', 'readonly', (store) =>
        store.get(STORAGE_KEY),
      );
      if (!saved) return;
      set({ settings: { ...DEFAULT_MOSAIC_SETTINGS, ...saved.settings } });
      // Anything picked while this was loading wins over the saved copy.
      if (saved.target && !get().target) {
        const { target, img } = await readTarget(saved.target.file, saved.target.crop);
        if (!get().target) {
          targetImage = img;
          set({
            target,
            shapes: saved.target.shapes ?? [],
            strokes: { found: [], drawn: [], ...saved.target.strokes },
          });
          const mask = saved.target.mask;
          if (mask) {
            try {
              const bitmap = await createImageBitmap(mask);
              maskBlob = mask;
              set({ characterMask: canvasOf(bitmap) });
              bitmap.close();
            } catch {
              // The character is found again when needed.
            }
          }
        } else URL.revokeObjectURL(target.url);
      }
      if (saved.tiles.length) {
        set({ status: { kind: 'loading', done: 0, total: saved.tiles.length } });
        const tiles = (await Promise.allSettled(saved.tiles.map(restoreTile))).flatMap((r) =>
          r.status === 'fulfilled' ? [r.value] : [],
        );
        set((s) => ({ tiles: [...tiles, ...s.tiles], status: { kind: 'idle' } }));
      }
      scheduleRebuild();
    } catch {
      // Start fresh if storage can't be read.
      set({ status: { kind: 'idle' } });
    }
  };

  return {
    active: false,
    loaded: false,
    target: null,
    tiles: [],
    settings: { ...DEFAULT_MOSAIC_SETTINGS },
    grid: null,
    assignment: null,
    fitted: null,
    characterMask: null,
    layer: null,
    shapes: [],
    drawing: false,
    strokes: { found: [], drawn: [] },
    brushing: false,
    keptMask: null,
    barHeight: 0,
    status: { kind: 'idle' },
    cropDraft: null,

    open: async () => {
      useEditorStore.getState().clearSelection();
      useUiStore.getState().closeMobilePanel();
      set({ active: true });
      if (!get().loaded) {
        await load();
        set({ loaded: true });
      }
    },

    close: () => set({ active: false, cropDraft: null, drawing: false, brushing: false }),

    setTarget: async (file) => {
      if (!file.type.startsWith('image/')) {
        toast('The main picture must be a picture');
        return;
      }
      try {
        const { target, img } = await readTarget(await stripMetadata(file), { ...FULL_CROP });
        const old = get().target;
        if (old) URL.revokeObjectURL(old.url);
        targetImage = img;
        // A new picture: its character is found when asked (tiles everywhere until then).
        maskBlob = null;
        maskKind = null;
        set((s) => ({
          target,
          grid: null,
          assignment: null,
          cropDraft: null,
          characterMask: null,
          layer: null,
          shapes: [],
          drawing: false,
          strokes: { found: [], drawn: [] },
          brushing: false,
          keptMask: null,
          settings:
            s.settings.character === 'all' ? s.settings : { ...s.settings, character: 'all' },
        }));
        scheduleRebuild();
      } catch {
        toast(`Couldn't open "${file.name}"`);
      }
    },

    addTiles: async (files) => {
      const pictures = files.filter((f) => f.type.startsWith('image/'));
      const room = MAX_TILES - get().tiles.length;
      if (pictures.length > room) toast(`Up to ${MAX_TILES} tile pictures`, 'info');
      const batch = pictures.slice(0, Math.max(0, room));
      if (batch.length === 0) return;

      const added: MosaicTile[] = [];
      let failed = 0;
      for (let i = 0; i < batch.length; i++) {
        set({ status: { kind: 'loading', done: i, total: batch.length } });
        try {
          added.push(await prepareTile(batch[i]!, createId()));
        } catch {
          failed++;
        }
        // Show tiles as they arrive in big batches, without rebuilding each time.
        if (added.length && (i + 1) % 50 === 0) {
          set((s) => ({ tiles: [...s.tiles, ...added.splice(0)] }));
        }
      }
      set((s) => ({ tiles: [...s.tiles, ...added], status: { kind: 'idle' } }));
      if (failed) toast(`${failed} ${failed === 1 ? 'picture' : 'pictures'} couldn't be opened`);
      scheduleRebuild();
    },

    clearTiles: () => {
      set({ tiles: [], assignment: null, fitted: null });
      scheduleRebuild();
    },

    updateSettings: (patch) => {
      const before = get().settings;
      set({ settings: { ...before, ...patch } });
      // These change which tiles go where (color match and tile size only change drawing).
      const changed = (key: keyof MosaicSettings) =>
        patch[key] !== undefined && patch[key] !== before[key];
      if (
        changed('cols') ||
        changed('avoidRepeats') ||
        changed('brightnessFit') ||
        changed('useAll') ||
        changed('character') ||
        changed('area')
      ) {
        scheduleRebuild();
      }
    },

    autoFit: async () => {
      const { target, tiles, settings } = get();
      if (!target || tiles.length === 0) return;
      const cols = suggestCols(tiles.length, target);
      set({ settings: { ...settings, cols, brightnessFit: 0.7 } });
      if (!(await rebuild())) return;
      const { grid, assignment, fitted } = get();
      if (!grid || !assignment || !fitted) return;
      const blend = suggestBlend(averageDifference(grid, assignment, fitted));
      set((s) => ({ settings: { ...s.settings, blend } }));
      useUiStore
        .getState()
        .showToast(
          `Auto fit: ${cols} tiles across, brightness fit 70%, color match ${Math.round(blend * 100)}%`,
          'success',
        );
    },

    setCharacterMode: async (mode, kind) => {
      const { target, settings, characterMask, status } = get();
      if (mode === 'all' || (characterMask && (maskKind === null || maskKind === kind))) {
        get().updateSettings({ character: mode, area: 'found' });
        return true;
      }
      if (!target || !targetImage || status.kind === 'finding') return false;
      if (
        !(await isCutoutModelSaved(kind)) &&
        !window.confirm(
          `This downloads the ${kind === 'anime' ? 'anime' : 'photo'} cut-out model (${cutoutModelMb(kind)} MB) once and keeps it on this device, to find the character. Best on Wi-Fi. Continue?`,
        )
      ) {
        return false;
      }
      const picture = targetImage;
      set({ status: { kind: 'finding', progress: 0 } });
      try {
        // The runtime is loaded only now, the first time it's used.
        const { cutOut, keptShare } = await import('@/utils/autoCutout');
        const found = await cutOut(kind, picture, 2048, (progress) =>
          set({ status: { kind: 'finding', progress: progress >= 1 ? null : progress } }),
        );
        if (get().target !== target) return false; // the picture was replaced meanwhile
        set({ status: { kind: 'idle' } });
        if (keptShare(found) < 0.01) {
          toast(
            kind === 'anime'
              ? 'No character found in the main picture. For photos, pick Photo'
              : 'Nothing found in the main picture',
          );
          return false;
        }
        const share = firmMask(found);
        maskKind = kind;
        maskBlob = null;
        // Fixes made to the last character found don't fit this one.
        set((s) => ({ characterMask: found, strokes: { ...s.strokes, found: [] } }));
        if (share > 0.6) {
          toast(
            `Most of the picture was taken as the character. If that's wrong, try ${kind === 'anime' ? 'Photo' : 'Anime'}`,
            'info',
          );
        }
        if (settings.character === mode && settings.area === 'found') scheduleRebuild();
        else get().updateSettings({ character: mode, area: 'found' });
        return true;
      } catch (error) {
        console.error(error);
        set({ status: { kind: 'idle' } });
        toast(
          error instanceof Error && /download/i.test(error.message)
            ? error.message
            : "Couldn't find the character on this device",
        );
        return false;
      }
    },

    drawArea: () => {
      const { settings, shapes } = get();
      get().updateSettings({
        area: 'drawn',
        character: settings.character === 'all' ? 'clear' : settings.character,
      });
      if (shapes.length === 0) get().setDrawing(true);
    },
    setDrawing: (drawing) => {
      if (drawing) useUiStore.getState().closeMobilePanel();
      set(drawing ? { drawing, brushing: false, cropDraft: null } : { drawing });
    },
    setBrushing: (brushing) => {
      if (brushing) useUiStore.getState().closeMobilePanel();
      set(brushing ? { brushing, drawing: false, cropDraft: null } : { brushing });
    },
    addStroke: (stroke) => {
      if (stroke.points.length === 0) return;
      const { area } = get().settings;
      set((s) => ({ strokes: { ...s.strokes, [area]: [...s.strokes[area], stroke] } }));
      scheduleRebuild();
    },
    undoStroke: () => {
      const { area } = get().settings;
      set((s) => ({ strokes: { ...s.strokes, [area]: s.strokes[area].slice(0, -1) } }));
      scheduleRebuild();
    },
    clearStrokes: () => {
      const { area } = get().settings;
      set((s) => ({ strokes: { ...s.strokes, [area]: [] } }));
      scheduleRebuild();
    },
    addShape: (shape) => {
      if (shape.length < 3) return;
      set((s) => ({ shapes: [...s.shapes, shape] }));
      if (get().settings.area === 'drawn') scheduleRebuild();
    },
    undoShape: () => {
      set((s) => ({ shapes: s.shapes.slice(0, -1) }));
      if (get().settings.area === 'drawn') scheduleRebuild();
    },
    clearShapes: () => {
      set({ shapes: [] });
      if (get().settings.area === 'drawn') scheduleRebuild();
    },

    startCrop: () => {
      const { target } = get();
      if (target) set({ cropDraft: { ...target.crop }, drawing: false, brushing: false });
    },
    setCropDraft: (cropDraft) => set({ cropDraft }),
    applyCrop: () => {
      const { target, cropDraft } = get();
      if (!target || !cropDraft) return;
      set({
        target: { ...target, crop: cropDraft },
        cropDraft: null,
        grid: null,
        assignment: null,
      });
      scheduleRebuild();
    },
    cancelCrop: () => set({ cropDraft: null }),
  };
});

// Keep the pictures and settings on the device, shortly after they change.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let warned = false;
useMosaicStore.subscribe((s, prev) => {
  if (
    !s.loaded ||
    (s.target === prev.target &&
      s.tiles === prev.tiles &&
      s.settings === prev.settings &&
      s.characterMask === prev.characterMask &&
      s.shapes === prev.shapes &&
      s.strokes === prev.strokes)
  ) {
    return;
  }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const { target, tiles, settings, characterMask, shapes, strokes } = useMosaicStore.getState();
    if (characterMask && !maskBlob) {
      maskBlob = await new Promise<Blob | null>((resolve) =>
        characterMask.toBlob(resolve, 'image/png'),
      );
    }
    const mask = characterMask ? (maskBlob ?? undefined) : undefined;
    const saved: SavedMosaic = {
      target: target ? { file: target.file, crop: target.crop, mask, shapes, strokes } : null,
      tiles: tiles.map(saveTile),
      settings,
    };
    runDb('kv', 'readwrite', (store) => store.put(saved, STORAGE_KEY))
      .then(requestPersistence)
      .catch((e: unknown) => {
        if (warned) return;
        warned = true;
        toast(
          isQuotaError(e)
            ? 'Not enough space on this device to keep the mosaic pictures'
            : "Couldn't save the mosaic pictures on this device",
        );
      });
  }, 800);
});
