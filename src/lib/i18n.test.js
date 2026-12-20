import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STRING_KEYS, STRING_KEYS_BY_LOCALE, localizeHref, translate, unlocalizedPath } from './i18n.js';

test('every locale has the same string keys', () => {
  assert.deepEqual([...STRING_KEYS_BY_LOCALE.id].sort(), [...STRING_KEYS].sort());
});

test('placeholders are filled', () => {
  assert.equal(translate('id', 'count_shown', { shown: 3, total: 9 }), '3 dari 9 mata uang');
});

test('page links get the locale prefix and file links do not', () => {
  assert.equal(localizeHref('/currency/gbp/', 'id'), '/id/currency/gbp/');
  assert.equal(localizeHref('/', 'id'), '/id/');
  assert.equal(localizeHref('/api/rates/GBP.json', 'id'), '/api/rates/GBP.json');
  assert.equal(localizeHref('/currency/gbp/', 'en'), '/currency/gbp/');
  assert.equal(unlocalizedPath('/id/api/'), '/api/');
});
