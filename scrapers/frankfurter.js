import { validDate } from './validity.js';
import { join } from 'node:path';
import { fetchText, readSeries, sourceDir, writeSeries } from './lib.js';

const API = 'https://api.frankfurter.dev/v2/rates';
const ACTIVE = new Set((
  'AFN AMD AOA ARS AWG AZN BAM BBD BDT BHD BIF BMD BOB BSD BTN BWP BYN BZD CDF CRC CUP CVE DJF DOP EGP ERN ETB FJD FKP ' +
  'GEL GHS GIP GMD GNF GTQ GYD HNL HTG IQD IRR JMD JOD KES KGS KHR KMF KPW KYD KZT LAK LBP LRD LSL LYD MAD MDL ' +
  'MGA MKD MMK MNT MOP MRU MVR MWK MZN NAD NGN NIO NPR PAB PGK PKR PYG RSD RWF SBD SCR SDG SHP SLE SOS SRD SSP STN SVC ' +
  'SYP SZL TJS TMT TND TOP TZS UGX UZS VES VND VUV WST XAF XAG XAU XCD XCG XOF XPF YER ZMW ZWG'
).split(' '));
const HISTORY = ['CUC', 'SLL', 'ZWL', 'ANG', 'SYP', 'SSP', 'STD', 'MRO'];
const GAPS = ['AFN', 'BHD', 'GNF', 'IRR', 'KZT', 'NPR', 'PKR', 'SDG', 'SVC', 'TND', 'SLE', 'MRU', 'STN'];
const FIRST = '2024-03-02';
const RECENT = new Set(['ARS', 'BAM', 'MKD', 'RSD']);

export function acceptReference(code, date, value) {
  if (!validDate(code, date)) {
    return false;
  }

  if (RECENT.has(code) && date < '2026-11-01') {
    return false;
  }

  if (code === 'SYP' && date >= '2026-01-01') {
    // The first six days include old pounds and even a blend of both denominations.
    return date >= '2026-01-07' && value < 1000;
  }

  if (code === 'ZWL') {
    return date >= '2020-01-01';
  }

  if (code === 'STD' && date < '2001-06-01') {
    return false;
  }

  return true;
}

export function ingest(text, series, from, to, codes) {
  const [header, ...lines] = text.trim().split(/\r?\n/);

  if (header !== 'date,base,quote,rate' || !lines.length) {
    throw new Error('Invalid Frankfurter CSV');
  }

  for (const line of lines) {
    const [date, base, code, raw, extra] = line.split(',');

    if (!codes.has(code)) {
      continue;
    }

    const value = Number(raw);

    if (base !== 'USD' || extra !== undefined || !Number.isFinite(value) || value <= 0 ||
        !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error(`Malformed Frankfurter observation for ${code} on ${date}`);
    }

    // Range responses can also contain the prior business day's close.
    if (date < from || date > to || !acceptReference(code, date, value)) {
      continue;
    }

    const rows = series.get(code) ?? new Map();

    if (rows.has(date) && rows.get(date) !== value) {
      throw new Error(`Conflicting ${code} rates for ${date}`);
    }

    rows.set(date, value);
    series.set(code, rows);
  }
}

export function checkContributors(snapshot, series, today) {
  const oldest = new Date(Date.parse(today) - 7 * 86400000).toISOString().slice(0, 10);
  let checked = 0;

  for (const { quote, providers = [] } of snapshot) {
    const rows = series.get(quote);

    if (!rows) {
      continue;
    }

    const comparisons = providers.filter((p) => !p.excluded && p.date >= oldest && p.date <= today && rows.has(p.date));

    if (!comparisons.length) {
      continue;
    }

    const matches = comparisons.filter((p) => Math.abs(rows.get(p.date) / p.rate - 1) < 0.2);

    if (matches.length * 2 < comparisons.length) {
      throw new Error(`${quote} diverges from institutional references on matching dates`);
    }

    checked += 1;
  }

  if (checked < 60) {
    throw new Error(`Too few comparable institutional references (${checked})`);
  }

  console.log(`Frankfurter reference checks passed for ${checked} currencies`);
}

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const folder = sourceDir('frankfurter');
  const series = new Map();
  const existing = new Map();

  for (const code of [...new Set([...ACTIVE, ...HISTORY])]) {
    const rows = await readSeries(join(folder, `${code}.csv`));
    existing.set(code, rows);
  }

  const full = process.argv.includes('--full') || today.endsWith('-01')
    || [...existing].some(([code, rows]) => !RECENT.has(code) && !rows.length);
  const earliestEnd = [...ACTIVE].map((code) => existing.get(code).at(-1)?.date ?? (RECENT.has(code) ? '2026-11-01' : FIRST)).sort()[0];
  const refresh = new Date(Date.parse(earliestEnd) - 45 * 86400000).toISOString().slice(0, 10);
  const start = full || refresh < FIRST ? FIRST : refresh;

  if (full) {
    for (const [from, codes] of [['1991-02-19', ['XAG', 'XAU']], ['1994-01-01', HISTORY], ['2017-12-01', GAPS]]) {
      const url = `${API}.csv?base=USD&from=${from}&to=2024-03-01&quotes=${codes.join(',')}`;
      ingest(await fetchText(url), series, from, '2024-03-01', new Set(codes));
    }
  }

  ingest(await fetchText(`${API}.csv?base=USD&from=${start}&to=${today}`), series, start, today, new Set([...ACTIVE, 'ANG', 'ZWL']));
  const snapshot = await fetchText(`${API}?base=USD&date=${today}&expand=providers`);
  checkContributors(JSON.parse(snapshot), series, today);

  for (const code of ACTIVE) {
    const rows = series.get(code);
    const last = rows && [...rows.keys()].sort().at(-1);

    if (!last || Date.parse(today) - Date.parse(last) > 10 * 86400000) {
      throw new Error(`Missing or stale Frankfurter series for ${code}`);
    }
  }

  for (const [code, old] of existing) {
    const rows = series.get(code) ?? new Map();

    for (const { date, value } of old) {
      if (!rows.has(date) && acceptReference(code, date, value)) {
        rows.set(date, value);
      }
    }

    if (!rows.size) {
      throw new Error(`No Frankfurter data for ${code}`);
    }

    await writeSeries(join(folder, `${code}.csv`), [...rows].map(([date, value]) => ({ date, value })));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
