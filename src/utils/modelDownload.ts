/**
 * Downloads an AI model file once and keeps it in the browser's Cache Storage, with
 * progress. Without Cache Storage (e.g. private mode) it downloads every time.
 */
export async function downloadModel(
  url: string,
  cacheName: string,
  expectedBytes: number,
  onProgress: (fraction: number) => void,
): Promise<ArrayBuffer> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(cacheName);
    const saved = await cache.match(url);
    if (saved) {
      onProgress(1);
      return await saved.arrayBuffer();
    }
  } catch {
    // No Cache Storage: download every time.
  }

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error("Couldn't download the model");
  const total = Number(response.headers.get('content-length')) || expectedBytes;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(Math.min(1, received / total));
  }
  const blob = new Blob(chunks as BlobPart[]);
  if (cache) {
    await cache
      .put(url, new Response(blob, { headers: { 'content-type': 'application/octet-stream' } }))
      .catch(() => undefined); // out of space: works now, downloads again next time
  }
  return blob.arrayBuffer();
}

/** True if the model was downloaded before. */
export async function isModelSaved(url: string, cacheName: string): Promise<boolean> {
  try {
    const cache = await caches.open(cacheName);
    return (await cache.match(url)) !== undefined;
  } catch {
    return false;
  }
}
