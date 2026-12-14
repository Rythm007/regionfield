import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LABEL_TYPES, UI_LANGUAGES, UI_TEXT, uiLanguage } from '../../src/labels.ts';

test('the page language picks the words by its first part, in any case or separator', () => {
  for (const lang of ['tr', 'TR', 'tr-TR', 'tr_TR', 'tr-cy']) assert.equal(uiLanguage(lang), 'tr', lang);
  for (const lang of ['de', 'de-AT', 'de_CH']) assert.equal(uiLanguage(lang), 'de', lang);
  assert.equal(uiLanguage('pt-BR'), 'pt');
  assert.equal(uiLanguage('fr-CA'), 'fr');
});

test('languages without their own words, and nonsense, give English', () => {
  for (const lang of ['en', 'ja-JP', 'trk', 'tra', 'dee', '', null, undefined, 'xx-tr', '-de']) {
    assert.equal(uiLanguage(lang), 'en', String(lang));
  }
});

test('eight languages ship', () => {
  assert.deepEqual([...UI_LANGUAGES].sort(), ['de', 'en', 'es', 'fr', 'it', 'nl', 'pt', 'tr']);
});

test('every language names every label type and has a placeholder', () => {
  for (const [language, text] of Object.entries(UI_TEXT)) {
    assert.deepEqual(Object.keys(text.labels).sort(), [...LABEL_TYPES].sort(), language);
    assert.ok(
      Object.values(text.labels).every((word) => word.trim() !== ''),
      language,
    );
    assert.match(text.choose, /…$/, language);
  }
});
