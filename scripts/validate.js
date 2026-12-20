import { validDate as withinLifetime, RETIRED } from '../scrapers/validity.js';
import { acceptReference } from '../scrapers/frankfurter.js';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CSV_HEADER = 'date,value,source';
const VALID_KINDS = new Set(['fiat', 'retired', 'metal', 'crypto', 'sdr']);
const CRYPTO_CODES = new Set(['BTC', 'ETH']);
const CRYPTO_SOURCE = 'coinmetrics';
const FRANKFURTER_MIGRATION_DAYS = 7;
const MAX_DAILY_RATIO = 10;
const UNOFFICIAL_BASELINE_SOURCES = new Set(['market', 'yahoo']);
const DAY_MS = 24 * 60 * 60 * 1000;

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dayDifference(earlier, later) {
  return Math.round((Date.parse(`${later}T00:00:00.000Z`) - Date.parse(`${earlier}T00:00:00.000Z`)) / DAY_MS);
}

function relativeRatio(left, right) {
  return Math.max(left / right, right / left);
}

function sourceMap(sources) {
  return new Map(Array.isArray(sources) ? sources.map((source) => [source?.id, source]) : []);
}

export function parseRateCsv(code, content) {
  const lines = content.split(/\r?\n/);

  if (lines.at(-1) === '') {
    lines.pop();
  }

  if (lines[0] !== CSV_HEADER) {
    throw new Error(`${code}.csv: expected ${CSV_HEADER} header`);
  }

  if (lines.length === 1) {
    throw new Error(`${code}.csv: series has no rate rows`);
  }

  const rows = [];
  let previousDate = null;
  const errors = [];

  for (const [index, line] of lines.slice(1).entries()) {
    const lineNumber = index + 2;
    const fields = line.split(',');

    if (fields.length !== 3) {
      errors.push(`${code}.csv:${lineNumber}: expected three CSV fields`);
      continue;
    }

    const [date, rawValue, source] = fields;
    const value = Number(rawValue);

    const isValid = validDate(date);

    if (!isValid) {
      errors.push(`${code}.csv:${lineNumber}: invalid date ${JSON.stringify(date)}`);
    }

    if (rawValue.trim() === '' || !Number.isFinite(value) || value <= 0) {
      errors.push(`${code}.csv:${lineNumber}: value must be positive finite`);
    }

    if (source.trim() === '') {
      errors.push(`${code}.csv:${lineNumber}: source must not be empty`);
    }

    if (isValid && previousDate !== null && date <= previousDate) {
      const kind = date === previousDate ? 'duplicate date' : 'out of order date';
      errors.push(`${code}.csv:${lineNumber}: ${kind} ${date}`);
    }

    if (isValid) {
      previousDate = date;
    }

    rows.push({ date, value, source });
  }

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }

  return rows;
}

export function validateSourceRegistry(sources) {
  const errors = [];

  if (!Array.isArray(sources)) {
    return ['sources.json: expected an array'];
  }

  const ids = new Set();

  for (const [index, source] of sources.entries()) {
    const label = `sources.json:${index + 1}`;

    if (source === null || typeof source !== 'object' || Array.isArray(source)) {
      errors.push(`${label}: expected a source object`);
      continue;
    }

    if (typeof source.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(source.id)) {
      errors.push(`${label}: invalid source id`);
    } else if (ids.has(source.id)) {
      errors.push(`${label}: duplicate source id ${source.id}`);
    } else {
      ids.add(source.id);
    }

    if (typeof source.name !== 'string' || source.name.trim() === '') {
      errors.push(`${label}: name must not be empty`);
    }

    let validUrl = false;

    try {
      validUrl = new URL(source.url).protocol === 'https:';
    } catch {
      validUrl = false;
    }

    if (!validUrl) {
      errors.push(`${label}: url must be an https URL`);
    }

    if (typeof source.official !== 'boolean') {
      errors.push(`${label}: official must be boolean`);
    }

    if (source.frequency !== 'daily' && source.frequency !== 'monthly') {
      errors.push(`${label}: frequency must be daily or monthly`);
    }
  }

  const coinmetrics = sources.find((source) => source?.id === CRYPTO_SOURCE);

  if (coinmetrics && coinmetrics.official !== false) {
    errors.push('sources.json: coinmetrics must be marked unofficial');
  }

  if (sources.some((source) => source?.id === 'frankfurter' && source.official !== false)) {
    errors.push('sources.json: Frankfurter calculations must be marked unofficial');
  }

  return errors;
}

