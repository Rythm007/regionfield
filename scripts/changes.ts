/**
 * Adds what changed in the sources since an earlier snapshot to the change
 * log in docs/changes.md, and prints the entry (nothing when nothing changed).
 *
 *   node scripts/changes.ts <earlier sources dir> [date]
 *
 * The monthly update copies sources/ aside, runs `npm run sources`, then
 * this script; the entry also goes into the pull request.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { addEntry, diffSources, entryMarkdown, type Snapshot } from './lib/changes.ts';

const ROOT = new URL('../', import.meta.url);

async function snapshot(dir: URL): Promise<Snapshot> {
  const read = async (name: string) => JSON.parse(await readFile(new URL(name, dir), 'utf8'));
  return {
    countries: await read('iso3166-1.json'),
    subdivisions: await read('iso3166-2.json'),
    google: await read('google-address.json'),
  };
}

const [earlierArg, dateArg] = process.argv.slice(2);
if (!earlierArg) throw new Error('Usage: node scripts/changes.ts <earlier sources dir> [date]');
const earlier = new URL(`${earlierArg.replace(/\/?$/, '/')}`, `file://${process.cwd()}/`);
const current = new URL('sources/', ROOT);

const meta = JSON.parse(await readFile(new URL('sources.json', current), 'utf8')) as { isoCodes: { isoCodesVersion: string } };
const date = dateArg ?? new Date().toISOString().slice(0, 10);
const entry = entryMarkdown(diffSources(await snapshot(earlier), await snapshot(current)), {
  date,
  version: meta.isoCodes.isoCodesVersion,
});

if (entry) {
  const docUrl = new URL('docs/changes.md', ROOT);
  await writeFile(docUrl, addEntry(await readFile(docUrl, 'utf8'), entry));
  process.stdout.write(entry);
}
