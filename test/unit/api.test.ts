import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRegion,
  dataVersion,
  getAddressField,
  getCountries,
  getCountry,
  getRegion,
  getRegions,
  getSubdivisions,
} from '../../src/index.ts';

test('getCountries lists every ISO 3166-1 country with its codes', () => {
  const countries = getCountries('en');
  assert.equal(countries.length, 249);
  const germany = countries.find((country) => country.code === 'DE');
  assert.deepEqual(germany, { code: 'DE', alpha3: 'DEU', numeric: '276', name: 'Germany' });
});

test('getCountries names and sorts countries in the requested language', () => {
  const countries = getCountries('de');
  assert.equal(countries.find((country) => country.code === 'DE')?.name, 'Deutschland');
  const names = countries.map((country) => country.name);
  const collator = new Intl.Collator('de');
  assert.deepEqual(names, [...names].sort(collator.compare));
});

test('getCountries never throws on a bad locale and still returns names', () => {
  for (const locale of ['', 'not a locale', '@@', 'x'.repeat(300)]) {
    const countries = getCountries(locale);
    assert.equal(countries.length, 249);
    assert.ok(countries.every((country) => country.name.length > 0));
  }
});

test('getCountries returns a fresh list each time', () => {
  const first = getCountries('en');
  (first[0] as { name: string }).name = 'changed';
  first.pop();
  assert.notEqual(getCountries('en')[0]?.name, 'changed');
  assert.equal(getCountries('en').length, 249);
});

test('getCountry finds a country by alpha-2, alpha-3 or numeric code, ignoring case and spaces', () => {
  for (const input of ['TR', 'tr', ' Tr ', 'TUR', 'tur', '792']) {
    assert.equal(getCountry(input, 'en')?.code, 'TR', input);
  }
  assert.equal(getCountry('TR', 'tr')?.name, 'Türkiye');
});

test('getCountry returns undefined for anything that is not a country code', () => {
  for (const input of ['', 'T', 'ZZ', 'TURK', '999', '79', 'TR-34', null, undefined, 42, {}, ['TR']]) {
    assert.equal(getCountry(input as string), undefined, String(input));
  }
});

test('getRegions gives the address list of a country, sorted for display', () => {
  const regions = getRegions('TR');
  assert.equal(regions.length, 81);
  assert.deepEqual(regions[0], { code: 'TR-01', name: 'Adana', type: 'Province' });
  const names = regions.map((region) => region.name);
  assert.ok(names.indexOf('Iğdır') < names.indexOf('İstanbul'));
  assert.ok(names.indexOf('Çanakkale') < names.indexOf('Denizli'));
});

test('getRegions picks the level people write on addresses', () => {
  assert.equal(getRegions('us').length, 56);
  assert.ok(!getRegions('US').some((region) => region.code === 'US-UM'));
  assert.equal(getRegions('IE').length, 26);
  assert.ok(getRegions('IE').every((region) => region.type === 'County'));
  const spain = getRegions('ES').map((region) => region.code);
  assert.equal(spain.length, 52);
  assert.ok(spain.includes('ES-CE') && spain.includes('ES-ML') && spain.includes('ES-B'));
  assert.ok(getRegions('IT').some((region) => region.code === 'IT-23'));
  assert.equal(getRegions('IQ').length, 18);
});

test('getRegions keeps the parent of nested regions', () => {
  const barcelona = getRegions('ES').find((region) => region.code === 'ES-B');
  assert.deepEqual(barcelona, { code: 'ES-B', name: 'Barcelona', type: 'Province', parent: 'ES-CT' });
});

test('getRegions lists Japanese prefectures in official order', () => {
  const codes = getRegions('JP').map((region) => region.code);
  assert.equal(codes.length, 47);
  assert.deepEqual(codes, [...codes].sort());
});

test('getRegions returns an empty list for unknown input and countries without subdivisions', () => {
  for (const input of ['ZZ', 'HK', '', 'TUR', null, undefined, 7, '__proto__', 'constructor']) {
    assert.deepEqual(getRegions(input as string), [], String(input));
  }
});

test('letters that change when upper-cased are not mistaken for codes', () => {
  // 'ß'.toUpperCase() is 'SS', South Sudan; 'ﬀ' becomes 'FF'; 'ı' becomes 'I'.
  assert.deepEqual(getRegions('ß'), []);
  assert.equal(getCountry('ß'), undefined);
  assert.equal(getAddressField('ß'), undefined);
  assert.equal(getRegion('ß-EC'), undefined);
  assert.deepEqual(getRegions('ﬀ'), []);
  assert.equal(getCountry('tır'), undefined);
});

test('getRegions returns fresh objects each time', () => {
  const first = getRegions('TR');
  (first[0] as { name: string }).name = 'changed';
  assert.equal(getRegions('TR')[0]?.name, 'Adana');
});

test('getSubdivisions lists every level of a country in code order', () => {
  const all = getSubdivisions('GB');
  const codes = all.map((region) => region.code);
  assert.deepEqual(codes, [...codes].sort());
  assert.ok(codes.includes('GB-ENG') && codes.includes('GB-KEN'));
  assert.equal(all.find((region) => region.code === 'GB-KEN')?.parent, 'GB-ENG');
  assert.deepEqual(getSubdivisions('nope'), []);
});

