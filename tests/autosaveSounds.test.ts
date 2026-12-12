// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/savedTemplates', async (original) => ({
  ...(await original<typeof import('@/utils/savedTemplates')>()),
  renderThumbnail: () => Promise.reject(new Error('no canvas')),
}));

globalThis.Blob = NodeBlob as unknown as typeof Blob;
globalThis.File = NodeFile as unknown as typeof File;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('sounds on this device', () => {
  it('brings back a voice note saved by an older version as a sound, and keeps sounds', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    // A design saved before sounds: the voice note sits on the record, beside the design.
    const { runTx } = await import('@/utils/db');
    const { captureDesign } = await import('@/utils/savedTemplates');
    const { useEditorStore: editor } = await import('@/store/useEditorStore');
    const design = captureDesign(editor.getState(), true);
    delete design.sounds;
    await runTx('kv', 'readwrite', (store) => {
      store.put(new File(['old voice'], 'Voice note.webm'), 'editor-file:v1');
      store.put(
        {
          version: 1,
          savedAt: Date.now(),
          design,
          voiceNote: {
            id: 'v',
            file: { $file: 'v1' },
            src: '',
            name: 'Voice note.webm',
            duration: 6,
          },
        },
        'editor',
      );
    });

    const { lastDesignRestored } = await import('@/store/autosave');
    const { useEditorStore } = await import('@/store/useEditorStore');
    await lastDesignRestored;

    const [sound] = useEditorStore.getState().sounds;
    expect(useEditorStore.getState().sounds).toHaveLength(1);
    expect(sound).toMatchObject({ name: 'Voice note.webm', start: 0, trimEnd: 6, loop: false });
    expect(await sound!.file.text()).toBe('old voice');
    expect('voiceNote' in useEditorStore.getState()).toBe(false);

    // Changed and saved again: the sound is now kept in the design, with its settings.
    useEditorStore.getState().updateSound(sound!.id, { volume: 0.3, start: 2, fadeOut: 1 });
    await wait(1200);
    let record: { design: { sounds: unknown[] }; voiceNote: unknown } | undefined;
    await runTx('kv', 'readonly', (store) => {
      const r = store.get('editor');
      r.onsuccess = () => (record = r.result as typeof record);
    });
    expect(record!.voiceNote).toBeNull();
    expect(record!.design.sounds).toEqual([
      expect.objectContaining({ volume: 0.3, start: 2, fadeOut: 1, file: { $file: 'v1' } }),
    ]);
  });
});
