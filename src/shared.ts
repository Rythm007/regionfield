import type { CountryFile, Region, RegionTuple } from './types.ts';

/**
 * "tr", " TR " -> "TR". Anything else, including letters that change when
 * upper-cased ("ß" becomes "SS"), gives undefined.
 */
export function countryCode(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const code = input.trim();
  return /^[A-Za-z]{2}$/.test(code) ? code.toUpperCase() : undefined;
}

/** "tr-34" -> "TR-34"; undefined unless it looks like an ISO 3166-2 code. */
export function subdivisionCode(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const code = input.trim();
  return /^[A-Za-z]{2}-[A-Za-z0-9]{1,3}$/.test(code) ? code.toUpperCase() : undefined;
}

export function hasKey(record: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

export function toRegion([code, name, type, parent]: RegionTuple): Region {
  return parent === undefined ? { code, name, type } : { code, name, type, parent };
}

/** The answer of checkRegion. */
export interface RegionCheck {
  /** Whether the value can be stored as the region of an address in that country. */
  valid: boolean;
  /**
   * Why not: "country" when the country is unknown, "required" when the
   * value is empty but the country's addresses need a region, "region"
   * when the value is not one of the country's regions.
   */
  error?: 'country' | 'required' | 'region';
  /** The region the value names, when it names one. */
  region?: Region;
}

/** Upper-case-free, accent-free form for forgiving name matches ("İSTANBUL" ~ "istanbul"). */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase().replace(/ß/g, 'ss');
}

/**
 * Matches what a form sent (code "TR-34", short code "34" or the name)
 * against a country's address list; see checkRegion.
 */
export function matchRegion(file: CountryFile | undefined, value: unknown): RegionCheck {
  if (!file) return { valid: false, error: 'country' };
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
    return file.field.required ? { valid: false, error: 'required' } : { valid: true };
  }
  if (typeof value !== 'string') return { valid: false, error: 'region' };
  const text = value.trim();
  const upper = /^[A-Za-z0-9-]+$/.test(text) ? text.toUpperCase() : undefined;
  const country = file.regions[0]?.[0].slice(0, 2);
  const byCode = file.regions.find(([code]) => code === upper || code === `${country}-${upper}`);
  const byName = byCode ?? file.regions.find(([, name]) => name === text);
  const folded = fold(text);
  const loose = byName ? [byName] : file.regions.filter(([, name]) => fold(name) === folded);
  const tuple = loose.length === 1 ? loose[0] : undefined;
  return tuple ? { valid: true, region: toRegion(tuple) } : { valid: false, error: 'region' };
}
