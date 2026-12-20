import { readFileSync } from 'node:fs';
import { currenciesWithRates, ratesFile } from '../../../lib/data.js';

export function getStaticPaths() {
  return currenciesWithRates().map((currency) => ({ params: { code: currency.code } }));
}

export function GET({ params }) {
  return new Response(readFileSync(ratesFile(params.code)), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8' },
  });
}
