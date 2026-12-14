import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listZipEntries, readZipEntry } from '../../scripts/lib/zip.ts';

const archive = readFileSync(new URL('../fixtures/sample.zip', import.meta.url));

test('lists every entry in the archive', () => {
  assert.deepEqual(listZipEntries(archive), ['stored.txt', 'dir/deflated.json']);
});

test('reads a stored entry', () => {
  assert.equal(readZipEntry(archive, 'stored.txt').toString('utf8'), 'plain text');
});

test('reads a deflated entry, including UTF-8 text', () => {
  const text = readZipEntry(archive, 'dir/deflated.json').toString('utf8');
  assert.equal(text, '{"hello": "dünya"}'.repeat(50));
});

test('throws a clear error for a missing entry', () => {
  assert.throws(() => readZipEntry(archive, 'nope.txt'), /Entry not found in ZIP archive: nope\.txt/);
});

test('rejects data that is not a ZIP archive', () => {
  assert.throws(() => listZipEntries(Buffer.from('not a zip file at all, just text')), /Not a ZIP archive/);
});
