/**
 * Fails when a shipped file grows past its budget, so size regressions
 * are caught in review rather than by users. Sizes are gzip -9 bytes,
 * which is close to what browsers download from a CDN.
 * Run with `npm run size` after `npm run build`.
 */
import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const DIST = new URL('../dist/', import.meta.url);
const KiB = 1024;

interface Budget {
  label: string;
  files: string[];
  limit: number;
}

const regionFiles = (await readdir(new URL('regions/', DIST)))
  .filter((name) => name.endsWith('.json'))
  .map((name) => `regions/${name}`);

const budgets: Budget[] = [
  { label: '<script> build (auto.js)', files: ['auto.js'], limit: 8 * KiB },
  { label: 'full data for the synchronous API', files: ['generated/subdivisions.js'], limit: 64 * KiB },
  { label: 'country list', files: ['generated/countries.js'], limit: 6 * KiB },
  ...regionFiles.map((file) => ({ label: `largest country file`, files: [file], limit: 4 * KiB })),
];

const gzipSize = async (file: string) => gzipSync(await readFile(new URL(file, DIST)), { level: 9 }).length;

let failed = false;
const regionSizes: { file: string; size: number }[] = [];
for (const budget of budgets) {
  let size = 0;
  for (const file of budget.files) size += await gzipSize(file);
  if (budget.label === 'largest country file') {
    regionSizes.push({ file: budget.files[0] as string, size });
    if (size > budget.limit) {
      failed = true;
      console.error(`✖ ${budget.files[0]}: ${size} B gzipped, budget ${budget.limit} B`);
    }
    continue;
  }
  const ok = size <= budget.limit;
  failed ||= !ok;
  console.log(`${ok ? '✔' : '✖'} ${budget.label}: ${(size / KiB).toFixed(1)} KiB gzipped (budget ${budget.limit / KiB} KiB)`);
}
regionSizes.sort((a, b) => b.size - a.size);
const largest = regionSizes[0];
const tr = regionSizes.find((entry) => entry.file === 'regions/TR.json');
if (largest)
  console.log(
    `✔ country files: largest ${largest.file} ${(largest.size / KiB).toFixed(1)} KiB, TR ${((tr?.size ?? 0) / KiB).toFixed(1)} KiB (budget 4 KiB each)`,
  );
if (failed) {
  console.error('Size budget exceeded.');
  process.exit(1);
}
