// Runs in the browser and in tests, so it must not import Node modules.
const isMonthlySource = (sourceId) => sourceId.endsWith('-monthly');

function addSource(sourceIds, sourceId) {
  if (sourceId !== undefined && !sourceIds.includes(sourceId)) {
    sourceIds.push(sourceId);
  }
}

function monthlyDescriptor(value, startDate, endDate, sourceIds, kind) {
  return { value, startDate, endDate, sourceIds, kind };
}

// Turns the rows of /api/rates/<CODE>.json into daily and monthly lookups. USD is always one.
export function prepareSeries(record) {
  if (record === null) {
    return { isUnit: true, dates: [] };
  }

  const valueByDate = new Map();
  const dailyByDate = new Map();
  const monthlyByMonth = new Map();
  const dailySumsByMonth = new Map();

  for (const [date, value, sourceIndex] of record.rows) {
    const month = date.slice(0, 7);
    const sourceId = record.sources[sourceIndex];

    valueByDate.set(date, value);

    if (isMonthlySource(sourceId)) {
      monthlyByMonth.set(month, monthlyDescriptor(value, date, date, [sourceId], 'monthly-value'));
      continue;
    }

    dailyByDate.set(date, monthlyDescriptor(value, date, date, [sourceId], 'daily'));

    const monthSummary = dailySumsByMonth.get(month) ?? { sum: 0, count: 0, startDate: date, endDate: date, sourceIds: [] };
    monthSummary.sum += value;
    monthSummary.count += 1;
    monthSummary.startDate = monthSummary.startDate < date ? monthSummary.startDate : date;
    monthSummary.endDate = monthSummary.endDate > date ? monthSummary.endDate : date;
    addSource(monthSummary.sourceIds, sourceId);
    dailySumsByMonth.set(month, monthSummary);
  }

  const dailyMeanByMonth = new Map(
    [...dailySumsByMonth].map(([month, summary]) => [
      month,
      monthlyDescriptor(summary.sum / summary.count, summary.startDate, summary.endDate, summary.sourceIds, 'daily-mean'),
    ]),
  );

  return {
    isUnit: false,
    dates: [...valueByDate.keys()].sort(),
    dailyByDate,
    monthlyByMonth,
    dailyMeanByMonth,
  };
}

function point(date, quote, base) {
  return {
    date,
    value: quote.value / base.value,
    quoteValue: quote.value,
    baseValue: base.value,
    quote: { kind: quote.kind, startDate: quote.startDate, endDate: quote.endDate, sourceIds: quote.sourceIds },
    base: { kind: base.kind, startDate: base.startDate, endDate: base.endDate, sourceIds: base.sourceIds },
  };
}

function dailyPoint(series, date) {
  return series.dailyByDate.get(date);
}

function monthValue(series, month) {
  return series.monthlyByMonth.get(month) ?? series.dailyMeanByMonth.get(month);
}

// Units of the quote currency per 1 unit of the base: value(quote) / value(base), both per 1 USD.
// Daily pairs join on the same date. When either side is monthly, pair one point per month and use the
// arithmetic mean of the other side's daily observations within that month.
export function crossRates(quote, base) {
  if (quote.isUnit && base.isUnit) {
    return [];
  }

  if (base.isUnit) {
    return quote.dates.map((date) => point(date, dailyPoint(quote, date) ?? quote.monthlyByMonth.get(date.slice(0, 7)), monthlyDescriptor(1, date, date, [], 'unit')));
  }

  if (quote.isUnit) {
    return base.dates.map((date) => point(date, monthlyDescriptor(1, date, date, [], 'unit'), dailyPoint(base, date) ?? base.monthlyByMonth.get(date.slice(0, 7))));
  }

  const monthlyMonths = new Set([...quote.monthlyByMonth.keys(), ...base.monthlyByMonth.keys()]);
  const points = [];

  for (const month of [...monthlyMonths].sort()) {
    const quoteValue = monthValue(quote, month);
    const baseValue = monthValue(base, month);

    if (quoteValue !== undefined && baseValue !== undefined && baseValue.value !== 0) {
      points.push(point(`${month}-01`, quoteValue, baseValue));
    }
  }

  for (const date of [...quote.dailyByDate.keys()].sort()) {
    const month = date.slice(0, 7);

    if (monthlyMonths.has(month)) {
      continue;
    }

    const quoteValue = dailyPoint(quote, date);
    const baseValue = dailyPoint(base, date);

    if (baseValue !== undefined && baseValue.value !== 0) {
      points.push(point(date, quoteValue, baseValue));
    }
  }

  return points.sort((left, right) => left.date.localeCompare(right.date));
}

const RANGE_MONTHS = { '1M': 1, '1Y': 12, '5Y': 60, '10Y': 120 };

export function rangeCutoffDate(lastDate, rangeName) {
  const monthsToSubtract = RANGE_MONTHS[rangeName];

  if (monthsToSubtract === undefined) {
    return null;
  }

  const last = new Date(`${lastDate}T00:00:00Z`);
  const targetMonth = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth() - monthsToSubtract, 1));
  const lastDayOfTargetMonth = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
  const day = Math.min(last.getUTCDate(), lastDayOfTargetMonth);

  return new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth(), day)).toISOString().slice(0, 10);
}
