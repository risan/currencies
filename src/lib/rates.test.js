import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crossRates, prepareSeries, rangeCutoffDate } from './rates.js';

const record = (sources, rows) => prepareSeries({ sources, rows });
const values = (points) => points.map(({ date, value }) => [date, value]);

test('USD as base returns the quote series unchanged', () => {
  const quote = record(['ecb'], [['2026-01-01', 0.8, 0], ['2026-01-02', 0.9, 0]]);

  assert.deepEqual(values(crossRates(quote, prepareSeries(null))), [['2026-01-01', 0.8], ['2026-01-02', 0.9]]);
});

test('USD as quote returns the inverse of the base', () => {
  const base = record(['ecb'], [['2026-01-01', 0.5, 0]]);

  assert.deepEqual(values(crossRates(prepareSeries(null), base)), [['2026-01-01', 2]]);
});

test('two daily series join only on shared dates and retain each row source', () => {
  const quote = record(['ecb', 'bis-daily'], [['2026-01-01', 10, 0], ['2026-01-02', 12, 1], ['2026-01-03', 14, 0]]);
  const base = record(['bis-daily'], [['2026-01-02', 2, 0], ['2026-01-03', 7, 0]]);
  const points = crossRates(quote, base);

  assert.deepEqual(values(points), [['2026-01-02', 6], ['2026-01-03', 2]]);
  assert.deepEqual(points[0].quote.sourceIds, ['bis-daily']);
  assert.deepEqual(points[0].base.sourceIds, ['bis-daily']);
});

test('two monthly series produce one point per month', () => {
  const quote = record(['bis-monthly'], [['2020-01-01', 100, 0], ['2020-02-01', 110, 0]]);
  const base = record(['worldbank-monthly'], [['2020-01-01', 50, 0], ['2020-02-01', 55, 0]]);

  assert.deepEqual(values(crossRates(quote, base)), [['2020-01-01', 2], ['2020-02-01', 2]]);
});

test('a monthly value pairs with the arithmetic daily mean for that month', () => {
  const quote = record(['bis-monthly'], [['2020-01-01', 100, 0]]);
  const base = record(['ecb'], [['2020-01-02', 50, 0], ['2020-01-03', 70, 0]]);
  const [point] = crossRates(quote, base);

  assert.equal(point.value, 100 / 60);
  assert.deepEqual(point.quote, {
    kind: 'monthly-value',
    startDate: '2020-01-01',
    endDate: '2020-01-01',
    sourceIds: ['bis-monthly'],
  });
  assert.deepEqual(point.base, {
    kind: 'daily-mean',
    startDate: '2020-01-02',
    endDate: '2020-01-03',
    sourceIds: ['ecb'],
  });
});

test('a daily series pairs with the arithmetic mean when the base is monthly', () => {
  const quote = record(['ecb'], [['2020-01-02', 100, 0], ['2020-01-03', 300, 0]]);
  const base = record(['bis-monthly'], [['2020-01-01', 100, 0]]);

  assert.deepEqual(values(crossRates(quote, base)), [['2020-01-01', 2]]);
});

test('monthly pairing does not invent values for a month with no daily observations', () => {
  const quote = record(['bis-monthly'], [['2020-01-01', 100, 0], ['2020-02-01', 110, 0]]);
  const base = record(['ecb'], [['2020-01-02', 50, 0]]);

  assert.deepEqual(values(crossRates(quote, base)), [['2020-01-01', 2]]);
});

test('month cutoffs clamp to the last valid day of the target month', () => {
  assert.equal(rangeCutoffDate('2026-03-31', '1M'), '2026-02-28');
  assert.equal(rangeCutoffDate('2024-03-31', '1M'), '2024-02-29');
  assert.equal(rangeCutoffDate('2024-02-29', '1Y'), '2023-02-28');
});
