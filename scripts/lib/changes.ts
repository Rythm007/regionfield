/**
 * What changed between two snapshots of the sources (sources/*.json), for
 * the change log in docs/changes.md and the monthly update's pull request.
 */

export interface Snapshot {
  /** sources/iso3166-1.json (only alpha_2 and name are read). */
  countries: readonly { alpha_2: string; name: string }[];
  /** sources/iso3166-2.json */
  subdivisions: readonly { code: string; name: string; type: string }[];
  /** sources/google-address.json */
  google: Readonly<Record<string, unknown>>;
}

interface Named {
  code: string;
  name: string;
  type: string;
}

interface Changed {
  code: string;
  from: string;
  to: string;
}

export interface CountrySubdivisionChanges {
  country: string;
  added: Named[];
  removed: Named[];
  renamed: Changed[];
  retyped: Changed[];
}

export interface SourceDiff {
  empty: boolean;
  countries: { added: { code: string; name: string }[]; removed: { code: string; name: string }[]; renamed: Changed[] };
  subdivisions: CountrySubdivisionChanges[];
  /** Countries whose address format (Google) changed. */
  address: string[];
  /** Country names, current where the country still exists. */
  names: Record<string, string>;
}

const byCode = <T extends { code: string }>(a: T, b: T) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);

export function diffSources(before: Snapshot, after: Snapshot): SourceDiff {
  const oldCountries = new Map(before.countries.map((c) => [c.alpha_2, c.name]));
  const newCountries = new Map(after.countries.map((c) => [c.alpha_2, c.name]));
  const countries: SourceDiff['countries'] = { added: [], removed: [], renamed: [] };
  for (const [code, name] of newCountries) {
    const old = oldCountries.get(code);
    if (old === undefined) countries.added.push({ code, name });
    else if (old !== name) countries.renamed.push({ code, from: old, to: name });
  }
  for (const [code, name] of oldCountries) if (!newCountries.has(code)) countries.removed.push({ code, name });

  const oldSubs = new Map(before.subdivisions.map((s) => [s.code, s]));
  const newSubs = new Map(after.subdivisions.map((s) => [s.code, s]));
  const perCountry = new Map<string, CountrySubdivisionChanges>();
  const entry = (code: string) => {
    const country = code.slice(0, 2);
    let changes = perCountry.get(country);
    if (!changes) perCountry.set(country, (changes = { country, added: [], removed: [], renamed: [], retyped: [] }));
    return changes;
  };
  for (const [code, sub] of newSubs) {
    const old = oldSubs.get(code);
    if (!old) entry(code).added.push({ code, name: sub.name, type: sub.type });
    else {
      if (old.name !== sub.name) entry(code).renamed.push({ code, from: old.name, to: sub.name });
      if (old.type !== sub.type) entry(code).retyped.push({ code, from: old.type, to: sub.type });
    }
  }
  for (const [code, sub] of oldSubs) if (!newSubs.has(code)) entry(code).removed.push({ code, name: sub.name, type: sub.type });
  const subdivisions = [...perCountry.values()].sort((a, b) => (a.country < b.country ? -1 : 1));
  for (const c of subdivisions) for (const list of [c.added, c.removed, c.renamed, c.retyped]) list.sort(byCode);

  const address = [...new Set([...Object.keys(before.google), ...Object.keys(after.google)])]
    .filter((code) => JSON.stringify(before.google[code]) !== JSON.stringify(after.google[code]))
    .sort();

  const empty =
    countries.added.length + countries.removed.length + countries.renamed.length + subdivisions.length + address.length === 0;
  const names = Object.fromEntries([...oldCountries, ...newCountries]);
  return { empty, countries, subdivisions, address, names };
}

const LIST_LIMIT = 10;

function list(items: string[]): string {
  if (items.length <= LIST_LIMIT) return items.join(', ');
  return `${items.slice(0, LIST_LIMIT).join(', ')}, and ${items.length - LIST_LIMIT} more`;
}

function count(changes: CountrySubdivisionChanges): number {
  return changes.added.length + changes.removed.length + changes.renamed.length + changes.retyped.length;
}

/** A dated Markdown entry for the change log; empty when nothing changed. */
export function entryMarkdown(diff: SourceDiff, { date, version }: { date: string; version: string }): string {
  if (diff.empty) return '';
  const lines = [`### ${date} · iso-codes ${version}`, ''];
  for (const c of diff.countries.added) lines.push(`- New country: **${c.name}** (${c.code}).`);
  for (const c of diff.countries.removed) lines.push(`- Country withdrawn: **${c.name}** (${c.code}).`);
  for (const c of diff.countries.renamed) lines.push(`- Country renamed: ${c.code} ${c.from} → **${c.to}**.`);

  const sorted = [...diff.subdivisions].sort((a, b) => count(b) - count(a) || (a.country < b.country ? -1 : 1));
  for (const c of sorted) {
    const summary = [
      c.added.length && `${c.added.length} added`,
      c.removed.length && `${c.removed.length} removed`,
      c.renamed.length && `${c.renamed.length} renamed`,
      c.retyped.length && `${c.retyped.length} changed category`,
    ].filter(Boolean);
    lines.push(`- **${diff.names[c.country] ?? c.country}** (${c.country}): ${summary.join(', ')}.`);
    if (c.added.length) lines.push(`  - Added: ${list(c.added.map((s) => `${s.code} ${s.name}`))}.`);
    if (c.removed.length) lines.push(`  - Removed: ${list(c.removed.map((s) => `${s.code} ${s.name}`))}.`);
    if (c.renamed.length) lines.push(`  - Renamed: ${list(c.renamed.map((s) => `${s.code} ${s.from} → ${s.to}`))}.`);
    if (c.retyped.length) lines.push(`  - Category: ${list(c.retyped.map((s) => `${s.code} ${s.from} → ${s.to}`))}.`);
  }
  if (diff.address.length) lines.push(`- Address format changed (Google): ${list(diff.address)}.`);
  lines.push('');
  return lines.join('\n');
}

const HEADING = '## Change log\n';

/** Puts an entry at the top of the change log section of docs/changes.md. */
export function addEntry(doc: string, entry: string): string {
  const at = doc.indexOf(HEADING);
  if (at === -1) throw new Error('docs/changes.md has no "## Change log" heading.');
  const start = at + HEADING.length;
  const rest = doc.slice(start).replace(/^\n+/, '');
  return `${doc.slice(0, start)}\n${entry.replace(/\n*$/, '\n')}\n${rest}`;
}
