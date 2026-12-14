import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as sync from '../../src/index.ts';
import * as lazy from '../../src/lazy.ts';

const countries = sync.getCountries('en').map((country) => country.code);

test('lazy loading gives the same regions as the synchronous API for every country', async () => {
  for (const code of countries) {
    assert.deepEqual(await lazy.loadRegions(code), sync.getRegions(code), code);
  }
});

test('lazy loading gives the same address field as the synchronous API for every country', async () => {
  for (const code of countries) {
    assert.deepEqual(await lazy.loadAddressField(code), sync.getAddressField(code), code);
  }
});

test('the JSON file of every country matches its module', async () => {
  for (const code of countries) {
    const json = JSON.parse(await readFile(new URL(`../../src/generated/json/${code}.json`, import.meta.url), 'utf8'));
    const module = (await import(`../../src/generated/regions/${code}.ts`)).default;
    assert.deepEqual(json, module, code);
  }
});

test('lazy loading resolves to empty results for bad input instead of rejecting', async () => {
  for (const input of ['ZZ', '', 'ß', '__proto__', null, undefined, 5]) {
    assert.deepEqual(await lazy.loadRegions(input as string), [], String(input));
    assert.equal(await lazy.loadAddressField(input as string), undefined, String(input));
  }
});

test('lazy loading accepts lower case and surrounding spaces', async () => {
  assert.equal((await lazy.loadRegions(' tr ')).length, 81);
});

test('lazy results are fresh objects', async () => {
  const first = await lazy.loadRegions('TR');
  (first[0] as { name: string }).name = 'changed';
  assert.equal((await lazy.loadRegions('TR'))[0]?.name, 'Adana');
});

test('the lazy entry also offers the country list', () => {
  assert.deepEqual(lazy.getCountries('en'), sync.getCountries('en'));
  assert.deepEqual(lazy.getCountry('TUR', 'en'), sync.getCountry('TUR', 'en'));
});

test('the lazy checkRegion agrees with the synchronous one', async () => {
  const cases: [string, unknown][] = [
    ['TR', '34'],
    ['TR', ''],
    ['DE', 'Bayern'],
    ['ZZ', 'x'],
    ['US', 'ca'],
    ['CN', 'CN-TW'],
    ['TR', 7],
  ];
  for (const [country, value] of cases) {
    assert.deepEqual(
      await lazy.checkRegion(country, value as string),
      sync.checkRegion(country, value as string),
      `${country} ${String(value)}`,
    );
  }
});
