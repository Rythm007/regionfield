import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LABEL_TYPES, UI_TEXT, uiLanguage } from '../../src/labels.ts';

test('Turkish page languages give Turkish words', () => {
  for (const lang of ['tr', 'TR', 'tr-TR', 'tr_TR', 'tr-cy']) assert.equal(uiLanguage(lang), 'tr', lang);
});

test('every other language gives English words', () => {
  for (const lang of ['en', 'de-DE', 'trk', 'tra', '', null, undefined, 'xx-tr']) assert.equal(uiLanguage(lang), 'en', String(lang));
});

test('both languages name every label type', () => {
  for (const language of Object.values(UI_TEXT)) {
    assert.deepEqual(Object.keys(language.labels).sort(), [...LABEL_TYPES].sort());
    assert.ok(Object.values(language.labels).every((text) => text.trim() !== ''));
  }
});
