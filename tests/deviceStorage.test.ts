// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A Cache Storage stand-in: cache name → set of URLs. */
function fakeCaches(initial: Record<string, string[]>) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, new Set(v)]));
  return {
    store,
    api: {
      keys: async () => [...store.keys()],
      has: async (name: string) => store.has(name),
      delete: async (name: string) => store.delete(name),
      open: async (name: string) => {
        if (!store.has(name)) store.set(name, new Set());
        const urls = store.get(name)!;
        return {
          match: async (url: string) => (urls.has(url) ? new Response('x') : undefined),
          delete: async (url: string) => urls.delete(url),
          keys: async () => [...urls].map((u) => new Request(u)),
        };
      },
    },
  };
}

/** An IndexedDB stand-in that records deleteDatabase and fires its success. */
function fakeIndexedDb() {
  const deleted: string[] = [];
  return {
    deleted,
    api: {
      open: vi.fn(),
      deleteDatabase: (name: string) => {
        deleted.push(name);
        const request: { onsuccess?: () => void } = {};
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    },
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
});

describe('formatBytes', () => {
  it('writes sizes the way people read them', async () => {
    const { formatBytes } = await import('@/utils/deviceStorage');
    expect(formatBytes(176_069_933)).toBe('176 MB');
    expect(formatBytes(2_492_908)).toBe('2.5 MB');
    expect(formatBytes(640_000)).toBe('640 KB');
    expect(formatBytes(3_200_000_000)).toBe('3.2 GB');
  });
});

describe('models', () => {
  it('lists which models are downloaded and deletes one without touching the others', async () => {
    const { DEVICE_MODELS, deleteModel, savedModels } = await import('@/utils/deviceStorage');
    const [anime, photo] = DEVICE_MODELS;
    const caches = fakeCaches({ [anime!.cache]: [anime!.url], [photo!.cache]: [photo!.url] });
    vi.stubGlobal('caches', caches.api);

    expect(await savedModels()).toEqual(new Set([anime!.id, photo!.id]));
    await deleteModel(anime!);
    expect(await savedModels()).toEqual(new Set([photo!.id]));
    expect(caches.store.get(anime!.cache)?.size ?? 0).toBe(0); // its file is gone
  });
});

describe('eraseEverything', () => {
  it('deletes caches, settings and the database, and nothing can be saved afterwards', async () => {
    const caches = fakeCaches({ 'koma-kit-models': ['a'], 'app-shell': ['b'] });
    const idb = fakeIndexedDb();
    vi.stubGlobal('caches', caches.api);
    vi.stubGlobal('indexedDB', idb.api);
    localStorage.setItem('graph-style', 'x');

    const { eraseEverything } = await import('@/utils/deviceStorage');
    const { runDb } = await import('@/utils/db');
    await eraseEverything(() => {});

    expect(caches.store.size).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(idb.deleted).toEqual(['koma-kit']);
    // An autosave that runs while the page reloads must not write the design back.
    await expect(runDb('kv', 'readwrite', (s) => s.put('design', 'editor'))).rejects.toThrow(
      'erased',
    );
    expect(idb.api.open).not.toHaveBeenCalled();
  });
});
