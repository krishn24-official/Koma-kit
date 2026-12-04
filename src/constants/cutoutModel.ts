/**
 * The anime cut-out model (skytnt/anime-seg, ISNet, Apache-2.0). Kept apart from the
 * code that runs it, so the editor can check whether it's downloaded without loading
 * the runtime.
 */

/** Pinned to a commit, so the file can't change under us. */
export const CUTOUT_MODEL_URL =
  'https://huggingface.co/skytnt/anime-seg/resolve/493cb60893f47441b26ec4fb9a306bce9e342982/isnetis.onnx';
/** Size of the model file (for the progress bar and to tell people before downloading). */
export const CUTOUT_MODEL_BYTES = 176_069_933;
export const CUTOUT_MODEL_CACHE = 'koma-kit-models';

/** True if the model was downloaded before (no download needed). */
export async function isCutoutModelSaved(): Promise<boolean> {
  try {
    const cache = await caches.open(CUTOUT_MODEL_CACHE);
    return (await cache.match(CUTOUT_MODEL_URL)) !== undefined;
  } catch {
    return false;
  }
}

/** Frees the space the saved model uses. */
export async function deleteCutoutModel(): Promise<void> {
  await caches.delete(CUTOUT_MODEL_CACHE);
}
