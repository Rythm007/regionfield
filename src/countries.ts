import { countries as rows } from './generated/countries.ts';
import { countryCode } from './shared.ts';
import type { Country } from './types.ts';

type Row = (typeof rows)[number];

interface Namer {
  locale: string | undefined;
  name: (row: Row) => string;
}

/**
 * Country names come from the browser or Node itself (Intl.DisplayNames),
 * so every language works without shipping translations. Where the runtime
 * has no name, the English ISO name is used.
 */
function namer(locale: unknown): Namer {
  if (typeof Intl === 'undefined' || typeof Intl.DisplayNames !== 'function') {
    return { locale: undefined, name: (row) => row[3] };
  }
  let names: Intl.DisplayNames;
  try {
    names = new Intl.DisplayNames(typeof locale === 'string' && locale !== '' ? [locale] : undefined, {
      type: 'region',
      fallback: 'none',
    });
  } catch {
    names = new Intl.DisplayNames(undefined, { type: 'region', fallback: 'none' });
  }
  return { locale: names.resolvedOptions().locale, name: (row) => names.of(row[0]) || row[3] };
}

function toCountry(row: Row, name: string): Country {
  return { code: row[0], alpha3: row[1], numeric: row[2], name };
}

// Keyed by the locale the runtime resolved, not by the caller's input,
// so a server passing raw Accept-Language headers cannot grow it forever.
const sortedLists = new Map<string, readonly Country[]>();

/**
 * All ISO 3166-1 countries, named and sorted in the given language
 * (default: the runtime's language). Each call returns new objects.
 */
export function getCountries(locale?: string): Country[] {
  const { locale: resolved, name } = namer(locale);
  const key = resolved ?? '';
  let list = sortedLists.get(key);
  if (!list) {
    const collator = new Intl.Collator(resolved);
    list = rows.map((row) => toCountry(row, name(row))).sort((a, b) => collator.compare(a.name, b.name));
    sortedLists.set(key, list);
  }
  return list.map((country) => ({ ...country }));
}

/**
 * One country by its alpha-2 ("TR"), alpha-3 ("TUR") or numeric ("792")
 * code, named in the given language. Undefined when there is no such country.
 */
export function getCountry(code: string, locale?: string): Country | undefined {
  const row = findRow(code);
  return row && toCountry(row, namer(locale).name(row));
}

function findRow(input: unknown): Row | undefined {
  const alpha2 = countryCode(input);
  if (alpha2) return rows.find((row) => row[0] === alpha2);
  if (typeof input !== 'string') return undefined;
  const code = input.trim();
  if (/^[A-Za-z]{3}$/.test(code)) return rows.find((row) => row[1] === code.toUpperCase());
  if (/^\d{3}$/.test(code)) return rows.find((row) => row[2] === code);
  return undefined;
}
