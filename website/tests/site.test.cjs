// Tests for the home page: the background field (js/field.js), the cursor (js/cursor.js) and
// the monitor form (js/home.js). Each test names the rule it checks; the rules are written at
// the top of field.js and cursor.js.
// Run: node --test website/tests/site.test.cjs  (after npm run site)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');

let browser, page, errors, srv;
before(async () => {
  srv = await serve();
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(srv.base + 'index.html');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
});
after(async () => {
  await browser.close();
  srv.server.close();
});

const TRANS = 2.4; /* seconds, rule 5 */
const snap = () => page.evaluate(() => window.__field.snapshot());
const wait = (ms) => page.waitForTimeout(ms);
const scrollTo = (y) => page.evaluate((y) => window.scrollTo(0, y), y);
const away = () => page.mouse.move(1, 1);
const visible = (drawn, kinds, alpha = 0.3) => drawn.filter((d) => kinds.includes(d.kind) && d.alpha > alpha);
const codeBox = (d) => ({ l: d.x - d.w / 2, r: d.x + d.w / 2, t: d.y - 5.5, b: d.y + 5.5 });
const starBox = (d) => ({ l: d.x - d.w / 2, r: d.x + d.w / 2, t: d.y - d.w / 2, b: d.y + d.w / 2 });
const boxOf = (d) => (d.kind === 'star' ? starBox(d) : codeBox(d));
const hit = (a, b, gap = 0) => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b + gap && a.b > b.t - gap;
/* where the end of the code section sits for a given distance above the trigger line */
const bandEnd = async () => (await snap()).band.bottom;
const toTrigger = async (offset) => scrollTo(Math.round((await bandEnd()) - 900 * 0.62 + offset));

/* What codes and stars must keep clear of, measured from the page on its own (rule 3): text
   that is not large bold display type, drawn lines, controls and the sticky parts. */
const obstacles = () =>
  page.evaluate(() => {
    const out = [];
    const add = (b) =>
      b.width > 0 &&
      b.height > 0 &&
      b.bottom > 0 &&
      b.top < innerHeight &&
      out.push({ l: b.left, r: b.right, t: b.top, b: b.bottom });
    const skip = 'script,style,canvas,[aria-hidden="true"],[data-field-pinned]';
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const el = n.parentElement;
      if (!n.data.trim() || !el || el.closest(skip) || !el.checkVisibility()) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || (+cs.fontWeight >= 600 && parseFloat(cs.fontSize) >= 24)) continue;
      range.selectNodeContents(n);
      for (const b of range.getClientRects()) add(b);
    }
    for (const el of document.querySelectorAll('main *, footer *')) {
      if (el.closest(skip) || !el.checkVisibility()) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const b = el.getBoundingClientRect();
      if (el.matches('a,button,input,select,textarea,summary,table,pre,form,img,svg')) add(b);
      else if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none')
        add({ left: b.left, right: b.right, top: b.top, bottom: b.top + 1, width: b.width, height: 1 });
    }
    for (const el of document.querySelectorAll('[data-field-pinned]')) add(el.getBoundingClientRect());
    return out;
  });

/* ---------- rule 1: the codes ---------- */

test('rule 1: codes fill the first section in large numbers, and only that section', async () => {
  await away();
  await scrollTo(0);
  await wait(1200);
  const s = await snap();
  const codes = visible(s.drawn, ['code']);
  assert.ok(codes.length > 150, `only ${codes.length} codes on the first screen`);
  for (const d of s.drawn.filter((d) => d.kind === 'code' || d.kind === 'glyph')) {
    assert.ok(d.y + s.scroll > s.band.top && d.y + s.scroll < s.band.bottom, `${d.text} drawn outside the code section`);
  }
  assert.equal(s.drawn.filter((d) => d.kind === 'star' && d.from === 'code').length, 0, 'no code has turned into a star yet');
});

