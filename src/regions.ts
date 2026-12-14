import { subdivisions } from './generated/subdivisions.ts';
import { countryCode, hasKey, matchRegion, subdivisionCode, toRegion, type RegionCheck } from './shared.ts';
import type { AddressField, Region, RegionTuple } from './types.ts';

interface CountryData {
  field: AddressField;
  regions: RegionTuple[];
  others: RegionTuple[];
  index?: Map<string, RegionTuple>;
}

const parsed = new Map<string, CountryData>();

function countryData(input: unknown): CountryData | undefined {
  const code = countryCode(input);
  if (code === undefined || !hasKey(subdivisions, code)) return undefined;
  let data = parsed.get(code);
  if (!data) {
    data = JSON.parse(subdivisions[code] as string) as CountryData;
    parsed.set(code, data);
  }
  return data;
}

/**
 * The regions to offer on an address form for a country ("TR" -> its 81
 * provinces), sorted for display. Empty for unknown input.
 */
export function getRegions(country: string): Region[] {
  return countryData(country)?.regions.map(toRegion) ?? [];
}

/** Every ISO 3166-2 subdivision of a country, all levels, in code order. */
export function getSubdivisions(country: string): Region[] {
  const data = countryData(country);
  if (!data) return [];
  return [...data.regions, ...data.others].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(toRegion);
}

/** One subdivision, at any level, by its ISO 3166-2 code ("TR-34"). */
export function getRegion(code: string): Region | undefined {
  const normalized = subdivisionCode(code);
  const data = normalized && countryData(normalized.slice(0, 2));
  if (!normalized || !data) return undefined;
  data.index ??= new Map([...data.regions, ...data.others].map((tuple) => [tuple[0], tuple]));
  const tuple = data.index.get(normalized);
  return tuple && toRegion(tuple);
}

/**
 * Whether a country's address form should show a region field, whether it
 * is required, and what it is called. Undefined for unknown countries.
 */
export function getAddressField(country: string): AddressField | undefined {
  const field = countryData(country)?.field;
  return field && { ...field };
}

/**
 * Checks a region a form sent for a country, for use on the server: it
 * takes the code ("TR-34"), the short code ("34") or the name ("İstanbul",
 * in any case), and says whether it may be stored. An empty value is fine
 * unless the country's addresses require a region.
 */
export function checkRegion(country: string, value: string | null | undefined): RegionCheck {
  return matchRegion(countryData(country), value);
}
