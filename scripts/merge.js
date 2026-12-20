// Keep observations in units per USD. Later daily feeds win on shared dates.
import { join } from 'node:path';
import { RETIRED, validDate } from '../scrapers/validity.js';
import { acceptReference } from '../scrapers/frankfurter.js';
import { DATA_DIR, listSeries, readSeries, roundRate, sourceDir, writeFileAtomic } from '../scrapers/lib.js';

const UNOFFICIAL_SOURCES = new Set(['frankfurter', 'coinmetrics']);
const BREAKS = {
  SYP: { date: '2026-01-01', reason: 'redenomination', oldUnitsPerNewUnit: 100 },
  IRR: { date: '2026-01-09', reason: 'reference-change' },
  YER: { date: '2024-03-02', reason: 'reference-change' },
  IQD: { date: '1971-08-01', reason: 'unresolved-scale-change' },
  LRD: { date: '1974-07-01', reason: 'unresolved-scale-change' },
  ZMW: { date: '1972-01-01', reason: 'unresolved-scale-change' },
};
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

export function mergeSeries(inputs, today, code) {
  const monthly = new Map();
  const daily = new Map();
  const crypto = kindOf(code) === 'crypto';

  for (const [key, source] of Object.entries(FOLDERS)) {
    if (crypto !== (key === 'coinmetrics')) {
      continue;
    }

    for (const row of inputs[key] ?? []) {
      if (row.date > today || !validDate(code, row.date)) {
        continue;
      }

      if (key === 'frankfurter' && !acceptReference(code, row.date, row.value)) {
        continue;
      }

      // The BIS backcast uses new leones under SLL. Restore old leones
      // using the 2022 conversion before joining the old-unit daily series.
      const value = code === 'SLL' && key === 'bisMonthly' ? roundRate(row.value * 1000) : row.value;
      const target = source.endsWith('-monthly') ? monthly : daily;
      target.set(row.date, { date: row.date, value, source });
    }
  }

  const rows = [...daily.values()].sort((a, b) => a.date.localeCompare(b.date));
  const firstMonth = rows[0]?.date.slice(0, 7);
  const older = [...monthly.values()]
    .filter((row) => !firstMonth || row.date.slice(0, 7) < firstMonth)
    .sort((a, b) => a.date.localeCompare(b.date));

  return [...older, ...rows];
}

const FOLDERS = {
  worldbankMonthly: 'worldbank-monthly',
  imfMonthly: 'imf-monthly',
  bisMonthly: 'bis-monthly',
  frankfurter: 'frankfurter',
  coinmetrics: 'coinmetrics',
  imfDaily: 'imf-daily',
  ecb: 'ecb',
  bisDaily: 'bis-daily',
};

export function describe(code, rows) {
  const latest = rows.at(-1);

  return {
    code,
    name: nameOf(code),
    kind: kindOf(code),
    ...(RETIRED.has(code) ? { retiredFrom: RETIRED.get(code) } : {}),
    ...(BREAKS[code] ? { breaks: [BREAKS[code]] } : {}),
    observations: rows.length,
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
  const codes = new Set();

  for (const folder of Object.values(FOLDERS)) {
    for (const code of await listSeries(sourceDir(folder))) {
      codes.add(code);
    }
  }

  const ratesDir = join(DATA_DIR, 'rates');
  const currencies = [];

  for (const code of [...codes].sort()) {
    const inputs = {};

    for (const [key, folder] of Object.entries(FOLDERS)) {
      inputs[key] = await readSeries(join(sourceDir(folder), `${code}.csv`));
    }

    const rows = mergeSeries(inputs, today, code);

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