for (const y of [0, 700, 1500]) {
  test(`rule 1: no two codes touch, at scroll ${y}`, async () => {
    await away();
    await scrollTo(y);
    await wait(1500);
    const codes = visible((await snap()).drawn, ['code']);
    for (let i = 0; i < codes.length; i++)
      for (let j = i + 1; j < codes.length; j++)
        assert.ok(!hit(codeBox(codes[i]), codeBox(codes[j]), -1), `${codes[i].text} touches ${codes[j].text}`);
  });

  test(`rule 3: no code sits behind text, lines or controls, at scroll ${y}`, async () => {
    await away();
    await scrollTo(y);
    await wait(1500);
    const codes = visible((await snap()).drawn, ['code']);
    const walls = await obstacles();
    for (const d of codes)
      for (const w of walls)
        assert.ok(!hit(codeBox(d), w), `${d.text} at ${Math.round(d.x)},${Math.round(d.y)} is behind text or a line`);
  });
}

/* ---------- rule 2: motion ---------- */

test('rule 2: every code wanders on a path of its own', async () => {
  await away();
  await scrollTo(400);
  await wait(800);
  const track = [];
  for (let i = 0; i < 5; i++) {
    track.push(new Map(visible((await snap()).drawn, ['code'], 0.9).map((d) => [d.id, d])));
    await wait(1000);
  }
  const ids = [...track[0].keys()].filter((id) => track.every((t) => t.has(id)));
  assert.ok(ids.length > 60, `only ${ids.length} codes stayed in view`);
  const turns = [],
    headings = [],
    speeds = [];
  let still = 0;
  for (const id of ids) {
    const p = track.map((t) => t.get(id));
    const legs = p.slice(1).map((q, i) => [q.x - p[i].x, q.y - p[i].y]);
    if (legs.every(([x, y]) => Math.hypot(x, y) < 0.5)) still++;
    headings.push(Math.atan2(legs[0][1], legs[0][0]));
    speeds.push(Math.hypot(...legs[0]));
    for (let i = 1; i < legs.length; i++) {
      const a = Math.atan2(legs[i][1], legs[i][0]) - Math.atan2(legs[i - 1][1], legs[i - 1][0]);
      turns.push(Math.abs(Math.atan2(Math.sin(a), Math.cos(a))));
    }
  }
  assert.ok(still / ids.length < 0.1, `${still} of ${ids.length} codes did not move`);
  turns.sort((a, b) => a - b);
  const median = (turns[turns.length >> 1] * 180) / Math.PI;
  assert.ok(median > 20, `paths are too straight: the median turn per second is ${median.toFixed(0)} degrees`);
  const quarters = [0, 0, 0, 0];
  for (const h of headings) quarters[Math.floor(((h + Math.PI) / (2 * Math.PI)) * 4) % 4]++;
  for (const q of quarters) assert.ok(q / ids.length > 0.08, `codes mostly move the same way: ${quarters}`);
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length;
  const sd = Math.sqrt(speeds.reduce((a, b) => a + (b - mean) ** 2, 0) / speeds.length);
  assert.ok(sd / mean > 0.25, `speeds are too alike (variation ${(sd / mean).toFixed(2)})`);
});

/* ---------- rule 4: the pointer ---------- */

