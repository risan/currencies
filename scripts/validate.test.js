import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRateCsv, validateSnapshot } from './validate.js';

const SOURCES = [
  { id: 'bis-daily', name: 'BIS daily', url: 'https://example.test/bis', official: true, frequency: 'daily' },
  { id: 'coinmetrics', name: 'Coin Metrics', url: 'https://example.test/coinmetrics', official: false, frequency: 'daily' },
  { id: 'frankfurter', name: 'Frankfurter', url: 'https://example.test/frankfurter', official: false, frequency: 'daily' },
  { id: 'market', name: 'Market feed', url: 'https://example.test/market', official: false, frequency: 'daily' },
  { id: 'bis-monthly', name: 'BIS monthly', url: 'https://example.test/bis-monthly', official: true, frequency: 'monthly' },
];

function csv(rows) {
  return `date,value,source\n${rows.map((row) => `${row.date},${row.value},${row.source}`).join('\n')}\n`;
}

function currencyFor(code, rows, sources = SOURCES, kind = 'fiat') {
  const latest = rows.at(-1);
  const source = sources.find((item) => item.id === latest.source);

  return {
    code,
    name: code,
    kind,
    start: rows[0].date,
    end: latest.date,
    latest: { date: latest.date, value: latest.value, source: latest.source },
    frequency: source?.frequency ?? 'daily',
    sources: [...new Set(rows.map((row) => row.source))],
    official: source?.official ?? false,
  };
}

function snapshot(rows, { code = 'AAA', sources = SOURCES, kind = 'fiat', baselineCurrencies } = {}) {
  return validateSnapshot({
    rates: new Map([[code, csv(rows)]]),
    currencies: [currencyFor(code, rows, sources, kind)],
    sources,
    baselineCurrencies,
  });
}

test('parses ordered rows with strict dates and positive finite values', () => {
  const rows = parseRateCsv('AAA', csv([
    { date: '2026-12-18', value: 3.5, source: 'bis-daily' },
    { date: '2026-12-19', value: 3.6, source: 'bis-daily' },
  ]));

  assert.deepEqual(rows, [
    { date: '2026-12-18', value: 3.5, source: 'bis-daily' },
    { date: '2026-12-19', value: 3.6, source: 'bis-daily' },
  ]);
});

test('rejects malformed, duplicate, out-of-order, and non-positive observations', () => {
  assert.throws(() => parseRateCsv('AAA', 'date,value,source\n2026-02-30,1,bis-daily\n'), /invalid date/);
  assert.throws(() => parseRateCsv('AAA', 'date,value,source\n2026-12-18,1,bis-daily\n2026-12-18,2,bis-daily\n'), /duplicate date/);
  assert.throws(() => parseRateCsv('AAA', 'date,value,source\n2026-12-19,1,bis-daily\n2026-12-18,2,bis-daily\n'), /out of order/);
  assert.throws(() => parseRateCsv('AAA', 'date,value,source\n2026-12-18,0,bis-daily\n'), /positive finite/);
  assert.throws(() => parseRateCsv('AAA', 'date,value,source\n2026-12-18,Infinity,bis-daily\n'), /positive finite/);
  assert.throws(() => parseRateCsv('AAA', 'wrong,header,source\n'), /header/);
});

test('validates catalogue metadata, registry references, and totals against CSV rows', () => {
  const rows = [
    { date: '2026-12-18', value: 3.5, source: 'bis-daily' },
    { date: '2026-12-19', value: 3.6, source: 'bis-daily' },
  ];
  const result = snapshot(rows);

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.totals, { series: 1, rows: 2, catalogue: 1, sources: SOURCES.length });

  const mismatched = currencyFor('AAA', rows);
  mismatched.end = '2026-12-18';
  const bad = validateSnapshot({ rates: new Map([['AAA', csv(rows)]]), currencies: [mismatched], sources: SOURCES });

  assert.match(bad.errors.join('\n'), /AAA.*end/);
});

test('rejects unknown row sources and unsafe crypto fallback', () => {
  const unknown = snapshot([{ date: '2026-12-18', value: 1, source: 'missing' }]);
  assert.match(unknown.errors.join('\n'), /unknown source missing/);

  const crypto = snapshot([
    { date: '2026-12-18', value: 100, source: 'coinmetrics' },
    { date: '2026-12-19', value: 101, source: 'frankfurter' },
  ], { code: 'BTC', kind: 'crypto' });
  assert.match(crypto.errors.join('\n'), /unsafe crypto source frankfurter/);
});

test('rejects an official Coin Metrics registry entry and future observations', () => {
  const officialCoinMetrics = SOURCES.map((source) => source.id === 'coinmetrics'
    ? { ...source, official: true }
    : source);
  const rows = [{ date: '2026-12-21', value: 100, source: 'bis-daily' }];
  const result = validateSnapshot({
    rates: new Map([['AAA', csv(rows)]]),
    currencies: [currencyFor('AAA', rows, officialCoinMetrics)],
    sources: officialCoinMetrics,
    today: '2026-12-20',
  });

  assert.match(result.errors.join('\n'), /coinmetrics must be marked unofficial/);
  assert.match(result.errors.join('\n'), /future date 2026-12-21/);
});

