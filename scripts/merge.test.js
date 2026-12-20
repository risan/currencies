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

test('metals merge World Bank, IMF, Yahoo futures, and market feed without duplicate dates', () => {
  const rows = mergeSeries({
    worldbankMonthly: [
      { date: '1960-01-01', value: 0.02857 },
      { date: '1992-01-01', value: 0.00282 },
    ],
    imfMonthly: [
      { date: '1992-01-01', value: 0.002819 },
      { date: '2000-08-01', value: 0.00364 },
      { date: '2000-09-01', value: 0.00365 },
    ],
    yahoo: [
      { date: '2000-08-30', value: 0.003651 },
      { date: '2024-03-01', value: 0.000478 },
      { date: '2024-03-04', value: 0.00047 },
    ],
    market: [
      { date: '2024-03-02', value: 0.00048 },
      { date: '2024-03-04', value: 0.000481 },
    ],
  }, TODAY);

  assert.deepEqual(
    rows.map((row) => [row.date, row.source]),
    [
      ['1960-01-01', 'worldbank-monthly'],
      ['1992-01-01', 'imf-monthly'],
      ['2000-08-01', 'imf-monthly'],
      ['2000-08-30', 'yahoo'],
      ['2024-03-01', 'yahoo'],
      ['2024-03-02', 'market'],
      ['2024-03-04', 'market'],
    ],
  );
  assert.equal(rows[1].value, 0.002819);
  assert.equal(rows.at(-1).value, 0.000481);
});

test('Yahoo futures are marked unofficial and ignored while an official daily source is current', () => {
  const yahooOnly = mergeSeries({
    yahoo: [{ date: '2026-12-18', value: 0.00027 }],
  }, TODAY);

  assert.equal(describe('XAU', yahooOnly).official, false);

  const withOfficial = mergeSeries({
    ecb: [{ date: '2026-12-18', value: 1 }],
    yahoo: [{ date: '2026-12-19', value: 2 }],
  }, TODAY);

  assert.deepEqual(withOfficial.map((row) => row.source), ['ecb']);
});
