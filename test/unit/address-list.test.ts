import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addressField, selectAddressRegions, type Subdivision } from '../../scripts/lib/address-list.ts';

const sub = (code: string, type: string, parent?: string): Subdivision =>
  parent ? { code, name: code, type, parent } : { code, name: code, type };

test('a flat list matched by Google keeps every top-level region and reports unknown keys', () => {
  const subdivisions = [sub('US-AK', 'State'), sub('US-AL', 'State'), sub('US-UM', 'Outlying area')];
  const result = selectAddressRegions('US', subdivisions, { sub_keys: 'AL~AK~AA' });
  assert.deepEqual(result.codes, ['US-AK', 'US-AL', 'US-UM']);
  assert.deepEqual(result.unmatched, ['AA']);
});

test('the depth most Google keys sit at wins, so a stray match one level up is ignored', () => {
  // Ireland: Google writes "C" for Cork, which is ISO's code for the province of Connacht.
  const subdivisions = [
    sub('IE-C', 'Province'),
    sub('IE-L', 'Province'),
    sub('IE-G', 'County', 'IE-C'),
    sub('IE-MO', 'County', 'IE-C'),
    sub('IE-D', 'County', 'IE-L'),
    sub('IE-KE', 'County', 'IE-L'),
  ];
  const result = selectAddressRegions('IE', subdivisions, { sub_isoids: 'C~D~G~KE' });
  assert.deepEqual(result.codes, ['IE-D', 'IE-G', 'IE-KE', 'IE-MO']);
});

test('regions Google omits are still listed when they share the type of the matched level', () => {
  const subdivisions = [
    sub('ES-AN', 'Autonomous community'),
    sub('ES-AL', 'Province', 'ES-AN'),
    sub('ES-CA', 'Province', 'ES-AN'),
  ];
  const result = selectAddressRegions('ES', subdivisions, { sub_isoids: 'AL' });
  assert.deepEqual(result.codes, ['ES-AL', 'ES-CA']);
});

test('matched regions on another level are kept when nothing in the list sits inside them', () => {
  // Spain: Ceuta and Melilla are top-level cities with no provinces below them.
  const subdivisions = [
    sub('ES-AN', 'Autonomous community'),
    sub('ES-CE', 'Autonomous city in North Africa'),
    sub('ES-AL', 'Province', 'ES-AN'),
    sub('ES-CA', 'Province', 'ES-AN'),
  ];
  const result = selectAddressRegions('ES', subdivisions, { sub_isoids: 'AL~CA~CE' });
  assert.deepEqual(result.codes, ['ES-AL', 'ES-CA', 'ES-CE']);
});

test('only the types Google uses on the winning level are listed', () => {
  const subdivisions = [
    sub('XX-A', 'Region'),
    sub('XX-P1', 'Province', 'XX-A'),
    sub('XX-P2', 'Province', 'XX-A'),
    sub('XX-C1', 'City', 'XX-A'),
  ];
  const result = selectAddressRegions('XX', subdivisions, { sub_isoids: 'P1' });
  assert.deepEqual(result.codes, ['XX-P1', 'XX-P2']);
});

test('a matched region nested inside a listed region is not listed twice', () => {
  const subdivisions = [
    sub('XX-A', 'Region'),
    sub('XX-B', 'Region'),
    sub('XX-P1', 'Province', 'XX-A'),
    sub('XX-D1', 'District', 'XX-P1'),
  ];
  const result = selectAddressRegions('XX', subdivisions, { sub_isoids: 'A~B~D1' });
  assert.deepEqual(result.codes, ['XX-A', 'XX-B']);
});

test('a tie between two levels goes to the higher level', () => {
  const subdivisions = [
    sub('XX-A', 'Region'),
    sub('XX-B', 'Region'),
    sub('XX-P1', 'Province', 'XX-A'),
    sub('XX-P2', 'Province', 'XX-B'),
  ];
  const result = selectAddressRegions('XX', subdivisions, { sub_isoids: 'A~P2' });
  assert.deepEqual(result.codes, ['XX-A', 'XX-B']);
});

test('without usable Google keys the top level is listed, opening regions whose children look like their siblings', () => {
  // Iraq: the Kurdistan Region sits next to governorates and contains governorates.
  const subdivisions = [
    sub('IQ-BG', 'Governorate'),
    sub('IQ-KR', 'Region'),
    sub('IQ-AR', 'Governorate', 'IQ-KR'),
    sub('IQ-DA', 'Governorate', 'IQ-KR'),
  ];
  const result = selectAddressRegions('IQ', subdivisions, undefined);
  assert.deepEqual(result.codes, ['IQ-AR', 'IQ-BG', 'IQ-DA']);
});

