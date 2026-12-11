import { beforeEach, describe, expect, it } from 'vitest';
import { askModel, useModelAskStore } from '@/store/modelAsk';
import { DEVICE_MODELS } from '@/utils/deviceStorage';

/** A stand-in for the browser's Cache Storage, holding the URLs listed in `saved`. */
const saved = new Set<string>();
beforeEach(() => {
  saved.clear();
  useModelAskStore.setState({ ask: null });
  (globalThis as { caches?: unknown }).caches = {
    open: async () => ({
      match: async (url: string) => (saved.has(url) ? new Response('model') : undefined),
    }),
  };
});

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('asking before a model download', () => {
  it("doesn't ask for a model already on the device", async () => {
    saved.add(DEVICE_MODELS.find((m) => m.id === 'face')!.url);
    expect(await askModel('face')).toBe(true);
    expect(useModelAskStore.getState().ask).toBeNull();
  });

  it('asks, and answers with what the person chose', async () => {
    const yes = askModel('upscale');
    await tick();
    expect(useModelAskStore.getState().ask?.id).toBe('upscale');
    useModelAskStore.getState().answer(true);
    expect(await yes).toBe(true);
    expect(useModelAskStore.getState().ask).toBeNull();

    const no = askModel('inpaint', { decline: 'Make it without sharpening' });
    await tick();
    expect(useModelAskStore.getState().ask?.options.decline).toBe('Make it without sharpening');
    useModelAskStore.getState().answer(false);
    expect(await no).toBe(false);
  });

  it('counts an older open question as "no" when a new one comes', async () => {
    const first = askModel('cutout-anime');
    await tick();
    const second = askModel('cutout-photo');
    expect(await first).toBe(false);
    await tick();
    expect(useModelAskStore.getState().ask?.id).toBe('cutout-photo');
    useModelAskStore.getState().answer(true);
    expect(await second).toBe(true);
  });

  it('says where every model comes from and under which license', () => {
    for (const model of DEVICE_MODELS) {
      expect(model.by, model.id).not.toBe('');
      expect(model.license, model.id).toMatch(/^(MIT|Apache-2\.0|BSD-3-Clause)$/);
      expect(model.page, model.id).toMatch(/^https:\/\//);
      expect(model.url, model.id).toMatch(
        /^https:\/\/huggingface\.co\/.+\/resolve\/[0-9a-f]{40}\//,
      );
    }
  });
});
