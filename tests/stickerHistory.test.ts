// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import {
  forgetSticker,
  keepSticker,
  keptFile,
  listStickers,
  MAX_KEPT,
  MAX_KEPT_BYTES,
} from '@/store/stickerHistory';

// Stored values are copied like browsers do, which needs Node's own Blob and File.
globalThis.Blob = NodeBlob as unknown as typeof Blob;
globalThis.File = NodeFile as unknown as typeof File;

const sticker = (n: number) =>
  new File([`sticker ${n}`], `sticker-${n}.webp`, { type: 'image/webp' });

describe('sticker history', () => {
  it('keeps the newest first, and gives the file back as it was', async () => {
    await keepSticker(sticker(1), 1000);
    await keepSticker(sticker(2), 2000);
    const list = await listStickers();
    expect(list.map((s) => s.name)).toEqual(['sticker-2.webp', 'sticker-1.webp']);
    const file = keptFile(list[0]!);
    expect(file.name).toBe('sticker-2.webp');
    expect(file.type).toBe('image/webp');
    expect(await file.text()).toBe('sticker 2');
  });

  it(`keeps only the last ${MAX_KEPT}`, async () => {
    for (let n = 3; n <= MAX_KEPT + 5; n++) await keepSticker(sticker(n), n * 1000);
    const list = await listStickers();
    expect(list).toHaveLength(MAX_KEPT);
    expect(list[0]!.name).toBe(`sticker-${MAX_KEPT + 5}.webp`);
    expect(list.at(-1)!.name).toBe('sticker-6.webp');
  });

  it('forgets one, and skips files that are too big', async () => {
    const [first] = await listStickers();
    await forgetSticker(first!.id);
    expect((await listStickers()).some((s) => s.id === first!.id)).toBe(false);
    const big = new File([new Uint8Array(MAX_KEPT_BYTES + 1)], 'clip.mp4', { type: 'video/mp4' });
    expect(await keepSticker(big)).toBe(false);
    expect((await listStickers()).some((s) => s.name === 'clip.mp4')).toBe(false);
  });
});
