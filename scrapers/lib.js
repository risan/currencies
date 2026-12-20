import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export const DATA_DIR = new URL('../data/', import.meta.url).pathname;
export const USER_AGENT = 'fx.risanb.com open-data scraper (+https://github.com/risan/currencies)';

export async function fetchText(url, { headers = {}, attempts = 4 } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(90000) });

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }

      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }

  throw lastError;
}

export async function fetchBuffer(url, { headers = {}, attempts = 4 } = {}) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, ...headers }, signal: AbortSignal.timeout(90000) });

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }

      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }

  throw lastError;
}

export function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = splitCsvLine(lines[0]);

  return lines.slice(1).filter(Boolean).map((line) => {
    const cells = splitCsvLine(line);
    return Object.fromEntries(header.map((name, index) => [name, cells[index] ?? '']));
  });
}

function splitCsvLine(line) {
  const cells = [];
  let current = '';
  let quoted = false;

  for (const char of line) {
    if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current);
  return cells;
}

// Rates are units of the currency per 1 USD. Seven significant digits keep derived values (cross rates, legacy
// conversions) as precise as the sources without float noise such as 0.30000000000000004.
export function roundRate(value) {
  return Number(value.toPrecision(7));
}

export async function writeFileAtomic(path, content) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, content);
  await rename(temporary, path);
}

export async function writeSeries(path, rows) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const body = sorted.map((row) => `${row.date},${row.value}`).join('\n');
  await writeFileAtomic(path, `date,value\n${body}\n`);
}

export async function readSeries(path) {
  try {
    const rows = parseCsv(await readFile(path, 'utf8'));
    return rows.map((row) => ({ date: row.date, value: Number(row.value) }));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

export async function listSeries(folder) {
  try {
    const files = await readdir(folder);
    return files.filter((file) => file.endsWith('.csv')).map((file) => file.replace(/\.csv$/, '')).sort();
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }

    throw error;
  }
}

export function sourceDir(sourceId) {
  return join(DATA_DIR, 'sources', sourceId);
}