test('rule 4: codes keep a gap around the pointer and step aside at walking pace', async () => {
  await away();
  await scrollTo(0);
  await wait(1500);
  const walls = await obstacles();
  const free = visible((await snap()).drawn, ['code'], 0.9).find(
    (d) => d.y > 120 && d.y < 780 && !walls.some((w) => hit({ l: d.x - 70, r: d.x + 70, t: d.y - 50, b: d.y + 50 }, w)),
  );
  assert.ok(free, 'found a code with room around it');
  const px = free.x,
    py = free.y;
  await page.mouse.move(px, py);
  /* speed: no code jumps away */
  let prev = new Map(visible((await snap()).drawn, ['code']).map((d) => [d.id, d]));
  let fastest = 0;
  for (let i = 0; i < 8; i++) {
    await wait(100);
    const now = new Map(visible((await snap()).drawn, ['code']).map((d) => [d.id, d]));
    for (const [id, d] of now)
      if (prev.has(id) && Math.hypot(d.x - px, d.y - py) < 80)
        fastest = Math.max(fastest, Math.hypot(d.x - prev.get(id).x, d.y - prev.get(id).y));
    prev = now;
  }
  assert.ok(fastest < 9, `a code moved ${fastest.toFixed(1)}px in 100 ms`);
  await wait(1200);
  /* the gap: nothing under the ring */
  for (const d of visible((await snap()).drawn, ['code'])) {
    const b = codeBox(d);
    const dx = Math.max(b.l - px, 0, px - b.r),
      dy = Math.max(b.t - py, 0, py - b.b);
    assert.ok(Math.hypot(dx, dy) > 15, `${d.text} is under the pointer's ring (${Math.hypot(dx, dy).toFixed(1)}px)`);
  }
  await away();
});

/* ---------- rule 5: codes become stars ---------- */

test('rule 5: past the end of the section the codes become stars, and come back', async () => {
  await away();
  await toTrigger(-120);
  await wait(TRANS * 1000 + 600);
  let s = await snap();
  assert.equal(s.m, 0, 'still codes above the line');
  await toTrigger(120);
  await wait(TRANS * 1000 + 600);
  s = await snap();
  assert.equal(s.m, 1, 'the change finished');
  assert.equal(s.drawn.filter((d) => d.kind === 'code' || d.kind === 'glyph').length, 0, 'no code is left');
  assert.ok(s.drawn.filter((d) => d.kind === 'star' && d.from === 'code').length > 40, 'the codes are stars now');
  await toTrigger(-120);
  await wait(TRANS * 1000 + 600);
  s = await snap();
  assert.equal(s.m, 0, 'scrolling back plays it backwards');
  assert.ok(visible(s.drawn, ['code']).length > 40, 'the codes are back');
});

test('rule 5: fast scrolling never leaves the change half way', async () => {
  await away();
  const end = await bandEnd();
  for (let i = 0; i < 30; i++) {
    await scrollTo(Math.round(end - 900 * 0.62 + (Math.random() - 0.5) * 900));
    await wait(40);
  }
  await wait(TRANS * 1000 + 600);
  const s = await snap();
  assert.ok(s.m === 0 || s.m === 1, `stuck at ${s.m}`);
  assert.equal(s.m, s.want);
});

for (const mode of ['merge', 'gather', 'sweep', 'type', 'burst']) {
  test(`rule 5: the "${mode}" change plays out and ends in stars`, async () => {
    await away();
    await toTrigger(-120);
    await page.evaluate((m) => window.__field.setTransition(m), mode);
    await wait(TRANS * 1000 + 400);
    await toTrigger(120);
    await wait((TRANS * 1000) / 2);
    const mid = await snap();
    assert.equal(mid.mode, mode);
    assert.ok(mid.m > 0.2 && mid.m < 0.8, `half way through, m is ${mid.m}`);
    await wait((TRANS * 1000) / 2 + 600);
    const s = await snap();
    assert.equal(s.m, 1);
    assert.equal(s.drawn.filter((d) => d.kind === 'code' || d.kind === 'glyph').length, 0, 'no letters are left');
    assert.ok(s.drawn.filter((d) => d.kind === 'star' && d.from === 'code').length > 30, 'the codes are stars');
  });
}

/* ---------- rule 6: the sky ---------- */

