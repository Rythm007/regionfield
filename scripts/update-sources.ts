/**
 * Downloads the upstream data that regionfield is built from and stores a
 * normalized snapshot in sources/. Run it with `npm run sources`.
 *
 * Sources:
 *  1. ISO 3166-1 and ISO 3166-2 lists from Debian's iso-codes project.
 *     They are read from the pycountry wheel on PyPI, which ships the
 *     iso-codes JSON files unchanged. The wheel's SHA-256 is checked
 *     against the digest that PyPI publishes.
 *  2. Address format rules from Google's libaddressinput project
 *     (testdata/countryinfo.txt): whether a country's postal address has a
 *     region line, whether it is required, what it is called, and which
 *     regions appear in it.
 *
 * Nothing here runs at install time; the snapshot is committed so that
 * every build is reproducible and every data change shows up in review.
 */
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { isoCodesVersion } from './lib/history.ts';
import { readZipEntry } from './lib/zip.ts';

const SOURCES_DIR = new URL('../sources/', import.meta.url);
const PYPI_PROJECT_URL = 'https://pypi.org/pypi/pycountry/json';
const PYCOUNTRY_HISTORY_URL_BASE = 'https://raw.githubusercontent.com/pycountry/pycountry';
const GOOGLE_COUNTRY_INFO_URL = 'https://raw.githubusercontent.com/google/libaddressinput/master/testdata/countryinfo.txt';

/** Fields kept from Google's per-country address metadata. */
const GOOGLE_FIELDS = ['fmt', 'require', 'state_name_type', 'sub_keys', 'sub_isoids'] as const;

interface PypiFile {
  filename: string;
  url: string;
  packagetype: string;
  digests: { sha256: string };
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { headers: { 'user-agent': 'regionfield-data-updater' } });
  if (!response.ok) throw new Error(`GET ${url} failed: ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

function sha256(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

async function fetchIsoCodes() {
  const project = JSON.parse((await download(PYPI_PROJECT_URL)).toString('utf8')) as {
    info: { version: string };
    urls: PypiFile[];
  };
  const wheel = project.urls.find((file) => file.packagetype === 'bdist_wheel');
  if (!wheel) throw new Error(`No wheel published for pycountry ${project.info.version}`);
  const bytes = await download(wheel.url);
  const digest = sha256(bytes);
  if (digest !== wheel.digests.sha256) {
    throw new Error(`Checksum mismatch for ${wheel.filename}: got ${digest}, PyPI says ${wheel.digests.sha256}`);
  }
  const read = (name: string) => JSON.parse(readZipEntry(bytes, `pycountry/databases/${name}`).toString('utf8'));
  const countries = read('iso3166-1.json')['3166-1'] as Record<string, string>[];
  const subdivisions = read('iso3166-2.json')['3166-2'] as Record<string, string>[];
  if (countries.length < 240 || subdivisions.length < 4500) {
    throw new Error(`Suspiciously small ISO data: ${countries.length} countries, ${subdivisions.length} subdivisions`);
  }
  // The iso-codes release inside this pycountry release, from pycountry's own change log.
  const history = (await download(`${PYCOUNTRY_HISTORY_URL_BASE}/${project.info.version}/HISTORY.txt`)).toString('utf8');
  const isoCodes = isoCodesVersion(history, project.info.version);
  if (!isoCodes) throw new Error(`pycountry ${project.info.version}: its HISTORY.txt names no iso-codes release`);
  return {
    meta: {
      package: 'pycountry',
      version: project.info.version,
      isoCodesVersion: isoCodes,
      file: wheel.filename,
      sha256: digest,
    },
    countries,
    subdivisions,
  };
}

async function fetchGoogleAddressRules() {
  const bytes = await download(GOOGLE_COUNTRY_INFO_URL);
  const rules: Record<string, Record<string, string>> = {};
  for (const line of bytes.toString('utf8').split('\n')) {
    // Country-level records look like: data/TR={"id":"data/TR",...}
    const match = /^data\/([A-Z]{2})=(\{.*\})$/.exec(line.trim());
    if (!match) continue;
    const [, country, json] = match as unknown as [string, string, string];
    const record = JSON.parse(json) as Record<string, string>;
    const kept: Record<string, string> = {};
    for (const field of GOOGLE_FIELDS) {
      if (typeof record[field] === 'string') kept[field] = record[field];
    }
    rules[country] = kept;
  }
  if (Object.keys(rules).length < 200) {
    throw new Error(`Suspiciously small address data: ${Object.keys(rules).length} countries`);
  }
  return { meta: { url: GOOGLE_COUNTRY_INFO_URL, sha256: sha256(bytes) }, rules };
}

/** Stable JSON: sorted object keys, one record per line, so diffs stay readable. */
function toJson(value: unknown): string {
  const sortKeys = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sortKeys);
    if (input && typeof input === 'object') {
      return Object.fromEntries(
        Object.keys(input as object)
          .sort()
          .map((key) => [key, sortKeys((input as Record<string, unknown>)[key])]),
      );
    }
    return input;
  };
  const sorted = sortKeys(value);
  if (Array.isArray(sorted)) return `[\n${sorted.map((item) => '  ' + JSON.stringify(item)).join(',\n')}\n]\n`;
  const entries = Object.entries(sorted as Record<string, unknown>);
  return `{\n${entries.map(([key, item]) => `  ${JSON.stringify(key)}: ${JSON.stringify(item)}`).join(',\n')}\n}\n`;
}

async function main() {
  await mkdir(SOURCES_DIR, { recursive: true });
  const [iso, google] = await Promise.all([fetchIsoCodes(), fetchGoogleAddressRules()]);

  const byCode = (a: Record<string, string>, b: Record<string, string>, key: string) =>
    (a[key] ?? '') < (b[key] ?? '') ? -1 : 1;
  iso.countries.sort((a, b) => byCode(a, b, 'alpha_2'));
  iso.subdivisions.sort((a, b) => byCode(a, b, 'code'));

  await writeFile(new URL('iso3166-1.json', SOURCES_DIR), toJson(iso.countries));
  await writeFile(new URL('iso3166-2.json', SOURCES_DIR), toJson(iso.subdivisions));
  await writeFile(new URL('google-address.json', SOURCES_DIR), toJson(google.rules));
  await writeFile(
    new URL('sources.json', SOURCES_DIR),
    JSON.stringify({ isoCodes: iso.meta, googleAddress: google.meta }, null, 2) + '\n',
  );

  console.log(
    `ISO: ${iso.countries.length} countries, ${iso.subdivisions.length} subdivisions (iso-codes ${iso.meta.isoCodesVersion}, pycountry ${iso.meta.version})`,
  );
  console.log(`Google address rules: ${Object.keys(google.rules).length} countries`);
}

await main();
