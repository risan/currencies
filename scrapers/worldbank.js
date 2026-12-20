// World Bank Commodity Price Data (Pink Sheet), CC BY 4.0: monthly average gold and silver prices in nominal
// USD per troy ounce, from 1960. Stored as units per 1 USD like every other series.
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fetchBuffer, fetchText, roundRate, sourceDir, writeSeries } from './lib.js';

const PAGE_URL = 'https://www.worldbank.org/en/research/commodity-markets';
const PINK_SHEET_RE = /https?:\/\/[^"'\s<>]+CMO-Historical-Data-Monthly\.xlsx(?:\?[^"'\s<>]*)?/i;
const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(text) {
  return text.replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) => XML_ENTITIES[entity]);
}

function getAttr(tag, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = tag.match(new RegExp(`\\b${escaped}="([^"]*)"`));
  return match ? decodeXml(match[1]) : null;
}

export function extractPinkSheetUrl(html) {
  const match = html.match(PINK_SHEET_RE);

  if (!match) {
    throw new Error(`Could not find CMO-Historical-Data-Monthly.xlsx link on ${PAGE_URL}`);
  }

  return match[0].replace(/&amp;/g, '&');
}

export function unzipEntries(buf) {
  let eocdOffset = -1;
  const minOffset = Math.max(0, buf.length - 65557);

  for (let offset = buf.length - 22; offset >= minOffset; offset -= 1) {
    if (buf.readUInt32LE(offset) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }

  if (eocdOffset < 0) {
    throw new Error('Invalid ZIP file: end of central directory not found');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map();
  let pos = centralDirOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid ZIP file: bad central directory header');
    }

    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const nameLength = buf.readUInt16LE(pos + 28);
    const extraLength = buf.readUInt16LE(pos + 30);
    const commentLength = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLength).toString('utf8');
    pos += 46 + nameLength + extraLength + commentLength;

    const localNameLength = buf.readUInt16LE(localOffset + 26);
    const localExtraLength = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      entries.set(name, compressed);
    } else if (method === 8) {
      entries.set(name, inflateRawSync(compressed));
    }
  }

  return entries;
}

function parseSharedStrings(xml) {
  const strings = [];

  for (const match of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const parts = [];

    for (const textMatch of match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
      parts.push(decodeXml(textMatch[1]));
    }

    strings.push(parts.join(''));
  }

  return strings;
}

function resolveMonthlySheetPath(entries) {
  const workbookBuf = entries.get('xl/workbook.xml');
  const relsBuf = entries.get('xl/_rels/workbook.xml.rels');

  if (!workbookBuf || !relsBuf) {
    throw new Error('Missing workbook metadata in Pink Sheet xlsx');
  }

  const workbookXml = workbookBuf.toString('utf8');
  const relsXml = relsBuf.toString('utf8');
  let targetId = null;

  for (const match of workbookXml.matchAll(/<sheet\b[^>]*>/g)) {
    if (getAttr(match[0], 'name') === 'Monthly Prices') {
      targetId = getAttr(match[0], 'r:id');
      break;
    }
  }

  if (!targetId) {
    throw new Error('Could not find "Monthly Prices" sheet in Pink Sheet xlsx');
  }

  let targetPath = null;

  for (const match of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    if (getAttr(match[0], 'Id') === targetId) {
      targetPath = getAttr(match[0], 'Target');
      break;
    }
  }

  if (!targetPath) {
    throw new Error(`Could not resolve relationship ${targetId} in Pink Sheet xlsx`);
  }

  return targetPath.replace(/^\/?(?:xl\/)?/, 'xl/');
}

