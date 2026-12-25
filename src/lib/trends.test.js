import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildTrends } from './trends.js';
import { sparklineGeometry } from './sparkline-geometry.js';
import { baseStrength, trendSeries } from './trend-series.js';

const dates = Array.from({ length: 53 }, (_, index) =>
  new Date(Date.UTC(2025, 11, 19 + index * 7)).toISOString().slice(0, 10),
);
// The days at both ends of the year: one year apart, with the first and the last value of the line.
const ends = (series) => ({
  dates: ['2025-12-18', '2026-12-18'],
  series: Object.fromEntries(Object.entries(series).map(([code, values]) => [code, [values[0], values.at(-1)]])),
});
const withYear = (series) => ({ dates, series, year: ends(series) });
const sample = (quote, base = dates.map(() => 1)) => withYear({ EUR: quote, USD: base });

test('sparkline divides same-day quote observations by selected base', () => {
  const trends = sample(
    dates.map((_, index) => 10 + index),
    dates.map(() => 2),
  );
  const trend = trendSeries(trends, 'EUR', 'USD');

  assert.equal(trend.change, 62 / 10 - 1);
  assert.equal(trend.values[0], 5);
  assert.equal(trend.values.at(-1), 31);
  assert.equal(sparklineGeometry(trend.values).tone, 'gain');
  assert.equal(sparklineGeometry(trendSeries(trends, 'USD', 'EUR').values).tone, 'loss');
});

test('identity and stable pegged rates are flat', () => {
  const trends = sample(dates.map(() => 3.6725));

  for (const [code, base] of [
    ['USD', 'USD'],
    ['EUR', 'EUR'],
    ['EUR', 'USD'],
  ]) {
    const trend = trendSeries(trends, code, base);
    assert.equal(trend.change, 0);
    assert.equal(sparklineGeometry(trend.values).tone, 'flat');
  }
});

test('missing observations remain disconnected and are never carried forward', () => {
  const quote = dates.map((_, index) => index + 1);
  quote[25] = null;
  const trends = sample(quote);
  const { values } = trendSeries(trends, 'EUR', 'USD');

  assert.equal(values[25], null);
  assert.equal((sparklineGeometry(values).path.match(/M/g) ?? []).length, 2);
  assert.equal(trendSeries(trends, 'MISSING', 'USD'), null);
  assert.equal(trendSeries(trends, 'USD', 'MISSING'), null);
});

test('short, stale, invalid and sparse overlaps do not pretend to span one year', () => {
  const complete = dates.map(() => 1);
  const short = complete.map((value, index) => (index < 20 ? null : value));
  const stale = complete.map((value, index) => (index > 45 ? null : value));
  const sparse = complete.map((value, index) => (index % 3 ? null : value));

  for (const values of [short, stale, sparse, complete.map(() => 0), complete.map(() => Infinity)]) {
    assert.equal(trendSeries(sample(values), 'EUR', 'USD'), null);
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
      const recent = ['2025-12-12,1,daily', ...dates.map((date, index) => `${date},${index + 1},daily`)];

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
    assert.equal(trends.dates[0], '2025-12-12');
    assert.equal(trends.dates[1], '2025-12-19');
    assert.equal(trends.series.DEM, undefined);
    assert.equal(trends.series.OLD, undefined);
    assert.ok(trends.series.USD.every((value) => value === 1));
    assert.ok(trendSeries(trends, 'EUR', 'USD'));
    assert.equal(trendSeries(trends, 'BRK', 'USD'), null);
    assert.equal(trendSeries(trends, 'EUR', 'BRK'), null);
    assert.ok(trends.dates.every((date, index) => date >= '2026-06-01' || trends.series.BRK[index] === null));
    // The two ends of the year keep every day, also one that the line skips.
    assert.ok(trends.year.dates.includes(sunday));
    assert.ok(trends.year.dates.every((date) => date <= '2025-12-20' || date >= '2026-12-06'));
    assert.equal(trendSeries(trends, 'EUR', 'USD').firstDate, '2025-12-12');
    assert.deepEqual(JSON.parse(JSON.stringify(trends)), trends);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the change is between the last shared day and the same day a year before, not between the ends of the line', () => {
  const trends = sample(dates.map((_, index) => 100 - index / 10));
  const change = (quote, base) => {
    trends.year = {
      dates: ['2025-12-15', '2025-12-17', '2025-12-18', '2026-12-17', '2026-12-18'],
      series: { EUR: quote, USD: base },
    };

    return trendSeries(trends, 'EUR', 'USD');
  };
  const ones = [1, 1, 1, 1, 1];

  assert.equal(change([1, 1, 2, 1, 3], ones).change, 0.5);
  // The other currency has no value on the last day, so the pair is measured on the day before.
  const earlier = change([1, 2, 5, 3, 9], [1, 1, 1, 1, null]);
  assert.equal(earlier.change, 0.5);
  assert.deepEqual([earlier.firstDate, earlier.lastDate], ['2025-12-17', '2026-12-17']);
  // A day without a value takes the one before it.
  assert.equal(change([2, null, null, 1, 3], ones).change, 0.5);
  // Without a value of a year ago there is no change, but there is still a line.
  const late = change([null, null, null, 1, 3], ones);
  assert.equal(late.change, null);
  assert.equal(late.values.length, 53);
});

test('the strength of a base is its median change against the others', () => {
  const growth = (total) => dates.map((_, week) => 1 + (total * week) / 52);
  const trends = withYear({ USD: growth(0), AAA: growth(0.1), BBB: growth(0.5), CCC: growth(-0.2) });

  const strength = baseStrength(trends, 'USD', ['USD', 'AAA', 'BBB', 'CCC', 'ZZZ']);

  assert.equal(strength.count, 3);
  assert.ok(Math.abs(strength.median - 0.1) < 1e-9);
  assert.deepEqual(baseStrength(trends, 'ZZZ', ['USD', 'AAA']), { count: 0, median: null });
});
