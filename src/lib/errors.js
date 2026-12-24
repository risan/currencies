import { captureException, init } from '../vendor/ooops/index.js';

export const ORIGIN = 'https://fx.risanb.com';
const ENDPOINT = 'https://errors.risanb.com/api/ingest';
// Public: it can only send errors.
const KEY = '22768bbb07aab7176839e843dc433f02';

// Errors go to Ooops!, the site owner's own error tracker, and only from the live site.
export function startErrorReports({
  origin = globalThis.location?.origin,
  release = globalThis.document?.documentElement.dataset.release,
} = {}) {
  if (origin !== ORIGIN) {
    return null;
  }

  // Astro only prints the error of a component that cannot start.
  globalThis.addEventListener?.('astro:hydration-error', ({ detail }) => captureException(detail.error));

  return init({
    endpoint: ENDPOINT,
    key: KEY,
    release,
    environment: 'production',
    redact: true,
  });
}

// On import, so that it runs before any island starts.
startErrorReports();
