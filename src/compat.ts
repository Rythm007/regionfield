/**
 * The API of the `iso-3166-2` npm package (last released in 2017), on
 * current data. Moving over is one line:
 *
 *   - import iso3166 from 'iso-3166-2';
 *   + import iso3166 from 'regionfield/compat';
 *
 * Differences from the old package, all on purpose:
 *   - Data is current ISO 3166-2: codes ISO has withdrawn since 2017 are gone.
 *   - A miss is always null (the old package returned {} for a malformed code).
 *   - Input of the wrong type gives null instead of throwing.
 *   - Case, surrounding spaces and accents are forgiven in codes and names.
 *   - Each call returns new objects; the shared data is never changed.
 */
import { countries as rows } from './generated/countries.ts';
import { getSubdivisions } from './regions.ts';
import { fold } from './shared.ts';
import type { Region } from './types.ts';

export interface CompatSubdivision {
  /** ISO subdivision category, e.g. "County". */
  type: string;
  name: string;
  countryName: string;
  /** ISO 3166-1 alpha-2, e.g. "SE". */
  countryCode: string;
  /** The part after the dash, e.g. "O". */
  regionCode: string;
  /** Full ISO 3166-2 code, e.g. "SE-O". */
  code: string;
}

export interface CompatCountry {
  name: string;
  sub: Record<string, { type: string; name: string }>;
  /** ISO 3166-1 alpha-2, e.g. "SE". */
  code: string;
}

type Row = (typeof rows)[number];

/** Names the old package used, or that people still type, for countries ISO now names differently. */
const FORMER_NAMES: Record<string, string> = {
  burma: 'MM',
  'cape verde': 'CV',
  'czech republic': 'CZ',
  'east timor': 'TL',
  'holy see': 'VA',
  'ivory coast': 'CI',
  macau: 'MO',
  macedonia: 'MK',
  palestine: 'PS',
  'saint maarten': 'SX',
  'svalbard and jan mayen islands': 'SJ',
  swaziland: 'SZ',
  turkey: 'TR',
  'viet nam': 'VN',
  'wallis and futuna islands': 'WF',
};

/** Country-name key: folded, "&" read as "and", "St." as "Saint", punctuation ignored. */
function nameKey(text: string): string {
  return fold(text)
    .replace(/&/g, ' and ')
    .replace(/\bst\b\.?/g, 'saint')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

let byName: Map<string, string> | undefined;

/** Every name a country is found by: ISO's English name, the runtime's English name, former names. */
function countryNames(): Map<string, string> {
  if (byName) return byName;
  byName = new Map();
  const english =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
      : undefined;
  for (const row of rows) {
    for (const name of [row[3], english?.of(row[0])]) {
      if (name) byName.set(nameKey(name), row[0]);
    }
  }
  for (const [name, code] of Object.entries(FORMER_NAMES)) byName.set(nameKey(name), code);
  return byName;
}

/** "SE", "swe", " Sweden " -> the country's row. */
function findCountry(input: unknown): Row | undefined {
  if (typeof input !== 'string') return undefined;
  const text = input.trim();
  const upper = text.toUpperCase();
  const row =
    (/^[A-Z]{2}$/.test(upper) && rows.find((r) => r[0] === upper)) ||
    (/^[A-Z]{3}$/.test(upper) && rows.find((r) => r[1] === upper)) ||
    undefined;
  if (row || text === '') return row;
  const code = countryNames().get(nameKey(text));
  return code === undefined ? undefined : rows.find((r) => r[0] === code);
}

function toSubdivision(row: Row, region: Region): CompatSubdivision {
  return {
    type: region.type,
    name: region.name,
    countryName: row[3],
    countryCode: row[0],
    regionCode: region.code.slice(3),
    code: region.code,
  };
}

/**
 * A subdivision by its full code ("SE-O"), or by a country (alpha-2 or
 * alpha-3) and the region's code or name (("SWE", "O"), ("US", "Indiana")).
 * Null when nothing matches.
 */
export function subdivision(country: string, code?: string): CompatSubdivision | null {
  let countryPart: unknown = country;
  let regionPart: unknown = code;
  if (code === undefined) {
    if (typeof country !== 'string') return null;
    const parts = country.trim().split('-');
    if (parts.length !== 2) return null;
    [countryPart, regionPart] = parts;
  }
  const row = findCountry(countryPart);
  if (!row || typeof regionPart !== 'string' || regionPart.trim() === '') return null;
  const regions = getSubdivisions(row[0]);
  const wanted = regionPart.trim();
  const full = `${row[0]}-${wanted.toUpperCase()}`;
  const folded = fold(wanted);
  const region =
    regions.find((r) => r.code === full) ??
    regions.find((r) => r.name === wanted) ??
    regions.find((r) => fold(r.name) === folded);
  return region ? toSubdivision(row, region) : null;
}

function toCountry(row: Row): CompatCountry {
  const sub: CompatCountry['sub'] = {};
  for (const region of getSubdivisions(row[0])) sub[region.code] = { type: region.type, name: region.name };
  return { name: row[3], sub, code: row[0] };
}

/** A country and all its subdivisions, by alpha-2, alpha-3 or English name. Null when nothing matches. */
export function country(code: string): CompatCountry | null {
  const row = findCountry(code);
  return row ? toCountry(row) : null;
}

/** All of it, in the old package's layout: { SE: { name, sub: { "SE-O": { type, name } } } }. */
export const data: Record<string, Omit<CompatCountry, 'code'>> = {};
for (const row of rows) {
  const { name, sub } = toCountry(row);
  data[row[0]] = { name, sub };
}

/** ISO 3166-1 alpha-3 to alpha-2: { SWE: "SE" }. */
export const codes: Record<string, string> = {};
for (const row of rows) codes[row[1]] = row[0];

const iso3166 = { subdivision, country, data, codes };
export default iso3166;
