import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collationLocale, sortRegions } from '../../scripts/lib/sort.ts';

const region = (code: string, name: string) => ({ code, name });

test('the collation language is the main language of the country', () => {
  assert.equal(collationLocale('TR'), 'tr');
  assert.equal(collationLocale('DE'), 'de');
  assert.equal(collationLocale('es'), 'es');
});

test('Turkish names follow the Turkish alphabet', () => {
  const sorted = sortRegions(
    [
      region('TR-35', 'İzmir'),
      region('TR-76', 'Iğdır'),
      region('TR-17', 'Çanakkale'),
      region('TR-20', 'Denizli'),
      region('TR-16', 'Bursa'),
    ],
    'TR',
  );
  assert.deepEqual(
    sorted.map((entry) => entry.name),
    ['Bursa', 'Çanakkale', 'Denizli', 'Iğdır', 'İzmir'],
  );
});

test('code order keeps the official numbering', () => {
  const sorted = sortRegions([region('JP-47', 'Okinawa'), region('JP-01', 'Hokkaido'), region('JP-13', 'Tokyo')], 'JP', 'code');
  assert.deepEqual(
    sorted.map((entry) => entry.code),
    ['JP-01', 'JP-13', 'JP-47'],
  );
});

test('names that collate equal are ordered by code so the result never depends on input order', () => {
  const a = sortRegions([region('XX-2', 'Same'), region('XX-1', 'Same')], 'XX');
  const b = sortRegions([region('XX-1', 'Same'), region('XX-2', 'Same')], 'XX');
  assert.deepEqual(a, b);
  assert.deepEqual(
    a.map((entry) => entry.code),
    ['XX-1', 'XX-2'],
  );
});

test('sorting does not change the input array', () => {
  const input = [region('TR-35', 'İzmir'), region('TR-16', 'Bursa')];
  sortRegions(input, 'TR');
  assert.equal(input[0]?.code, 'TR-35');
});