test('the fallback keeps a region whose children are of a different kind', () => {
  const subdivisions = [sub('GB-ENG', 'Country'), sub('GB-WLS', 'Country'), sub('GB-KEN', 'Two-tier county', 'GB-ENG')];
  const result = selectAddressRegions('GB', subdivisions, {});
  assert.deepEqual(result.codes, ['GB-ENG', 'GB-WLS']);
});

test('keys that match nothing fall back to the top level and are all reported', () => {
  const subdivisions = [sub('XX-A', 'Region'), sub('XX-B', 'Region')];
  const result = selectAddressRegions('XX', subdivisions, { sub_keys: 'North~South' });
  assert.deepEqual(result.codes, ['XX-A', 'XX-B']);
  assert.deepEqual(result.unmatched, ['North', 'South']);
});

test('a blank ISO id is reported by its Google key instead of being guessed', () => {
  const subdivisions = [sub('XX-A', 'Region'), sub('XX-B', 'Region')];
  const result = selectAddressRegions('XX', subdivisions, { sub_keys: 'Alpha~Beta~Gamma', sub_isoids: 'A~~B' });
  assert.deepEqual(result.codes, ['XX-A', 'XX-B']);
  assert.deepEqual(result.unmatched, ['Beta']);
});

test('a country without subdivisions gets an empty list', () => {
  const result = selectAddressRegions('HK', [], { sub_keys: 'Kowloon~Hong Kong Island' });
  assert.deepEqual(result.codes, []);
  assert.deepEqual(result.unmatched, ['Kowloon', 'Hong Kong Island']);
});

test('the address field is shown when the format has a region line and there is something to pick', () => {
  assert.deepEqual(addressField({ fmt: '%N%n%A%n%C %S %Z', require: 'ACSZ', state_name_type: 'state' }, ['State', 'District']), {
    show: true,
    required: true,
    label: 'state',
  });
});

test('the field is optional unless Google marks it required', () => {
  assert.deepEqual(addressField({ fmt: '%N%n%A%n%C%n%S', state_name_type: 'county' }, ['County']), {
    show: true,
    required: false,
    label: 'county',
  });
});

test('without a Google label the label follows the most common kind of region in the list', () => {
  const types = ['Department', 'Department', 'Capital district'];
  assert.equal(addressField({ fmt: '%S' }, types).label, 'department');
  assert.equal(addressField({ fmt: '%S' }, ['State', 'State', 'Federal district']).label, 'state');
});

test('kinds of region with another English name get the usual one: a German Land is a state', () => {
  assert.equal(addressField({ fmt: '%S' }, ['Land', 'Land']).label, 'state');
  assert.equal(addressField({ fmt: '%S' }, ['Voivodship']).label, 'province');
  assert.equal(addressField({ fmt: '%S' }, ['Canton', 'Canton']).label, 'canton');
  assert.equal(addressField({ fmt: '%S' }, ['Emirate']).label, 'emirate');
  assert.equal(addressField({ fmt: '%S' }, ['Governorate', 'Governorate', 'Municipality']).label, 'governorate');
});

test('kinds of region without a label are skipped when counting: Hungary is counties', () => {
  const types = [
    'County',
    'County',
    'City with county rights',
    'City with county rights',
    'City with county rights',
    'Capital city',
  ];
  assert.equal(addressField({ fmt: '%S' }, types).label, 'county');
});

test('a list with no labelled kind of region gives the neutral region', () => {
  assert.equal(addressField({ fmt: '%S' }, ['Municipality', 'Quarter']).label, 'region');
  assert.equal(addressField({ fmt: '%S' }, []).label, 'region');
});

test('an equal count of two kinds of region picks the alphabetically first for a stable result', () => {
  assert.equal(addressField({ fmt: '%S' }, ['State', 'Region']).label, 'region');
  assert.equal(addressField({ fmt: '%S' }, ['Region', 'State']).label, 'region');
});

test('the address field is hidden when the format has no region line or the list is empty', () => {
  assert.deepEqual(addressField({ fmt: '%N%n%A%n%Z %C', require: 'ACZ' }, ['Province']), {
    show: false,
    required: false,
    label: 'province',
  });
  assert.deepEqual(addressField({ fmt: '%S', require: 'S' }, []), { show: false, required: false, label: 'region' });
  assert.deepEqual(addressField(undefined, ['Province']), { show: false, required: false, label: 'province' });
});
