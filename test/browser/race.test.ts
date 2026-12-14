/**
 * A user clicking through countries faster than the network answers:
 * with random delays on every request, whatever was picked last must be
 * what the region field shows once everything has settled.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import type { CountryFile } from '../../src/types.ts';
import { MODES, openPage, selectState, startHarness, type Harness } from './harness.ts';

let harness: Harness;
before(async () => {
  harness = await startHarness();
});
after(async () => {
  await harness.close();
});

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const POOL = ['TR', 'US', 'DE', 'JP', 'GB', 'FR', 'ES', 'IT', 'BR', 'CA', 'IN', 'CN', 'MX', 'IE', 'HK', 'TW', 'ID', 'AU'];
const files = new Map<string, CountryFile>();
for (const code of POOL) {
  files.set(code, JSON.parse(await readFile(new URL(`../../dist/regions/${code}.json`, import.meta.url), 'utf8')));
}

for (const mode of MODES) {
  for (const seed of [1, 2, 3]) {
    test(`60 rapid choices with random network delays end on the last choice (${mode}, seed ${seed})`, async () => {
      const next = random(seed * 7919);
      const { page, errors } = await openPage(
        harness,
        mode,
        '<form><select data-country></select><select data-region></select></form>',
        {
          setup: (p) =>
            p.route(/\/[A-Z]{2}\.(json|js)$/, async (route) => {
              await new Promise((done) => setTimeout(done, Math.floor(next() * 120)));
              await route.continue();
            }),
        },
      );
      let last = '';
      for (let step = 0; step < 60; step++) {
        last = POOL[Math.floor(next() * POOL.length)] as string;
        await page.selectOption('[data-country]', last);
        if (next() < 0.3) await page.waitForTimeout(Math.floor(next() * 60));
      }
      await page.waitForTimeout(400);
      const file = files.get(last) as CountryFile;
      const show = file.field.show && file.regions.length > 0;
      const state = await selectState(page, '[data-region]');
      assert.equal(state.hidden, !show, `last choice ${last}`);
      assert.deepEqual(
        state.options.slice(1).map((option) => option.value),
        show ? file.regions.map(([code]) => code) : [],
        `last choice ${last}`,
      );
      assert.deepEqual(errors, []);
      await page.context().close();
    });
  }
}
