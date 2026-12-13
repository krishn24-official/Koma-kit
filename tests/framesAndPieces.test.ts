import { describe, expect, it } from 'vitest';
import { collectPieces } from '@/utils/filePieces';
import { timeForName } from '@/utils/frameSheet';
import { makeZip, makeZipBlob } from '@/utils/zipWrite';

const bytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())];

describe('a file written in pieces', () => {
  it('joins writes that come one after another', async () => {
    const file = collectPieces();
    file.write({ data: new Uint8Array([1, 2, 3]), position: 0 });
    file.write({ data: new Uint8Array([4, 5]), position: 3 });
    expect(await bytes(file.toBlob('video/mp4'))).toEqual([1, 2, 3, 4, 5]);
  });

  it('a write back over earlier bytes replaces them, across pieces', async () => {
    const file = collectPieces();
    file.write({ data: new Uint8Array([1, 2, 3]), position: 0 });
    file.write({ data: new Uint8Array([4, 5, 6]), position: 3 });
    file.write({ data: new Uint8Array([9, 9]), position: 2 });
    expect(await bytes(file.toBlob('x'))).toEqual([1, 2, 9, 9, 5, 6]);
    // Partly over the end: the rest is added.
    file.write({ data: new Uint8Array([7, 7, 7]), position: 5 });
    expect(await bytes(file.toBlob('x'))).toEqual([1, 2, 9, 9, 5, 7, 7, 7]);
    expect(file.size()).toBe(8);
  });

  it('keeps its own copy of what was written', async () => {
    const file = collectPieces();
    const buffer = new Uint8Array([1, 2]);
    file.write({ data: buffer, position: 0 });
    buffer[0] = 42;
    expect(await bytes(file.toBlob('x'))).toEqual([1, 2]);
  });
});

describe('ZIP of picked frames', () => {
  it('is the same file as the ZIP made from bytes', async () => {
    const when = new Date(2026, 11, 12, 10, 30, 0);
    const a = new Uint8Array([1, 2, 3, 4]);
    const b = new TextEncoder().encode('second frame');
    const fromBlobs = await makeZipBlob(
      [
        { name: 'clip-00-01-000.jpg', blob: new Blob([a]) },
        { name: 'clip-00-02-500.jpg', blob: new Blob([b]) },
      ],
      when,
    );
    const fromBytes = makeZip(
      [
        { name: 'clip-00-01-000.jpg', data: a },
        { name: 'clip-00-02-500.jpg', data: b },
      ],
      when,
    );
    expect(await bytes(fromBlobs)).toEqual([...fromBytes]);
  });
});

describe('frame file names', () => {
  it('sort in time order', () => {
    expect(timeForName(83.5)).toBe('01-23-500');
    expect(timeForName(0.0417)).toBe('00-00-042');
    const names = [605.2, 61, 9.75].map(timeForName);
    expect([...names].sort()).toEqual([9.75, 61, 605.2].map(timeForName));
  });
});