test('getSubdivisions covers all 5,046 ISO 3166-2 entries exactly once', () => {
  const codes = getCountries('en').flatMap((country) => getSubdivisions(country.code).map((region) => region.code));
  assert.equal(codes.length, 5046);
  assert.equal(new Set(codes).size, 5046);
});

test('getRegion finds a subdivision at any level by its code', () => {
  assert.deepEqual(getRegion('tr-34'), { code: 'TR-34', name: 'İstanbul', type: 'Province' });
  assert.deepEqual(getRegion(' GB-KEN '), { code: 'GB-KEN', name: 'Kent', type: 'Two-tier county', parent: 'GB-ENG' });
  assert.equal(getRegion('GB-ENG')?.type, 'Country');
});

test('getRegion returns undefined for anything that is not a known subdivision code', () => {
  for (const input of ['TR-99', 'TR', 'TR-', '-34', 'TR34', 'ZZ-01', 'TR-34-1', '', null, undefined, 34, {}]) {
    assert.equal(getRegion(input as string), undefined, String(input));
  }
});

test('getAddressField tells how the region field should behave', () => {
  assert.deepEqual(getAddressField('US'), { show: true, required: true, label: 'state' });
  assert.deepEqual(getAddressField('tr'), { show: true, required: true, label: 'province' });
  assert.deepEqual(getAddressField('JP'), { show: true, required: true, label: 'prefecture' });
  assert.deepEqual(getAddressField('IE'), { show: true, required: false, label: 'county' });
  assert.equal(getAddressField('DE')?.show, false);
  assert.equal(getAddressField('GB')?.show, false);
  assert.equal(getAddressField('HK')?.show, false);
});

test('getAddressField returns undefined for unknown countries', () => {
  for (const input of ['ZZ', '', 'USA', null, undefined, 1]) {
    assert.equal(getAddressField(input as string), undefined, String(input));
  }
});

test('getAddressField returns a fresh object each time', () => {
  const first = getAddressField('US') as { show: boolean };
  first.show = false;
  assert.equal(getAddressField('US')?.show, true);
});

test('dataVersion names the iso-codes release the data comes from', () => {
  assert.match(dataVersion, /^\d+\.\d+(\.\d+)?$/);
});

test('many different locales still give correct names', () => {
  for (const locale of [
    'de',
    'fr',
    'tr',
    'ja',
    'es',
    'ar',
    'ru',
    'zh',
    'ko',
    'pt',
    'it',
    'nl',
    'pl',
    'sv',
    'fi',
    'da',
    'no',
    'cs',
    'hu',
    'el',
  ]) {
    getCountry('DE', locale);
  }
  for (let index = 0; index < 200; index++) getCountry('DE', `x-${index}`);
  assert.equal(getCountry('DE', 'de')?.name, 'Deutschland');
  assert.equal(getCountry('DE', 'fr')?.name, 'Allemagne');
});

test('Vietnam has no region field while ISO still lists the 63 provinces merged in 2025', () => {
  assert.deepEqual(getAddressField('VN'), { show: false, required: false, label: 'province' });
  assert.equal(getSubdivisions('VN').length, 63);
});

test('China lists its provinces without Hong Kong, Macao and Taiwan, which are countries in the list', () => {
  const codes = getRegions('CN').map((region) => region.code);
  assert.equal(codes.length, 31);
  for (const code of ['CN-HK', 'CN-MO', 'CN-TW']) {
    assert.ok(!codes.includes(code), code);
    assert.ok(getRegion(code), `${code} stays reachable through getRegion`);
  }
  for (const code of ['HK', 'MO', 'TW']) assert.ok(getCountry(code), code);
});

test('checkRegion accepts a region by code, short code or name, ignoring case and spaces', () => {
  for (const value of ['TR-34', ' tr-34 ', '34', 'İstanbul', 'istanbul']) {
    assert.deepEqual(
      checkRegion('TR', value),
      { valid: true, region: { code: 'TR-34', name: 'İstanbul', type: 'Province' } },
      value,
    );
  }
  assert.equal(checkRegion('us', 'ca').region?.code, 'US-CA');
  assert.equal(checkRegion('US', 'California').region?.code, 'US-CA');
});

test('checkRegion asks for a region only where the country requires one', () => {
  assert.deepEqual(checkRegion('TR', ''), { valid: false, error: 'required' });
  assert.deepEqual(checkRegion('US', null), { valid: false, error: 'required' });
  assert.deepEqual(checkRegion('DE', ''), { valid: true });
  assert.deepEqual(checkRegion('MX', undefined), { valid: true });
});

test('checkRegion refuses regions of another country, unknown regions and unknown countries', () => {
  assert.deepEqual(checkRegion('TR', 'US-CA'), { valid: false, error: 'region' });
  assert.deepEqual(checkRegion('TR', 'Atlantis'), { valid: false, error: 'region' });
  assert.deepEqual(checkRegion('DE', 'Bavaria'), { valid: false, error: 'region' });
  assert.deepEqual(checkRegion('CN', 'CN-TW'), { valid: false, error: 'region' }, 'not on the address list');
  for (const country of ['ZZ', '', 'TUR', null, 5]) {
    assert.deepEqual(checkRegion(country as string, 'TR-34'), { valid: false, error: 'country' }, String(country));
  }
});

test('checkRegion accepts regions of countries whose form hides the field, for data-show="always"', () => {
  assert.equal(checkRegion('RO', 'RO-CJ').valid, true);
  assert.equal(checkRegion('DE', 'Bayern').region?.code, 'DE-BY');
});
