const DAY = 86_400_000;

// The weekly values of one currency per unit of another, with null where either side has none.
export function trendSeries(trends, code, base) {
  const quoteValues = trends.series[code];
  const baseValues = trends.series[base];

  if (!quoteValues || !baseValues) {
    return null;
  }

  const values = trends.dates.map((_, index) => {
    const value = quoteValues[index] > 0 && baseValues[index] > 0 ? quoteValues[index] / baseValues[index] : null;

    return Number.isFinite(value) ? value : null;
  });
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, date: trends.dates[index] }]));
  const first = known[0];
  const last = known.at(-1);

  // A short fragment or old overlap must not be presented as a one-year trend.
  if (
    known.length < 26 ||
    Date.parse(last.date) - Date.parse(first.date) < 300 * DAY ||
    Date.parse(trends.dates.at(-1)) - Date.parse(last.date) > 14 * DAY
  ) {
    return null;
  }

  return { values, change: last.value / first.value - 1, firstDate: first.date, lastDate: last.date };
}
