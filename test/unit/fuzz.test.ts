/**
 * Thousands of odd inputs: nothing may throw, and every answer must be
 * consistent with the others.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRegion,
  getAddressField,
  getCountries,
  getCountry,
  getRegion,
  getRegions,
  getSubdivisions,
} from '../../src/index.ts';
import { LABEL_TYPES } from '../../src/labels.ts';

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = [
  'a',
  'T',
  'r',
  'U',
  's',
  '-',
  '-',
  '0',
  '3',
  '4',
  ' ',
  ' ',
  '​',
  'ß',
  'ı',
  'İ',
  'ﬀ',
  'é',
  '🇹🇷',
  '_',
  '/',
  '.',
  '\n',
  'Z',
];
const codes = getCountries('en').flatMap((country) => [country.code, country.alpha3, country.numeric]);
const subdivisionCodes = getCountries('en').flatMap((country) => getSubdivisions(country.code).map((region) => region.code));

function inputs(count: number, seed: number): unknown[] {
  const next = random(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T;
  const result: unknown[] = [undefined, null, 0, 1, NaN, true, {}, [], ['TR'], () => 'TR', Symbol('TR'), new String('TR')];
  while (result.length < count) {
    const kind = next();
    if (kind < 0.3) {
      result.push(Array.from({ length: Math.floor(next() * 7) }, () => pick(PIECES)).join(''));
    } else if (kind < 0.6) {
      const code = next() < 0.5 ? pick(codes) : pick(subdivisionCodes);
      const changed = [...code]
        .map((char) => (next() < 0.3 ? (next() < 0.5 ? char.toLowerCase() : pick(PIECES)) : char))
        .join('');
      result.push(next() < 0.3 ? ` ${changed} ` : changed);
    } else {
      result.push(next() < 0.5 ? pick(codes).toLowerCase() : pick(subdivisionCodes).toLowerCase());
    }
  }
  return result;
}

const normalizedCountry = (input: unknown) =>
  typeof input === 'string' && /^[A-Za-z]{2}$/.test(input.trim()) ? input.trim().toUpperCase() : undefined;

test('2,000 odd inputs never throw and always give consistent answers', () => {
  const labels = new Set<string>(LABEL_TYPES);
  for (const input of inputs(2000, 20261214)) {
    const text = String(typeof input === 'symbol' ? 'symbol' : input);
    const asString = input as string;
    const regions = getRegions(asString);
    const field = getAddressField(asString);
    const country = getCountry(asString);
    const region = getRegion(asString);
    assert.ok(Array.isArray(regions), text);

    const cc = normalizedCountry(input);
    if (field) {
      assert.ok(cc, `field without a country code: ${text}`);
      assert.equal(country?.code, cc, text);
      assert.equal(typeof field.show, 'boolean');
      assert.equal(typeof field.required, 'boolean');
      assert.ok(!field.required || field.show, text);
      assert.ok(labels.has(field.label), text);
      if (field.show) assert.ok(regions.length > 0, text);
    } else {
      assert.deepEqual(regions, [], text);
    }
    for (const entry of regions) assert.ok(entry.code.startsWith(`${cc}-`), `${text}: ${entry.code}`);

    if (region) {
      assert.equal(typeof input, 'string');
      assert.equal(region.code, asString.trim().toUpperCase(), text);
      assert.ok(getSubdivisions(region.code.slice(0, 2)).some((entry) => entry.code === region.code));
    }
    if (country) {
      const trimmed = asString.trim().toUpperCase();
      assert.ok([country.code, country.alpha3, country.numeric].includes(trimmed), text);
    }
  }
});

test('odd locales never throw and always give 249 named countries', () => {
  for (const input of inputs(300, 7)) {
    const countries = getCountries(input as string);
    assert.equal(countries.length, 249);
    assert.ok(countries.every((country) => typeof country.name === 'string' && country.name.length > 0));
  }
});

test('every region of every country passes checkRegion by its code, short code and name', () => {
  let checked = 0;
  for (const { code: country } of getCountries('en')) {
    for (const region of getRegions(country)) {
      for (const value of [region.code, region.code.slice(3), region.name, region.name.toUpperCase()]) {
        const result = checkRegion(country, value);
        assert.equal(result.region?.code, region.code, `${country} ${value}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 10_000, String(checked));
});

test('checkRegion never throws on random input', () => {
  const next = random(7);
  const pieces = ['TR', 'tr-34', '-', ' ', 'İ', 'ß', '\u0000', '__proto__', 'constructor', '34', 'x'.repeat(500), '́', '🙂'];
  for (let i = 0; i < 5000; i++) {
    const country = pieces[Math.floor(next() * pieces.length)] as string;
    const value = Array.from({ length: 1 + Math.floor(next() * 3) }, () => pieces[Math.floor(next() * pieces.length)]).join('');
    const result = checkRegion(country, value);
    assert.equal(typeof result.valid, 'boolean');
  }
});
