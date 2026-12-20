/* global self, caches, fetch, URL, URLSearchParams, Response, File */
/**
 * Koma Kit's offline copy. Built into dist/sw.js by the plugin in vite.config.ts, which
 * puts this build's file list in place of BUILD below.
 *
 * - Pages: from the network when online (so a new version shows at once); the saved
 *   app page when offline.
 * - The app's own files (/assets/, named by their content, so they never change): the
 *   saved copy, else downloaded and saved. The main ones are saved when installed; the
 *   rest (AI runtime, PDF, video export) the first time they're used.
 * - Google Fonts: the saved copy, refreshed in the background.
 * - Everything else (the /api/ functions, AniList, AI models…) isn't touched here; the
 *   models have caches of their own.
 * - Except what the phone's Share menu sends (POST /api/share, see manifest.webmanifest):
 *   a picture is kept in SHARED for the page to pick up; a link goes on to the page in
 *   its address, as before. api/share.ts does the same for links when this isn't running.
 */
const BUILD = self.__BUILD__;

const SHELL = `koma-kit-shell-${BUILD.version}`;
const ASSETS = 'koma-kit-assets';
const FONTS = 'koma-kit-fonts';
const SHELL_PREFIX = 'koma-kit-shell-';
/** Pictures shared to the app, until the page takes them (src/utils/sharedFiles.ts). */
const SHARED = 'koma-kit-shared';
const SHARE_PATH = '/api/share';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(['/', ...BUILD.shell]);
      // The main scripts and styles also go where the app's files are kept.
      const assets = await caches.open(ASSETS);
      await Promise.all(
        BUILD.precache.map(async (path) => {
          const saved = await shell.match(path);
          if (saved) await assets.put(path, saved);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

/** Saves the screens and dialogs (loaded when opened) so they open offline too. */
async function warmUp() {
  const assets = await caches.open(ASSETS);
  for (const path of BUILD.warm ?? []) {
    try {
      if (await assets.match(path)) continue;
      const response = await fetch(path);
      if (response.ok) await assets.put(path, response);
    } catch {
      // Offline or a hiccup: it's saved when it's first opened instead.
    }
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Older versions' pages go; of the app's files, only this build's are kept.
      for (const name of await caches.keys()) {
        if (name.startsWith(SHELL_PREFIX) && name !== SHELL) await caches.delete(name);
      }
      const current = new Set(BUILD.assets);
      const assets = await caches.open(ASSETS);
      for (const request of await assets.keys()) {
        if (!current.has(new URL(request.url).pathname)) await assets.delete(request);
      }
      await self.clients.claim();
      // After taking over, not before: an install never waits on these.
      void warmUp();
    })(),
  );
});

/** From the network; the saved app page when that fails. */
async function page(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const shell = await caches.open(SHELL);
    const saved = (await shell.match(request, { ignoreSearch: true })) ?? (await shell.match('/'));
    if (saved) return saved;
    throw error;
  }
}

/** The saved copy, else from the network (and saved if it worked). */
async function savedFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => undefined);
  return response;
}

/** The saved copy at once, refreshed from the network for next time. */
async function savedThenRefresh(event, cacheName) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(event.request);
  const fresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok) await cache.put(event.request, response.clone()).catch(() => undefined);
      return response;
    })
    .catch(() => null);
  if (saved) {
    event.waitUntil(fresh);
    return saved;
  }
  return (await fresh) ?? Response.error();
}

/** A share from the phone: pictures kept for the page, then the app opened. */
async function share(request) {
  const form = await request.formData().catch(() => null);
  if (!form) return Response.redirect('/', 303);
  const pictures = form
    .getAll('share_files')
    .filter((f) => f instanceof File && f.size > 0 && f.type.startsWith('image/'));
  if (pictures.length > 0) {
    await caches.delete(SHARED);
    const cache = await caches.open(SHARED);
    await Promise.all(
      pictures.map((file, i) =>
        cache.put(
          `/shared/${i}`,
          new Response(file, {
            headers: {
              'Content-Type': file.type,
              'X-File-Name': encodeURIComponent(file.name || `picture-${i + 1}`),
            },
          }),
        ),
      ),
    );
    return Response.redirect('/?shared=pictures', 303);
  }
  // Text and links: to the page as before (e.g. a post shared from the X app).
  const params = new URLSearchParams();
  for (const key of ['share_title', 'share_text', 'share_url']) {
    const value = form.get(key);
    if (typeof value === 'string' && value.trim()) params.set(key, value);
  }
  const query = params.toString();
  return Response.redirect(query ? `/?${query}` : '/', 303);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'POST' && new URL(request.url).pathname === SHARE_PATH) {
    event.respondWith(share(request));
    return;
  }
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_vercel/')) return;
    if (request.mode === 'navigate') {
      event.respondWith(page(request));
      return;
    }
    if (url.pathname.startsWith('/assets/')) {
      event.respondWith(savedFirst(request, ASSETS));
    }
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(savedThenRefresh(event, FONTS));
  }
});
