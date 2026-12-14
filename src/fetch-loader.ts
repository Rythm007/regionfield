import { countries } from './generated/countries.ts';
import { countryCode } from './shared.ts';
import type { CountryFile } from './types.ts';

const KNOWN = new Set(countries.map((row) => row[0]));

/**
 * Where the <script> build finds the per-country JSON files.
 * - Loaded by file name (".../dist/auto.js"): "regions/" next to the file.
 * - Loaded by package URL ("https://cdn.jsdelivr.net/npm/regionfield"):
 *   "dist/regions/" inside the package.
 * - Unknown (e.g. bundled into another script): this release on jsDelivr.
 */
export function dataBase(scriptSrc: string | undefined, version: string): string {
  let url: URL;
  try {
    url = new URL(scriptSrc ?? '');
  } catch {
    return `https://cdn.jsdelivr.net/npm/regionfield@${version}/dist/regions/`;
  }
  url.search = '';
  url.hash = '';
  if (/\.js$/i.test(url.pathname)) return new URL('regions/', url).href;
  url.pathname = url.pathname.replace(/\/?$/, '/dist/regions/');
  return url.href;
}

/** Loads country files over HTTP, one request per country, retrying after a failure. */
export function fetchLoader(base: string, fetcher: typeof fetch = (...args) => fetch(...args)) {
  const files = new Map<string, Promise<CountryFile>>();
  return (country: string): Promise<CountryFile> | undefined => {
    const code = countryCode(country);
    if (code === undefined || !KNOWN.has(code)) return undefined;
    let file = files.get(code);
    if (!file) {
      const url = `${base}${code}.json`;
      file = fetcher(url)
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
          return response.json() as Promise<unknown>;
        })
        .then((data) => {
          if (!isCountryFile(data)) throw new Error(`${url} is not a regionfield country file`);
          return data;
        });
      files.set(code, file);
      file.catch(() => files.delete(code));
    }
    return file;
  };
}

function isCountryFile(value: unknown): value is CountryFile {
  if (typeof value !== 'object' || value === null) return false;
  const { field, regions } = value as { field?: { show?: unknown }; regions?: unknown };
  return typeof field === 'object' && field !== null && typeof field.show === 'boolean' && Array.isArray(regions);
}
