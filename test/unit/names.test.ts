import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disambiguate, displayName } from '../../scripts/lib/names.ts';

test('the alternate name or code iso-codes appends in brackets is dropped', () => {
  assert.equal(displayName('Barcelona [Barcelona]'), 'Barcelona');
  assert.equal(displayName('A Coruña [La Coruña]'), 'A Coruña');
  assert.equal(displayName('Isle of Anglesey [Sir Ynys Môn GB-YNM]'), 'Isle of Anglesey');
  assert.equal(displayName('Stockholms län [SE-01]'), 'Stockholms län');
});

test('names without a trailing bracket are kept exactly', () => {
  for (const name of ['Ilocos (Region I)', 'Madrid, Comunidad de', '//Karas', 'İstanbul', 'A [b] c']) {
    assert.equal(displayName(name), name);
  }
});

test('a name that is nothing but a bracket is kept rather than emptied', () => {
  assert.equal(displayName('[city]'), '[city]');
});

test('names that appear twice in a list get their type added, others stay as they are', () => {
  const names = disambiguate([
    { code: 'TW-CYI', name: 'Chiayi', type: 'City' },
    { code: 'TW-CYQ', name: 'Chiayi', type: 'County' },
    { code: 'TW-TPE', name: 'Taipei', type: 'Special municipality' },
  ]);
  assert.deepEqual(names, ['Chiayi (City)', 'Chiayi (County)', 'Taipei']);
});

test('names that differ only in letter case count as the same name', () => {
  const names = disambiguate([
    { code: 'XX-A', name: 'Delta', type: 'City' },
    { code: 'XX-B', name: 'DELTA', type: 'Province' },
  ]);
  assert.deepEqual(names, ['Delta (City)', 'DELTA (Province)']);
});

test('when name and type are both the same, the code tells them apart', () => {
  const names = disambiguate([
    { code: 'XX-A', name: 'Delta', type: 'City' },
    { code: 'XX-B', name: 'Delta', type: 'City' },
  ]);
  assert.deepEqual(names, ['Delta (XX-A)', 'Delta (XX-B)']);
});
