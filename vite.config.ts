/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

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

export default defineConfig({
  plugins: [react(), tailwindcss(), apiRoutes()],
  build: {
    // The MP4 encoder (Mediabunny, ~600 kB) is a lazy chunk, only downloaded on video export.
    chunkSizeWarningLimit: 700,
  },
  test: {
    // Tests that need a page (DOMParser, tables) say so with `@vitest-environment jsdom`.
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
