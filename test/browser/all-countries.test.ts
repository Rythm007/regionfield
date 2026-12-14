/**
 * Picks every country, through both loaders, and checks the region field
 * against the published data file: same regions, same order, same rules.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { UI_TEXT } from '../../src/labels.ts';
import type { CountryFile } from '../../src/types.ts';
import { chooseCountry, MODES, openPage, selectState, startHarness, type Harness } from './harness.ts';

let harness: Harness;
before(async () => {
  harness = await startHarness();
});
after(async () => {
  await harness.close();
});

const REGIONS = new URL('../../dist/regions/', import.meta.url);

const body = (always: boolean) => `<form><select data-country></select>
  <div data-region-field><label for="r" data-region-label>Region</label>
  <select id="r" data-region${always ? ' data-show="always"' : ''}></select></div></form>`;

// The address rules (default), and data-show="always", which offers every non-empty list.
const VARIANTS = [
  { always: false, shownCountries: 45 },
  { always: true, shownCountries: 200 },
];

for (const mode of MODES)
  for (const { always, shownCountries } of VARIANTS) {
    test(`every country behaves as its data file says (${mode}${always ? ', data-show="always"' : ''})`, async () => {
      const files = (await readdir(REGIONS)).filter((name) => name.endsWith('.json')).sort();
      assert.equal(files.length, 249);
      const { page, errors } = await openPage(harness, mode, body(always));
      const countryOptions = (await selectState(page, '[data-country]')).options.map((option) => option.value);
      let shown = 0;
      for (const name of files) {
        const code = name.slice(0, 2);
        const file = JSON.parse(await readFile(new URL(name, REGIONS), 'utf8')) as CountryFile;
        assert.ok(countryOptions.includes(code), `${code} missing from the country list`);
        const update = await chooseCountry(page, code);
        const state = await selectState(page, '[data-region]');
        const show = (always || file.field.show) && file.regions.length > 0;
        assert.deepEqual(update, { country: code, show: file.field.show, count: show ? file.regions.length : 0 }, code);
        assert.equal(state.hidden, !show, `${code} hidden`);
        assert.equal(state.disabled, !show, `${code} disabled`);
        assert.equal(state.required, show && file.field.show && file.field.required, `${code} required`);
        assert.equal(state.value, '', `${code} value`);
        const expected = show ? file.regions.map(([value, text]) => ({ value, text })) : [];
        assert.deepEqual(state.options.slice(1), expected, `${code} options`);
        if (show) {
          shown++;
          assert.equal(await page.textContent('[data-region-label]'), UI_TEXT.en.labels[file.field.label], `${code} label`);
        }
      }
      assert.equal(shown, shownCountries);
      assert.deepEqual(errors, []);
      await page.context().close();
    });
  }
