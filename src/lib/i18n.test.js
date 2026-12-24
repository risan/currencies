import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localizeHref, unlocalizedPath } from './i18n.js';

test('page links get the locale prefix and file links do not', () => {
  assert.equal(localizeHref('/currency/gbp/', 'id'), '/id/currency/gbp/');
  assert.equal(localizeHref('/', 'id'), '/id/');
  assert.equal(localizeHref('/api/rates/GBP.json', 'id'), '/api/rates/GBP.json');
  assert.equal(localizeHref('/currency/gbp/', 'en'), '/currency/gbp/');
  assert.equal(unlocalizedPath('/id/api/'), '/api/');
});
