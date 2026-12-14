import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFieldOverride, applyListOverride, checkIsoCount, validateOverrides } from '../../scripts/lib/overrides.ts';

const known = {
  countries: new Set(['TR', 'US', 'IT', 'GB']),
  subdivisions: new Set(['TR-01', 'TR-34', 'US-CA', 'US-UM', 'IT-23', 'IT-MI']),
  labels: new Set(['province', 'state']),
};

test('a valid override file passes through unchanged', () => {
  const raw = {
    TR: { show: true, required: true, label: 'province', reason: 'Turkish checkouts ask for the province.' },
    US: { remove: ['US-UM'], reason: 'No postal addresses.' },
  };
  assert.deepEqual(validateOverrides(raw, known), raw);
});

test('every problem in the override file is reported at once', () => {
  const raw = {
    XX: { show: false, reason: 'Unknown country.' },
    TR: { show: true },
    US: { remove: ['TR-01', 'US-ZZ'], colour: 'red', reason: 'Bad codes.' },
    IT: { label: 'shire', required: true, show: false, reason: 'Bad label and contradiction.' },
    GB: { order: 'size', reason: 'Bad order.' },
  };
  assert.throws(
    () => validateOverrides(raw, known),
    (error: Error) => {
      for (const expected of [
        'XX: unknown country',
        'TR: a reason is required',
        'US: unknown field "colour"',
        'US: TR-01 is not a subdivision of US',
        'US: US-ZZ is not a subdivision of US',
        'IT: unknown label "shire"',
        'IT: required needs the field to be shown',
        'GB: order must be "code"',
      ]) {
        assert.ok(error.message.includes(expected), `missing "${expected}" in:\n${error.message}`);
      }
      return true;
    },
  );
});

test('the file must be an object of objects', () => {
  assert.throws(() => validateOverrides([], known), /must be an object/);
  assert.throws(() => validateOverrides({ TR: 'show' }, known), /TR: must be an object/);
});

test('list overrides add and remove codes and keep code order', () => {
  const codes = applyListOverride(['IT-MI', 'US-UM'], { add: ['IT-23'], remove: ['US-UM'], reason: 'r' }, 'XX');
  assert.deepEqual(codes, ['IT-23', 'IT-MI']);
});

test('a list override that no longer changes anything is reported as stale', () => {
  assert.throws(() => applyListOverride(['IT-23'], { add: ['IT-23'], reason: 'r' }, 'IT'), /IT: IT-23 is already listed/);
  assert.throws(() => applyListOverride(['IT-MI'], { remove: ['US-UM'], reason: 'r' }, 'US'), /US: US-UM is not listed/);
});

test('without an override the list is returned as it is', () => {
  assert.deepEqual(applyListOverride(['TR-34', 'TR-01'], undefined, 'TR'), ['TR-34', 'TR-01']);
});

test('field overrides replace only the fields they name', () => {
  const field = { show: false, required: false, label: 'province' };
  assert.deepEqual(applyFieldOverride(field, { show: true, required: true, reason: 'r' }, 81, 'TR'), {
    show: true,
    required: true,
    label: 'province',
  });
  assert.deepEqual(
    applyFieldOverride({ show: true, required: true, label: 'state' }, { label: 'province', reason: 'r' }, 5, 'ID'),
    {
      show: true,
      required: true,
      label: 'province',
    },
  );
});

test('hiding a field also makes it optional', () => {
  assert.deepEqual(applyFieldOverride({ show: true, required: true, label: 'state' }, { show: false, reason: 'r' }, 16, 'PW'), {
    show: false,
    required: false,
    label: 'state',
  });
});

test('showing a field with nothing to pick is an error', () => {
  assert.throws(
    () => applyFieldOverride({ show: false, required: false, label: 'province' }, { show: true, reason: 'r' }, 0, 'HK'),
    /HK: cannot show an empty list/,
  );
});

test('isoCount must be a positive whole number', () => {
  assert.throws(
    () => validateOverrides({ TR: { isoCount: 0, show: false, reason: 'r' }, US: { isoCount: '57', reason: 'r' } }, known),
    (error: Error) =>
      error.message.includes('TR: isoCount must be a positive whole number') &&
      error.message.includes('US: isoCount must be a positive whole number'),
  );
});

test('an override pinned to an ISO count fails once ISO changes that country', () => {
  const override = { isoCount: 63, show: false, reason: 'ISO still lists the 63 pre-2025 provinces.' };
  assert.doesNotThrow(() => checkIsoCount(override, 63, 'VN'));
  assert.doesNotThrow(() => checkIsoCount({ show: false, reason: 'r' }, 12, 'VN'));
  assert.doesNotThrow(() => checkIsoCount(undefined, 12, 'VN'));
  assert.throws(
    () => checkIsoCount(override, 34, 'VN'),
    /VN: written for 63 ISO subdivisions, ISO now has 34; review this override/,
  );
});
