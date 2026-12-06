/**
 * The anime face detection model: deepghs face_detect_v1.4_n (MIT,
 * https://huggingface.co/deepghs/anime_face_detection), a small YOLOv8-style detector
 * for anime and drawn faces. Kept apart from the code that runs it, so the editor can
 * check whether it's saved without loading the runtime.
 */
import { isModelSaved } from '@/utils/modelDownload';

/** Pinned to a commit, so the file can't change under us. */
export const FACE_MODEL_URL =
  'https://huggingface.co/deepghs/anime_face_detection/resolve/784dc4c0bb692351ddcdbe6131a050b17d3025d5/face_detect_v1.4_n/model.onnx';
export const FACE_MODEL_BYTES = 12_102_558;
export const FACE_MODEL_CACHE = 'koma-kit-face-model';
export const FACE_MODEL_MB = Math.round(FACE_MODEL_BYTES / 1e6);

export const isFaceModelSaved = () => isModelSaved(FACE_MODEL_URL, FACE_MODEL_CACHE);
