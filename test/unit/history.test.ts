import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoCodesVersion } from '../../scripts/lib/history.ts';

const HISTORY = `Changes
=======

26.2.17.dev0 (Unreleased
------------------------

None yet!


26.2.16 (2026-02-16)
--------------------

- Dropped support for end-of-life Pythons 3.8 and 3.9.

- Updated to iso-codes 4.20.1.


24.6.2 (2024-07-01)
-------------------

- Fixed a typo.


24.6.1 (2024-06-01)
-------------------

- Update to iso-codes 4.16.0. (Thanks to musicinmybrain!)
`;

test('reads the iso-codes release from the section of a pycountry release', () => {
  assert.equal(isoCodesVersion(HISTORY, '26.2.16'), '4.20.1');
  assert.equal(isoCodesVersion(HISTORY, '24.6.1'), '4.16.0');
});

test('a release that did not update iso-codes keeps the one before it', () => {
  assert.equal(isoCodesVersion(HISTORY, '24.6.2'), '4.16.0');
});

test('an unknown release or no mention at all gives undefined', () => {
  assert.equal(isoCodesVersion(HISTORY, '99.1.1'), undefined);
  assert.equal(isoCodesVersion('Changes\n=======\n\n1.0 (2020-01-01)\n----------------\n\n- First.\n', '1.0'), undefined);
});
