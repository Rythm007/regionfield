/**
 * The same answer computed two different ways must agree everywhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCountries, getCountry, getRegion, getRegions, getSubdivisions } from '../../src/index.ts';
import { collationLocale } from '../../scripts/lib/sort.ts';

const countries = getCountries('en');

test('looking a subdivision up by index agrees with scanning the full list, for all 5,046 codes', () => {
  let checked = 0;
  for (const country of countries) {
    for (const region of getSubdivisions(country.code)) {
      assert.deepEqual(getRegion(region.code), region);
      assert.deepEqual(getRegion(region.code.toLowerCase()), region);
      checked++;
    }
  }
  assert.equal(checked, 5046);
});

test('the order fixed at build time agrees with sorting again at run time', () => {
  for (const country of countries) {
    if (country.code === 'JP') continue; // official order, by code
    const regions = getRegions(country.code);
    const collator = new Intl.Collator(collationLocale(country.code));
    const resorted = [...regions].sort((a, b) => collator.compare(a.name, b.name) || (a.code < b.code ? -1 : 1));
    assert.deepEqual(regions, resorted, country.code);
  }
});

test('every address-list region is one of the country\'s subdivisions', () => {
  for (const country of countries) {
    const all = new Map(getSubdivisions(country.code).map((region) => [region.code, region]));
    for (const region of getRegions(country.code)) assert.deepEqual(all.get(region.code), region, region.code);
  }
});

test('finding a country by alpha-2, alpha-3 and numeric code gives the same country', () => {
  for (const country of countries) {
    assert.deepEqual(getCountry(country.code, 'en'), country);
    assert.deepEqual(getCountry(country.alpha3, 'en'), country);
    assert.deepEqual(getCountry(country.numeric, 'en'), country);
  }
});

test('alpha-3 and numeric codes are unique', () => {
  assert.equal(new Set(countries.map((country) => country.alpha3)).size, countries.length);
  assert.equal(new Set(countries.map((country) => country.numeric)).size, countries.length);
});

test('no two regions in an address list share a name', () => {
  for (const country of countries) {
    const names = getRegions(country.code).map((region) => region.name.toLocaleLowerCase('und'));
    assert.equal(new Set(names).size, names.length, country.code);
  }
});
