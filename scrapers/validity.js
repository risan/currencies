import { EURO_LEGACY } from './bis.js';

// Exclusive boundaries. Stop quoting the old unit at conversion even when notes
// remain redeemable or the provider continues publishing a synthetic equivalent.
export const RETIRED = new Map([
  ...EURO_LEGACY.map(({ code, adopted }) => [code, adopted]),
  ['ANG', '2025-03-31'],
  ['BGN', '2026-01-01'],
  ['CUC', '2021-01-01'],
  ['MRO', '2018-01-01'],
  ['SLL', '2022-07-01'],
  ['STD', '2018-01-01'],
  ['VEF', '2018-08-20'],
  ['ZWL', '2024-04-05'],
]);

export function validDate(code, date) {
  const retired = RETIRED.get(code);

  if (retired && date >= retired) {
    return false;
  }

  if (code === 'ZWL' && date < '2019-02-01') {
    return false;
  }

  if ((code === 'STN' || code === 'MRU') && date < '2018-01-01') {
    return false;
  }

  if (code === 'SLE' && date < '2022-07-01') {
    return false;
  }

  return true;
}
