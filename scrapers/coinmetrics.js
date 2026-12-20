// Coin Metrics community API (free, no key, CC BY-NC 4.0): daily reference prices in USD for BTC (from 2010) and
// ETH (from 2015). Stored as units per 1 USD like every other series.
import { join } from 'node:path';
import { fetchText, roundRate, sourceDir, writeSeries } from './lib.js';

const FIRST_URL = 'https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc,eth&metrics=PriceUSD&frequency=1d&page_size=10000&paging_from=start';

export function rowsFromPage(json) {
  return (json.data ?? [])
    .map((item) => ({ code: item.asset.toUpperCase(), date: item.time.slice(0, 10), price: Number(item.PriceUSD) }))
    .filter((item) => Number.isFinite(item.price) && item.price > 0)
    .map((item) => ({ code: item.code, date: item.date, value: roundRate(1 / item.price) }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const series = new Map();
  let url = FIRST_URL;

  while (url) {
    const json = JSON.parse(await fetchText(url));

    for (const row of rowsFromPage(json)) {
      const rows = series.get(row.code) ?? [];
      rows.push({ date: row.date, value: row.value });
      series.set(row.code, rows);
    }

    url = json.next_page_url;
  }

  for (const [code, rows] of series) {
    await writeSeries(join(sourceDir('coinmetrics'), `${code}.csv`), rows);
  }

  console.log(`coinmetrics: ${[...series].map(([code, rows]) => `${code} ${rows.length} days`).join(', ')}`);
}