test('rule 6: constellations sit in free space below the first section', async () => {
  await away();
  const s0 = await snap();
  assert.ok(s0.sky.length >= 4, `only ${s0.sky.length} constellations`);
  assert.ok(
    s0.sky.some((c) => c.name === 'random'),
    'one that means nothing',
  );
  assert.ok(s0.sky.filter((c) => c.name !== 'random').length >= 3, 'shapes that mean something');
  for (const c of s0.sky) assert.ok(c.t > s0.band.bottom, `${c.name} starts inside the code section`);
  for (const c of s0.sky.slice(0, 4)) {
    await scrollTo(Math.max(0, Math.round((c.t + c.b) / 2 - 450)));
    await wait(2200);
    const s = await snap();
    const walls = await obstacles();
    const box = { l: c.l, r: c.r, t: c.t - s.scroll, b: c.b - s.scroll };
    for (const w of walls) assert.ok(!hit(box, w), `${c.name} overlaps text or a line`);
    const stars = s.drawn.filter((d) => d.shape === c.name && d.alpha > 0.2);
    assert.ok(stars.length >= 4, `${c.name} drew ${stars.length} stars`);
  }
});

test('rule 6: opening an answer moves the stars out of its way', async () => {
  await away();
  await page.locator('#faq details').first().scrollIntoViewIfNeeded();
  await page.locator('#faq summary').first().click();
  await wait(900);
  const s = await snap();
  const names = s.sky.filter((c) => !c.gone && c.name !== 'random').map((c) => c.name);
  assert.equal(new Set(names).size, names.length, `a shape is drawn twice: ${names}`);
  const stars = visible(s.drawn, ['star'], 0.1);
  const walls = await obstacles();
  for (const d of stars)
    for (const w of walls)
      assert.ok(
        !hit(starBox(d), w),
        `a ${d.shape || d.from} star at ${Math.round(d.x)},${Math.round(d.y)} is behind ${JSON.stringify(w)}`,
      );
  await page.locator('#faq summary').first().click();
});

test('rule 6: other pages have a sky and no codes', async () => {
  const p = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  await p.goto(srv.base + 'credits.html');
  await p.waitForTimeout(2500);
  const s = await p.evaluate(() => window.__field.snapshot());
  assert.equal(s.codes, 0);
  assert.equal(s.band, null);
  assert.ok(s.sky.length >= 3, 'constellations on the credits page');
  assert.ok(
    s.drawn.some((d) => d.kind === 'star' && d.from === 'sky'),
    'stars drawn',
  );
  await p.close();
});

/* ---------- rule 8: reduced motion ---------- */

test('rule 8: with reduced motion nothing drifts and the change is instant', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto(srv.base + 'index.html');
  await p.waitForTimeout(800);
  const at = async () =>
    new Map(
      (await p.evaluate(() => window.__field.snapshot())).drawn.filter((d) => d.kind === 'code').map((d) => [d.id, [d.x, d.y]]),
    );
  const a = await at();
  await p.waitForTimeout(1200);
  const b = await at();
  for (const [id, [x, y]] of a) if (b.has(id)) assert.deepEqual(b.get(id), [x, y], 'a code moved');
  const end = await p.evaluate(() => window.__field.snapshot().band.bottom);
  await p.evaluate((y) => window.scrollTo(0, y), Math.round(end - 900 * 0.62 + 140));
  await p.waitForTimeout(150);
  assert.equal((await p.evaluate(() => window.__field.snapshot())).m, 1);
  await ctx.close();
});

/* ---------- the cursor ---------- */

