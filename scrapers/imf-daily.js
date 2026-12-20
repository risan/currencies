import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA_DIR, fetchText, readSeries, roundRate, sourceDir, writeSeries } from './lib.js';

const BASE_URL = 'https://www.imf.org/external/np/fin/data/rms_mth.aspx';
const MIN_MONTH = '2026-11';
const MIN_DATE = `${MIN_MONTH}-01`;
const EXCLUDED_CURRENCIES = new Set(['IRR', 'KPW', 'SYP']);

const REPRESENTATIVE_CURRENCIES = new Map([
  ['Chinese yuan', { code: 'CNY', quote: 'currency-per-usd' }],
  ['Euro (1)', { code: 'EUR', quote: 'usd-per-currency' }],
  ['Japanese yen', { code: 'JPY', quote: 'currency-per-usd' }],
  ['U.K. pound (1)', { code: 'GBP', quote: 'usd-per-currency' }],
  ['U.S. dollar', { code: 'USD', quote: 'currency-per-usd' }],
  ['Algerian dinar', { code: 'DZD', quote: 'currency-per-usd' }],
  ['Australian dollar (1)', { code: 'AUD', quote: 'usd-per-currency' }],
  ['Botswana pula (1)', { code: 'BWP', quote: 'usd-per-currency' }],
  ['Brazilian real', { code: 'BRL', quote: 'currency-per-usd' }],
  ['Brunei dollar', { code: 'BND', quote: 'currency-per-usd' }],
  ['Canadian dollar', { code: 'CAD', quote: 'currency-per-usd' }],
  ['Chilean peso', { code: 'CLP', quote: 'currency-per-usd' }],
  ['Czech koruna', { code: 'CZK', quote: 'currency-per-usd' }],
  ['Danish krone', { code: 'DKK', quote: 'currency-per-usd' }],
  ['Indian rupee', { code: 'INR', quote: 'currency-per-usd' }],
  ['Israeli New Shekel', { code: 'ILS', quote: 'currency-per-usd' }],
  ['Korean won', { code: 'KRW', quote: 'currency-per-usd' }],
  ['Kuwaiti dinar', { code: 'KWD', quote: 'currency-per-usd' }],
  ['Malaysian ringgit', { code: 'MYR', quote: 'currency-per-usd' }],
  ['Mauritian rupee', { code: 'MUR', quote: 'currency-per-usd' }],
  ['Mexican peso', { code: 'MXN', quote: 'currency-per-usd' }],
  ['New Zealand dollar (1)', { code: 'NZD', quote: 'usd-per-currency' }],
  ['Norwegian krone', { code: 'NOK', quote: 'currency-per-usd' }],
  ['Omani rial', { code: 'OMR', quote: 'currency-per-usd' }],
  ['Peruvian sol', { code: 'PEN', quote: 'currency-per-usd' }],
  ['Philippine peso', { code: 'PHP', quote: 'currency-per-usd' }],
  ['Polish zloty', { code: 'PLN', quote: 'currency-per-usd' }],
  ['Qatari riyal', { code: 'QAR', quote: 'currency-per-usd' }],
  ['Saudi Arabian riyal', { code: 'SAR', quote: 'currency-per-usd' }],
  ['Singapore dollar', { code: 'SGD', quote: 'currency-per-usd' }],
  ['Swedish krona', { code: 'SEK', quote: 'currency-per-usd' }],
  ['Swiss franc', { code: 'CHF', quote: 'currency-per-usd' }],
  ['Thai baht', { code: 'THB', quote: 'currency-per-usd' }],
  ['Trinidadian dollar', { code: 'TTD', quote: 'currency-per-usd' }],
  ['U.A.E. dirham', { code: 'AED', quote: 'currency-per-usd' }],
  ['Uruguayan peso', { code: 'UYU', quote: 'currency-per-usd' }],
]);

const MONTHS = new Map([
  ['January', 1],
  ['February', 2],
  ['March', 3],
  ['April', 4],
  ['May', 5],
  ['June', 6],
  ['July', 7],
  ['August', 8],
  ['September', 9],
  ['October', 10],
  ['November', 11],
  ['December', 12],
]);

