/**
 * The cut-out (background removal) models, both ISNet:
 * - anime: skytnt's anime-segmentation (Apache-2.0, https://huggingface.co/skytnt/anime-seg),
 *   for anime and drawn characters.
 * - general: IS-Net "general use" by Xuebin Qin et al. (Apache-2.0,
 *   https://github.com/xuebinqin/DIS), as distributed by rembg, for photos: people, pets,
 *   objects. ONNX copy at https://huggingface.co/skillsafe-ai/isnet-general-use.
 * Kept apart from the code that runs them, so the editor can check whether one is
 * downloaded without loading the runtime.
 */

export type CutoutKind = 'anime' | 'general';

export interface CutoutModel {
  /** Pinned to a commit, so the file can't change under us. */
  url: string;
  /** Size of the file (for the progress bar and to tell people before downloading). */
  bytes: number;
  /** Each has its own cache, so deleting one doesn't delete the other. */
  cache: string;
  /** What it's for, in the picker. */
  label: string;
}

export const CUTOUT_MODELS: Record<CutoutKind, CutoutModel> = {
  anime: {
    url: 'https://huggingface.co/skytnt/anime-seg/resolve/493cb60893f47441b26ec4fb9a306bce9e342982/isnetis.onnx',
    bytes: 176_069_933,
    cache: 'koma-kit-models',
    label: 'Anime',
  },
  general: {
    url: 'https://huggingface.co/skillsafe-ai/isnet-general-use/resolve/63a3042f10276918a44e1a3f397440a7107ee398/isnet-general-use.onnx',
    bytes: 178_648_008,
    cache: 'koma-kit-cutout-general',
    label: 'Photo',
  },
};

export const cutoutModelMb = (kind: CutoutKind) => Math.round(CUTOUT_MODELS[kind].bytes / 1e6);

/** True if the model was downloaded before (no download needed). */
export async function isCutoutModelSaved(kind: CutoutKind): Promise<boolean> {
  try {
    const cache = await caches.open(CUTOUT_MODELS[kind].cache);
    return (await cache.match(CUTOUT_MODELS[kind].url)) !== undefined;
  } catch {
    return false;
  }
}

/** Frees the space the saved model uses. */
export async function deleteCutoutModel(kind: CutoutKind): Promise<void> {
  await caches.delete(CUTOUT_MODELS[kind].cache);
}

const KIND_KEY = 'koma-kit-cutout-kind';

/** The kind of picture last picked (anime unless photos were picked before). */
export function lastCutoutKind(): CutoutKind {
  try {
    return localStorage.getItem(KIND_KEY) === 'general' ? 'general' : 'anime';
  } catch {
    return 'anime';
  }
}

export function rememberCutoutKind(kind: CutoutKind): void {
  try {
    localStorage.setItem(KIND_KEY, kind);
  } catch {
    // private mode: not remembered
  }
}
