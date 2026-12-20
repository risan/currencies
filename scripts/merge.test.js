import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, kindOf, mergeSeries } from './merge.js';

const TODAY = '2026-12-20';

test('BIS daily wins over ECB on the same date, and ECB fills later dates', () => {
  const rows = mergeSeries({
    bisDaily: [{ date: '2026-12-15', value: 1 }],
    ecb: [{ date: '2026-12-15', value: 2 }, { date: '2026-12-18', value: 3 }],
  }, TODAY);

  assert.deepEqual(rows.map((row) => row.source), ['bis-daily', 'ecb']);
});

test('monthly averages cover only the years before the first daily value', () => {
  const rows = mergeSeries({
    bisMonthly: [{ date: '1990-01-01', value: 5 }, { date: '2026-11-01', value: 6 }],
    bisDaily: [{ date: '2000-01-03', value: 7 }, { date: '2026-12-18', value: 8 }],
  }, TODAY);

  assert.deepEqual(rows.map((row) => row.date), ['1990-01-01', '2000-01-03', '2026-12-18']);
});

test('the market feed is ignored while an official daily source is current', () => {
  const rows = mergeSeries({
    ecb: [{ date: '2026-12-18', value: 1 }],
    market: [{ date: '2026-12-19', value: 2 }],
  }, TODAY);

  assert.equal(rows.at(-1).source, 'ecb');
});

test('the market feed fills only dates after a stale official daily series', () => {
  const rows = mergeSeries({
    bisMonthly: [{ date: '2020-01-01', value: 1 }],
    bisDaily: [{ date: '2024-06-01', value: 2 }],
    market: [{ date: '2024-05-01', value: 3 }, { date: '2026-12-19', value: 4 }],
  }, TODAY);

  assert.deepEqual(rows.map((row) => row.source), ['bis-monthly', 'bis-daily', 'market']);
  assert.equal(describe('NGN', rows).official, false);
});

test('kinds separate retired currencies, metals, crypto, and the SDR', () => {
  assert.equal(kindOf('DEM'), 'retired');
  assert.equal(kindOf('XAU'), 'metal');
  assert.equal(kindOf('BTC'), 'crypto');
  assert.equal(kindOf('XDR'), 'sdr');
  assert.equal(kindOf('IDR'), 'fiat');
});

test('Coin Metrics gives crypto an official daily history, so the market feed stays out', () => {
  const rows = mergeSeries({
    coinmetrics: [{ date: '2010-07-18', value: 11 }, { date: '2026-12-19', value: 0.00001 }],
    market: [{ date: '2026-12-20', value: 0.00001 }],
  }, TODAY);

  assert.deepEqual(rows.map((row) => row.source), ['coinmetrics', 'coinmetrics']);
});

test('IMF monthly metal prices cover the years before the market feed starts', () => {
  const rows = mergeSeries({
    imfMonthly: [{ date: '1992-01-01', value: 0.0028 }, { date: '2026-11-01', value: 0.00026 }],
    market: [{ date: '2024-03-02', value: 0.00048 }],
  }, TODAY);

  assert.deepEqual(rows.map((row) => row.source), ['imf-monthly', 'market']);
});