function cellText(html) {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDateHeader(value) {
  const match = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(value);

  if (!match) {
    return null;
  }

  const month = MONTHS.get(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);

  if (!month) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function reportTables(html) {
  return [...html.matchAll(/<table\b[^>]*class=["'][^"']*\btighter\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/gi)]
    .map((table) => {
      const rows = [...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
        [...row[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)\s*>/gi)].map((cell) => cellText(cell[1])),
      );
      const header = rows.find((row) => row[0]?.toLowerCase() === 'currency');

      if (!header) {
        return null;
      }

      const dates = header.slice(1).map(parseDateHeader);

      if (dates.length === 0 || dates.some((date) => !date)) {
        return null;
      }

      const headerIndex = rows.indexOf(header);

      return { dates, rows: rows.slice(headerIndex + 1) };
    })
    .filter(Boolean);
}

function validRate(cell) {
  if (!cell || cell.toUpperCase() === 'NA') {
    return null;
  }

  const value = Number(cell.replaceAll(',', ''));

  return Number.isFinite(value) && value > 0 ? value : null;
}

function sortedSeries(byCode) {
  return new Map(
    [...byCode].map(([code, byDate]) => [
      code,
      [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date)),
    ]),
  );
}

export function parseRepresentativeRates(html, activeCodes) {
  const byCode = new Map();

  for (const table of reportTables(html)) {
    for (const row of table.rows) {
      const mapping = REPRESENTATIVE_CURRENCIES.get(row[0]);

      if (!mapping || mapping.code === 'USD' || EXCLUDED_CURRENCIES.has(mapping.code) || !activeCodes.has(mapping.code)) {
        continue;
      }

      const byDate = byCode.get(mapping.code) ?? new Map();

      for (const [index, date] of table.dates.entries()) {
        const rawRate = validRate(row[index + 1]);

        if (date < MIN_DATE || rawRate === null) {
          continue;
        }

        const value = mapping.quote === 'usd-per-currency' ? roundRate(1 / rawRate) : roundRate(rawRate);
        byDate.set(date, value);
      }

      if (byDate.size > 0) {
        byCode.set(mapping.code, byDate);
      }
    }
  }

  return sortedSeries(byCode);
}

export function parseSdrUsdRates(html) {
  const byDate = new Map();

  for (const table of reportTables(html)) {
    for (const row of table.rows) {
      if (row[0] !== 'U.S. dollar') {
        continue;
      }

      for (const [index, date] of table.dates.entries()) {
        const sdrsPerUsd = validRate(row[index + 1]);

        if (date >= MIN_DATE && sdrsPerUsd !== null) {
          byDate.set(date, roundRate(sdrsPerUsd));
        }
      }
    }
  }

  return [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

export function monthsToFetch(currentDate = new Date()) {
  const date = currentDate instanceof Date ? currentDate : new Date(currentDate);

  if (!Number.isFinite(date.getTime())) {
    throw new Error('Invalid current date for IMF refresh');
  }

  const currentMonth = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

  if (currentMonth < MIN_MONTH) {
    return [];
  }

  const [year, month] = currentMonth.split('-').map(Number);
  const currentIndex = year * 12 + month - 1;
  const minimumIndex = 2026 * 12 + 10;
  const firstIndex = Math.max(minimumIndex, currentIndex - 1);
  const months = [];

  for (let index = firstIndex; index <= currentIndex; index += 1) {
    const monthYear = Math.floor(index / 12);
    const monthNumber = index % 12 + 1;
    months.push(`${monthYear}-${String(monthNumber).padStart(2, '0')}`);
  }

  return months;
}

export function mergeRows(existing, updates) {
  const byDate = new Map();

  for (const row of [...existing, ...updates]) {
    if (row.date >= MIN_DATE && Number.isFinite(row.value) && row.value > 0) {
      byDate.set(row.date, row.value);
    }
  }

  return [...byDate].map(([date, value]) => ({ date, value })).sort((a, b) => a.date.localeCompare(b.date));
}

async function loadActiveCodes() {
  const currencies = JSON.parse(await readFile(join(DATA_DIR, 'currencies.json'), 'utf8'));

  return new Set(
    currencies
      .filter((currency) =>
        (currency.kind === 'fiat' && !EXCLUDED_CURRENCIES.has(currency.code)) ||
        (currency.code === 'XDR' && currency.kind === 'sdr'),
      )
      .map((currency) => currency.code),
  );
}

async function fetchReport(month, reportType, failures) {
  const url = `${BASE_URL}?SelectDate=${month}-01&reportType=${reportType}`;

  try {
    const html = await fetchText(url);

    if (html === null) {
      failures.push(`${reportType} ${month} returned HTTP 404`);
      console.error(`imf-daily: ${reportType} ${month} returned HTTP 404`);
      return null;
    }

    return html;
  } catch (error) {
    failures.push(`${reportType} ${month} unavailable (${error.message})`);
    console.error(`imf-daily: ${reportType} ${month} unavailable (${error.message})`);
    return null;
  }
}

async function scrape() {
  const activeCodes = await loadActiveCodes();
  const months = monthsToFetch();
  const series = new Map();
  const sdrRows = [];
  const failures = [];

  for (const month of months) {
    const sdrHtml = await fetchReport(month, 'SDRCV', failures);

    if (sdrHtml) {
      sdrRows.push(...parseSdrUsdRates(sdrHtml));
    }

    const representativeHtml = await fetchReport(month, 'REP', failures);

    if (representativeHtml) {
      for (const [code, rows] of parseRepresentativeRates(representativeHtml, activeCodes)) {
        const combined = series.get(code) ?? [];
        combined.push(...rows);
        series.set(code, combined);
      }
    }
  }

  if (activeCodes.has('XDR') && sdrRows.length > 0) {
    series.set('XDR', sdrRows);
  }

  const coverage = new Map();

  for (const [code, rows] of series) {
    const path = join(sourceDir('imf-daily'), `${code}.csv`);
    const merged = mergeRows(await readSeries(path), rows);

    if (merged.length > 0) {
      await writeSeries(path, merged);
    }

    coverage.set(code, merged.length);
  }

  const coverageText = [...coverage]
    .map(([code, count]) => `${code} ${count}`)
    .sort()
    .join(', ');
  console.log(`imf-daily: ${coverage.size} currencies across ${months.join(', ')}${coverageText ? ` (${coverageText})` : ''}`);

  const representativeRows = [...coverage]
    .filter(([code]) => code !== 'XDR')
    .reduce((count, [, rowCount]) => count + rowCount, 0);

  if ((coverage.get('XDR') ?? 0) < 1) {
    failures.push('no XDR rows were produced from SDRCV');
  }

  if (representativeRows < 1) {
    failures.push('no representative currency rows were produced from REP');
  }

  if (failures.length > 0) {
    throw new Error(`IMF daily scrape incomplete: ${failures.join('; ')}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await scrape();
}