function validateHistory(code, rows, errors) {
  let previous;

  for (const row of rows) {
    if (!withinLifetime(code, row.date) || (row.source === 'frankfurter' && !acceptReference(code, row.date, row.value))) {
      errors.push(`${code}: invalid unit or lifetime on ${row.date}`);
      break;
    }

    // Revisions inside the rolling import window can predate the latest Git observation.
    if (previous && row.source === 'frankfurter' && previous.source === 'frankfurter'
        && row.date >= '2024-03-02' && relativeRatio(previous.value, row.value) >= 2) {
      const syrianConversion = code === 'SYP' && previous.date < '2026-01-01' && row.date === '2026-01-07'
        && previous.value / row.value > 80 && previous.value / row.value < 120;
      const iranianRateChange = code === 'IRR' && row.date === '2026-01-09'
        && row.value / previous.value > 10 && row.value / previous.value < 16;

      if (!syrianConversion && !iranianRateChange) {
        errors.push(`${code}: unexplained reference change on ${row.date}`);
      }
    }

    previous = row;
  }
}

function validateCatalogueEntry(currency, rows, sourcesById, errors) {
  const label = `catalogue ${currency.code}`;
  const latest = rows.at(-1);
  const expectedSources = [...new Set(rows.map((row) => row.source))];
  const latestSource = sourcesById.get(latest.source);

  if (typeof currency.name !== 'string' || currency.name.trim() === '') {
    errors.push(`${label}: name must not be empty`);
  }

  if (!VALID_KINDS.has(currency.kind)) {
    errors.push(`${label}: invalid kind ${String(currency.kind)}`);
  }

  if (currency.observations !== undefined && rows.length !== currency.observations) {
    errors.push(`${label}: observation count does not match CSV`);
  }

  if (currency.start !== rows[0].date) {
    errors.push(`${label}: start does not match CSV`);
  }

  if (currency.end !== latest.date) {
    errors.push(`${label}: end does not match CSV`);
  }

  if (currency.latest === null || typeof currency.latest !== 'object') {
    errors.push(`${label}: latest must be an object`);
  } else {
    if (currency.latest.date !== latest.date) {
      errors.push(`${label}: latest.date does not match CSV`);
    }

    if (currency.latest.value !== latest.value) {
      errors.push(`${label}: latest.value does not match CSV`);
    }

    if (currency.latest.source !== latest.source) {
      errors.push(`${label}: latest.source does not match CSV`);
    }
  }

  if (latestSource && currency.frequency !== latestSource.frequency) {
    errors.push(`${label}: frequency does not match latest source`);
  }

  if (!Array.isArray(currency.sources)
      || currency.sources.length !== expectedSources.length
      || currency.sources.some((source, index) => source !== expectedSources[index])) {
    errors.push(`${label}: sources do not match CSV row order`);
  }

  if (latestSource && currency.official !== latestSource.official) {
    errors.push(`${label}: official does not match latest source`);
  }

  if (CRYPTO_CODES.has(currency.code) && currency.kind !== 'crypto') {
    errors.push(`${label}: ${currency.code} must have kind crypto`);
  }

  if (currency.kind === 'crypto') {
    for (const row of rows) {
      if (row.source !== CRYPTO_SOURCE) {
        errors.push(`${label}: unsafe crypto source ${row.source} on ${row.date}`);
      }
    }
  }
}

