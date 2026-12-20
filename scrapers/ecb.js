// ECB euro reference rates: about 30 currencies against the euro, published every working day around 16:00 CET,
// since 1999. Stored against USD like every other series: units per EUR divided by USD per EUR on the same day.
import { join } from 'node:path';
import { fetchText, parseCsv, roundRate, sourceDir, writeSeries } from './lib.js';

const URL = 'https://data-api.ecb.europa.eu/service/data/EXR/D..EUR.SP00.A?detail=dataonly&format=csvdata';

export function toUsdSeries(rows) {
  const perEurByCurrency = new Map();

  for (const row of rows) {
    const value = Number(row.OBS_VALUE);

    if (row.OBS_VALUE === '' || !Number.isFinite(value) || value <= 0) {
      continue;
    }

    const series = perEurByCurrency.get(row.CURRENCY) ?? new Map();
    series.set(row.TIME_PERIOD, value);
    perEurByCurrency.set(row.CURRENCY, series);
  }

  const usdPerEur = perEurByCurrency.get('USD') ?? new Map();
  const result = new Map();
  result.set('EUR', [...usdPerEur].map(([date, usd]) => ({ date, value: roundRate(1 / usd) })));

  for (const [currency, series] of perEurByCurrency) {
    if (currency === 'USD') {
      continue;
    }

    const rows = [];

    for (const [date, perEur] of series) {
      const usd = usdPerEur.get(date);

      if (usd) {
        rows.push({ date, value: roundRate(perEur / usd) });
      }
    }

    result.set(currency, rows);
  }

  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = await fetchText(URL, { headers: { Accept: 'text/csv' } });
  const series = toUsdSeries(parseCsv(text));

  for (const [currency, rows] of series) {
    await writeSeries(join(sourceDir('ecb'), `${currency}.csv`), rows);
  }

  console.log(`ecb: ${series.size} currencies`);
}
