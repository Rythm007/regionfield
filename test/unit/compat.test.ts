import { test } from 'node:test';
import assert from 'node:assert/strict';
import iso3166, { codes, country, data, subdivision } from '../../src/compat.ts';
import { getCountries, getSubdivisions } from '../../src/index.ts';

// The examples in the iso-3166-2 package's README, with current data.

test('subdivision finds a region by its full code', () => {
  assert.deepEqual(subdivision('SE-O'), {
    type: 'County',
    name: 'Västra Götalands län',
    countryName: 'Sweden',
    countryCode: 'SE',
    regionCode: 'O',
    code: 'SE-O',
  });
});

test('subdivision takes the country and the region code apart', () => {
  assert.deepEqual(subdivision('SE', 'O'), subdivision('SE-O'));
  assert.deepEqual(subdivision('SWE', 'O'), subdivision('SE-O'));
});

test('subdivision finds a region by its name', () => {
  assert.equal(subdivision('USA', 'Indiana')?.code, 'US-IN');
  assert.equal(subdivision('US', 'indiana')?.code, 'US-IN');
});

test('subdivision returns null when nothing matches', () => {
  assert.equal(subdivision('UN-1'), null);
  assert.equal(subdivision('SE-ZZZ'), null);
  assert.equal(subdivision('SE'), null);
  assert.equal(subdivision('SE', 'Atlantis'), null);
  assert.equal(subdivision('XX', 'O'), null);
  assert.equal(subdivision(''), null);
});

test('subdivision never throws on input of the wrong type', () => {
  for (const value of [undefined, null, 42, {}, [], true]) {
    assert.equal(subdivision(value as never), null);
    assert.equal(subdivision('SE', value as never), null);
    assert.equal(country(value as never), null);
  }
});

test('subdivision forgives case, spaces and accents', () => {
  assert.equal(subdivision(' se-o ')?.code, 'SE-O');
  assert.equal(subdivision('tr', '34')?.code, 'TR-34');
  assert.equal(subdivision('TR', 'istanbul')?.code, 'TR-34');
  assert.equal(subdivision('TR', 'İSTANBUL')?.code, 'TR-34');
  assert.equal(subdivision('SE', 'vastra gotalands lan')?.code, 'SE-O');
});

test('subdivision covers every ISO level, not only the address list', () => {
  // Spain: autonomous communities and provinces, as in ISO.
  assert.equal(subdivision('ES-AN')?.name, 'Andalucía');
  assert.equal(subdivision('ES-SE')?.name, 'Sevilla');
  // China's list for address forms leaves Hong Kong out; ISO still has it.
  assert.equal(subdivision('CN-HK')?.countryCode, 'CN');
});

test('subdivision returns codes that are current, unlike the 2017 data', () => {
  assert.equal(subdivision('IN-TS')?.name, 'Telangāna');
  assert.equal(subdivision('IN', 'telangana')?.code, 'IN-TS');
  assert.equal(subdivision('IN-TG'), null);
  assert.equal(subdivision('PH-MGN')?.countryCode, 'PH');
});

test('subdivision returns a new object each time', () => {
  const first = subdivision('SE-O');
  assert.ok(first);
  first.name = 'changed';
  assert.equal(subdivision('SE-O')?.name, 'Västra Götalands län');
});

test('country finds a country by alpha-2, alpha-3 or name', () => {
  const sweden = country('Sweden');
  assert.ok(sweden);
  assert.equal(sweden.code, 'SE');
  assert.equal(sweden.name, 'Sweden');
  assert.deepEqual(sweden.sub['SE-O'], { type: 'County', name: 'Västra Götalands län' });
  assert.equal(Object.keys(sweden.sub).length, 21);
  assert.deepEqual(country('SE'), sweden);
  assert.deepEqual(country('swe'), sweden);
  assert.deepEqual(country(' sweden '), sweden);
});

test('country accepts the names the old package used', () => {
  const names: [string, string][] = [
    ['Turkey', 'TR'],
    ['Türkiye', 'TR'],
    ['Czech Republic', 'CZ'],
    ['Viet Nam', 'VN'],
    ['Swaziland', 'SZ'],
    ['East Timor', 'TL'],
    ['Macedonia', 'MK'],
    ['Macau', 'MO'],
    ['Wallis & Futuna Islands', 'WF'],
    ['Svalbard & Jan Mayen Islands', 'SJ'],
    ['St. Maarten', 'SX'],
    ['United States', 'US'],
  ];
  for (const [name, code] of names) {
    assert.equal(country(name)?.code, code, name);
  }
});

test('country returns null when nothing matches', () => {
  assert.equal(country('United Nations'), null);
  assert.equal(country('XX'), null);
  assert.equal(country(''), null);
});

test('country lists countries without subdivisions with an empty sub', () => {
  assert.deepEqual(country('AQ')?.sub, {});
});

test('data has every country and every subdivision', () => {
  assert.equal(Object.keys(data).length, getCountries().length);
  let total = 0;
  for (const [code, entry] of Object.entries(data)) {
    assert.equal(Object.keys(entry.sub).length, getSubdivisions(code).length, code);
    total += Object.keys(entry.sub).length;
  }
  assert.equal(total, 5046);
  assert.deepEqual(data.SE?.sub['SE-O'], { type: 'County', name: 'Västra Götalands län' });
});

test('codes maps alpha-3 to alpha-2', () => {
  assert.equal(codes.SWE, 'SE');
  assert.equal(codes.TUR, 'TR');
  assert.equal(Object.keys(codes).length, getCountries().length);
});

test('the default export works like the old module object', () => {
  assert.equal(iso3166.subdivision('SE-O')?.code, 'SE-O');
  assert.equal(iso3166.country('SE')?.code, 'SE');
  assert.equal(iso3166.data, data);
  assert.equal(iso3166.codes, codes);
});

test('every subdivision can be found by its code and by its name', () => {
  for (const code of Object.keys(data)) {
    for (const [full, entry] of Object.entries(data[code]!.sub)) {
      assert.equal(subdivision(full)?.code, full);
      const byName = subdivision(code, entry.name);
      // Names repeat within a few countries (a city and the province around it):
      // then the name finds one of them, never a region of another country.
      assert.equal(byName?.countryCode, code, `${full} ${entry.name}`);
      assert.equal(byName?.name, entry.name, `${full} ${entry.name}`);
    }
  }
});
