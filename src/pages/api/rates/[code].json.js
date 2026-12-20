import { currenciesWithRates, readRateRows } from '../../../lib/data.js';

export function getStaticPaths() {
  return currenciesWithRates().map((currency) => ({ params: { code: currency.code } }));
}

// Compact rows [date, value, sourceIndex], oldest first. Units of the code per 1 USD.
export function GET({ params }) {
  const rows = readRateRows(params.code);
  const sources = [...new Set(rows.map((row) => row.source))];

  return Response.json({
    code: params.code,
    base: 'USD',
    sources,
    rows: rows.map((row) => [row.date, row.value, sources.indexOf(row.source)]),
  });
}
