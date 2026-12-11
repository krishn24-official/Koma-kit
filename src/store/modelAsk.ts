/**
 * Asking before an AI model is downloaded: a dialog that says what the model is for, that
 * it's free, runs on this device, never sends pictures anywhere and can be removed. Code
 * awaits `askModel(id)`; the dialog (ModelAskDialog) answers it.
 */
import { create } from 'zustand';
import type { CutoutKind } from '@/constants/cutoutModel';
import type { DeviceModelId } from '@/utils/deviceStorage';

export interface ModelAskOptions {
  /** Text of the "no" button when saying no still does something (e.g. "Without sharpening"). */
  decline?: string;
}

interface ModelAskState {
  ask: { id: DeviceModelId; options: ModelAskOptions } | null;
  answer: (yes: boolean) => void;
}

let pending: ((yes: boolean) => void) | null = null;

export const useModelAskStore = create<ModelAskState>((set) => ({
  ask: null,
  answer: (yes) => {
    const resolve = pending;
    pending = null;
    set({ ask: null });
    resolve?.(yes);
  },
}));

export const cutoutModelId = (kind: CutoutKind): DeviceModelId =>
  kind === 'anime' ? 'cutout-anime' : 'cutout-photo';

/**
 * True once the model may be used: already on this device, or the person said yes to
 * downloading it. False if they said no.
 */
export async function askModel(id: DeviceModelId, options: ModelAskOptions = {}): Promise<boolean> {
  const { DEVICE_MODELS } = await import('@/utils/deviceStorage');
  const { isModelSaved } = await import('@/utils/modelDownload');
  const model = DEVICE_MODELS.find((m) => m.id === id);
  if (!model) return true;
  if (await isModelSaved(model.url, model.cache)) return true;
  // Only one question at a time: an older one still open counts as "no".
  pending?.(false);
  return new Promise<boolean>((resolve) => {
    pending = resolve;
    useModelAskStore.setState({ ask: { id, options } });
  });
}
