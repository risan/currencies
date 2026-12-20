import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crossRates, prepareSeries } from './rates.js';

const record = (sources, rows) => prepareSeries({ sources, rows });

test('USD as base returns the quote series unchanged', () => {
  const quote = record(['ecb'], [['2026-01-01', 0.8, 0], ['2026-01-02', 0.9, 0]]);

  assert.deepEqual(crossRates(quote, prepareSeries(null)), [['2026-01-01', 0.8], ['2026-01-02', 0.9]]);
});

test('USD as quote returns the inverse of the base', () => {
  const base = record(['ecb'], [['2026-01-01', 0.5, 0]]);

  assert.deepEqual(crossRates(prepareSeries(null), base), [['2026-01-01', 2]]);
});

test('two daily series join on the dates both have', () => {
  const quote = record(['ecb'], [['2026-01-01', 10, 0], ['2026-01-02', 12, 0], ['2026-01-03', 14, 0]]);
  const base = record(['ecb'], [['2026-01-02', 2, 0], ['2026-01-03', 7, 0]]);

  assert.deepEqual(crossRates(quote, base), [['2026-01-02', 6], ['2026-01-03', 2]]);
});

test('a monthly value pairs with the other series for the same month', () => {
  const quote = record(['bis-monthly', 'ecb'], [['2020-01-01', 100, 0], ['2020-02-01', 110, 0]]);
  const base = record(['bis-monthly', 'ecb'], [['2020-01-01', 50, 0], ['2020-02-05', 55, 1]]);

  assert.deepEqual(crossRates(quote, base), [['2020-01-01', 2], ['2020-02-01', 2]]);
});

test('daily dates inside a monthly month do not create extra points', () => {
  const quote = record(['bis-monthly'], [['2020-01-01', 100, 0]]);
  const base = record(['ecb'], [['2020-01-02', 50, 0], ['2020-01-03', 50, 0]]);

  assert.deepEqual(crossRates(quote, base), [['2020-01-01', 2]]);
});
