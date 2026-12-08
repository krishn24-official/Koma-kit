/**
 * The upscaling model: Real-ESRGAN "animevideov3" (SRVGGNetCompact, 4×) by Xintao Wang
 * (BSD 3-Clause, https://github.com/xinntao/Real-ESRGAN), made for anime and drawn
 * pictures. ONNX export by SkillSafe (https://huggingface.co/skillsafe-ai/realesr-animevideov3).
 * Kept apart from the code that runs it, so the editor can check whether it's saved
 * without loading the runtime.
 */
import { isModelSaved } from '@/utils/modelDownload';

/** Pinned to a commit, so the file can't change under us. */
export const UPSCALE_MODEL_URL =
  'https://huggingface.co/skillsafe-ai/realesr-animevideov3/resolve/185e9142d439d17e3fb99395600fb7d08af09de5/model.onnx';
export const UPSCALE_MODEL_BYTES = 2_492_908;
/** Its own cache, so deleting another model doesn't delete this one. */
export const UPSCALE_MODEL_CACHE = 'koma-kit-upscale-model';

export const isUpscaleModelSaved = () => isModelSaved(UPSCALE_MODEL_URL, UPSCALE_MODEL_CACHE);
