import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataBase, fetchLoader } from '../../src/fetch-loader.ts';

test('a script loaded by file name finds regions/ next to itself', () => {
  assert.equal(
    dataBase('https://cdn.jsdelivr.net/npm/regionfield@1.2.3/dist/auto.js', '1.2.3'),
    'https://cdn.jsdelivr.net/npm/regionfield@1.2.3/dist/regions/',
  );
  assert.equal(dataBase('https://example.com/assets/auto.min.js?v=4#x', '1.2.3'), 'https://example.com/assets/regions/');
});

test('a script loaded by package URL finds dist/regions/ inside the package', () => {
  assert.equal(
    dataBase('https://cdn.jsdelivr.net/npm/regionfield', '1.2.3'),
    'https://cdn.jsdelivr.net/npm/regionfield/dist/regions/',
  );
  assert.equal(
    dataBase('https://cdn.jsdelivr.net/npm/regionfield@1/', '1.2.3'),
    'https://cdn.jsdelivr.net/npm/regionfield@1/dist/regions/',
  );
  assert.equal(dataBase('https://unpkg.com/regionfield@1.2.3', '1.2.3'), 'https://unpkg.com/regionfield@1.2.3/dist/regions/');
});

test('without a script address the matching CDN release is used', () => {
  for (const src of [undefined, '', 'not a url']) {
    assert.equal(dataBase(src, '1.2.3'), 'https://cdn.jsdelivr.net/npm/regionfield@1.2.3/dist/regions/');
  }
});

const file = { field: { show: true, required: true, label: 'province' }, regions: [['TR-01', 'Adana', 'Province']] };
const okResponse = () => new Response(JSON.stringify(file), { status: 200 });

test('fetches a country file once and shares the answer', async () => {
  const requested: string[] = [];
  const load = fetchLoader('https://x/regions/', async (url) => {
    requested.push(String(url));
    return okResponse();
  });
  const [a, b] = await Promise.all([load('tr'), load('TR')]);
  assert.deepEqual(a, file);
  assert.equal(a, b);
  assert.deepEqual(requested, ['https://x/regions/TR.json']);
});

test('does not ask the network about codes that are not countries', () => {
  let calls = 0;
  const load = fetchLoader('https://x/', async () => {
    calls++;
    return okResponse();
  });
  for (const input of ['ZZ', '', 'ß', 'TUR', '../x']) assert.equal(load(input), undefined);
  assert.equal(calls, 0);
});

test('a failed request is reported and retried next time', async () => {
  let calls = 0;
  const load = fetchLoader('https://x/', async () => (++calls === 1 ? new Response('gone', { status: 404 }) : okResponse()));
  await assert.rejects(load('TR') as Promise<unknown>, /404/);
  assert.deepEqual(await load('TR'), file);
  assert.equal(calls, 2);
});

test('an answer that is not a country file is rejected rather than half-used', async () => {
  for (const body of ['{}', '[]', 'null', '{"field":{"show":true},"regions":"x"}']) {
    const load = fetchLoader('https://x/', async () => new Response(body, { status: 200 }));
    await assert.rejects(load('TR') as Promise<unknown>, /not a regionfield country file/, body);
  }
});