test('cursor: the dot trails the pointer a little and never leaves the ring', async () => {
  await scrollTo(0);
  await page.mouse.move(300, 300);
  await wait(300);
  /* record every frame while the pointer jumps around */
  await page.evaluate(() => {
    window.__worst = 0;
    window.__lag = 0;
    const tick = () => {
      const c = window.__cursor();
      window.__worst = Math.max(window.__worst, Math.hypot(c.dot[0] - c.ring[0], c.dot[1] - c.ring[1]) - c.room);
      window.__lag = Math.max(window.__lag, Math.hypot(c.dot[0] - c.pointer[0], c.dot[1] - c.pointer[1]));
      if (window.__rec) requestAnimationFrame(tick);
    };
    window.__rec = true;
    requestAnimationFrame(tick);
  });
  for (const [x, y] of [
    [1100, 200],
    [200, 700],
    [1200, 800],
    [100, 100],
    [700, 450],
  ]) {
    await page.mouse.move(x, y);
    await wait(60);
  }
  await wait(300);
  const r = await page.evaluate(
    () => ((window.__rec = false), { worst: window.__worst, lag: window.__lag, c: window.__cursor() }),
  );
  assert.ok(r.worst <= 0.01, `the dot left the ring by ${r.worst.toFixed(2)}px`);
  assert.ok(r.lag > 1, 'the dot has a little delay');
  assert.ok(Math.hypot(r.c.dot[0] - 700, r.c.dot[1] - 450) < 0.5, 'and catches up with the pointer');
  assert.ok(Math.hypot(r.c.ring[0] - 700, r.c.ring[1] - 450) < 0.5, 'the ring settles around it');
});

test('cursor: the ring opens over buttons and tightens when pressed', async () => {
  const b = await page.locator('.cta .btn.p').first().boundingBox();
  await page.mouse.move(b.x + 20, b.y + 12);
  await wait(400);
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('rf-cursor-hover')));
  assert.ok(Math.abs((await page.evaluate(() => window.__cursor().radius)) - 22) < 0.5, 'open over a button');
  await page.mouse.move(40, 400);
  await page.mouse.down();
  await wait(400);
  assert.ok(Math.abs((await page.evaluate(() => window.__cursor().radius)) - 12) < 0.5, 'tight while pressed');
  await page.mouse.up();
  await wait(400);
  assert.ok(Math.abs((await page.evaluate(() => window.__cursor().radius)) - 15) < 0.5, 'back to rest');
});

/* ---------- the monitor ---------- */

test('monitor: Germany is blocked, then ships with no region', async () => {
  await page.locator('.step[data-c=DE]').scrollIntoViewIfNeeded();
  await wait(800);
  assert.equal(await page.textContent('#mcountry'), 'Germany');
  await page.click('#mpay');
  assert.equal(await page.isVisible('#merr'), true);
  assert.equal(await page.isVisible('#mok'), false);
  await page.click('#fix', { force: true });
  await wait(900);
  assert.equal(await page.isVisible('#min'), false, 'state field hidden for Germany');
  await page.click('#mpay');
  assert.match(await page.textContent('#mok'), /No region needed/);
});

test("monitor: Japan needs a prefecture and keeps the buyer's choice", async () => {
  await page.locator('.step[data-c=JP]').scrollIntoViewIfNeeded();
  await wait(800);
  assert.equal(await page.textContent('#mcountry'), 'Japan');
  await page.click('#fix', { force: true });
  await wait(500);
  assert.equal(await page.locator('#min option').count(), 48);
  assert.equal(await page.inputValue('#min'), '', 'nothing chosen for the buyer');
  await page.click('#mpay');
  assert.match(await page.textContent('#merrt'), /Choose a prefecture/);
  await page.selectOption('#min', 'JP-13');
  await page.click('#mpay');
  assert.match(await page.textContent('#mok'), /Tokyo, Japan \(JP-13\)/);
});

test('monitor: Mexico ships without a state', async () => {
  await page.locator('.step[data-c=MX]').scrollIntoViewIfNeeded();
  await wait(800);
  await page.click('#fix', { force: true });
  await wait(500);
  assert.equal(await page.locator('#min option').count(), 33);
  await page.click('#mpay');
  assert.match(await page.textContent('#mok'), /no state given/);
});

test('no errors, and no sideways scroll on a phone', async () => {
  await page.setViewportSize({ width: 400, height: 800 });
  await wait(500);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 400);
  assert.deepEqual(errors, []);
});
