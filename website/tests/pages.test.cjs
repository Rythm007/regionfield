// Tests for the whole site: every page, its links, privacy, and the pages that do real work
// (playground with the real script, countries explorer, docs tabs, small-screen menu).
// Run: node --test tests/pages.test.cjs
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, ROOT, BASE } = require('./serve.cjs');

let browser, srv;
before(async () => {
  srv = await serve();
  browser = await chromium.launch();
});
after(async () => {
  await browser.close();
  srv.server.close();
});

const PAGES = fs
  .readdirSync(ROOT, { recursive: true })
  .filter((f) => f.endsWith('.html'))
  .sort();

/* opens a page and records errors and any request that leaves the site */
async function open(file, viewport = { width: 1360, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  const errors = [],
    outside = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => !r.url().startsWith(srv.base) && !r.url().startsWith('data:') && outside.push(r.url()));
  await page.goto(srv.base + file);
  await page.evaluate(() => document.fonts.ready);
  return { page, ctx, errors, outside };
}

test('every page loads without errors, cookies, storage or requests to other sites', async () => {
  assert.ok(PAGES.length >= 12, `found ${PAGES.length} pages`);
  for (const file of PAGES) {
    const { page, ctx, errors, outside } = await open(file);
    await page.waitForTimeout(300);
    assert.deepEqual(errors, [], `${file}: script errors`);
    assert.deepEqual(outside, [], `${file}: requests to other sites`);
    assert.deepEqual(await ctx.cookies(), [], `${file}: cookies`);
    assert.equal(await page.evaluate(() => localStorage.length + sessionStorage.length), 0, `${file}: storage`);
    assert.ok(
      await page.evaluate(() => document.fonts.check('16px "Young Serif"') && document.fonts.check('16px "IBM Plex Sans"')),
      `${file}: fonts`,
    );
    await ctx.close();
  }
});

