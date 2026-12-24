import { rename, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { publishMaps } from './src/vendor/ooops/upload-maps.mjs';

// Astro only writes the root 404 page as 404.html. Cloudflare serves the nearest 404.html up the path, so /id/ needs its own.
const indonesianNotFoundPage = {
  name: 'indonesian-not-found-page',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      const indonesianDirectory = fileURLToPath(new URL('id/', dir));

      await rename(`${indonesianDirectory}404/index.html`, `${indonesianDirectory}404.html`);
      await rmdir(`${indonesianDirectory}404`);
    },
  },
};

// Only `main` in Workers Builds uploads the source maps. Every build deletes them, because they are not public.
const sourceMaps = {
  name: 'source-maps',
  hooks: {
    'astro:build:done': ({ dir }) => publishMaps(fileURLToPath(dir)),
  },
};

export default defineConfig({
  site: 'https://fx.risanb.com',
  output: 'static',
  build: { concurrency: 1 },
  integrations: [vue({ appEntrypoint: '/src/lib/vue-app.js' }), indonesianNotFoundPage, sourceMaps],
  vite: {
    environments: { client: { build: { sourcemap: 'hidden' } } },
    plugins: [
      tailwindcss(),
      paraglideVitePlugin({
        project: './project.inlang',
        outdir: './src/paraglide',
        // The locale is set per page at build time (src/middleware.js).
        strategy: ['globalVariable', 'baseLocale'],
      }),
    ],
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'id'],
    routing: { prefixDefaultLocale: false },
  },
});
