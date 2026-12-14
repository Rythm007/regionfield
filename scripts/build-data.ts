/**
 * Turns the snapshot in sources/ into the data the library ships:
 *
 *   src/generated/countries.ts      ISO 3166-1 list (small, always loaded)
 *   src/generated/subdivisions.ts   every country's data for the synchronous API
 *   src/generated/regions/XX.ts     one module per country for lazy loading
 *   src/generated/loaders.ts        map of country code -> dynamic import
 *   src/generated/json/XX.json      one JSON file per country, served by the CDN
 *   data/report.md                  what was decided for every country, and why
 *
 * Run with `npm run data`. The output is deterministic: the same sources
 * always give byte-identical files.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { addressField, selectAddressRegions, type GoogleRule, type Subdivision } from './lib/address-list.ts';
import { applyFieldOverride, applyListOverride, checkIsoCount, validateOverrides, type Override } from './lib/overrides.ts';
import { disambiguate, displayName } from './lib/names.ts';
import { sortRegions } from './lib/sort.ts';
import { LABEL_TYPES } from '../src/labels.ts';
import type { AddressField, CountryFile, LabelType, RegionTuple } from '../src/types.ts';

const ROOT = new URL('../', import.meta.url);
const GENERATED = new URL('src/generated/', ROOT);

interface IsoCountry {
  alpha_2: string;
  alpha_3: string;
  numeric: string;
  name: string;
  common_name?: string;
}

interface SourceInfo {
  isoCodes: { version: string; isoCodesVersion: string };
  googleAddress: { sha256: string };
}

export interface CountryResult {
  code: string;
  file: CountryFile;
  /** Subdivisions that are not on the address list, in code order. */
  others: RegionTuple[];
  unmatched: string[];
  googleShows: boolean;
  override: Override | undefined;
}

async function readJson<T>(path: string): Promise<T> {
  return JSON.parse(await readFile(new URL(path, ROOT), 'utf8')) as T;
}

function checkSources(countries: IsoCountry[], subdivisions: Subdivision[]) {
  const problems: string[] = [];
  const countryCodes = new Set<string>();
  for (const country of countries) {
    if (!/^[A-Z]{2}$/.test(country.alpha_2)) problems.push(`bad alpha-2 code ${country.alpha_2}`);
    if (!/^[A-Z]{3}$/.test(country.alpha_3)) problems.push(`bad alpha-3 code ${country.alpha_3}`);
    if (!/^\d{3}$/.test(country.numeric)) problems.push(`bad numeric code ${country.numeric}`);
    if (countryCodes.has(country.alpha_2)) problems.push(`duplicate country ${country.alpha_2}`);
    countryCodes.add(country.alpha_2);
  }
  const codes = new Set<string>();
  for (const entry of subdivisions) {
    if (!/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(entry.code)) problems.push(`bad subdivision code ${entry.code}`);
    if (!countryCodes.has(entry.code.slice(0, 2))) problems.push(`${entry.code} belongs to no country`);
    if (codes.has(entry.code)) problems.push(`duplicate subdivision ${entry.code}`);
    if (entry.name.trim() !== entry.name || entry.name === '') problems.push(`${entry.code} has a badly spaced name`);
    if (entry.type.trim() === '') problems.push(`${entry.code} has no type`);
    codes.add(entry.code);
  }
  for (const entry of subdivisions) {
    if (entry.parent === undefined) continue;
    if (!codes.has(entry.parent)) problems.push(`${entry.code} has an unknown parent ${entry.parent}`);
    else if (entry.parent.slice(0, 2) !== entry.code.slice(0, 2)) problems.push(`${entry.code} has a foreign parent`);
  }
  if (problems.length > 0) throw new Error(`The source data looks broken:\n  ${problems.join('\n  ')}`);
}

function toTuple(entry: Subdivision): RegionTuple {
  return entry.parent === undefined ? [entry.code, entry.name, entry.type] : [entry.code, entry.name, entry.type, entry.parent];
}

