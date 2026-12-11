import { describe, expect, it } from 'vitest';
import { readStreamCapped, responseBlobCapped, TooBigError } from '@/utils/readCapped';

/** A stream that sends `chunks` pieces of `size` bytes, counting how many were pulled. */
function counted(chunks: number, size: number) {
  const state = { pulled: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state.pulled === chunks) return controller.close();
      state.pulled++;
      controller.enqueue(new Uint8Array(size));
    },
    cancel() {
      state.cancelled = true;
    },
  });
  return { stream, state };
}

describe('readStreamCapped', () => {
  it('reads a stream within the limit whole', async () => {
    const { stream } = counted(3, 100);
    expect((await readStreamCapped(stream, 300)).byteLength).toBe(300);
  });

  it('stops reading as soon as the limit is passed', async () => {
    const { stream, state } = counted(1000, 100);
    await expect(readStreamCapped(stream, 250)).rejects.toBeInstanceOf(TooBigError);
    expect(state.pulled).toBeLessThan(10);
    expect(state.cancelled).toBe(true);
  });
});

describe('responseBlobCapped', () => {
  it('keeps the type of what was downloaded', async () => {
    const response = new Response(new Uint8Array(10), { headers: { 'content-type': 'Image/PNG' } });
    const blob = await responseBlobCapped(response, 100);
    expect(blob.size).toBe(10);
    expect(blob.type).toBe('image/png');
  });

  it('refuses at once when the server says it is too big', async () => {
    const { stream, state } = counted(1000, 100);
    const response = new Response(stream, { headers: { 'content-length': '100000' } });
    await expect(responseBlobCapped(response, 1000)).rejects.toBeInstanceOf(TooBigError);
    expect(state.pulled).toBeLessThanOrEqual(1);
  });

  it('still stops when the server does not say the size', async () => {
    const { stream } = counted(1000, 100);
    await expect(responseBlobCapped(new Response(stream), 1000)).rejects.toBeInstanceOf(
      TooBigError,
    );
  });
});
