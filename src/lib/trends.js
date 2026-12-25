import { readFileSync } from 'node:fs';
import path from 'node:path';
import { RATES_DIR } from './data.js';

const DAY = 86_400_000;
const WEEK = 7 * DAY;

// A pair needs a shared day of the last two weeks, and one of a year before it or at most a week earlier.
const RECENT = 2 * WEEK;
const isoDate = (time) => new Date(time).toISOString().slice(0, 10);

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
    return { dates: [], series: {}, year: { dates: [], series: {} } };
  }

  const endTime = Date.parse(end);
  const cutoff = isoDate(endTime - 366 * DAY - RECENT - WEEK);
  const rowsByCode = new Map();
  const coverage = new Map();

  for (const currency of currencies) {
    if (
      currency.code === 'USD' ||
      currency.kind === 'retired' ||
      !currency.end ||
      endTime - Date.parse(currency.end) > RECENT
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
    const week = Math.floor((endTime - Date.parse(date)) / WEEK);
    const current = weeks.get(week);

    if (!current || count > current.count || (count === current.count && date > current.date)) {
      weeks.set(week, { date, count });
    }
  }

  // The first date is one year before the last one, or the closest day before that which most currencies have.
  const weekly = [...weeks.values()].map(({ date }) => date).sort();
  const last = weekly.at(-1);
  const yearAgo = last ? `${Number(last.slice(0, 4)) - 1}${last.slice(4)}` : '';
  const candidates = [...coverage].filter(([date]) => date <= yearAgo && Date.parse(yearAgo) - Date.parse(date) < WEEK);
  const enough = 0.95 * Math.max(...candidates.map(([, count]) => count));
  const opening = candidates
    .filter(([, count]) => count >= enough)
    .map(([date]) => date)
    .sort()
    .at(-1);
  const dates = [...(opening ? [opening] : []), ...weekly.filter((date) => date > yearAgo)];
  const seriesOn = (days) => ({
    USD: days.map(() => 1),
    ...Object.fromEntries([...rowsByCode].map(([code, rows]) => [code, days.map((date) => rows.get(date) ?? null)])),
  });
  // Every day at both ends of the year, so that each pair gets the change between its own two dates.
  const isAtEnds = (date) => date >= isoDate(endTime - RECENT) || date <= isoDate(endTime - 365 * DAY);
  const yearDates = [...coverage.keys()].filter(isAtEnds).sort();

  return { dates, series: seriesOn(dates), year: { dates: yearDates, series: seriesOn(yearDates) } };
}
