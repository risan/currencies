import { rename, rmdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import vue from '@astrojs/vue';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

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

export default defineConfig({
  site: 'https://fx.risanb.com',
  output: 'static',
  build: { concurrency: 1 },
  integrations: [vue(), indonesianNotFoundPage],
  vite: {
    plugins: [tailwindcss()],
  },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'id'],
    routing: { prefixDefaultLocale: false },
  },
});
