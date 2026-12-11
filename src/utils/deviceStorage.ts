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
}

export const DEVICE_MODELS: DeviceModel[] = [
  {
    id: 'cutout-anime',
    name: 'Cut-out (anime)',
    use: 'Removes backgrounds from anime pictures',
    bytes: CUTOUT_MODELS.anime.bytes,
    url: CUTOUT_MODELS.anime.url,
    cache: CUTOUT_MODELS.anime.cache,
  },
  {
    id: 'cutout-photo',
    name: 'Cut-out (photos)',
    use: 'Removes backgrounds from photos, passport photos',
    bytes: CUTOUT_MODELS.general.bytes,
    url: CUTOUT_MODELS.general.url,
    cache: CUTOUT_MODELS.general.cache,
  },
  {
    id: 'inpaint',
    name: 'Object remover',
    use: 'Paints over what you erase',
    bytes: INPAINT_MODEL_BYTES,
    url: INPAINT_MODEL_URL,
    cache: INPAINT_MODEL_CACHE,
  },
  {
    id: 'face',
    name: 'Face finder',
    use: 'Places faces in passport photos and frames',
    bytes: FACE_MODEL_BYTES,
    url: FACE_MODEL_URL,
    cache: FACE_MODEL_CACHE,
  },
  {
    id: 'upscale',
    name: 'Upscaler',
    use: 'Makes small pictures sharper',
    bytes: UPSCALE_MODEL_BYTES,
    url: UPSCALE_MODEL_URL,
    cache: UPSCALE_MODEL_CACHE,
  },
];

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
      async (m) => (await caches.has(m.cache).catch(() => false)) && isModelSaved(m.url, m.cache),
    ),
  );
  return new Set(DEVICE_MODELS.filter((_, i) => saved[i]).map((m) => m.id));
}

export async function deleteModel(model: DeviceModel): Promise<void> {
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
