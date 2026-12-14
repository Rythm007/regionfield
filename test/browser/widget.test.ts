import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseCountry, MODES, nextUpdate, openPage, selectState, startHarness, type Harness } from './harness.ts';

let harness: Harness;
before(async () => {
  harness = await startHarness();
});
after(async () => {
  await harness.close();
});

const BASIC = `
  <form>
    <label for="country">Country</label>
    <select id="country" name="country" data-country></select>
    <div data-region-field>
      <label for="region" data-region-label>Region</label>
      <select id="region" name="region" data-region></select>
    </div>
  </form>`;

for (const mode of MODES) {
  describe(`widget (${mode})`, () => {
    test('fills the country list with a placeholder first and nothing chosen', async () => {
      const { page, errors } = await openPage(harness, mode, BASIC);
      const country = await selectState(page, '[data-country]');
      assert.equal(country.options.length, 250);
      assert.deepEqual(country.options[0], { value: '', text: 'Select…' });
      assert.equal(country.value, '');
      assert.ok(country.options.some((option) => option.value === 'TR' && option.text === 'Türkiye'));
      const region = await selectState(page, '[data-region]');
      assert.equal(region.hidden, true);
      assert.equal(region.disabled, true);
      assert.deepEqual(errors, []);
      await page.context().close();
    });

    test('shows the provinces of Türkiye as a required field', async () => {
      const { page, errors } = await openPage(harness, mode, BASIC);
      const update = await chooseCountry(page, 'TR');
      assert.deepEqual(update, { country: 'TR', show: true, count: 81 });
      const region = await selectState(page, '[data-region]');
      assert.equal(region.hidden, false);
      assert.equal(region.disabled, false);
      assert.equal(region.required, true);
      assert.equal(region.options.length, 82);
      assert.deepEqual(region.options[0], { value: '', text: 'Select…' });
      assert.deepEqual(region.options[1], { value: 'TR-01', text: 'Adana' });
      assert.equal(region.value, '');
      assert.equal(await page.textContent('[data-region-label]'), 'Province');
      assert.deepEqual(errors, []);
      await page.context().close();
    });

    test('hides and disables the region field for a country that does not use one', async () => {
      const { page } = await openPage(harness, mode, BASIC);
      await chooseCountry(page, 'TR');
      const update = await chooseCountry(page, 'DE');
      assert.deepEqual(update, { country: 'DE', show: false, count: 0 });
      const region = await selectState(page, '[data-region]');
      assert.equal(region.hidden, true);
      assert.equal(region.disabled, true);
      assert.equal(region.required, false);
      assert.equal(region.value, '');
      assert.equal(await page.isHidden('[data-region-field]'), true);
      await page.context().close();
    });

    test('names the field after the country: State for the US, Prefecture for Japan', async () => {
      const { page } = await openPage(harness, mode, BASIC);
      await chooseCountry(page, 'US');
      assert.equal(await page.textContent('[data-region-label]'), 'State');
      assert.equal((await selectState(page, '[data-region]')).options.length, 57);
      await chooseCountry(page, 'JP');
      assert.equal(await page.textContent('[data-region-label]'), 'Prefecture');
      await chooseCountry(page, 'IE');
      assert.equal(await page.textContent('[data-region-label]'), 'County');
      assert.equal((await selectState(page, '[data-region]')).required, false);
      await page.context().close();
    });

    test('speaks Turkish on a Turkish page', async () => {
      const { page } = await openPage(harness, mode, BASIC, { lang: 'tr' });
      await chooseCountry(page, 'US');
      assert.equal(await page.textContent('[data-region-label]'), 'Eyalet');
      const country = await selectState(page, '[data-country]');
      assert.equal(country.options[0]?.text, 'Seçiniz…');
      assert.ok(country.options.some((option) => option.value === 'DE' && option.text === 'Almanya'));
      await page.context().close();
    });

    test('names countries in the page language and sorts them in its alphabet', async () => {
      const { page } = await openPage(harness, mode, BASIC, { lang: 'de' });
      const names = (await selectState(page, '[data-country]')).options.slice(1).map((option) => option.text);
      assert.ok(names.includes('Deutschland'));
      assert.deepEqual(names, [...names].sort(new Intl.Collator('de').compare));
      await page.context().close();
    });

    test("keeps the author's placeholder options", async () => {
      const body = `<form>
        <select data-country><option value="">— Country —</option></select>
        <select data-region><option value="">— Region —</option></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'CA');
      assert.deepEqual((await selectState(page, '[data-country]')).options[0], { value: '', text: '— Country —' });
      assert.deepEqual((await selectState(page, '[data-region]')).options[0], { value: '', text: '— Region —' });
      await page.context().close();
    });

    test('starts from data-selected values, as when editing a saved address', async () => {
      const body = `<form><select data-country data-selected="tr"></select><select data-region data-selected="TR-34"></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await page.waitForFunction(() => (document.querySelector('[data-region]') as HTMLSelectElement).value !== '');
      assert.equal((await selectState(page, '[data-country]')).value, 'TR');
      assert.equal((await selectState(page, '[data-region]')).value, 'TR-34');
      await page.context().close();
    });

    test('starts from options the server marked as selected', async () => {
      const body = `<form>
        <select data-country><option value="US" selected>United States</option></select>
        <select data-region><option value="US-TX" selected>Texas</option></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await page.waitForFunction(() => (document.querySelector('[data-region]') as HTMLSelectElement).options.length > 50);
      assert.equal((await selectState(page, '[data-country]')).value, 'US');
      assert.equal((await selectState(page, '[data-region]')).value, 'US-TX');
      await page.context().close();
    });

    test('drops a saved region that does not belong to the chosen country', async () => {
      const body = `<form><select data-country data-selected="DE"></select><select data-region data-selected="TR-34"></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'TR');
      assert.equal((await selectState(page, '[data-region]')).value, '');
      await page.context().close();
    });

    test('keeps the chosen region when the same country is picked again', async () => {
      const { page } = await openPage(harness, mode, BASIC);
      await chooseCountry(page, 'TR');
      await page.selectOption('[data-region]', 'TR-06');
      await chooseCountry(page, 'TR');
      assert.equal((await selectState(page, '[data-region]')).value, 'TR-06');
      await chooseCountry(page, 'US');
      assert.equal((await selectState(page, '[data-region]')).value, '');
      await page.context().close();
    });

    test('data-format="short" gives values like CA, and "name" gives the name', async () => {
      const body = `<form><select data-country data-format="name"></select><select data-region data-format="short"></select></form>
        <form><select data-country id="c2"></select><select data-region id="r2" data-format="name"></select></form>`;
      const { page } = await openPage(harness, mode, body, { lang: 'en' });
      const country = await selectState(page, '[data-country]');
      assert.ok(country.options.some((option) => option.value === 'Canada' && option.text === 'Canada'));
      await chooseCountry(page, 'Canada');
      assert.ok(
        (await selectState(page, '[data-region]')).options.some((option) => option.value === 'ON' && option.text === 'Ontario'),
      );
      await chooseCountry(page, 'TR', '#c2', '#r2');
      assert.ok((await selectState(page, '#r2')).options.some((option) => option.value === 'İstanbul'));
      await page.context().close();
    });

    test('data-countries limits the list', async () => {
      const body = `<form><select data-country data-countries="tr, de,US,zz"></select><select data-region></select></form>`;
      const { page } = await openPage(harness, mode, body);
      const values = (await selectState(page, '[data-country]')).options.map((option) => option.value);
      assert.deepEqual(values.sort(), ['', 'DE', 'TR', 'US']);
      await page.context().close();
    });

    test('data-exclude takes countries out of the list', async () => {
      const body = `<form><select data-country data-exclude="ru BY, zz"></select><select data-region></select></form>`;
      const { page } = await openPage(harness, mode, body);
      const values = (await selectState(page, '[data-country]')).options.map((option) => option.value);
      assert.equal(values.length, 248);
      assert.ok(!values.includes('RU') && !values.includes('BY') && values.includes('TR'));
      await page.context().close();
    });

    test('data-top puts chosen countries first, in the given order, once, above a separator', async () => {
      const body = `<form><select data-country data-top="TR de us xx" data-exclude="US"></select><select data-region></select></form>`;
      const { page } = await openPage(harness, mode, body);
      const values = (await selectState(page, '[data-country]')).options.map((option) => option.value);
      assert.deepEqual(values.slice(0, 3), ['', 'TR', 'DE']);
      assert.equal(values.filter((value) => value === 'TR').length, 1);
      assert.ok(!values.includes('US'));
      const separatorAfter = await page.$eval(
        '[data-country] hr',
        (hr) => (hr.previousElementSibling as HTMLOptionElement).value,
      );
      assert.equal(separatorAfter, 'DE');
      await page.context().close();
    });

    test('data-show="always" offers the list even where addresses do not need it, without requiring it', async () => {
      const body = `<form><select data-country></select><div data-region-field><label for="r" data-region-label>Region</label><select id="r" data-region data-show="always"></select></div></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'RO');
      const romania = await selectState(page, '[data-region]');
      assert.equal(romania.hidden, false);
      assert.equal(romania.required, false);
      assert.equal(romania.options.length, 43);
      assert.equal(await page.textContent('[data-region-label]'), 'County');
      await chooseCountry(page, 'TR');
      assert.equal((await selectState(page, '[data-region]')).required, true);
      await chooseCountry(page, 'AQ');
      assert.equal((await selectState(page, '[data-region]')).hidden, true, 'still hidden when there is nothing to list');
      await page.context().close();
    });

    test('speaks German, French, Spanish, Italian, Portuguese and Dutch too', async () => {
      const expected: Record<string, [string, string]> = {
        de: ['Bitte wählen…', 'Bundesstaat'],
        'fr-CA': ['Choisir…', 'État'],
        es: ['Seleccionar…', 'Estado'],
        it: ['Seleziona…', 'Stato'],
        'pt-BR': ['Selecionar…', 'Estado'],
        nl: ['Kies…', 'Staat'],
      };
      for (const [lang, [choose, state]] of Object.entries(expected)) {
        const { page } = await openPage(harness, mode, BASIC, { lang });
        assert.equal((await selectState(page, '[data-country]')).options[0]?.text, choose, lang);
        await chooseCountry(page, 'US');
        assert.equal(await page.textContent('[data-region-label]'), state, lang);
        await page.context().close();
      }
    });

    test('data-selected="auto" picks the visitor\'s country from the browser language', async () => {
      const body = `<form><select data-country data-selected="auto"></select><select data-region></select></form>`;
      const { page } = await openPage(harness, mode, body, { locale: 'tr-TR' });
      await page.waitForFunction(() => (document.querySelector('[data-region]') as HTMLSelectElement).options.length > 80);
      assert.equal((await selectState(page, '[data-country]')).value, 'TR');
      await page.context().close();
    });

    test('pairs each country with its own region field in a billing + shipping form', async () => {
      const body = `<form>
        <select id="bc" data-country></select><select id="br" data-region></select>
        <select id="sc" data-country></select><select id="sr" data-region></select>
      </form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'US', '#bc', '#br');
      await chooseCountry(page, 'JP', '#sc', '#sr');
      assert.equal((await selectState(page, '#br')).options.length, 57);
      assert.equal((await selectState(page, '#sr')).options.length, 48);
      await page.context().close();
    });

    test('pairs fields in document order even when each region comes before its country', async () => {
      const body = `<form>
        <select id="br" data-region></select><select id="bc" data-country></select>
        <select id="sr" data-region></select><select id="sc" data-country></select>
      </form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'US', '#bc', '#br');
      await chooseCountry(page, 'JP', '#sc', '#sr');
      assert.equal((await selectState(page, '#br')).options.length, 57);
      assert.equal((await selectState(page, '#sr')).options.length, 48);
      await page.context().close();
    });

    test('pairs by name when data-country and data-region share a value', async () => {
      const body = `
        <select id="c" data-country="shipping"></select>
        <div><select id="other" data-region="billing"></select></div>
        <div><select id="r" data-region="shipping"></select></div>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'TR', '#c', '#r');
      assert.equal((await selectState(page, '#r')).options.length, 82);
      assert.equal((await selectState(page, '#other')).options.length, 0);
      await page.context().close();
    });

    test('a required attribute set by the author keeps the field required whenever it shows', async () => {
      const body = `<form><select data-country></select><select data-region required></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'IE');
      assert.equal((await selectState(page, '[data-region]')).required, true);
      await chooseCountry(page, 'DE');
      assert.equal((await selectState(page, '[data-region]')).required, false);
      await chooseCountry(page, 'IE');
      assert.equal((await selectState(page, '[data-region]')).required, true);
      await page.context().close();
    });

    test('a select the author disabled stays disabled', async () => {
      const body = `<form><select data-country></select><select data-region disabled></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'TR');
      const region = await selectState(page, '[data-region]');
      assert.equal(region.hidden, false);
      assert.equal(region.disabled, true);
      await page.context().close();
    });

    test('without a field wrapper it hides the select and its labels, and never rewrites a label that wraps it', async () => {
      const body = `<form><select data-country></select>
        <label id="wrap"><span data-region-label>Region</span> <select data-region></select></label></form>`;
      const { page } = await openPage(harness, mode, body);
      assert.equal(await page.isHidden('#wrap'), true);
      await chooseCountry(page, 'US');
      assert.equal(await page.isVisible('#wrap'), true);
      assert.equal(await page.textContent('[data-region-label]'), 'State');
      assert.equal(await page.locator('#wrap select').count(), 1);
      await page.context().close();
    });

    test('stays hidden when the page CSS gives the field a display value', async () => {
      const body = `<style>.row { display: flex } select { display: block }</style>
        <form><select data-country></select>
        <div class="row" data-region-field><select data-region></select></div>
        <select data-country id="c2"></select><select data-region id="r2"></select></form>`;
      const { page } = await openPage(harness, mode, body);
      assert.equal(await page.isHidden('.row'), true);
      assert.equal(await page.isHidden('#r2'), true);
      await chooseCountry(page, 'US');
      assert.equal(await page.isVisible('.row'), true);
      assert.equal(await page.$eval('.row', (element) => getComputedStyle(element).display), 'flex');
      await chooseCountry(page, 'DE');
      assert.equal(await page.isHidden('.row'), true);
      await chooseCountry(page, 'TR', '#c2', '#r2');
      assert.equal(await page.isVisible('#r2'), true);
      assert.equal(await page.$eval('#r2', (element) => getComputedStyle(element).display), 'block');
      await page.context().close();
    });

    test('restores the inline display the author gave the field', async () => {
      const body = `<form><select data-country></select>
        <div data-region-field style="display: grid; color: red"><select data-region></select></div></form>`;
      const { page } = await openPage(harness, mode, body);
      await chooseCountry(page, 'US');
      assert.equal(await page.$eval('[data-region-field]', (element) => (element as HTMLElement).style.display), 'grid');
      assert.equal(await page.$eval('[data-region-field]', (element) => (element as HTMLElement).style.color), 'red');
      await page.context().close();
    });

    test('a slow answer for an earlier choice never overwrites a later one', async () => {
      const { page } = await openPage(harness, mode, BASIC, {
        setup: (p) =>
          p.route(/\/(TR)\.(json|js)$/, async (route) => {
            await new Promise((done) => setTimeout(done, 400));
            await route.continue();
          }),
      });
      await page.selectOption('[data-country]', 'TR');
      await chooseCountry(page, 'US');
      await page.waitForTimeout(700);
      const region = await selectState(page, '[data-region]');
      assert.equal(region.options.length, 57);
      assert.ok(region.options.some((option) => option.value === 'US-CA'));
      await page.context().close();
    });

    test('a failed download hides the field, warns once, and the next choice works', async () => {
      const { page, errors, warnings } = await openPage(harness, mode, BASIC, {
        setup: (p) => p.route(/\/FR\.(json|js)$/, (route) => route.abort()),
      });
      await chooseCountry(page, 'TR');
      const failed = await chooseCountry(page, 'FR');
      assert.equal(failed.show, false);
      assert.equal((await selectState(page, '[data-region]')).hidden, true);
      assert.ok(warnings.some((warning) => warning.includes('regionfield')));
      await chooseCountry(page, 'US');
      assert.equal((await selectState(page, '[data-region]')).hidden, false);
      assert.deepEqual(
        errors.filter((error) => !error.includes('Failed to load') && !error.includes('ERR_FAILED')),
        [],
      );
      await page.context().close();
    });

    test('resetting the form goes back to the starting country and region', async () => {
      const body = `<form><select data-country data-selected="TR"></select><select data-region data-selected="TR-34"></select></form>`;
      const { page } = await openPage(harness, mode, body);
      await page.waitForFunction(() => (document.querySelector('[data-region]') as HTMLSelectElement).value === 'TR-34');
      await chooseCountry(page, 'US');
      await page.selectOption('[data-region]', 'US-CA');
      const update = nextUpdate(page);
      await page.evaluate(() => document.querySelector('form')!.reset());
      assert.equal((await update).country, 'TR');
      assert.equal((await selectState(page, '[data-country]')).value, 'TR');
      assert.equal((await selectState(page, '[data-region]')).value, 'TR-34');
      await page.context().close();
    });

    test('resetting a form that started empty hides the region field again', async () => {
      const { page } = await openPage(harness, mode, BASIC);
      await chooseCountry(page, 'US');
      const update = nextUpdate(page);
      await page.evaluate(() => document.querySelector('form')!.reset());
      assert.equal((await update).country, '');
      assert.equal((await selectState(page, '[data-region]')).hidden, true);
      await page.context().close();
    });

    test('ignores markup it cannot use without throwing', async () => {
      const body = `<input data-country><select data-country multiple></select><select data-region></select>
        <select data-country id="lonely"></select>`;
      const { page, errors } = await openPage(harness, mode, body);
      assert.deepEqual(errors, []);
      await page.evaluate(() => (window as unknown as { regionfield: { enhance(): void } }).regionfield.enhance());
      assert.deepEqual(errors, []);
      await page.context().close();
    });

    test('enhancing twice changes nothing', async () => {
      const { page } = await openPage(harness, mode, BASIC);
      await chooseCountry(page, 'TR');
      await page.evaluate(() => (window as unknown as { regionfield: { enhance(): void } }).regionfield.enhance());
      assert.equal((await selectState(page, '[data-country]')).options.length, 250);
      assert.equal((await selectState(page, '[data-region]')).options.length, 82);
      const update = nextUpdate(page);
      await page.selectOption('[data-country]', 'US');
      assert.equal((await update).country, 'US');
      await page.context().close();
    });

    test('fields added later are picked up by calling enhance again', async () => {
      const { page } = await openPage(harness, mode, '<div id="slot"></div>');
      await page.evaluate(() => {
        document.querySelector('#slot')!.innerHTML = '<select data-country></select><select data-region></select>';
        (window as unknown as { regionfield: { enhance(): void } }).regionfield.enhance();
      });
      await chooseCountry(page, 'BR');
      assert.equal((await selectState(page, '[data-region]')).options.length, 28);
      await page.context().close();
    });
  });
}

test('the <script> build finds its data next to itself when loaded from a package-root URL', async () => {
  const { page, errors } = await openPage(harness, 'auto', BASIC, {
    scriptPath: '/npm/regionfield',
    setup: async (p) => {
      await p.route(/\/npm\/regionfield$/, (route) => route.fulfill({ path: 'dist/auto.js', contentType: 'text/javascript' }));
      await p.route(/\/npm\/regionfield\/dist\/regions\/(\w+)\.json$/, (route) => {
        const code = /(\w+)\.json$/.exec(route.request().url())?.[1];
        return route.fulfill({ path: `dist/regions/${code}.json`, contentType: 'application/json' });
      });
    },
  });
  await chooseCountry(page, 'TR');
  assert.equal((await selectState(page, '[data-region]')).options.length, 82);
  assert.deepEqual(errors, []);
  await page.context().close();
});
