import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { groupSeries, legacySeries, pickSeriesPerCurrency, toIsoDate } from './bis.js';
import { toUsdSeries } from './ecb.js';
import { ingest, checkContributors } from './frankfurter.js';
import { extractPinkSheetUrl, parseMonthlySheet, unzipEntries } from './worldbank.js';

test('BIS months become the first day of the month', () => {
  assert.equal(toIsoDate('1791-01'), '1791-01-01');
  assert.equal(toIsoDate('2026-12-15'), '2026-12-15');
});

test('BIS missing values are skipped and the euro uses the euro-area aggregate', () => {
  const series = groupSeries([
    { REF_AREA: 'DE', CURRENCY: 'EUR', TIME_PERIOD: '1998-12', OBS_VALUE: '0.85' },
    { REF_AREA: 'DE', CURRENCY: 'EUR', TIME_PERIOD: '1999-01', OBS_VALUE: '0.86' },
    { REF_AREA: 'XM', CURRENCY: 'EUR', TIME_PERIOD: '1999-01', OBS_VALUE: '0.86' },
    { REF_AREA: 'AR', CURRENCY: 'ARS', TIME_PERIOD: '2026-12', OBS_VALUE: 'NaN' },
  ]);

  assert.equal(pickSeriesPerCurrency(series).get('EUR').area, 'XM');
  assert.equal(series.some((item) => item.currency === 'ARS'), false);
  assert.deepEqual(
    legacySeries(series, { code: 'DEM', area: 'DE', rate: 2, adopted: '1999-01-01' }),
    [{ date: '1998-12-01', value: 1.7 }],
  );
});

test('ECB rates per euro become rates per US dollar', () => {
  const series = toUsdSeries([
    { CURRENCY: 'USD', TIME_PERIOD: '2026-12-18', OBS_VALUE: '1.25' },
    { CURRENCY: 'IDR', TIME_PERIOD: '2026-12-18', OBS_VALUE: '20000' },
  ]);

  assert.deepEqual(series.get('IDR'), [{ date: '2026-12-18', value: 16000 }]);
  assert.deepEqual(series.get('EUR'), [{ date: '2026-12-18', value: 0.8 }]);
});

test('Frankfurter filters boundary closes, unrelated instruments and mixed Syrian units', () => {
  const data = new Map();
  const codes = new Set(['SYP', 'XAU', 'ANG']);
  const csv = [
    'date,base,quote,rate',
    '2025-12-31,USD,XAU,0.00025',
    '2026-01-06,USD,SYP,6198',
    '2026-01-07,USD,SYP,114.64',
    '2026-01-08,USD,SYP,11059',
    '2026-01-08,USD,BTC,1',
    '2026-01-08,USD,ANG,1.79',
    '2026-01-09,USD,XAU,0.00024',
  ].join('\n');

  ingest(csv, data, '2026-01-01', '2026-01-08', codes);
  assert.deepEqual(data, new Map([['SYP', new Map([['2026-01-07', 114.64]])]]));
  assert.throws(() => ingest(csv.replace('114.64', 'NaN'), data, '2026-01-01', '2026-01-08', codes), /Malformed/);
  assert.throws(() => ingest(csv.replace('114.64', '114.65'), data, '2026-01-01', '2026-01-08', codes), /Conflicting/);
});

test('reference checks compare same-day institutions and fail closed on insufficient coverage', () => {
  const series = new Map([['MNT', new Map([['2025-10-27', 0.56]])]]);
  const providers = [{ date: '2025-10-27', rate: 3590.29 }];
  assert.throws(() => checkContributors([{ quote: 'MNT', providers }], series, '2025-10-28'), /diverges/);
  assert.throws(() => checkContributors([], series, '2025-10-28'), /Too few/);
});

test('extractPinkSheetUrl finds and decodes the xlsx URL or throws when absent', () => {
  const html = '<a href="https://thedocs.worldbank.org/en/doc/abc/related/CMO-Historical-Data-Monthly.xlsx?foo=1&amp;bar=2">Download</a>';
  assert.equal(
    extractPinkSheetUrl(html),
    'https://thedocs.worldbank.org/en/doc/abc/related/CMO-Historical-Data-Monthly.xlsx?foo=1&bar=2',
  );
  assert.throws(() => extractPinkSheetUrl('<html>no link here</html>'), /CMO-Historical-Data-Monthly\.xlsx/);
});

function buildZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const [name, content, method = 8] of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.from(content, 'utf8');
    const compBuf = method === 8 ? deflateRawSync(dataBuf) : dataBuf;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt32LE(compBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    locals.push(localHeader, nameBuf, compBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt32LE(compBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    centrals.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compBuf.length;
  }

  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, ...centrals, eocd]);
}

function buildPinkSheetEntries({ goldUnit = '($/troy oz)', silverUnit = '($/troy oz)' } = {}) {
  const workbook = '<workbook><sheets><sheet name="Monthly Prices" sheetId="1" r:id="rId2"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>';
  const sharedStrings = '<sst><si><t>Gold</t></si><si><t>Silver</t></si><si><t>' + goldUnit + '</t></si><si><t>' + silverUnit + '</t></si><si><t>1960M01</t></si><si><t>1960M02</t></si><si><t>…</t></si></sst>';
  const sheet = [
    '<worksheet><sheetData>',
    '<row r="5"><c r="A5" s="1"/><c r="B5" t="s"><v>0</v></c><c r="C5" t="s"><v>1</v></c></row>',
    '<row r="6"><c r="B6" t="s"><v>2</v></c><c r="C6" t="s"><v>3</v></c></row>',
    '<row r="7"><c r="A7" t="s"><v>4</v></c><c r="B7"><v>40</v></c><c r="C7"><v>1</v></c></row>',
    '<row r="8"><c r="A8" t="s"><v>5</v></c><c r="B8" t="s"><v>6</v></c><c r="C8"><v>2</v></c></row>',
    '</sheetData></worksheet>',
  ].join('');

  return unzipEntries(buildZip([
    ['xl/workbook.xml', workbook, 8],
    ['xl/_rels/workbook.xml.rels', rels, 0],
    ['xl/sharedStrings.xml', sharedStrings, 8],
    ['xl/worksheets/sheet2.xml', sheet, 8],
  ]));
}

test('unzipEntries and parseMonthlySheet extract Gold and Silver rates and validate units', () => {
  const series = parseMonthlySheet(buildPinkSheetEntries());

  assert.deepEqual(series.get('XAU'), [{ date: '1960-01-01', value: 0.025 }]);
  assert.deepEqual(series.get('XAG'), [
    { date: '1960-01-01', value: 1 },
    { date: '1960-02-01', value: 0.5 },
  ]);

  assert.throws(
    () => parseMonthlySheet(buildPinkSheetEntries({ goldUnit: '($/mt)' })),
    /Unexpected Pink Sheet units/,
  );
});
