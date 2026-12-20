// Builds data/rates/<CODE>.csv (one series per currency, units per 1 USD) and data/currencies.json from the raw
// series under data/sources/. Official daily priority on a date: BIS daily, then ECB, then Coin Metrics (crypto).
// When no official source has published a daily value in the last 30 days, unofficial daily feeds fill dates after
// the last official daily value (market wins over Yahoo Finance futures on shared dates). Monthly averages cover the
// years before the first daily value: BIS monthly, then IMF monthly, then World Bank Pink Sheet monthly.
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { EURO_LEGACY } from '../scrapers/bis.js';
import { DATA_DIR, listSeries, readSeries, sourceDir, writeFileAtomic } from '../scrapers/lib.js';

const STALE_DAYS = 30;
const UNOFFICIAL_SOURCES = new Set(['market', 'yahoo']);
const RETIRED = new Set([
  ...EURO_LEGACY.map((legacy) => legacy.code),
  'BYR', 'MRO', 'SLL', 'STD', 'VEF', 'ZWL', 'ZMK', 'GHC', 'MZM', 'ROL', 'TRL', 'SRG', 'VEB', 'AZM', 'TMM', 'CSD', 'YUM',
]);
const KINDS = { XAU: 'metal', XAG: 'metal', BTC: 'crypto', ETH: 'crypto', XDR: 'sdr' };
const NAMES = { XAU: 'Gold (troy ounce)', XAG: 'Silver (troy ounce)', BTC: 'Bitcoin', ETH: 'Ethereum', XDR: 'IMF Special Drawing Right' };
const englishNames = new Intl.DisplayNames('en', { type: 'currency' });

export function kindOf(code) {
  if (KINDS[code]) {
    return KINDS[code];
  }

  return RETIRED.has(code) ? 'retired' : 'fiat';
}

export function nameOf(code) {
  return NAMES[code] ?? englishNames.of(code) ?? code;
}

function daysBefore(date, days) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - days);
  return day.toISOString().slice(0, 10);
}

export function mergeSeries(
  {
    bisDaily = [],
    ecb = [],
    coinmetrics = [],
    bisMonthly = [],
    imfMonthly = [],
    worldbankMonthly = [],
    yahoo = [],
    market = [],
  },
  today,
) {
  const daily = new Map();

  for (const row of coinmetrics) {
    daily.set(row.date, { ...row, source: 'coinmetrics' });
  }

  for (const row of ecb) {
    daily.set(row.date, { ...row, source: 'ecb' });
  }

  for (const row of bisDaily) {
    daily.set(row.date, { ...row, source: 'bis-daily' });
  }

  const officialDates = [...daily.keys()].sort();
  const lastOfficial = officialDates.at(-1);
  const officialIsCurrent = lastOfficial && lastOfficial >= daysBefore(today, STALE_DAYS);

  if (!officialIsCurrent) {
    for (const row of yahoo) {
      if (!lastOfficial || row.date > lastOfficial) {
        daily.set(row.date, { ...row, source: 'yahoo' });
      }
    }

    for (const row of market) {
      if (!lastOfficial || row.date > lastOfficial) {
        daily.set(row.date, { ...row, source: 'market' });
      }
    }
  }

  const rows = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  const firstDaily = rows[0]?.date;
  const monthlyByDate = new Map();

  for (const row of worldbankMonthly) {
    monthlyByDate.set(row.date, { ...row, source: 'worldbank-monthly' });
  }

  for (const row of imfMonthly) {
    monthlyByDate.set(row.date, { ...row, source: 'imf-monthly' });
  }

  for (const row of bisMonthly) {
    monthlyByDate.set(row.date, { ...row, source: 'bis-monthly' });
  }

  const monthly = [...monthlyByDate.values()]
    .filter((row) => !firstDaily || row.date < firstDaily)
    .sort((a, b) => a.date.localeCompare(b.date));

  return [...monthly, ...rows];
}

export function describe(code, rows) {
  const latest = rows.at(-1);

  return {
    code,
    name: nameOf(code),
    kind: kindOf(code),
    start: rows[0].date,
    end: latest.date,
    latest: { date: latest.date, value: latest.value, source: latest.source },
    frequency: latest.source.endsWith('-monthly') ? 'monthly' : 'daily',
    sources: [...new Set(rows.map((row) => row.source))],
    official: !UNOFFICIAL_SOURCES.has(latest.source),
  };
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const folders = {
    bisDaily: 'bis-daily',
    ecb: 'ecb',
    coinmetrics: 'coinmetrics',
    bisMonthly: 'bis-monthly',
    imfMonthly: 'imf-monthly',
    worldbankMonthly: 'worldbank-monthly',
    yahoo: 'yahoo',
    market: 'market',
  };
  const codes = new Set();

  for (const folder of Object.values(folders)) {
    for (const code of await listSeries(sourceDir(folder))) {
      codes.add(code);
    }
  }

  const ratesDir = join(DATA_DIR, 'rates');
  await rm(ratesDir, { recursive: true, force: true });
  const currencies = [];

  for (const code of [...codes].sort()) {
    const inputs = {};

    for (const [key, folder] of Object.entries(folders)) {
      inputs[key] = await readSeries(join(sourceDir(folder), `${code}.csv`));
    }

    // The market feed lists every ISO code; a code with no official history at all is kept only for metals,
    // crypto, and the SDR, so the list holds currencies a reputable source has published.
    const hasOfficial = inputs.bisDaily.length
      + inputs.ecb.length
      + inputs.coinmetrics.length
      + inputs.bisMonthly.length
      + inputs.imfMonthly.length
      + inputs.worldbankMonthly.length > 0;

    if (!hasOfficial && kindOf(code) === 'fiat' && !Intl.supportedValuesOf('currency').includes(code)) {
      continue;
    }

    const rows = mergeSeries(inputs, today);

    if (rows.length === 0) {
      continue;
    }

    const body = rows.map((row) => `${row.date},${row.value},${row.source}`).join('\n');
    await writeFileAtomic(join(ratesDir, `${code}.csv`), `date,value,source\n${body}\n`);
    currencies.push(describe(code, rows));
  }

  await writeFileAtomic(join(DATA_DIR, 'currencies.json'), `${JSON.stringify(currencies, null, 2)}\n`);
  const unofficial = currencies.filter((currency) => !currency.official).length;
  console.log(`merge: ${currencies.length} currencies, ${unofficial} with an unofficial latest value`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
