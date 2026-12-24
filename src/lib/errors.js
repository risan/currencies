import { captureException, init } from '../vendor/ooops/index.js';

export const HOST = 'fx.risanb.com';
const ENDPOINT = 'https://errors.risanb.com/api/ingest';
// Public: it can only send errors.
const KEY = '22768bbb07aab7176839e843dc433f02';

// Errors go to Ooops!, the site owner's own error tracker, and only from the live site.
export function startErrorReports({
  hostname = globalThis.location?.hostname,
  release = globalThis.document?.documentElement.dataset.release,
} = {}) {
  if (hostname !== HOST) {
    return null;
  }

  return init({ endpoint: ENDPOINT, key: KEY, release, environment: 'production' });
}

export function reportError(error) {
  console.error(error);
  captureException(error);
}

// On import, so that it runs before any island starts.
startErrorReports();
