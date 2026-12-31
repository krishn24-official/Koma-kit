/**
 * The people finder for auto-reframe: YOLOS-tiny (Apache-2.0, hustvl,
 * https://github.com/hustvl/YOLOS), in the ONNX copy made for transformers.js. It finds
 * people (and other everyday things) in a picture and gives a box around each; small and
 * quick enough to look at many frames of a video on a phone.
 *
 * Kept apart from the code that runs it, so the editor can check whether it's
 * downloaded without loading the library.
 */

export const PERSON_MODEL = {
  id: 'Xenova/yolos-tiny',
  /** Pinned to a commit, so the files can't change under us. */
  revision: '4c9a10a995f309a4183e74e0f5e9963418e7462d',
  /** The model and its two small settings files. */
  bytes: 9_700_000,
} as const;

/** Cache Storage the model is kept in. */
export const PERSON_CACHE = 'koma-kit-people';

/** The model file itself, at its fixed version. */
export const PERSON_MODEL_URL = `https://huggingface.co/${PERSON_MODEL.id}/resolve/${PERSON_MODEL.revision}/onnx/model_quantized.onnx`;

/** True if the model was downloaded before (no download needed). */
export async function isPersonModelSaved(): Promise<boolean> {
  try {
    const cache = await caches.open(PERSON_CACHE);
    const keys = await cache.keys();
    return keys.some((r) => r.url.includes(`/${PERSON_MODEL.id}/`) && r.url.endsWith('.onnx'));
  } catch {
    return false;
  }
}

/** Frees the space the saved model uses. */
export async function deletePersonModel(): Promise<void> {
  try {
    const cache = await caches.open(PERSON_CACHE);
    for (const request of await cache.keys()) {
      if (request.url.includes(`/${PERSON_MODEL.id}/`)) await cache.delete(request);
    }
  } catch {
    // No Cache Storage: nothing saved.
  }
}
