import { loadCountryFile } from './load.ts';
import { toRegion } from './shared.ts';
import type { AddressField, Region } from './types.ts';

export { getCountries, getCountry } from './countries.ts';
export { dataVersion } from './generated/countries.ts';
export type { AddressField, Country, CountryFile, LabelType, Region, RegionTuple } from './types.ts';

/** Like getRegions, but loads only the one country it is asked for. */
export async function loadRegions(country: string): Promise<Region[]> {
  const file = await loadCountryFile(country);
  return file ? file.regions.map(toRegion) : [];
}

/** Like getAddressField, but loads only the one country it is asked for. */
export async function loadAddressField(country: string): Promise<AddressField | undefined> {
  const file = await loadCountryFile(country);
  return file && { ...file.field };
}
