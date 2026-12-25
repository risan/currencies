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

  const span = Date.parse(last?.date) - Date.parse(first?.date);

  // A short fragment or old overlap must not be presented as a one-year trend.
  if (known.length < 26 || span < 300 * DAY || Date.parse(trends.dates.at(-1)) - Date.parse(last.date) > 14 * DAY) {
    return null;
  }

  // A line may miss some weeks at its start, but a change in a year needs the whole year.
  const change = span < 350 * DAY ? null : last.value / first.value - 1;

  return { values, change, firstDate: first.date, lastDate: last.date };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (!sorted.length) {
    return null;
  }

  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// How much a currency rose or fell in a year against the other ones: the middle one of its changes.
export function baseStrength(trends, base, codes) {
  const changes = codes
    .filter((code) => code !== base)
    .map((code) => trendSeries(trends, code, base)?.change)
    .filter(Number.isFinite);

  return { count: changes.length, median: median(changes) };
}