function validateBaseline(currentByCode, rowsByCode, baselineCurrencies, sourcesById, errors) {
  if (baselineCurrencies === undefined || baselineCurrencies === null) {
    return;
  }

  if (!Array.isArray(baselineCurrencies)) {
    errors.push('git HEAD catalogue: expected an array');
    return;
  }

  const seen = new Set();

  for (const baseline of baselineCurrencies) {
    if (!baseline || typeof baseline.code !== 'string' || seen.has(baseline.code)) {
      errors.push('git HEAD catalogue: missing or duplicate currency code');
      continue;
    }

    seen.add(baseline.code);
    const current = currentByCode.get(baseline.code);
    const rows = rowsByCode.get(baseline.code);

    if (!current || !rows) {
      errors.push(`dropped baseline series ${baseline.code}`);
      continue;
    }

    if (!validDate(baseline.end) || !Number.isFinite(baseline.latest?.value) || baseline.latest.value <= 0) {
      errors.push(`git HEAD catalogue ${baseline.code}: invalid end-date baseline`);
      continue;
    }

    if (baseline.observations && rows.length < baseline.observations * 0.99) {
      errors.push(`${baseline.code}: lost more than 1% of the previous series`);
    }

    if (baseline.observations && current.start > baseline.start && baseline.kind !== 'retired' && current.kind !== 'retired'
        && !UNOFFICIAL_BASELINE_SOURCES.has(baseline.latest.source)) {
      errors.push(`${baseline.code}: oldest observation moved from ${baseline.start} to ${current.start}`);
    }

    if (current.end >= baseline.end) {
      validateNewDailyContinuity(baseline, rows, sourcesById, errors);
      continue;
    }

    const regressionDays = dayDifference(current.end, baseline.end);
    const frankfurterMigration = current.latest?.source === 'frankfurter'
      && UNOFFICIAL_BASELINE_SOURCES.has(baseline.latest?.source)
      && regressionDays <= FRANKFURTER_MIGRATION_DAYS;

    if (current.kind !== 'retired' && !frankfurterMigration) {
      errors.push(`${baseline.code}: end date regressed by ${regressionDays} days from ${baseline.end} to ${current.end}`);
    }
  }
}

function validateNewDailyContinuity(baseline, rows, sourcesById, errors) {
  let previous = { date: baseline.end, value: baseline.latest.value };
  let hasComparedDailyRow = false;

  for (const row of rows) {
    if (row.date < baseline.end || sourcesById.get(row.source)?.frequency !== 'daily') {
      continue;
    }

    const gap = dayDifference(previous.date, row.date);

    if (!hasComparedDailyRow || gap <= FRANKFURTER_MIGRATION_DAYS) {
      const ratio = relativeRatio(previous.value, row.value);
      const sypRedenomination = !hasComparedDailyRow
        && baseline.code === 'SYP'
        && baseline.latest.source === 'market'
        && row.source === 'frankfurter'
        && row.date === baseline.end
        && row.date > '2026-01-07'
        && ratio >= 50
        && ratio <= 150;

      if (ratio >= MAX_DAILY_RATIO && !sypRedenomination) {
        errors.push(`${baseline.code}: daily jump ${ratio.toFixed(2)}x from ${previous.date} (${previous.value}) to ${row.date} (${row.value})`);
      }
    }

    previous = row;
    hasComparedDailyRow = true;
  }
}

