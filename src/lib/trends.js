import { readFileSync } from 'node:fs';
import path from 'node:path';
import { RATES_DIR } from './data.js';

const DAY = 86_400_000;

function recentRows(code, cutoff, end, directory) {
  const text = readFileSync(path.join(directory, `${code}.csv`), 'utf8');
  const rows = new Map();
  let cursor = text.trimEnd().length;

  // CSV files are chronological. Only parse the recent tail, not decades of history.
  while (cursor > 0) {
    const start = text.lastIndexOf('\n', cursor - 1) + 1;
    const date = text.slice(start, start + 10);

    if (date < cutoff || start === 0) {
      break;
    }

    const separator = text.indexOf(',', start + 11);
    const value = Number(text.slice(start + 11, separator));

    if (date <= end && Number.isFinite(value) && value > 0) {
      rows.set(date, value);
    }

    cursor = start - 1;
  }

  return rows;
}

export function buildTrends(currencies, directory = RATES_DIR) {
  const end = currencies
    .filter((currency) => currency.kind === 'fiat' && currency.code !== 'USD')
    .map((currency) => currency.end)
    .filter(Boolean)
    .sort()
    .at(-1);

  if (!end) {
    return { dates: [], series: {} };
  }

  const endTime = Date.parse(end);
  const cutoffTime = endTime - 365 * DAY;
  const cutoff = new Date(cutoffTime).toISOString().slice(0, 10);
  const rowsByCode = new Map();
  const coverage = new Map();

  for (const currency of currencies) {
    if (
      currency.code === 'USD' ||
      currency.kind === 'retired' ||
      !currency.end ||
      endTime - Date.parse(currency.end) > 14 * DAY
    ) {
      continue;
    }

    const lastBreak = currency.breaks
      ?.map(({ date }) => date)
      .sort()
      .at(-1);
    const start = lastBreak && lastBreak > cutoff ? lastBreak : cutoff;
    const rows = recentRows(currency.code, start, end, directory);
    rowsByCode.set(currency.code, rows);

    for (const date of rows.keys()) {
      coverage.set(date, (coverage.get(date) ?? 0) + 1);
    }
  }

  // Use the most widely observed day in each week so both sides of a cross rate
  // refer to the exact same date. Missing observations remain gaps.
  const weeks = new Map();

  for (const [date, count] of coverage) {
    const week = Math.floor((endTime - Date.parse(date)) / (7 * DAY));
    const current = weeks.get(week);

    if (!current || count > current.count || (count === current.count && date > current.date)) {
      weeks.set(week, { date, count });
    }
  }

  const dates = [...weeks.values()].map(({ date }) => date).sort();
  const series = { USD: dates.map(() => 1) };

  for (const [code, rows] of rowsByCode) {
    series[code] = dates.map((date) => rows.get(date) ?? null);
  }

  return { dates, series };
}
