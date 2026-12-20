import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeRows, monthsToFetch, parseRepresentativeRates, parseSdrUsdRates } from './imf-daily.js';

test('IMF representative tables normalize explicit currency directions and dated columns', () => {
  const html = `
    <table class="tighter">
      <tr><th colspan="3">Representative Exchange Rates for November 2026</th></tr>
      <tr><th>Currency</th><th>November 02,<br />2026</th><th>November 03,<br />2026</th></tr>
      <tr><td>Chinese yuan</td><td>6.500000</td><td>6.700000</td></tr>
      <tr><td>Euro <sup>(1)</sup></td><td>1.250000</td><td>1.000000</td></tr>
      <tr><td>Botswana pula <sup>(1)</sup></td><td>0.080000</td><td>NA</td></tr>
      <tr><td>Chilean peso</td><td>1,234.500000</td><td>NA</td></tr>
      <tr><td>U.S. dollar</td><td>1.000000</td><td>1.000000</td></tr>
      <tr><td>Unmapped currency</td><td>2.000000</td><td>2.000000</td></tr>
    </table>
  `;

  const series = parseRepresentativeRates(html, new Set(['CNY', 'EUR', 'BWP', 'CLP']));

  assert.deepEqual(series.get('CNY'), [
    { date: '2026-11-02', value: 6.5 },
    { date: '2026-11-03', value: 6.7 },
  ]);
  assert.deepEqual(series.get('EUR'), [
    { date: '2026-11-02', value: 0.8 },
    { date: '2026-11-03', value: 1 },
  ]);
  assert.deepEqual(series.get('BWP'), [{ date: '2026-11-02', value: 12.5 }]);
  assert.deepEqual(series.get('CLP'), [{ date: '2026-11-02', value: 1234.5 }]);
  assert.equal(series.has('USD'), false);
  assert.equal(series.has('UNK'), false);
});

test('IMF representative parser reads continuation tables and filters unavailable currencies', () => {
  const html = `
    <table class="tighter">
      <tr><th>Currency</th><th>November 30, 2026</th></tr>
      <tr><td>Japanese yen</td><td>150.000000</td></tr>
      <tr><td>Indian rupee</td><td>80.000000</td></tr>
    </table>
    <table class="tighter">
      <tr><th>Currency</th><th>December 01, 2026</th></tr>
      <tr><td>Japanese yen</td><td>151.000000</td></tr>
      <tr><td>Indian rupee</td><td>81.000000</td></tr>
    </table>
  `;

  const series = parseRepresentativeRates(html, new Set(['JPY']));

  assert.deepEqual(series.get('JPY'), [
    { date: '2026-11-30', value: 150 },
    { date: '2026-12-01', value: 151 },
  ]);
  assert.equal(series.has('INR'), false);
});

test('SDR per USD values become XDR per USD without inversion', () => {
  const html = `
    <table class="tighter">
      <tr><th>Currency</th><th>November 02, 2026</th><th>November 03, 2026</th></tr>
      <tr><td>U.S. dollar</td><td>0.7500000000</td><td>0.7520000000</td></tr>
      <tr><td>Euro</td><td>0.8000000000</td><td>0.8010000000</td></tr>
    </table>
  `;

  assert.deepEqual(parseSdrUsdRates(html), [
    { date: '2026-11-02', value: 0.75 },
    { date: '2026-11-03', value: 0.752 },
  ]);
});

test('IMF refresh starts in November 2026 and requests at most the latest two months', () => {
  assert.deepEqual(monthsToFetch(new Date('2026-10-31T23:00:00Z')), []);
  assert.deepEqual(monthsToFetch(new Date('2026-11-30T23:00:00Z')), ['2026-11']);
  assert.deepEqual(monthsToFetch(new Date('2026-12-20T23:00:00Z')), ['2026-11', '2026-12']);
  assert.deepEqual(monthsToFetch(new Date('2027-02-05T00:00:00Z')), ['2027-01', '2027-02']);
});

test('incremental IMF rows replace refreshed dates and keep the bounded history', () => {
  assert.deepEqual(
    mergeRows(
      [
        { date: '2026-10-30', value: 9 },
        { date: '2026-11-02', value: 1 },
        { date: '2026-11-03', value: 2 },
      ],
      [
        { date: '2026-11-02', value: 1.5 },
        { date: '2026-12-01', value: 3 },
      ],
    ),
    [
      { date: '2026-11-02', value: 1.5 },
      { date: '2026-11-03', value: 2 },
      { date: '2026-12-01', value: 3 },
    ],
  );
});
