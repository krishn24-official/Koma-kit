/**
 * Reading downloads and unpacked files with a size limit, so a huge (or endless) one
 * stops early instead of filling the tab's memory.
 */

export class TooBigError extends Error {
  constructor() {
    super('Too big');
    this.name = 'TooBigError';
  }
}

/** All of a stream's bytes; throws TooBigError (and stops reading) past `maxBytes`. */
export async function readStreamCapped(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new TooBigError();
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/**
 * A response's body as a Blob of its own type; throws TooBigError past `maxBytes`
 * (at once when the server says so, otherwise while reading).
 */
export async function responseBlobCapped(response: Response, maxBytes: number): Promise<Blob> {
  const type = (response.headers.get('content-type') ?? '').toLowerCase();
  if (Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel().catch(() => {});
    throw new TooBigError();
  }
  if (!response.body) return new Blob([], { type });
  const bytes = await readStreamCapped(response.body, maxBytes);
  return new Blob([bytes as BlobPart], { type });
}
