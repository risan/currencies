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

test('published observations beat blends and share no partial month with monthly averages', () => {
  const rows = mergeSeries({
    bisMonthly: [{ date: '2026-12-01', value: 4 }],
    frankfurter: [{ date: '2026-12-16', value: 2 }, { date: '2026-12-18', value: 2 }],
    imfDaily: [{ date: '2026-12-18', value: 1 }, { date: '2026-12-21', value: 8 }],
  }, TODAY, 'BDT');

  assert.deepEqual(rows.map((row) => row.source), ['frankfurter', 'imf-daily']);
  assert.equal(describe('BDT', rows).official, true);
  assert.equal(describe('XAU', rows.slice(0, 1)).official, false);
});

test('retirement cutoffs apply to institutional and calculated rates', () => {
  const sample = [{ date: '2025-12-31', value: 1.66 }, { date: '2026-01-01', value: 1.67 }];
  const rows = mergeSeries({ ecb: sample, frankfurter: sample }, TODAY, 'BGN');

  assert.deepEqual(rows, [{ ...sample[0], source: 'ecb' }]);
  assert.equal(describe('BGN', rows).retiredFrom, '2026-01-01');

  for (const code of ['ANG', 'HRK', 'ZWL', 'SLL', 'STD', 'MRO', 'CUC']) {
    assert.equal(kindOf(code), 'retired');
    assert.deepEqual(mergeSeries({ bisDaily: sample, frankfurter: sample }, TODAY, code), []);
  }
});

test('crypto never falls back to fiat or blends during an outage', () => {
  const rows = mergeSeries({
    coinmetrics: [{ date: '2010-07-18', value: 11 }],
    frankfurter: [{ date: '2026-12-20', value: 38 }],
  }, TODAY, 'BTC');

  assert.deepEqual(rows.map((row) => row.source), ['coinmetrics']);
  assert.equal(describe('BTC', rows).official, false);
  assert.equal(kindOf('XDR'), 'sdr');
  assert.equal(kindOf('ETH'), 'crypto');
  assert.equal(kindOf('XAG'), 'metal');
});

test('monthly metal precedence and early daily reference quotes', () => {
  const rows = mergeSeries({
    worldbankMonthly: [{ date: '1960-01-01', value: 0.03 }, { date: '1992-01-01', value: 0.004 }],
    imfMonthly: [{ date: '1992-01-01', value: 0.003 }],
    frankfurter: [{ date: '1993-01-02', value: 0.0028 }],
  }, TODAY, 'XAU');

  assert.deepEqual(rows.map((row) => row.source), ['worldbank-monthly', 'imf-monthly', 'frankfurter']);
  assert.equal(rows[1].value, 0.003);
});

test('SLL monthly backcast is converted once into old leones before the daily handover', () => {
  const inputs = {
    bisMonthly: [{ date: '1998-12-01', value: 1.55 }],
    frankfurter: [{ date: '1999-01-04', value: 1571 }],
  };
  const rows = mergeSeries(inputs, TODAY, 'SLL');

  assert.deepEqual(rows.map((row) => row.value), [1550, 1571]);
  assert.equal(inputs.bisMonthly[0].value, 1.55);
});
