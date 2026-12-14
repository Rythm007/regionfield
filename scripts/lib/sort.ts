/**
 * Region lists are sorted once, at build time, in the alphabet of the
 * country they belong to: Turkish names in Turkish order, Spanish names in
 * Spanish order. Region names are written in the country's own language,
 * so that is the order a local reader expects whatever the page language.
 */

/** The most likely language of a country, e.g. "TR" -> "tr", "CH" -> "de". */
export function collationLocale(country: string): string {
  return new Intl.Locale(`und-${country}`).maximize().language;
}

export function sortRegions<T extends { code: string; name: string }>(
  regions: readonly T[],
  country: string,
  order: 'name' | 'code' = 'name',
): T[] {
  const byCode = (a: T, b: T) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  if (order === 'code') return [...regions].sort(byCode);
  const collator = new Intl.Collator(collationLocale(country));
  return [...regions].sort((a, b) => collator.compare(a.name, b.name) || byCode(a, b));
}
