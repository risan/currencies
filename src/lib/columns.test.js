import assert from 'node:assert/strict';
import { test } from 'node:test';
import { columnsForWidth, currenciesToCsv, parseColumns } from './columns.js';

const usd = {
  code: 'USD',
  name: 'US Dollar',
  kind: 'fiat',
  official: true,
  latest: { value: 1, date: '2026-12-22' },
  start: '1957-01-01',
  end: '2026-12-22',
  change: 0,
};
const xau = {
  code: 'XAU',
  name: 'Gold, "ounce"',
  kind: 'metal',
  official: false,
  latest: { value: 0.0005, date: '2026-12-21' },
  start: null,
  end: null,
};
const eur = { ...usd, code: 'EUR', latest: { value: 0.5, date: '2026-12-22' } };

test('columns follow the width, and a phone with cards keeps them all', () => {
  assert.deepEqual(columnsForWidth(1440), ['trend', 'change', 'date', 'kind', 'start']);
  assert.deepEqual(columnsForWidth(1000), ['trend', 'change', 'date']);
  assert.deepEqual(columnsForWidth(768), ['trend', 'change']);
  assert.deepEqual(columnsForWidth(390), ['trend', 'change', 'date', 'kind', 'start']);
});

test('saved columns keep the order of the table, and a broken value counts as no choice', () => {
  assert.deepEqual(parseColumns('["kind","trend","gone"]'), ['trend', 'kind']);
  assert.deepEqual(parseColumns('[]'), []);

  for (const text of [null, '', '{', '"kind"', '{"kind":true}']) {
    assert.equal(parseColumns(text), null);
  }
});

test('the file has the rates in the chosen base, marks calculated ones and has only the chosen columns', () => {
  assert.equal(
    currenciesToCsv([usd, xau], eur, ['trend', 'change', 'date']),
    [
      'code,name,base,rate,official,change_1y,date',
      'USD,US Dollar,EUR,2,true,0,2026-12-22',
      'XAU,"Gold, ""ounce""",EUR,0.001,false,,2026-12-21',
      '',
    ].join('\n'),
  );
  assert.equal(
    currenciesToCsv([xau], usd, ['kind', 'start']),
    'code,name,base,rate,official,kind,start,end\nXAU,"Gold, ""ounce""",USD,0.0005,false,metal,,\n',
  );
  // A calculated base makes every rate a calculated one.
  assert.match(currenciesToCsv([usd], xau, []), /^USD,US Dollar,XAU,2000,false$/m);
});
