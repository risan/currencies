import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildTrends } from './trends.js';
import { trendShape } from './trend-path.js';

const dates = Array.from({ length: 53 }, (_, index) =>
  new Date(Date.UTC(2025, 11, 19 + index * 7)).toISOString().slice(0, 10),
);
const sample = (quote, base = dates.map(() => 1)) => ({ dates, series: { EUR: quote, USD: base } });

test('sparkline divides same-day quote observations by selected base', () => {
  const trends = sample(
    dates.map((_, index) => 10 + index),
    dates.map(() => 2),
  );
  const shape = trendShape(trends, 'EUR', 'USD');

  assert.equal(shape.change, 62 / 10 - 1);
  assert.equal(shape.direction, 'up');
  assert.ok(shape.path.startsWith('M2.00,26.00'));
  assert.ok(shape.path.endsWith('L104.00,4.00'));
  assert.equal(trendShape(trends, 'USD', 'EUR').direction, 'down');
});

test('identity and stable pegged rates are flat', () => {
  const trends = sample(dates.map(() => 3.6725));

  for (const [code, base] of [
    ['USD', 'USD'],
    ['EUR', 'EUR'],
    ['EUR', 'USD'],
  ]) {
    const shape = trendShape(trends, code, base);
    assert.equal(shape.change, 0);
    assert.equal(shape.direction, 'flat');
    assert.ok(!shape.path.includes('NaN'));
    assert.ok(shape.path.endsWith(',15.00'));
  }
});

test('missing observations remain disconnected and are never carried forward', () => {
  const quote = dates.map((_, index) => index + 1);
  quote[25] = null;
  const trends = sample(quote);
  const shape = trendShape(trends, 'EUR', 'USD');

  assert.equal((shape.path.match(/M/g) ?? []).length, 2);
  assert.equal(trendShape(trends, 'MISSING', 'USD'), null);
  assert.equal(trendShape(trends, 'USD', 'MISSING'), null);
});

test('short, stale, invalid and sparse overlaps do not pretend to span one year', () => {
  const complete = dates.map(() => 1);
  const short = complete.map((value, index) => (index < 20 ? null : value));
  const stale = complete.map((value, index) => (index > 45 ? null : value));
  const sparse = complete.map((value, index) => (index % 3 ? null : value));

  for (const values of [short, stale, sparse, complete.map(() => 0), complete.map(() => Infinity)]) {
    assert.equal(trendShape(sample(values), 'EUR', 'USD'), null);
  }
});

test('build samples widely shared weekly dates, ignores old history, stale and retired series', () => {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'fx-trends-'));

  try {
    const friday = '2026-12-18';
    const sunday = '2026-12-20';
    const currencies = [
      { code: 'EUR', kind: 'fiat', end: friday },
      { code: 'GBP', kind: 'fiat', end: friday },
      { code: 'IDR', kind: 'fiat', end: sunday },
      { code: 'OLD', kind: 'fiat', end: '2025-12-01' },
      { code: 'DEM', kind: 'retired', end: sunday },
      { code: 'USD', kind: 'fiat', end: sunday },
      { code: 'BRK', kind: 'fiat', end: sunday, breaks: [{ date: '2026-06-01' }] },
    ];

    for (const code of ['EUR', 'GBP', 'IDR', 'BRK']) {
      const recent = dates.map((date, index) => `${date},${index + 1},daily`);

      if (code === 'IDR') {
        recent.push(`${sunday},55,daily`);
      }

      writeFileSync(
        path.join(directory, `${code}.csv`),
        `date,value,source\n1900-01-01,100,daily\n${recent.join('\n')}\n`,
      );
    }

    const trends = buildTrends(currencies, directory);
    assert.ok(trends.dates.includes(friday));
    assert.ok(!trends.dates.includes(sunday));
    assert.ok(trends.dates.every((date) => date >= '2025-12-20'));
    assert.equal(trends.series.DEM, undefined);
    assert.equal(trends.series.OLD, undefined);
    assert.ok(trends.series.USD.every((value) => value === 1));
    assert.ok(trendShape(trends, 'EUR', 'USD'));
    assert.equal(trendShape(trends, 'BRK', 'USD'), null);
    assert.equal(trendShape(trends, 'EUR', 'BRK'), null);
    assert.ok(trends.dates.every((date, index) => date >= '2026-06-01' || trends.series.BRK[index] === null));
    assert.deepEqual(JSON.parse(JSON.stringify(trends)), trends);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
