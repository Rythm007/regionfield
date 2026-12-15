import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addEntry, diffSources, entryMarkdown, type Snapshot } from '../../scripts/lib/changes.ts';

function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    countries: [
      { alpha_2: 'NO', name: 'Norway' },
      { alpha_2: 'VN', name: 'Viet Nam' },
    ],
    subdivisions: [
      { code: 'NO-03', name: 'Oslo', type: 'County' },
      { code: 'NO-30', name: 'Viken', type: 'County' },
      { code: 'VN-01', name: 'Lai Chau', type: 'Province' },
    ],
    google: { NO: { fmt: '%N%n%O%n%A%n%Z %C' }, VN: { fmt: '%N%n%O%n%A%n%C%n%S', require: 'AC' } },
    ...overrides,
  };
}

test('no change gives an empty diff and no entry', () => {
  const diff = diffSources(snapshot(), snapshot());
  assert.equal(diff.empty, true);
  assert.equal(entryMarkdown(diff, { date: '2027-01-03', version: '4.21.0' }), '');
});

test('added, removed, renamed and retyped subdivisions are found per country', () => {
  const after = snapshot({
    subdivisions: [
      { code: 'NO-03', name: 'Oslo', type: 'Municipality' },
      { code: 'NO-31', name: 'Østfold', type: 'County' },
      { code: 'VN-01', name: 'Lai Châu', type: 'Province' },
    ],
  });
  const diff = diffSources(snapshot(), after);
  assert.equal(diff.empty, false);
  assert.deepEqual(diff.subdivisions, [
    {
      country: 'NO',
      added: [{ code: 'NO-31', name: 'Østfold', type: 'County' }],
      removed: [{ code: 'NO-30', name: 'Viken', type: 'County' }],
      renamed: [],
      retyped: [{ code: 'NO-03', from: 'County', to: 'Municipality' }],
    },
    { country: 'VN', added: [], removed: [], renamed: [{ code: 'VN-01', from: 'Lai Chau', to: 'Lai Châu' }], retyped: [] },
  ]);
});

test('country additions, removals and renames are found', () => {
  const after = snapshot({
    countries: [
      { alpha_2: 'NO', name: 'Norway' },
      { alpha_2: 'VN', name: 'Vietnam' },
      { alpha_2: 'XK', name: 'Kosovo' },
    ],
  });
  const diff = diffSources(snapshot(), after);
  assert.deepEqual(diff.countries, {
    added: [{ code: 'XK', name: 'Kosovo' }],
    removed: [],
    renamed: [{ code: 'VN', from: 'Viet Nam', to: 'Vietnam' }],
  });
});

test("changes to a country's address format are found", () => {
  const after = snapshot({ google: { NO: { fmt: '%N%n%O%n%A%n%Z %C' }, VN: { fmt: '%N%n%O%n%A%n%C%n%S', require: 'ACS' } } });
  assert.deepEqual(diffSources(snapshot(), after).address, ['VN']);
});

test('the entry reads as a short dated note, largest change first', () => {
  const after = snapshot({
    subdivisions: [
      { code: 'NO-03', name: 'Oslo', type: 'County' },
      { code: 'NO-31', name: 'Østfold', type: 'County' },
      { code: 'NO-32', name: 'Akershus', type: 'County' },
      { code: 'VN-01', name: 'Lai Châu', type: 'Province' },
    ],
  });
  const text = entryMarkdown(diffSources(snapshot(), after), { date: '2027-01-03', version: '4.21.0' });
  assert.equal(
    text,
    [
      '### 2027-01-03 · iso-codes 4.21.0',
      '',
      '- **Norway** (NO): 2 added, 1 removed.',
      '  - Added: NO-31 Østfold, NO-32 Akershus.',
      '  - Removed: NO-30 Viken.',
      '- **Viet Nam** (VN): 1 renamed.',
      '  - Renamed: VN-01 Lai Chau → Lai Châu.',
      '',
    ].join('\n'),
  );
});

test('long lists are cut, with the rest counted', () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ code: `NO-${50 + i}`, name: `N${i}`, type: 'County' }));
  const text = entryMarkdown(diffSources(snapshot(), snapshot({ subdivisions: [...snapshot().subdivisions, ...many] })), {
    date: '2027-01-03',
    version: '4.21.0',
  });
  assert.match(text, /- Added: NO-50 N0, .*NO-59 N9, and 20 more\./);
});

test('a new entry goes at the top of the change log, under its heading', () => {
  const doc = '# Title\n\nIntro.\n\n## Change log\n\n### 2026-12-03 · iso-codes 4.20.1\n\n- Old.\n';
  const updated = addEntry(doc, '### 2027-01-03 · iso-codes 4.21.0\n\n- New.\n');
  assert.equal(
    updated,
    '# Title\n\nIntro.\n\n## Change log\n\n### 2027-01-03 · iso-codes 4.21.0\n\n- New.\n\n### 2026-12-03 · iso-codes 4.20.1\n\n- Old.\n',
  );
  assert.throws(() => addEntry('# No heading\n', 'x'), /Change log/);
});
