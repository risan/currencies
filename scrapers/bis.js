// BIS exchange rates against USD (dataflow WS_XRU): daily for about 60 currencies and monthly averages for about 150,
// some reaching back to 1791. BIS revises history, so every run downloads both series in full (about 10 seconds).
import { join } from 'node:path';
import { fetchText, parseCsv, roundRate, sourceDir, writeSeries } from './lib.js';

const BASE_URL = 'https://stats.bis.org/api/v2/data/dataflow/BIS/WS_XRU/1.0';
const SDMX_CSV = { Accept: 'application/vnd.sdmx.data+csv;version=1.0.0' };

// BIS reports euro-area members in euros for their whole history, converting the old national currency at the
// irrevocable rate fixed by the EU Council. Multiplying back by that rate restores the legacy currency until the
// country adopted the euro.
export const EURO_LEGACY = [
  { code: 'ATS', area: 'AT', rate: 13.7603, adopted: '1999-01-01' },
  { code: 'BEF', area: 'BE', rate: 40.3399, adopted: '1999-01-01' },
  { code: 'DEM', area: 'DE', rate: 1.95583, adopted: '1999-01-01' },
  { code: 'ESP', area: 'ES', rate: 166.386, adopted: '1999-01-01' },
  { code: 'FIM', area: 'FI', rate: 5.94573, adopted: '1999-01-01' },
  { code: 'FRF', area: 'FR', rate: 6.55957, adopted: '1999-01-01' },
  { code: 'IEP', area: 'IE', rate: 0.787564, adopted: '1999-01-01' },
  { code: 'ITL', area: 'IT', rate: 1936.27, adopted: '1999-01-01' },
  { code: 'LUF', area: 'LU', rate: 40.3399, adopted: '1999-01-01' },
  { code: 'NLG', area: 'NL', rate: 2.20371, adopted: '1999-01-01' },
  { code: 'PTE', area: 'PT', rate: 200.482, adopted: '1999-01-01' },
  { code: 'GRD', area: 'GR', rate: 340.75, adopted: '2001-01-01' },
  { code: 'SIT', area: 'SI', rate: 239.64, adopted: '2007-01-01' },
  { code: 'CYP', area: 'CY', rate: 0.585274, adopted: '2008-01-01' },
  { code: 'MTL', area: 'MT', rate: 0.4293, adopted: '2008-01-01' },
  { code: 'SKK', area: 'SK', rate: 30.126, adopted: '2009-01-01' },
  { code: 'EEK', area: 'EE', rate: 15.6466, adopted: '2011-01-01' },
  { code: 'LVL', area: 'LV', rate: 0.702804, adopted: '2014-01-01' },
  { code: 'LTL', area: 'LT', rate: 3.4528, adopted: '2015-01-01' },
  { code: 'HRK', area: 'HR', rate: 7.5345, adopted: '2023-01-01' },
];

export function toIsoDate(period) {
  if (/^\d{4}-\d{2}$/.test(period)) {
    return `${period}-01`;
  }

  return period;
}

// Rows of the SDMX CSV grouped by series, skipping missing values (BIS writes NaN for days without a fixing).
export function groupSeries(rows) {
  const series = new Map();

  for (const row of rows) {
    const value = Number(row.OBS_VALUE);

    if (row.OBS_VALUE === '' || !Number.isFinite(value) || value <= 0) {
      continue;
    }

    const key = `${row.REF_AREA}:${row.CURRENCY}`;

    if (!series.has(key)) {
      series.set(key, { area: row.REF_AREA, currency: row.CURRENCY, rows: [] });
    }

    series.get(key).rows.push({ date: toIsoDate(row.TIME_PERIOD), value });
  }

  return [...series.values()];
}

// Several areas can share one currency (the euro, the CFA francs, the US dollar). The euro uses the euro-area
// aggregate; any other currency uses the area named by its code (ID for IDR), or else the longest series.
export function pickSeriesPerCurrency(allSeries) {
  const byCurrency = new Map();

  for (const series of allSeries) {
    const list = byCurrency.get(series.currency) ?? [];
    list.push(series);
    byCurrency.set(series.currency, list);
  }

  const picked = new Map();

  for (const [currency, list] of byCurrency) {
    const preferredArea = currency === 'EUR' ? 'XM' : currency.slice(0, 2);
    const preferred = list.find((series) => series.area === preferredArea);
    const longest = [...list].sort((a, b) => b.rows.length - a.rows.length)[0];
    picked.set(currency, preferred ?? longest);
  }

  return picked;
}

export function legacySeries(allSeries, legacy) {
  const euroSeries = allSeries.find((series) => series.area === legacy.area && series.currency === 'EUR');

  if (!euroSeries) {
    return [];
  }

  return euroSeries.rows
    .filter((row) => row.date < legacy.adopted)
    .map((row) => ({ date: row.date, value: roundRate(row.value * legacy.rate) }));
}

async function scrapeFrequency(frequency, sourceId) {
  const text = await fetchText(`${BASE_URL}/${frequency}...A?detail=dataonly`, { headers: SDMX_CSV });
  const allSeries = groupSeries(parseCsv(text));
  const picked = pickSeriesPerCurrency(allSeries);
  const folder = sourceDir(sourceId);

  for (const [currency, series] of picked) {
    if (currency === 'USD' || currency === 'EUR' && series.area !== 'XM') {
      continue;
    }

    await writeSeries(join(folder, `${currency}.csv`), series.rows);
  }

  let legacyCount = 0;

  for (const legacy of EURO_LEGACY) {
    const rows = legacySeries(allSeries, legacy);

    if (rows.length > 0) {
      await writeSeries(join(folder, `${legacy.code}.csv`), rows);
      legacyCount += 1;
    }
  }

  console.log(`${sourceId}: ${picked.size} currencies, ${legacyCount} legacy euro-area currencies`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await scrapeFrequency('D', 'bis-daily');
  await scrapeFrequency('M', 'bis-monthly');
}
