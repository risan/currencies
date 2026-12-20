// Yahoo Finance COMEX futures (unofficial, no key): daily closes for gold (GC=F) and silver (SI=F) from 2000-08-30.
// Stored as units per 1 USD like every other series.
import { join } from 'node:path';
import { readSeries, roundRate, sourceDir, writeSeries } from './lib.js';

const YAHOO_HOSTS = ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com'];
const YAHOO_USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) fx.risanb.com-scraper';
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const RECENT_DAYS = 30;
const REQUEST_DELAY_MS = 500;
const REQUEST_TIMEOUT_MS = 60 * 1000;

export const SERIES = [
  { code: 'XAU', symbol: 'GC=F', firstDate: '2000-08-30' },
  { code: 'XAG', symbol: 'SI=F', firstDate: '2000-08-30' },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toIsoDay(date) {
  return date.toISOString().slice(0, 10);
}

function isWeekend(date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}

async function fetchYahooJson(urls, attempts = 4) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const url = urls[(attempt - 1) % urls.length];

    try {
      const response = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': YAHOO_USER_AGENT,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }

      return await response.json();
    } catch (error) {
      lastError = error;

      if (attempt < attempts) {
        await sleep(attempt * 2000);
      }
    } finally {
      await sleep(REQUEST_DELAY_MS);
    }
  }

  throw lastError;
}

// Yahoo Finance daily chart timestamps are the exchange's market open (04:00 or 05:00 UTC for COMEX),
// so the UTC date matches the trading day. Skipping `date >= todayUtc` avoids saving unsettled intraday candles.
export function parseYahooChartRows(json, todayUtc) {
  if (json?.chart?.error) {
    throw new Error(`Yahoo Finance error: ${json.chart.error.description ?? json.chart.error.code}`);
  }

  const result = json?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const closes = result?.indicators?.quote?.[0]?.close;

  if (!Array.isArray(timestamps) || !Array.isArray(closes)) {
    throw new Error('Yahoo Finance answer has no daily closes');
  }

  const byDate = new Map();

  for (let index = 0; index < timestamps.length; index += 1) {
    const timestamp = Number(timestamps[index]);
    const close = Number(closes[index]);

    if (!Number.isFinite(timestamp) || !Number.isFinite(close) || close <= 0) {
      continue;
    }

    const date = toIsoDay(new Date(timestamp * 1000));

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isWeekend(date) || date >= todayUtc) {
      continue;
    }

    byDate.set(date, roundRate(1 / close));
  }

  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
}

async function fetchSeriesRows(symbol, startDate, endMs, todayUtc) {
  const period1 = Math.floor(Date.parse(`${startDate}T00:00:00Z`) / 1000);
  const period2 = Math.floor(endMs / 1000);
  const query = new URLSearchParams({ interval: '1d', period1: String(period1), period2: String(period2) });
  const encoded = encodeURIComponent(symbol);
  const urls = YAHOO_HOSTS.map((host) => `${host}/v8/finance/chart/${encoded}?${query}`);
  const json = await fetchYahooJson(urls);

  return parseYahooChartRows(json, todayUtc);
}

function mergeByDate(existing, incoming) {
  const byDate = new Map();

  for (const row of existing) {
    byDate.set(row.date, row.value);
  }

  for (const row of incoming) {
    byDate.set(row.date, row.value);
  }

  return [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
}

async function main() {
  const today = new Date();
  const todayUtc = toIsoDay(today);
  const recentStart = toIsoDay(new Date(today.getTime() - RECENT_DAYS * DAY_IN_MS));
  const folder = sourceDir('yahoo');
  const summary = [];

  for (const series of SERIES) {
    const file = join(folder, `${series.code}.csv`);
    const existing = await readSeries(file);
    const startDate = existing.length === 0 ? series.firstDate : recentStart;
    const incoming = await fetchSeriesRows(series.symbol, startDate, today.getTime(), todayUtc);

    if (incoming.length === 0) {
      throw new Error(`Yahoo Finance returned no rows for ${series.code} (${series.symbol})`);
    }

    const merged = mergeByDate(existing, incoming);
    await writeSeries(file, merged);
    summary.push(`${series.code} ${merged.length} days`);
  }

  console.log(`yahoo: ${summary.join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
