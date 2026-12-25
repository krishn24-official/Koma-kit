/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/**
 * The ONNX Runtime the speech library (transformers.js) was built with: it can be another
 * version than the app's own, and its runtime files must match it. Served from this site,
 * as the site's security policy only runs scripts from here.
 */
function speechOrtFolder(): string {
  const speech = createRequire(import.meta.url).resolve('@huggingface/transformers');
  let folder = dirname(createRequire(speech).resolve('onnxruntime-web'));
  while (basename(folder) !== 'onnxruntime-web') folder = dirname(folder);
  return folder;
}
const speechOrt = speechOrtFolder();

/**
 * Serves the Vercel functions in api/ during `npm run dev` (Vercel runs them in
 * production), so features that use them can be tried locally.
 */
function apiRoutes(): Plugin {
  return {
    name: 'koma-api-routes',
    configureServer(server) {
      server.middlewares.use('/api/post', (req, res, next) => {
        void (async () => {
          const mod = (await server.ssrLoadModule('/api/post.ts')) as {
            GET: (request: Request) => Promise<Response>;
          };
          const response = await mod.GET(new Request(`http://localhost${req.originalUrl}`));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        })().catch(next);
      });
    },
  };
}

/** Files from public/ the app needs to open offline. */
const SHELL_FILES = [
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

/**
 * Writes dist/sw.js (the offline copy, see sw/sw.js) with this build's files: the main
 * script and styles to save when installed, and every file of the build, so files of
 * older builds can be let go.
 */
function serviceWorker(): Plugin {
  return {
    name: 'koma-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = Object.values(bundle).filter((f) => !f.fileName.endsWith('.map'));
      const assets = files
        .map((f) => `/${f.fileName}`)
        .filter((p) => p.startsWith('/assets/'))
        .sort();
      const precache = new Set<string>();
      for (const file of files) {
        if (file.type !== 'chunk' || !file.isEntry) continue;
        precache.add(`/${file.fileName}`);
        for (const name of file.imports) precache.add(`/${name}`);
        for (const css of file.viteMetadata?.importedCss ?? []) precache.add(`/${css}`);
      }
      // Screens and dialogs load when opened; they're also saved in the background after
      // install, so every tool opens offline (big libraries still load on first use).
      const byName = new Map(files.map((f) => [f.fileName, f]));
      const warm = new Set<string>();
      const addWithImports = (name: string) => {
        const path = `/${name}`;
        if (warm.has(path) || precache.has(path)) return;
        const file = byName.get(name);
        if (!file || file.type !== 'chunk') return;
        warm.add(path);
        for (const css of file.viteMetadata?.importedCss ?? []) warm.add(`/${css}`);
        file.imports.forEach(addWithImports);
      };
      for (const file of files) {
        if (file.type === 'chunk' && file.facadeModuleId?.includes('/src/components/')) {
          addWithImports(file.fileName);
        }
      }
      const version = createHash('sha256').update(assets.join('\n')).digest('hex').slice(0, 12);
      const build = {
        version,
        precache: [...precache],
        warm: [...warm].sort(),
        shell: [...precache, ...SHELL_FILES],
        assets,
      };
      const source = readFileSync(fileURLToPath(new URL('./sw/sw.js', import.meta.url)), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `self.__BUILD__ = ${JSON.stringify(build)};\n${source}`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiRoutes(), serviceWorker()],
  // The captions worker loads the speech library in pieces (dynamic imports).
  worker: { format: 'es' },
  // The speech runtime's files are only ever asked for as addresses (?url) by the
  // workers: in development, pre-bundling them fails (top-level await) and breaks both
  // the captions and the people finder.
  optimizeDeps: { exclude: ['speech-ort'] },
  build: {
    // The MP4 encoder (Mediabunny, ~600 kB) is a lazy chunk, only downloaded on video export.
    chunkSizeWarningLimit: 700,
  },
  test: {
    // Tests that need a page (DOMParser, tables) say so with `@vitest-environment jsdom`.
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // The chart snapshots draw hundreds of canvases. More forks than this run out of memory.
    maxWorkers: 2,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      'speech-ort': speechOrt,
    },
  },
});
