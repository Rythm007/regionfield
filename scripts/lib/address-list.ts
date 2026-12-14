/**
 * Picks, for one country, the ISO 3166-2 subdivisions that people actually
 * write on a postal address, and decides how the region field should look.
 *
 * ISO lists every level a country has (regions, provinces, districts...),
 * while a checkout form needs exactly one level. Google's address metadata
 * names the regions its address forms offer, so we look up those names in
 * ISO and keep the level most of them sit on. ISO stays the source of the
 * list itself: Google's list is only used to find the right level, which
 * keeps the result current even where Google's own codes are out of date.
 */

import { LABEL_TYPES } from '../../src/labels.ts';

export interface Subdivision {
  code: string;
  name: string;
  type: string;
  parent?: string;
}

export interface GoogleRule {
  fmt?: string;
  require?: string;
  state_name_type?: string;
  sub_keys?: string;
  sub_isoids?: string;
}

export interface AddressSelection {
  /** Codes of the regions to offer, in ISO code order. */
  codes: string[];
  /** Google keys that do not exist in ISO, for the build report. */
  unmatched: string[];
}

export interface AddressField {
  show: boolean;
  required: boolean;
  label: string;
}

/** Label for a list none of whose kinds of region has a label of its own. */
const DEFAULT_LABEL = 'region';

export function selectAddressRegions(
  country: string,
  subdivisions: readonly Subdivision[],
  rule: GoogleRule | undefined,
): AddressSelection {
  const byCode = new Map(subdivisions.map((entry) => [entry.code, entry]));
  const depthOf = depthFunction(byCode);
  const { matched, unmatched } = matchGoogleKeys(country, byCode, rule);

  const selected = matched.length > 0 ? selectFromMatches(subdivisions, matched, depthOf, byCode) : fallback(subdivisions);
  return { codes: [...selected].map((entry) => entry.code).sort(), unmatched };
}

/**
 * @param types ISO types of the listed regions, one per region.
 */
export function addressField(rule: GoogleRule | undefined, types: readonly string[]): AddressField {
  const show = Boolean(rule?.fmt?.includes('%S')) && types.length > 0;
  return {
    show,
    required: show && Boolean(rule?.require?.includes('S')),
    label: rule?.state_name_type ?? labelFromTypes(types),
  };
}

/** ISO kinds of region whose usual English name is another word. */
const TYPE_LABELS: Record<string, string> = {
  land: 'state',
  voivodship: 'province',
};

/**
 * Google only names the region line where it differs from its default, so
 * without a name we use the kind of region the list holds: Colombia's
 * departments are called departments. Kinds with no label of their own
 * ("City with county rights") are skipped when counting, and a list with
 * none at all gets the neutral "region".
 */
function labelFromTypes(types: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const type of types) {
    const name = type.toLowerCase();
    const label = TYPE_LABELS[name] ?? name;
    if ((LABEL_TYPES as string[]).includes(label)) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const [mostCommon] = [...counts].sort(([a, countA], [b, countB]) => countB - countA || (a < b ? -1 : 1));
  return mostCommon?.[0] ?? DEFAULT_LABEL;
}

function matchGoogleKeys(country: string, byCode: Map<string, Subdivision>, rule: GoogleRule | undefined) {
  const keys = split(rule?.sub_keys);
  const ids = rule?.sub_isoids === undefined ? keys : split(rule.sub_isoids);
  const matched = new Set<Subdivision>();
  const unmatched: string[] = [];
  ids.forEach((id, index) => {
    const entry = id === '' ? undefined : byCode.get(`${country}-${id}`);
    if (entry) matched.add(entry);
    else unmatched.push(id === '' ? (keys[index] ?? '') : id);
  });
  return { matched: [...matched], unmatched };
}

function selectFromMatches(
  subdivisions: readonly Subdivision[],
  matched: readonly Subdivision[],
  depthOf: (entry: Subdivision) => number,
  byCode: Map<string, Subdivision>,
): Set<Subdivision> {
  const level = majorityDepth(matched.map(depthOf));
  if (level === 0) return new Set(subdivisions.filter((entry) => depthOf(entry) === 0));

  const types = new Set(matched.filter((entry) => depthOf(entry) === level).map((entry) => entry.type));
  const selected = new Set(subdivisions.filter((entry) => depthOf(entry) === level && types.has(entry.type)));

  const ancestorsOf = (entry: Subdivision) => {
    const result = new Set<Subdivision>();
    for (let parent = parentOf(entry, byCode); parent && !result.has(parent); parent = parentOf(parent, byCode)) {
      result.add(parent);
    }
    return result;
  };
  const covered = new Set<Subdivision>();
  for (const entry of selected) for (const ancestor of ancestorsOf(entry)) covered.add(ancestor);

  for (const entry of matched) {
    if (selected.has(entry) || covered.has(entry)) continue;
    if ([...ancestorsOf(entry)].some((ancestor) => selected.has(ancestor))) continue;
    selected.add(entry);
  }
  return selected;
}

/**
 * Without Google's help, offer the top level. A top-level region whose
 * children are of a kind that also appears at the top level is a grouping
 * (Iraq's Kurdistan Region holds governorates), so it is opened up.
 */
function fallback(subdivisions: readonly Subdivision[]): Set<Subdivision> {
  const top = subdivisions.filter((entry) => entry.parent === undefined);
  const topTypes = new Set(top.map((entry) => entry.type));
  const selected = new Set<Subdivision>();
  for (const entry of top) {
    const children = subdivisions.filter((child) => child.parent === entry.code);
    if (children.length > 0 && children.some((child) => topTypes.has(child.type))) {
      for (const child of children) selected.add(child);
    } else {
      selected.add(entry);
    }
  }
  return selected;
}

/** Most common depth; a tie goes to the level closer to the top. */
function majorityDepth(depths: readonly number[]): number {
  const counts = new Map<number, number>();
  for (const depth of depths) counts.set(depth, (counts.get(depth) ?? 0) + 1);
  let best = Infinity;
  let bestCount = 0;
  for (const [depth, count] of counts) {
    if (count > bestCount || (count === bestCount && depth < best)) {
      best = depth;
      bestCount = count;
    }
  }
  return best;
}

function depthFunction(byCode: Map<string, Subdivision>) {
  const cache = new Map<Subdivision, number>();
  return function depthOf(entry: Subdivision): number {
    const known = cache.get(entry);
    if (known !== undefined) return known;
    let depth = 0;
    const seen = new Set<Subdivision>([entry]);
    for (let parent = parentOf(entry, byCode); parent && !seen.has(parent); parent = parentOf(parent, byCode)) {
      seen.add(parent);
      depth++;
    }
    // A parent code missing from the data still means "not top level".
    if (depth === 0 && entry.parent !== undefined) depth = 1;
    cache.set(entry, depth);
    return depth;
  };
}

function parentOf(entry: Subdivision, byCode: Map<string, Subdivision>) {
  return entry.parent === undefined ? undefined : byCode.get(entry.parent);
}

function split(list: string | undefined): string[] {
  return list === undefined || list === '' ? [] : list.split('~');
}
