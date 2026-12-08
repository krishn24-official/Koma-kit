/**
 * The object removal model: MI-GAN by Picsart AI Research (MIT license,
 * https://github.com/Picsart-AI-Research/MI-GAN), as its ONNX "pipeline" export, which
 * takes the whole picture and a mask and does the cropping and resizing itself.
 * Kept apart from the code that runs it, so the editor can check whether it's saved
 * without loading the runtime.
 */
import { isModelSaved } from '@/utils/modelDownload';

/** Pinned to a commit, so the file can't change under us. */
export const INPAINT_MODEL_URL =
  'https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan_pipeline_v2.onnx';
export const INPAINT_MODEL_BYTES = 28_079_181;
/** Its own cache, so deleting the cut-out model doesn't delete this one. */
export const INPAINT_MODEL_CACHE = 'koma-kit-inpaint-model';

export const isInpaintModelSaved = () => isModelSaved(INPAINT_MODEL_URL, INPAINT_MODEL_CACHE);
