/**
 * Pictures shared to the installed app (Share → Koma Kit in the gallery). The service
 * worker (sw/sw.js) keeps them in this cache and opens the app at /?shared=pictures;
 * the page takes them from here once, and the cache is emptied.
 */
export const SHARED_CACHE = 'koma-kit-shared';

/** The shared pictures, in the order they were shared; [] when there are none. */
export async function takeSharedPictures(): Promise<File[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open(SHARED_CACHE);
    // Kept as /shared/0, /shared/1…: taken in that order.
    const index = (r: Request) => Number(new URL(r.url).pathname.split('/').pop()) || 0;
    const requests = [...(await cache.keys())].sort((a, b) => index(a) - index(b));
    const files: File[] = [];
    for (const request of requests) {
      const response = await cache.match(request);
      if (!response) continue;
      const blob = await response.blob();
      const name = decodeURIComponent(response.headers.get('X-File-Name') ?? '') || 'picture';
      files.push(new File([blob], name, { type: blob.type || 'image/png' }));
    }
    await caches.delete(SHARED_CACHE);
    return files;
  } catch {
    return [];
  }
}
