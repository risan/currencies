import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const DATA_DIR = path.resolve('data');
export const RATES_DIR = path.join(DATA_DIR, 'rates');

const readJson = (name) => JSON.parse(readFileSync(path.join(DATA_DIR, name), 'utf8'));

// USD is the base of every series, so it has no rates file. It is added to the list when the data does not have it.
function usdEntry(currencies) {
  const end = currencies.map((currency) => currency.end).sort().at(-1) ?? null;

  return {
    code: 'USD',
    name: 'United States dollar',
    kind: 'fiat',
    start: null,
    end,
    latest: { date: end, value: 1, source: null },
    frequency: 'daily',
    sources: [],
    official: true,
  };
}

let currencies = null;

export function loadCurrencies() {
  if (currencies === null) {
    const listed = readJson('currencies.json');

    currencies = listed.some((currency) => currency.code === 'USD') ? listed : [usdEntry(listed), ...listed];
  }

  return currencies;
}

export const loadSources = () => readJson('sources.json');

export const currencySlug = (code) => code.toLowerCase();

export const ratesFile = (code) => path.join(RATES_DIR, `${code}.csv`);

export const hasRatesFile = (code) => existsSync(ratesFile(code));

// Currencies that have a rates file: every one except USD.
export const currenciesWithRates = () => loadCurrencies().filter((currency) => hasRatesFile(currency.code));

export function readRateRows(code) {
  const lines = readFileSync(ratesFile(code), 'utf8').split('\n').filter((line) => line !== '');

  return lines.slice(1).map((line) => {
    const [date, value, source] = line.split(',');

    return { date, value: Number(value), source };
  });
}
