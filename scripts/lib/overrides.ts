/**
 * Hand-made corrections on top of the generated address lists, kept in
 * data/overrides.json. Each one carries the reason it exists. The build
 * fails when an override is malformed or no longer changes anything, so a
 * data update that makes an override obsolete is noticed in review.
 */
import type { AddressField } from './address-list.ts';

export interface Override {
  reason: string;
  show?: boolean;
  required?: boolean;
  label?: string;
  add?: string[];
  remove?: string[];
  order?: 'code';
  /**
   * How many ISO subdivisions the country had when the override was
   * written. Set it on an override that works around ISO lagging behind a
   * reform: the build fails once ISO changes the country, so the override
   * is reviewed instead of silently outliving the reason for it.
   */
  isoCount?: number;
}

export interface KnownValues {
  countries: ReadonlySet<string>;
  subdivisions: ReadonlySet<string>;
  labels: ReadonlySet<string>;
}

const FIELDS = new Set(['reason', 'show', 'required', 'label', 'add', 'remove', 'order', 'isoCount']);

export function validateOverrides(raw: unknown, known: KnownValues): Record<string, Override> {
  if (!isObject(raw)) throw new Error('The override file must be an object keyed by country code.');
  const problems: string[] = [];
  for (const [country, value] of Object.entries(raw)) {
    const report = (message: string) => problems.push(`${country}: ${message}`);
    if (!known.countries.has(country)) report('unknown country');
    if (!isObject(value)) {
      report('must be an object');
      continue;
    }
    for (const key of Object.keys(value)) if (!FIELDS.has(key)) report(`unknown field "${key}"`);
    if (typeof value.reason !== 'string' || value.reason.trim() === '') report('a reason is required');
    for (const key of ['show', 'required'] as const) {
      if (value[key] !== undefined && typeof value[key] !== 'boolean') report(`${key} must be true or false`);
    }
    if (value.required === true && value.show === false) report('required needs the field to be shown');
    if (value.label !== undefined && (typeof value.label !== 'string' || !known.labels.has(value.label))) {
      report(`unknown label "${String(value.label)}"`);
    }
    if (value.order !== undefined && value.order !== 'code') report('order must be "code"');
    if (value.isoCount !== undefined && !(Number.isInteger(value.isoCount) && (value.isoCount as number) > 0)) {
      report('isoCount must be a positive whole number');
    }
    for (const key of ['add', 'remove'] as const) {
      const codes = value[key];
      if (codes === undefined) continue;
      if (!Array.isArray(codes) || codes.some((code) => typeof code !== 'string')) {
        report(`${key} must be a list of codes`);
        continue;
      }
      for (const code of codes as string[]) {
        if (!code.startsWith(`${country}-`) || !known.subdivisions.has(code))
          report(`${code} is not a subdivision of ${country}`);
      }
    }
  }
  if (problems.length > 0) throw new Error(`Invalid overrides:\n  ${problems.join('\n  ')}`);
  return raw as Record<string, Override>;
}

export function applyListOverride(codes: readonly string[], override: Override | undefined, country: string): string[] {
  if (!override || (!override.add && !override.remove)) return [...codes];
  const result = new Set(codes);
  for (const code of override.add ?? []) {
    if (result.has(code)) throw new Error(`${country}: ${code} is already listed; remove it from the overrides.`);
    result.add(code);
  }
  for (const code of override.remove ?? []) {
    if (!result.delete(code)) throw new Error(`${country}: ${code} is not listed; remove it from the overrides.`);
  }
  return [...result].sort();
}

/** Fails when an override pinned to an ISO subdivision count meets a different count. */
export function checkIsoCount(override: Override | undefined, isoCount: number, country: string): void {
  if (override?.isoCount === undefined || override.isoCount === isoCount) return;
  throw new Error(
    `${country}: written for ${override.isoCount} ISO subdivisions, ISO now has ${isoCount}; review this override (data/overrides.json).`,
  );
}

export function applyFieldOverride(
  field: AddressField,
  override: Override | undefined,
  listLength: number,
  country: string,
): AddressField {
  if (!override) return field;
  const show = override.show ?? field.show;
  if (show && listLength === 0) throw new Error(`${country}: cannot show an empty list.`);
  return {
    show,
    required: show && (override.required ?? field.required),
    label: override.label ?? field.label,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
