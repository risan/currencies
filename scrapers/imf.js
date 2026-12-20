// IMF Primary Commodity Prices (PCPS): monthly average gold and silver prices in USD per troy ounce, from 1992.
// Stored as units per 1 USD like every other series.
import { join } from 'node:path';
import { fetchText, parseCsv, roundRate, sourceDir, writeSeries } from './lib.js';

const URL = 'https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/PCPS/+/*.PGOLD+PSILVER.*.M?attributes=none&measures=all';
const CODES = { PGOLD: 'XAU', PSILVER: 'XAG' };

export function metalSeries(rows) {
  const series = new Map();

  for (const row of rows) {
    const code = CODES[row.INDICATOR];
    const price = Number(row.OBS_VALUE);

    if (!code || row.DATA_TRANSFORMATION !== 'USD' || !Number.isFinite(price) || price <= 0) {
      continue;
    }

    const [year, month] = row.TIME_PERIOD.split('-M');
    const list = series.get(code) ?? [];
    list.push({ date: `${year}-${month}-01`, value: roundRate(1 / price) });
    series.set(code, list);
  }

  return series;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = await fetchText(URL, { headers: { Accept: 'application/vnd.sdmx.data+csv;version=2.0.0' } });
  const series = metalSeries(parseCsv(text));

  for (const [code, rows] of series) {
    await writeSeries(join(sourceDir('imf-monthly'), `${code}.csv`), rows);
  }

  console.log(`imf-monthly: ${[...series].map(([code, rows]) => `${code} ${rows.length} months`).join(', ')}`);
}
