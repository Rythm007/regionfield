import type { Region, RegionTuple } from './types.ts';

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
