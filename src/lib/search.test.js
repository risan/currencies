import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCurrencySearch } from './search.js';

const searchCurrencies = (list, query) => createCurrencySearch(list)(query);

const currencies = [
  { code: 'USD', name: 'United States dollar', kind: 'fiat' },
  { code: 'AUD', name: 'Australian Dollar', kind: 'fiat' },
  { code: 'IDR', name: 'Indonesian Rupiah', kind: 'fiat' },
  { code: 'XAU', name: 'Gold', kind: 'metal' },
  { code: 'USDT', name: 'Tether US dollar', kind: 'crypto' },
];

test('an exact currency code narrows the results, including overlapping codes', () => {
  assert.deepEqual(searchCurrencies(currencies, ' UsD '), [currencies[0]]);
});

test('full text matches every word regardless of word order', () => {
  assert.deepEqual(searchCurrencies(currencies, 'dollar united'), [currencies[0]]);
  assert.deepEqual(searchCurrencies(currencies, 'idr rupiah'), [currencies[2]]);
  assert.deepEqual(searchCurrencies(currencies, 'gold metal'), [currencies[3]]);
});

test('misspellings and transpositions match while unrelated searches do not', () => {
  assert.deepEqual(searchCurrencies(currencies, 'indonesain rupia'), [currencies[2]]);
  assert.deepEqual(searchCurrencies(currencies, 'austrlain'), [currencies[1]]);
  assert.deepEqual(searchCurrencies(currencies, 'united gold'), []);
  assert.deepEqual(searchCurrencies(currencies, 'zzzzzz'), []);
});

test('prefix matches rank ahead of loose fuzzy matches', () => {
  assert.equal(searchCurrencies(currencies, 'au')[0].code, 'AUD');
  assert.equal(searchCurrencies(currencies, 'us')[0].code, 'USD');
});

test('empty searches preserve order without mutating the collection', () => {
  const original = [...currencies];
  assert.deepEqual(searchCurrencies(currencies, '  '), original);
  searchCurrencies(currencies, 'dollar');
  assert.deepEqual(currencies, original);
});

test('diacritics and punctuation do not prevent full text matching', () => {
  const accented = [{ code: 'ABC', name: 'São Tomé Dobra', kind: 'fiat' }];
  assert.deepEqual(searchCurrencies(accented, 'sao-tome'), accented);
});
