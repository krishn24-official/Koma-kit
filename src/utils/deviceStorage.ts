/**
 * What Koma Kit keeps on this device, for the Storage dialog: the AI models it has
 * downloaded (each can be deleted) and everything else (erased all at once).
 */
import { CUTOUT_MODELS } from '@/constants/cutoutModel';
import { FACE_MODEL_BYTES, FACE_MODEL_CACHE, FACE_MODEL_URL } from '@/constants/faceModel';
import {
  INPAINT_MODEL_BYTES,
  INPAINT_MODEL_CACHE,
  INPAINT_MODEL_URL,
} from '@/constants/inpaintModel';
import {
  UPSCALE_MODEL_BYTES,
  UPSCALE_MODEL_CACHE,
  UPSCALE_MODEL_URL,
} from '@/constants/upscaleModel';
import {
  SPEECH_CACHE,
  SPEECH_MODELS,
  deleteSpeechModel,
  isSpeechModelSaved,
  speechModelId,
} from '@/constants/speechModel';
import {
  PERSON_CACHE,
  PERSON_MODEL,
  PERSON_MODEL_URL,
  deletePersonModel,
  isPersonModelSaved,
} from '@/constants/personModel';
import { deleteDatabase } from './db';
import { isModelSaved } from './modelDownload';

export interface DeviceModel {
  id: string;
  name: string;
  /** What it does, in a few words. */
  use: string;
  bytes: number;
  url: string;
  cache: string;
  /** Who made it, its license and its public page: shown before it's downloaded. */
  by: string;
  license: string;
  page: string;
  /** What it works on, for "your … stay with you" before it's downloaded. Missing = pictures. */
  works?: 'pictures' | 'sound' | 'videos';
  /** For a model of several files: whether it's downloaded, and deleting it (else by `url`). */
  isSaved?: () => Promise<boolean>;
  remove?: () => Promise<void>;
}

export type DeviceModelId =
  | 'cutout-anime'
  | 'cutout-photo'
  | 'inpaint'
  | 'face'
  | 'upscale'
  | 'speech-quick'
  | 'speech-better'
  | 'people';

