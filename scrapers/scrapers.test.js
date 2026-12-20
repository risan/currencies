import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupSeries, legacySeries, pickSeriesPerCurrency, toIsoDate } from './bis.js';
import { toUsdSeries } from './ecb.js';
import { datesBetween, ratesFromDay } from './market.js';

test('BIS months become the first day of the month', () => {
  assert.equal(toIsoDate('1791-01'), '1791-01-01');
  assert.equal(toIsoDate('2026-12-15'), '2026-12-15');
});

test('BIS missing values are skipped and the euro uses the euro-area aggregate', () => {
  const series = groupSeries([
    { REF_AREA: 'DE', CURRENCY: 'EUR', TIME_PERIOD: '1998-12', OBS_VALUE: '0.85' },
    { REF_AREA: 'DE', CURRENCY: 'EUR', TIME_PERIOD: '1999-01', OBS_VALUE: '0.86' },
    { REF_AREA: 'XM', CURRENCY: 'EUR', TIME_PERIOD: '1999-01', OBS_VALUE: '0.86' },
    { REF_AREA: 'AR', CURRENCY: 'ARS', TIME_PERIOD: '2026-12', OBS_VALUE: 'NaN' },
  ]);

  assert.equal(pickSeriesPerCurrency(series).get('EUR').area, 'XM');
  assert.equal(series.some((item) => item.currency === 'ARS'), false);
  assert.deepEqual(
    legacySeries(series, { code: 'DEM', area: 'DE', rate: 2, adopted: '1999-01-01' }),
    [{ date: '1998-12-01', value: 1.7 }],
  );
});

test('ECB rates per euro become rates per US dollar', () => {
  const series = toUsdSeries([
    { CURRENCY: 'USD', TIME_PERIOD: '2026-12-18', OBS_VALUE: '1.25' },
    { CURRENCY: 'IDR', TIME_PERIOD: '2026-12-18', OBS_VALUE: '20000' },
  ]);

  assert.deepEqual(series.get('IDR'), [{ date: '2026-12-18', value: 16000 }]);
  assert.deepEqual(series.get('EUR'), [{ date: '2026-12-18', value: 0.8 }]);
});

test('market days keep only wanted codes', () => {
  const rates = ratesFromDay({ usd: { idr: 16000, '1inch': 2, usd: 1 } }, new Set(['IDR', 'USD']));
  assert.deepEqual([...rates], [['IDR', 16000]]);
  assert.deepEqual(datesBetween('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01']);
});