export function buildCountry(
  code: string,
  subdivisions: Subdivision[],
  rule: GoogleRule | undefined,
  override: Override | undefined,
): CountryResult {
  checkIsoCount(override, subdivisions.length, code);
  const selection = selectAddressRegions(code, subdivisions, rule);
  const codes = applyListOverride(selection.codes, override, code);
  const listed = new Set(codes);
  const types = subdivisions.filter((entry) => listed.has(entry.code)).map((entry) => entry.type);
  const field = applyFieldOverride(addressField(rule, types), override, codes.length, code) as AddressField;
  const listedEntries = subdivisions.filter((entry) => listed.has(entry.code));
  const names = disambiguate(listedEntries);
  const regions = sortRegions(
    listedEntries.map((entry, index) => ({ ...entry, name: names[index] as string })),
    code,
    override?.order ?? 'name',
  ).map(toTuple);
  const others = subdivisions
    .filter((entry) => !listed.has(entry.code))
    .sort((a, b) => (a.code < b.code ? -1 : 1))
    .map(toTuple);
  return {
    code,
    file: { field, regions },
    others,
    unmatched: selection.unmatched,
    googleShows: Boolean(rule?.fmt?.includes('%S')),
    override,
  };
}

const HEADER = '// Generated by scripts/build-data.ts from the files in sources/. Do not edit.\n';

function countriesModule(countries: IsoCountry[], version: string) {
  const rows = countries.map((country) =>
    JSON.stringify([country.alpha_2, country.alpha_3, country.numeric, country.common_name ?? country.name]),
  );
  return `${HEADER}
/** Release of Debian's iso-codes the data comes from. */
export const dataVersion = ${JSON.stringify(version)};

/** [alpha-2, alpha-3, numeric, English name], in alpha-2 order. */
export const countries: readonly (readonly [string, string, string, string])[] = [
${rows.map((row) => `  ${row},`).join('\n')}
];
`;
}

function subdivisionsModule(results: CountryResult[]) {
  const rows = results.map(
    (result) => `  ${result.code}: ${JSON.stringify(JSON.stringify({ ...result.file, others: result.others }))},`,
  );
  return `${HEADER}
/**
 * Every country's data as JSON text, parsed on first use so that loading
 * the module stays cheap: {"field", "regions" (address list, display
 * order), "others" (remaining subdivisions, code order)}.
 */
export const subdivisions: Readonly<Record<string, string>> = {
${rows.join('\n')}
};
`;
}

function regionModule(file: CountryFile) {
  return `${HEADER}import type { CountryFile } from '../../types.ts';

const data: CountryFile = ${JSON.stringify(file)};
export default data;
`;
}

function loadersModule(codes: string[]) {
  return `${HEADER}import type { CountryFile } from '../types.ts';

type Loader = () => Promise<{ default: CountryFile }>;

/** One dynamic import per country, so bundlers emit each country as its own small chunk. */
export const loaders: Readonly<Record<string, Loader>> = {
${codes.map((code) => `  ${code}: () => import('./regions/${code}.ts'),`).join('\n')}
};
`;
}

function report(results: CountryResult[], info: SourceInfo, extraGoogle: string[]) {
  const shown = results.filter((result) => result.file.field.show);
  const lines = [
    '# Data report',
    '',
    `Generated by \`npm run data\` from iso-codes ${info.isoCodes.isoCodesVersion} (pycountry ${info.isoCodes.version}) and Google libaddressinput`,
    `(countryinfo.txt, sha256 ${info.googleAddress.sha256.slice(0, 12)}). Do not edit by hand.`,
    '',
    `- Countries: ${results.length}`,
    `- Subdivisions: ${results.reduce((sum, result) => sum + result.file.regions.length + result.others.length, 0)}`,
    `- Countries whose address form shows a region field: ${shown.length} (required in ${shown.filter((result) => result.file.field.required).length})`,
    '',
    '## Countries with a region field',
    '',
    '| Country | Regions | Label | Required |',
    '| --- | ---: | --- | --- |',
    ...shown.map(
      (result) =>
        `| ${result.code} | ${result.file.regions.length} | ${result.file.field.label} | ${result.file.field.required ? 'yes' : 'no'} |`,
    ),
    '',
    "## Hidden although Google's address format has a region line",
    '',
    '| Country | Why |',
    '| --- | --- |',
    ...results
      .filter((result) => result.googleShows && !result.file.field.show)
      .map(
        (result) =>
          `| ${result.code} | ${result.override?.show === false ? result.override.reason : 'ISO has no subdivisions for it.'} |`,
      ),
    '',
    '## Overrides (data/overrides.json)',
    '',
    '| Country | Change | Reason |',
    '| --- | --- | --- |',
    ...results
      .filter((result) => result.override)
      .map((result) => {
        const { reason, ...change } = result.override as Override;
        return `| ${result.code} | \`${JSON.stringify(change)}\` | ${reason} |`;
      }),
    '',
    '## Google keys with no ISO subdivision',
    '',
    "These names or codes from Google's list were not found in ISO. They are reported, not used:",
    'the list itself always comes from ISO.',
    '',
    ...results
      .filter((result) => result.unmatched.length > 0)
      .map((result) => `- ${result.code}: ${result.unmatched.join(', ')}`),
    '',
    `Google countries that are not in ISO 3166-1 (ignored): ${extraGoogle.join(', ') || 'none'}.`,
    '',
  ];
  return lines.join('\n');
}