export const DEVICE_MODELS: Array<DeviceModel & { id: DeviceModelId }> = [
  {
    id: 'cutout-anime',
    name: 'Cut-out (anime)',
    use: 'Removes backgrounds from anime pictures',
    bytes: CUTOUT_MODELS.anime.bytes,
    url: CUTOUT_MODELS.anime.url,
    cache: CUTOUT_MODELS.anime.cache,
    by: 'skytnt (anime-segmentation)',
    license: 'Apache-2.0',
    page: 'https://huggingface.co/skytnt/anime-seg',
  },
  {
    id: 'cutout-photo',
    name: 'Cut-out (photos)',
    use: 'Removes backgrounds from photos, passport photos',
    bytes: CUTOUT_MODELS.general.bytes,
    url: CUTOUT_MODELS.general.url,
    cache: CUTOUT_MODELS.general.cache,
    by: 'Xuebin Qin et al. (IS-Net)',
    license: 'Apache-2.0',
    page: 'https://github.com/xuebinqin/DIS',
  },
  {
    id: 'inpaint',
    name: 'Object remover',
    use: 'Paints over what you erase',
    bytes: INPAINT_MODEL_BYTES,
    url: INPAINT_MODEL_URL,
    cache: INPAINT_MODEL_CACHE,
    by: 'Picsart AI Research (MI-GAN)',
    license: 'MIT',
    page: 'https://huggingface.co/andraniksargsyan/migan',
  },
  {
    id: 'face',
    name: 'Face finder',
    use: 'Places faces in passport photos and frames',
    bytes: FACE_MODEL_BYTES,
    url: FACE_MODEL_URL,
    cache: FACE_MODEL_CACHE,
    by: 'deepghs (anime face detection)',
    license: 'MIT',
    page: 'https://huggingface.co/deepghs/anime_face_detection',
  },
  {
    id: 'upscale',
    name: 'Upscaler',
    use: 'Makes small pictures sharper',
    bytes: UPSCALE_MODEL_BYTES,
    url: UPSCALE_MODEL_URL,
    cache: UPSCALE_MODEL_CACHE,
    by: 'Xintao Wang (Real-ESRGAN)',
    license: 'BSD-3-Clause',
    page: 'https://github.com/xinntao/Real-ESRGAN',
  },
  ...(['quick', 'better'] as const).map((kind) => ({
    id: speechModelId(kind),
    name: kind === 'quick' ? 'Speech to text (quick)' : 'Speech to text (better)',
    use: 'Writes captions from what is said in your video',
    bytes: SPEECH_MODELS[kind].bytes,
    // Its first file, at the fixed version (it has a few; see isSaved).
    url: `https://huggingface.co/${SPEECH_MODELS[kind].id}/resolve/${SPEECH_MODELS[kind].revision}/onnx/encoder_model_quantized.onnx`,
    cache: SPEECH_CACHE,
    by: 'OpenAI (Whisper)',
    license: 'MIT',
    page: `https://huggingface.co/${SPEECH_MODELS[kind].id}`,
    works: 'sound' as const,
    isSaved: () => isSpeechModelSaved(kind),
    remove: () => deleteSpeechModel(kind),
  })),
  {
    id: 'people',
    name: 'People finder',
    use: 'Finds the people in your video so it can follow them',
    bytes: PERSON_MODEL.bytes,
    url: PERSON_MODEL_URL,
    cache: PERSON_CACHE,
    by: 'Hust Vision Lab (YOLOS)',
    license: 'Apache-2.0',
    page: `https://huggingface.co/${PERSON_MODEL.id}`,
    works: 'videos',
    isSaved: isPersonModelSaved,
    remove: deletePersonModel,
  },
];

/** True if `model` is downloaded. */
export function isDeviceModelSaved(model: DeviceModel): Promise<boolean> {
  return model.isSaved ? model.isSaved() : isModelSaved(model.url, model.cache);
}

/** "176 MB", "2.5 MB", "640 KB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e7) return `${Math.round(bytes / 1e6)} MB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

/** The ids of the models that are downloaded. */
export async function savedModels(): Promise<Set<string>> {
  // caches.has first: opening a cache that isn't there would make an empty one.
  const saved = await Promise.all(
    DEVICE_MODELS.map(
      async (m) => (await caches.has(m.cache).catch(() => false)) && isDeviceModelSaved(m),
    ),
  );
  return new Set(DEVICE_MODELS.filter((_, i) => saved[i]).map((m) => m.id));
}

export async function deleteModel(model: DeviceModel): Promise<void> {
  if (model.remove) return model.remove();
  // The two cut-out models used to share a cache: delete just this file when others are in it.
  const cache = await caches.open(model.cache);
  await cache.delete(model.url);
  if ((await cache.keys()).length === 0) await caches.delete(model.cache);
}

/** Bytes this site uses on the device (the browser's estimate), or null if unknown. */
export async function usedBytes(): Promise<number | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    return estimate?.usage ?? null;
  } catch {
    return null;
  }
}

/**
 * Erases everything Koma Kit keeps on this device: saved designs, charts, templates and
 * other tools' work, downloaded models, the offline copy of the app and settings.
 * The page should be reloaded afterwards.
 */
export async function eraseEverything(onBlocked: () => void): Promise<void> {
  const registrations = (await navigator.serviceWorker?.getRegistrations?.().catch(() => [])) ?? [];
  await Promise.all(registrations.map((r) => r.unregister().catch(() => false)));
  try {
    const names = await caches.keys();
    await Promise.all(names.map((name) => caches.delete(name)));
  } catch {
    // No Cache Storage.
  }
  try {
    localStorage.clear();
    sessionStorage.clear();
  } catch {
    // Storage unavailable.
  }
  await deleteDatabase(onBlocked);
}