export function validateSnapshot({ rates, currencies, sources, baselineCurrencies, today = new Date().toISOString().slice(0, 10) }) {
  const errors = validateSourceRegistry(sources);
  const sourcesById = sourceMap(sources);
  const ratesMap = rates instanceof Map ? rates : new Map(Object.entries(rates ?? {}));
  const currencyList = Array.isArray(currencies) ? currencies : [];
  const currentByCode = new Map();
  const rowsByCode = new Map();
  let rowCount = 0;

  if (!Array.isArray(currencies)) {
    errors.push('data/currencies.json: expected an array');
  }

  if (!validDate(today)) {
    errors.push(`validation date is invalid: ${String(today)}`);
  }

  for (const currency of currencyList) {
    if (!currency || typeof currency.code !== 'string' || !/^[A-Z0-9]{3}$/.test(currency.code)) {
      errors.push('data/currencies.json: invalid currency code');
      continue;
    }

    if (currentByCode.has(currency.code)) {
      errors.push(`data/currencies.json: duplicate code ${currency.code}`);
    } else {
      currentByCode.set(currency.code, currency);
    }
  }

  if (ratesMap.size === 0 || currencyList.length === 0) {
    errors.push('Empty rates or catalogue');
  }

  for (const [code, content] of ratesMap) {
    if (!/^[A-Z0-9]{3}$/.test(code)) {
      errors.push(`data/rates: invalid filename code ${code}`);
      continue;
    }

    let rows;

    try {
      rows = parseRateCsv(code, content);
    } catch (error) {
      errors.push(error.message);
      continue;
    }

    validateHistory(code, rows, errors);

    if (RETIRED.has(code) && (currentByCode.get(code)?.kind !== 'retired' || currentByCode.get(code)?.retiredFrom !== RETIRED.get(code))) {
      errors.push(`${code}: missing retirement metadata`);
    }

    rowCount += rows.length;
    rowsByCode.set(code, rows);

    for (const row of rows) {
      if (row.date > today) {
        errors.push(`${code}.csv: future date ${row.date} is after ${today}`);
      }

      if (!sourcesById.has(row.source)) {
        errors.push(`${code}.csv: unknown source ${row.source} on ${row.date}`);
      }
    }

    if (!currentByCode.has(code)) {
      errors.push(`${code}.csv: missing catalogue entry`);
      continue;
    }

    validateCatalogueEntry(currentByCode.get(code), rows, sourcesById, errors);
  }

  for (const code of currentByCode.keys()) {
    if (!ratesMap.has(code)) {
      errors.push(`catalogue ${code}: missing rates CSV`);
    }
  }

  validateBaseline(currentByCode, rowsByCode, baselineCurrencies, sourcesById, errors);

  return {
    errors,
    totals: {
      series: ratesMap.size,
      rows: rowCount,
      catalogue: currencyList.length,
      sources: Array.isArray(sources) ? sources.length : 0,
    },
  };
}

function readBaselineCatalogue(root) {
  try {
    return execFileSync('git', ['show', 'HEAD:data/currencies.json'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const stderr = error.stderr?.toString().trim();
    throw new Error(`cannot read git HEAD:data/currencies.json${stderr ? `: ${stderr}` : ''}`);
  }
}

export async function main({ root = process.cwd(), snapshotOnly = false } = {}) {
  const ratesDir = join(root, 'data', 'rates');
  const rateFiles = (await readdir(ratesDir)).filter((name) => name.endsWith('.csv')).sort();
  const rates = new Map();

  for (const filename of rateFiles) {
    const code = filename.slice(0, -4);
    rates.set(code, await readFile(join(ratesDir, filename), 'utf8'));
  }

  const [currenciesText, sourcesText, baselineText] = await Promise.all([
    readFile(join(root, 'data', 'currencies.json'), 'utf8'),
    readFile(join(root, 'data', 'sources.json'), 'utf8'),
    snapshotOnly ? Promise.resolve(null) : Promise.resolve(readBaselineCatalogue(root)),
  ]);
  const result = validateSnapshot({
    rates,
    currencies: JSON.parse(currenciesText),
    sources: JSON.parse(sourcesText),
    baselineCurrencies: baselineText === null ? null : JSON.parse(baselineText),
  });

  if (!snapshotOnly) {
    const today = new Date().toISOString().slice(0, 10);

    for (const item of JSON.parse(currenciesText)) {
      const limit = item.kind === 'crypto' ? 4 : 14;

      if (item.kind !== 'retired' && dayDifference(item.end, today) > limit) {
        result.errors.push(`${item.code}: last observation ${item.end} exceeds ${limit} days`);
      }
    }
  }

  if (result.errors.length > 0) {
    console.error(`validate: failed with ${result.errors.length} error(s)`);

    for (const error of result.errors) {
      console.error(`- ${error}`);
    }

    process.exitCode = 1;
    return result;
  }

  console.log(`validate: ${result.totals.series} series, ${result.totals.rows} rows, ${result.totals.sources} sources`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);

  if (args.some((argument) => argument !== '--snapshot')) {
    console.error('validate: usage: node scripts/validate.js [--snapshot]');
    process.exitCode = 2;
  } else {
    main({ snapshotOnly: args.includes('--snapshot') }).catch((error) => {
      console.error(`validate: ${error.message}`);
      process.exitCode = 1;
    });
  }
}