async function main() {
  const info = await readJson<SourceInfo>('sources/sources.json');
  const countries = await readJson<IsoCountry[]>('sources/iso3166-1.json');
  const subdivisions = (await readJson<Subdivision[]>('sources/iso3166-2.json')).map((entry) => ({
    ...entry,
    name: displayName(entry.name),
  }));
  const google = await readJson<Record<string, GoogleRule>>('sources/google-address.json');
  checkSources(countries, subdivisions);

  const labels = new Set<string>(LABEL_TYPES);
  const newLabels = Object.entries(google).filter(([, rule]) => rule.state_name_type && !labels.has(rule.state_name_type));
  if (newLabels.length > 0) {
    throw new Error(
      `Google uses region labels the library does not know yet; add them to src/types.ts and src/labels.ts: ${newLabels
        .map(([code, rule]) => `${code}=${rule.state_name_type}`)
        .join(', ')}`,
    );
  }

  const overrides = validateOverrides(await readJson('data/overrides.json'), {
    countries: new Set(countries.map((country) => country.alpha_2)),
    subdivisions: new Set(subdivisions.map((entry) => entry.code)),
    labels,
  });

  const byCountry = new Map<string, Subdivision[]>();
  for (const entry of subdivisions) {
    const code = entry.code.slice(0, 2);
    byCountry.set(code, [...(byCountry.get(code) ?? []), entry]);
  }
  countries.sort((a, b) => (a.alpha_2 < b.alpha_2 ? -1 : 1));
  const results = countries.map((country) =>
    buildCountry(country.alpha_2, byCountry.get(country.alpha_2) ?? [], google[country.alpha_2], overrides[country.alpha_2]),
  );
  for (const result of results) {
    if (!labels.has(result.file.field.label as LabelType))
      throw new Error(`${result.code}: unknown label ${result.file.field.label}`);
  }

  await rm(GENERATED, { recursive: true, force: true });
  await mkdir(new URL('regions/', GENERATED), { recursive: true });
  await mkdir(new URL('json/', GENERATED), { recursive: true });
  const codes = results.map((result) => result.code);
  await Promise.all([
    writeFile(new URL('countries.ts', GENERATED), countriesModule(countries, info.isoCodes.isoCodesVersion)),
    writeFile(new URL('subdivisions.ts', GENERATED), subdivisionsModule(results)),
    writeFile(new URL('loaders.ts', GENERATED), loadersModule(codes)),
    writeFile(
      new URL('data/report.md', ROOT),
      report(
        results,
        info,
        Object.keys(google)
          .filter((code) => !codes.includes(code))
          .sort(),
      ),
    ),
    ...results.flatMap((result) => [
      writeFile(new URL(`regions/${result.code}.ts`, GENERATED), regionModule(result.file)),
      writeFile(new URL(`json/${result.code}.json`, GENERATED), JSON.stringify(result.file)),
    ]),
  ]);

  const shown = results.filter((result) => result.file.field.show).length;
  console.log(`Built ${results.length} countries, ${subdivisions.length} subdivisions; region field shown for ${shown}.`);
}

if (import.meta.main ?? process.argv[1] === new URL(import.meta.url).pathname) await main();