function parseRows(sheetXml, sharedStrings) {
  const rows = [];

  for (const rowMatch of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNum = Number(getAttr(rowMatch[1], 'r'));
    const cells = new Map();

    for (const cellMatch of rowMatch[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2] ?? '';
      const ref = getAttr(attrs, 'r');

      if (!ref || body === '') {
        continue;
      }

      const col = ref.replace(/\d+$/, '');
      const type = getAttr(attrs, 't');
      let value;

      if (type === 's') {
        const valueMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);

        if (valueMatch) {
          value = sharedStrings[Number(valueMatch[1])];
        }
      } else if (type === 'inlineStr') {
        const parts = [];

        for (const textMatch of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
          parts.push(decodeXml(textMatch[1]));
        }

        value = parts.join('');
      } else {
        const valueMatch = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);

        if (valueMatch) {
          value = decodeXml(valueMatch[1]);
        }
      }

      if (value !== undefined) {
        cells.set(col, value);
      }
    }

    rows.push({ rowNum, cells });
  }

  return rows;
}

export function parseMonthlySheet(entries) {
  const sheetPath = resolveMonthlySheetPath(entries);
  const sheetBuf = entries.get(sheetPath);

  if (!sheetBuf) {
    throw new Error(`Missing worksheet ${sheetPath} in Pink Sheet xlsx`);
  }

  const sharedBuf = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedBuf ? parseSharedStrings(sharedBuf.toString('utf8')) : [];
  const rows = parseRows(sheetBuf.toString('utf8'), sharedStrings);
  let headerRow = null;
  let goldCol = null;
  let silverCol = null;

  for (const row of rows) {
    let foundGold = null;
    let foundSilver = null;

    for (const [col, value] of row.cells) {
      const trimmed = value.trim();

      if (trimmed === 'Gold') {
        foundGold = col;
      } else if (trimmed === 'Silver') {
        foundSilver = col;
      }
    }

    if (foundGold && foundSilver) {
      headerRow = row;
      goldCol = foundGold;
      silverCol = foundSilver;
      break;
    }
  }

  if (!headerRow) {
    throw new Error('Could not find Gold and Silver columns in Pink Sheet Monthly Prices sheet');
  }

  const unitRow = rows.find((row) => row.rowNum === headerRow.rowNum + 1);
  const goldUnit = unitRow?.cells.get(goldCol) ?? '';
  const silverUnit = unitRow?.cells.get(silverCol) ?? '';

  if (!/troy oz/i.test(goldUnit) || !/troy oz/i.test(silverUnit)) {
    throw new Error(`Unexpected Pink Sheet units: Gold="${goldUnit}", Silver="${silverUnit}"`);
  }

  const xau = [];
  const xag = [];

  for (const row of rows) {
    const period = (row.cells.get('A') ?? '').trim();
    const match = period.match(/^(\d{4})M(\d{2})$/);

    if (!match) {
      continue;
    }

    const date = `${match[1]}-${match[2]}-01`;
    const goldPrice = Number(row.cells.get(goldCol));
    const silverPrice = Number(row.cells.get(silverCol));

    if (Number.isFinite(goldPrice) && goldPrice > 0) {
      xau.push({ date, value: roundRate(1 / goldPrice) });
    }

    if (Number.isFinite(silverPrice) && silverPrice > 0) {
      xag.push({ date, value: roundRate(1 / silverPrice) });
    }
  }

  if (xau.length === 0 || xag.length === 0) {
    throw new Error(`Empty Pink Sheet series: XAU=${xau.length}, XAG=${xag.length}`);
  }

  return new Map([
    ['XAU', xau],
    ['XAG', xag],
  ]);
}

async function main() {
  const html = await fetchText(PAGE_URL);

  if (!html) {
    throw new Error(`Could not fetch ${PAGE_URL}`);
  }

  const xlsxUrl = extractPinkSheetUrl(html);
  const buffer = await fetchBuffer(xlsxUrl);

  if (!buffer) {
    throw new Error(`Could not download ${xlsxUrl}`);
  }

  const series = parseMonthlySheet(unzipEntries(buffer));
  const folder = sourceDir('worldbank-monthly');

  for (const [code, rows] of series) {
    await writeSeries(join(folder, `${code}.csv`), rows);
  }

  console.log(`worldbank-monthly: ${[...series].map(([code, rows]) => `${code} ${rows.length} months`).join(', ')}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main();
}
