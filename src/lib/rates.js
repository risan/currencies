// Runs in the browser and in tests, so it must not import Node modules.
const isMonthlySource = (sourceId) => sourceId.endsWith('-monthly');

// Turns the rows of /api/rates/<CODE>.json into lookups by date and by month. USD has no rows: it is always 1.
export function prepareSeries(record) {
  if (record === null) {
    return { isUnit: true };
  }

  const valueByDate = new Map();
  const monthlyDates = new Set();
  const monthlyValueByMonth = new Map();
  const firstValueByMonth = new Map();

  for (const [date, value, sourceIndex] of record.rows) {
    const month = date.slice(0, 7);

    valueByDate.set(date, value);

    if (isMonthlySource(record.sources[sourceIndex])) {
      monthlyDates.add(date);
      monthlyValueByMonth.set(month, value);
    }

    if (!firstValueByMonth.has(month)) {
      firstValueByMonth.set(month, value);
    }
  }

  const monthValue = (month) => monthlyValueByMonth.get(month) ?? firstValueByMonth.get(month);

  return { isUnit: false, dates: [...valueByDate.keys()], valueByDate, monthlyDates, monthValue };
}

// Units of the quote currency per 1 unit of the base: value(quote) / value(base), both being units per 1 USD.
// A date counts when both series have it. A monthly value also pairs with the other series' value for that month,
// so a pair that reaches back into the monthly era has one point per month there.
export function crossRates(quote, base) {
  if (quote.isUnit && base.isUnit) {
    return [];
  }

  if (base.isUnit) {
    return quote.dates.map((date) => [date, quote.valueByDate.get(date)]);
  }

  if (quote.isUnit) {
    return base.dates.map((date) => [date, 1 / base.valueByDate.get(date)]);
  }

  const points = [];
  const dates = [...new Set([...quote.dates, ...base.dates])].sort();

  for (const date of dates) {
    const month = date.slice(0, 7);
    let quoteValue = quote.valueByDate.get(date);
    let baseValue = base.valueByDate.get(date);

    if (quoteValue === undefined && base.monthlyDates.has(date)) {
      quoteValue = quote.monthValue(month);
    } else if (baseValue === undefined && quote.monthlyDates.has(date)) {
      baseValue = base.monthValue(month);
    }

    if (quoteValue !== undefined && baseValue !== undefined && baseValue !== 0) {
      points.push([date, quoteValue / baseValue]);
    }
  }

  return points;
}
