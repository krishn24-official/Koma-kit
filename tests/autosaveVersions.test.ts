// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';
import type { CellMedia } from '@/types';
import { whenSaved } from '@/utils/whenSaved';

// jsdom can't draw: previews are left out (the versions themselves are what's tested).
vi.mock('@/utils/savedTemplates', async (original) => ({
  ...(await original<typeof import('@/utils/savedTemplates')>()),
  renderThumbnail: () => Promise.reject(new Error('no canvas')),
}));

// Stored values are copied the way browsers do (structured clone), which needs Node's own
// Blob and File (jsdom's can't be copied).
globalThis.Blob = NodeBlob as unknown as typeof Blob;
globalThis.File = NodeFile as unknown as typeof File;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const picture = (id: string, text: string): CellMedia =>
  ({
    id,
    kind: 'image',
    src: `blob:${id}`,
    file: new File([text], `${id}.png`, { type: 'image/png' }),
    fileName: `${id}.png`,
    naturalWidth: 10,
    naturalHeight: 10,
    duration: 0,
    trimStart: 0,
    trimEnd: 0,
    start: 0,
    delay: 0,
    muted: false,
    loop: false,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    transform: { scale: 1, x: 0, y: 0, rotation: 0, flipX: false, flipY: false },
  }) as unknown as CellMedia;

/** Every stored file's text, by storage key. */
async function storedFiles(): Promise<string[]> {
  const { runTx } = await import('@/utils/db');
  const texts: Promise<string>[] = [];
  await runTx('kv', 'readonly', (store) => {
    const r = store.getAll(IDBKeyRange.bound('editor-file:', 'editor-file:￿'));
    r.onsuccess = () => (r.result as Blob[]).forEach((b) => texts.push(b.text()));
  });
  return Promise.all(texts);
}

describe('earlier versions', () => {
  it('keeps a replaced design, with its files, and opens it again', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const { lastDesignRestored, listVersions, openVersion } = await import('@/store/autosave');
    const { useEditorStore } = await import('@/store/useEditorStore');
    await lastDesignRestored;

    // A design with a picture, saved.
    useEditorStore.getState().setCellMedia(0, picture('p1', 'first picture'));
    await wait(1200);
    expect(await storedFiles()).toEqual(['first picture']);
    expect(await listVersions()).toHaveLength(0);

    // A new design takes its place: the old one is kept as a version.
    useEditorStore.getState().resetProject();
    await wait(1200);
    const versions = await listVersions();
    expect(versions).toHaveLength(1);
    // The saved design no longer uses the picture, but the version does: it stays.
    expect(await storedFiles()).toEqual(['first picture']);

    // Something else in the new design, then back to the version.
    useEditorStore.getState().setCellMedia(0, picture('p2', 'second picture'));
    await wait(1200);
    await openVersion(versions[0]!.id);
    const cell = useEditorStore.getState().cells[0]!;
    expect(await cell[0]!.file.text()).toBe('first picture');

    // The design that was open is a version now too, and both pictures are kept.
    await wait(1200);
    expect(await listVersions()).toHaveLength(2);
    expect((await storedFiles()).sort()).toEqual(['first picture', 'second picture']);
  }, 20_000);
});

describe('whenSaved', () => {
  it('says today, yesterday, or the date', () => {
    const now = new Date(2026, 11, 11, 15, 0).getTime();
    expect(whenSaved(new Date(2026, 11, 11, 9, 5).getTime(), now)).toMatch(/^Today, /);
    expect(whenSaved(new Date(2026, 11, 10, 23, 0).getTime(), now)).toMatch(/^Yesterday, /);
    expect(whenSaved(new Date(2026, 11, 3, 9, 0).getTime(), now)).not.toMatch(/Today|Yesterday/);
  });
});
