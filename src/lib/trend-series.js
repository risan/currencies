const DAY = 86_400_000;
const WEEK = 7 * DAY;

const yearBefore = (date) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;

// The change between the last day that both currencies have and the same day a year before.
// Without a value on that day, the one before it counts, up to a week back.
function yearChange({ dates, series }, code, base) {
  const isShared = (_, index) => series[code]?.[index] > 0 && series[base]?.[index] > 0;
  const shared = dates.filter(isShared);
  const lastDate = shared.at(-1);

  if (!lastDate) {
    return null;
  }

  const target = yearBefore(lastDate);
  const firstDate = shared.filter((date) => date <= target).at(-1);

  if (!firstDate || Date.parse(target) - Date.parse(firstDate) > WEEK) {
    return null;
  }

  const rateOn = (date) => series[code][dates.indexOf(date)] / series[base][dates.indexOf(date)];

  return { change: rateOn(lastDate) / rateOn(firstDate) - 1, firstDate, lastDate };
}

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

  // The line shows one day of each week, so its ends are not exactly a year apart.
  return {
    values,
    ...(yearChange(trends.year, code, base) ?? { change: null, firstDate: first.date, lastDate: last.date }),
  };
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
