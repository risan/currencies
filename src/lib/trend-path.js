const DAY = 86_400_000;

export function trendShape(trends, code, base) {
  const quoteValues = trends.series[code];
  const baseValues = trends.series[base];

  if (!quoteValues || !baseValues) {
    return null;
  }

  const points = trends.dates.map((date, index) => {
    const quote = quoteValues[index];
    const divisor = baseValues[index];
    const value = quote > 0 && divisor > 0 ? quote / divisor : null;

    return { date, value: Number.isFinite(value) ? value : null, index };
  });
  const available = points.filter(({ value }) => value !== null);
  const first = available[0];
  const last = available.at(-1);

  // A short fragment or old overlap must not be presented as a one-year trend.
  if (
    available.length < 26 ||
    Date.parse(last.date) - Date.parse(first.date) < 300 * DAY ||
    Date.parse(trends.dates.at(-1)) - Date.parse(last.date) > 14 * DAY
  ) {
    return null;
  }

  const values = available.map(({ value }) => value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const flat = max - min <= Math.max(Math.abs(max), Math.abs(min)) * 1e-10;
  const startTime = Date.parse(trends.dates[0]);
  const duration = Date.parse(trends.dates.at(-1)) - startTime;
  let path = '';
  let previousIndex = -2;

  for (const point of available) {
    const x = 2 + ((Date.parse(point.date) - startTime) / duration) * 102;
    const y = flat ? 15 : 26 - ((point.value - min) / (max - min)) * 22;
    const command = point.index === previousIndex + 1 ? 'L' : 'M';
    path += `${command}${x.toFixed(2)},${y.toFixed(2)}`;
    previousIndex = point.index;
  }

  const change = flat ? 0 : last.value / first.value - 1;

  return {
    path,
    change,
    firstDate: first.date,
    lastDate: last.date,
    direction: change > 1e-10 ? 'up' : change < -1e-10 ? 'down' : 'flat',
  };
}
