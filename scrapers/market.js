// Free market aggregator (fawazahmed0/exchange-api, daily since 2024-03-02, no key). It is not an official source:
// the merge step uses it only for currencies that no official source publishes daily, and labels it "unofficial".
import { join } from 'node:path';
import { fetchText, listSeries, readSeries, roundRate, sourceDir, writeSeries } from './lib.js';

const FIRST_DATE = '2024-03-02';
const CONCURRENCY = 8;
const EXTRA_CODES = ['XAU', 'XAG', 'XDR', 'BTC', 'ETH'];

export function wantedCodes() {
  return new Set([...Intl.supportedValuesOf('currency'), ...EXTRA_CODES]);
}

function urlsFor(date) {
  return [
    `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/usd.min.json`,
    `https://${date}.currency-api.pages.dev/v1/currencies/usd.min.json`,
  ];
}

export function datesBetween(first, last) {
  const dates = [];

  for (let day = new Date(`${first}T00:00:00Z`); day <= new Date(`${last}T00:00:00Z`); day.setUTCDate(day.getUTCDate() + 1)) {
    dates.push(day.toISOString().slice(0, 10));
  }

  return dates;
}

export function ratesFromDay(json, codes) {
  const rates = new Map();

  for (const [key, value] of Object.entries(json.usd ?? {})) {
    const code = key.toUpperCase();

    if (codes.has(code) && code !== 'USD' && Number.isFinite(value) && value > 0) {
      rates.set(code, roundRate(value));
    }
  }

  return rates;
}

async function fetchDay(date) {
  for (const url of urlsFor(date)) {
    try {
      const text = await fetchText(url, { attempts: 2 });

      if (text) {
        return JSON.parse(text);
      }
    } catch (error) {
      console.warn(`market ${date}: ${error.message}`);
    }
  }

  return null;
}

async function main() {
  const folder = sourceDir('market');
  const codes = wantedCodes();
  const series = new Map();

  for (const code of await listSeries(folder)) {
    series.set(code, await readSeries(join(folder, `${code}.csv`)));
  }

  const known = new Set([...series.values()].flatMap((rows) => rows.map((row) => row.date)));
  const today = new Date().toISOString().slice(0, 10);
  const missing = datesBetween(FIRST_DATE, today).filter((date) => !known.has(date));
  let fetched = 0;

  for (let start = 0; start < missing.length; start += CONCURRENCY) {
    const batch = missing.slice(start, start + CONCURRENCY);
    const days = await Promise.all(batch.map(fetchDay));

    for (const [index, json] of days.entries()) {
      if (!json) {
        continue;
      }

      // The file names the day it was built; skip files that are a copy of another date.
      const date = batch[index];

      if (json.date !== date) {
        continue;
      }

      fetched += 1;

      for (const [code, value] of ratesFromDay(json, codes)) {
        const rows = series.get(code) ?? [];
        rows.push({ date, value });
        series.set(code, rows);
      }
    }
  }

  for (const [code, rows] of series) {
    await writeSeries(join(folder, `${code}.csv`), rows);
  }

  console.log(`market: ${missing.length} missing days, ${fetched} fetched, ${series.size} currencies`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