test('every link inside the site leads to a page, and every #anchor to an element', async () => {
  const ids = new Map();
  for (const file of PAGES)
    ids.set(file, new Set([...fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  const bad = [];
  for (const file of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    for (const [, href] of html.matchAll(/<[a-z][^>]*?\s(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:)/.test(href)) continue;
      const [p, hash] = href.split('#');
      /* the 404 page links from the site's own path, as it is served at any address */
      const target = !p ? file : p.startsWith(BASE) ? p.slice(BASE.length) : path.normalize(path.join(path.dirname(file), p));
      if (!fs.existsSync(path.join(ROOT, target))) bad.push(`${file} -> ${href}`);
      else if (hash && target.endsWith('.html') && !ids.get(target).has(hash)) bad.push(`${file} -> ${href} (no #${hash})`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the top navigation has the six tabs on every page, Credits among them, with the current one marked', async () => {
  for (const file of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const nav = html.match(/<nav aria-label="Main" class="dnav">(.*?)<\/nav>/s)[1];
    assert.deepEqual(
      [...nav.matchAll(/>([^<]+)<\/a>/g)].map((m) => m[1]),
      ['Playground', 'Countries', 'Docs', 'Blog', 'Changelog', 'Credits'],
      file,
    );
    const want = {
      'playground.html': 'Playground',
      'countries.html': 'Countries',
      'docs.html': 'Docs',
      'blog.html': 'Blog',
      'changelog.html': 'Changelog',
      'credits.html': 'Credits',
    }[file];
    if (want) assert.match(nav, new RegExp(`aria-current="page">${want}<`), file);
  }
});

test('the credits block is on Docs, Blog and Changelog, and not on Playground or Compare', () => {
  const has = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes('class="band credbar"');
  for (const f of ['docs.html', 'blog.html', 'changelog.html', ...PAGES.filter((p) => p.startsWith('blog/'))])
    assert.ok(has(f), f);
  for (const f of ['playground.html', 'compare.html', 'index.html']) assert.ok(!has(f), f);
});

test('home: short, with trust, two posts and the three rules at the very bottom', async () => {
  const { page, ctx } = await open('index.html');
  const ids = await page.evaluate(() => [...document.querySelectorAll('main > section[id]')].map((s) => s.id));
  assert.deepEqual(ids, ['problem', 'trust', 'faq', 'blog', 'rules']);
  assert.equal(await page.locator('#blog .posts a').count(), 2);
  assert.equal(await page.locator('#trust .trust > div').count(), 6);
  const rules = await page.locator('#rules .rules b').allTextContents();
  assert.deepEqual(
    rules.map((t) => parseInt(t)),
    [22, 23, 204],
  );
  await ctx.close();
});

test("playground: the real script fills Japan, requires a prefecture and submits the buyer's choice", async () => {
  const { page, ctx, errors } = await open('playground.html');
  await page.waitForFunction(() => document.querySelectorAll('#region option').length > 40);
  assert.equal(await page.inputValue('#country'), 'JP');
  assert.equal(await page.locator('#region option').count(), 48);
  assert.equal(await page.inputValue('#region'), '');
  assert.equal((await page.textContent('[data-region-label]')).trim(), 'Prefecture');
  assert.equal(await page.textContent('#preq'), 'Required');
  await page.click('#pform button[type=submit]');
  assert.match(await page.textContent('#psent'), /requires a region/);
  await page.selectOption('#region', 'JP-13');
  await page.click('#pform button[type=submit]');
  assert.equal(
    await page.textContent('#psent'),
    'country = "JP"\nname = ""\nstreet = "1-1 Marunouchi, Chiyoda-ku"\npostcode = "100-0005"\ncity = "Tokyo"\nregion = "JP-13"',
  );
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('playground: Germany hides and disables the region, so nothing is sent for it', async () => {
  const { page, ctx } = await open('playground.html');
  await page.waitForFunction(() => document.querySelectorAll('#region option').length > 40);
  await page.click('#picks [data-k=DE]');
  await page.waitForFunction(() => document.getElementById('region').disabled);
  assert.equal(await page.isVisible('#region'), false);
  assert.equal(await page.isVisible('#phid'), true);
  await page.click('#pform button[type=submit]');
  assert.match(await page.textContent('#psent'), /^country = "DE"\n.*\ncity = "Berlin"\n\(no region/s);
  await ctx.close();
});

test('playground: options change the real form and the HTML to copy', async () => {
  const { page, ctx } = await open('playground.html');
  await page.waitForFunction(() => document.querySelectorAll('#region option').length > 40);
  await page.fill('#otop', 'tr, de');
  await page.press('#otop', 'Enter');
  await page.selectOption('#orfmt', 'short');
  await page.waitForFunction(() => document.querySelectorAll('#region option').length > 40);
  const first = await page.evaluate(() => [...document.querySelectorAll('#country option')].slice(1, 3).map((o) => o.value));
  assert.deepEqual(first, ['TR', 'DE']);
  assert.equal(await page.inputValue('#country'), 'JP', 'the chosen country survives a rebuild');
  await page.selectOption('#region', { label: 'Tokyo' });
  assert.equal(await page.inputValue('#region'), '13');
  const html = await page.textContent('#phtml');
  assert.match(html, /data-top="TR,DE"/);
  assert.match(html, /data-format="short"/);
  await page.selectOption('#olang', 'de');
  await page.waitForFunction(() => document.querySelector('#country option[value="DE"]')?.textContent === 'Deutschland');
  assert.notEqual((await page.textContent('[data-region-label]')).trim(), 'Prefecture');
  await ctx.close();
});

test('countries: all 249, filters, search, and a row that opens the full list', async () => {
  const { page, ctx } = await open('countries.html');
  await page.waitForFunction(() => document.querySelectorAll('#cbody tr.c').length > 0);
  assert.equal(await page.locator('#cbody tr.c').count(), 249);
  await page.click('#cseg [data-f=hidden]');
  assert.equal(await page.locator('#cbody tr.c').count(), 204);
  await page.click('#cseg [data-f=required]');
  assert.equal(await page.locator('#cbody tr.c').count(), 22);
  await page.click('#cseg [data-f=all]');
  await page.fill('#cq', 'japan');
  assert.equal(await page.locator('#cbody tr.c').count(), 1);
  await page.click('#cbody tr.c button');
  await page.waitForSelector('#cbody .det ol li');
  assert.equal(await page.locator('#cbody .det ol li').count(), 47);
  assert.equal(await page.textContent('#cbody .det ol li:first-child'), 'JP-01Hokkaido');
  await ctx.close();
});

test('countries: a link with #es opens Spain, with its 52 provinces, not the 17 communities', async () => {
  const { page, ctx } = await open('countries.html#es');
  await page.waitForSelector('#cbody .det ol li');
  assert.equal(await page.getAttribute('#cbody tr.open', 'data-code'), 'ES');
  assert.equal(await page.locator('#cbody .det ol li').count(), 52);
  await ctx.close();
});

test('docs: tabs switch by click and by arrow keys', async () => {
  const { page, ctx } = await open('docs.html');
  assert.equal(await page.isVisible('#tp0'), true);
  await page.click('#tb1');
  assert.equal(await page.isVisible('#tp1'), true);
  assert.equal(await page.isVisible('#tp0'), false);
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.isVisible('#tp2'), true);
  assert.equal(await page.getAttribute('#tb2', 'aria-selected'), 'true');
  await ctx.close();
});

test('small screens: no sideways scroll, and the menu opens with every tab', async () => {
  for (const file of [
    'index.html',
    'playground.html',
    'countries.html',
    'docs.html',
    'credits.html',
    'blog/which-level-on-the-envelope.html',
  ]) {
    const { page, ctx } = await open(file, { width: 380, height: 760 });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 380, file);
    assert.equal(await page.isVisible('.dnav'), false, file);
    await page.click('.mnav summary');
    assert.equal(await page.locator('.mnav nav a:visible').count(), 7, file);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.querySelector('.mnav').open), false, file);
    await ctx.close();
  }
});