test('rejects dropped series and stale regressions except short Frankfurter migrations and retired series', () => {
  const old = [
    {
      code: 'AAA', name: 'AAA', kind: 'fiat', start: '2020-01-01', end: '2026-12-20',
      latest: { date: '2026-12-20', value: 100, source: 'market' }, frequency: 'daily', sources: ['market'], official: false,
    },
    {
      code: 'BBB', name: 'BBB', kind: 'retired', start: '1950-01-01', end: '2026-12-20',
      latest: { date: '2026-12-20', value: 2, source: 'market' }, frequency: 'daily', sources: ['market'], official: false,
    },
  ];
  const result = validateSnapshot({
    rates: new Map([
      ['AAA', csv([{ date: '2026-12-18', value: 100, source: 'frankfurter' }])],
      ['BBB', csv([{ date: '2020-01-01', value: 2, source: 'bis-monthly' }])],
    ]),
    currencies: [
      currencyFor('AAA', [{ date: '2026-12-18', value: 100, source: 'frankfurter' }]),
      currencyFor('BBB', [{ date: '2020-01-01', value: 2, source: 'bis-monthly' }], SOURCES, 'retired'),
    ],
    sources: SOURCES,
    baselineCurrencies: old,
  });

  assert.deepEqual(result.errors, []);

  const missing = validateSnapshot({ rates: new Map(), currencies: [], sources: SOURCES, baselineCurrencies: old });
  assert.match(missing.errors.join('\n'), /dropped baseline series AAA/);
  assert.match(missing.errors.join('\n'), /dropped baseline series BBB/);

  const tooStaleRows = [{ date: '2026-12-12', value: 100, source: 'frankfurter' }];
  const tooStale = validateSnapshot({
    rates: new Map([['AAA', csv(tooStaleRows)]]),
    currencies: [currencyFor('AAA', tooStaleRows)],
    sources: SOURCES,
    baselineCurrencies: [old[0]],
  });
  assert.match(tooStale.errors.join('\n'), /end date regressed by 8 days/);
});

test('rejects new tenfold daily jumps and reversals after the baseline end date', () => {
  const rows = [
    { date: '2026-12-21', value: 1000, source: 'frankfurter' },
    { date: '2026-12-22', value: 100, source: 'frankfurter' },
  ];
  const result = snapshot(rows, {
    baselineCurrencies: [{
      code: 'AAA', name: 'AAA', kind: 'fiat', start: '2020-01-01', end: '2026-12-20',
      latest: { date: '2026-12-20', value: 100, source: 'market' }, frequency: 'daily', sources: ['market'], official: false,
    }],
    today: '2026-12-22',
  });

  assert.equal(result.errors.filter((error) => /daily jump/.test(error)).length, 2);
});

test('allows only the dated same-day SYP Frankfurter redenomination comparison', () => {
  const check = (date, oldValue, newValue, source = 'frankfurter') => {
    const rows = [{ date, value: newValue, source }];
    const baseline = [{
      code: 'SYP', name: 'Syrian Pound', kind: 'fiat', start: '1950-01-01', end: date,
      latest: { date, value: oldValue, source: 'market' }, frequency: 'daily', sources: ['market'], official: false,
    }];

    return validateSnapshot({
      rates: new Map([['SYP', csv(rows)]]),
      currencies: [currencyFor('SYP', rows)],
      sources: SOURCES,
      baselineCurrencies: baseline,
      today: '2026-12-20',
    });
  };

  const result = check('2026-12-20', 10000, 100);

  assert.deepEqual(result.errors, []);

  assert.match(check('2026-12-20', 10000, 50).errors.join('\n'), /SYP: daily jump 200.00x/);
  assert.match(check('2026-01-07', 10000, 100).errors.join('\n'), /SYP: daily jump 100.00x/);
  assert.match(check('2026-12-20', 10000, 100, 'market').errors.join('\n'), /SYP: daily jump 100.00x/);
});

test('snapshot checks catch historical spikes, obsolete codes and wrong Syrian units without Git', () => {
  const errors = snapshot([
    { date: '2025-10-24', value: 3596, source: 'frankfurter' },
    { date: '2025-10-25', value: 0.6084, source: 'frankfurter' },
  ], { code: 'MNT' }).errors;
  assert.match(errors.join(' '), /unexplained reference change/);

  for (const code of ['SYP', 'HRK', 'ANG', 'BGN']) {
    const invalid = snapshot([{ date: '2026-02-12', value: 11059, source: 'frankfurter' }], { code });
    assert.match(invalid.errors.join(' '), /invalid unit or lifetime/);
  }
});
