import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';
import { DATA_DIR, RATES_DIR } from './data.js';

// Cloudflare's free plan allows 25 MiB per file. A zip over the split size is cut in half and rebuilt;
// a single file whose zip is over the hard limit is a build error.
const SPLIT_ZIP_BYTES = 20 * 1024 * 1024;
const MAX_ZIP_BYTES = 24 * 1024 * 1024;
const METADATA_FILES = ['currencies.json', 'sources.json'].map((name) => path.join(DATA_DIR, name));

// Paths inside the zip are relative to the repository root, like `data/rates/GBP.csv`.
function zipFiles(files) {
  const entries = [...METADATA_FILES, ...files].map((file) => [path.relative(path.dirname(DATA_DIR), file).split(path.sep).join('/'), readFileSync(file)]);

  return zipSync(Object.fromEntries(entries), { level: 6 });
}

// Returns groups of { files, zip } whose zips are all small enough to deploy.
function splitUntilZipFits(files) {
  const zip = zipFiles(files);

  if (zip.length <= SPLIT_ZIP_BYTES) {
    return [{ files, zip }];
  }

  if (files.length === 1) {
    if (zip.length > MAX_ZIP_BYTES) {
      throw new Error(`Zip of ${files[0]} is ${zip.length} bytes, over the ${MAX_ZIP_BYTES} byte limit`);
    }

    return [{ files, zip }];
  }

  const middle = Math.ceil(files.length / 2);

  return [...splitUntilZipFits(files.slice(0, middle)), ...splitUntilZipFits(files.slice(middle))];
}

const codeOf = (file) => path.basename(file, '.csv');

let archives = null;

// One `rates.zip`, or `rates-1.zip`, `rates-2.zip`, ... when the data does not fit in one zip.
export function listArchives() {
  if (archives === null) {
    const files = readdirSync(RATES_DIR).filter((name) => name.endsWith('.csv')).sort().map((name) => path.join(RATES_DIR, name));
    const groups = splitUntilZipFits(files);

    archives = groups.map(({ files: groupFiles, zip }, index) => ({
      name: groups.length === 1 ? 'rates' : `rates-${index + 1}`,
      zip,
      bytes: zip.length,
      count: groupFiles.length,
      first: codeOf(groupFiles[0]),
      last: codeOf(groupFiles.at(-1)),
      raw: groupFiles.reduce((total, file) => total + statSync(file).size, 0),
    }));
  }

  return archives;
}
