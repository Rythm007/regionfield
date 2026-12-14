/**
 * iso-codes appends alternate names or codes to some subdivision names in
 * square brackets ("Barcelona [Barcelona]", "Stockholms län [SE-01]").
 * They are not part of the name people read, so they are dropped. Every
 * other part of ISO's spelling, commas and parentheses included, is kept.
 */
export function displayName(name: string): string {
  const shortened = name.replace(/\s*\[[^\]]*\]$/, '');
  return shortened === '' ? name : shortened;
}

/**
 * Names for one address list, where no two may look alike: a city and the
 * county around it often share a name (Taiwan's Chiayi City and Chiayi
 * County). Such names get their type added, "Chiayi (City)"; if the type
 * is the same too, the code. All other names are returned unchanged.
 */
export function disambiguate(entries: readonly { code: string; name: string; type: string }[]): string[] {
  const key = (text: string) => text.toLocaleLowerCase('und');
  const count = (keyOf: (entry: (typeof entries)[number]) => string) => {
    const counts = new Map<string, number>();
    for (const entry of entries) counts.set(keyOf(entry), (counts.get(keyOf(entry)) ?? 0) + 1);
    return (entry: (typeof entries)[number]) => counts.get(keyOf(entry)) ?? 0;
  };
  const sameName = count((entry) => key(entry.name));
  const sameNameAndType = count((entry) => `${key(entry.name)}\u0000${key(entry.type)}`);
  return entries.map((entry) => {
    if (sameName(entry) < 2) return entry.name;
    return sameNameAndType(entry) < 2 ? `${entry.name} (${entry.type})` : `${entry.name} (${entry.code})`;
  });
}
