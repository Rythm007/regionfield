/**
 * pycountry's HISTORY.txt says which iso-codes release each pycountry
 * release bundles ("Updated to iso-codes 4.20.1."). Sections start with a
 * "VERSION (DATE)" line underlined with dashes, newest first.
 */
export function isoCodesVersion(history: string, release: string): string | undefined {
  const lines = history.split('\n');
  const headings = lines.flatMap((line, index) =>
    /^-{3,}\s*$/.test(lines[index + 1] ?? '') && /^\d/.test(line) ? [{ index, version: line.split(' ')[0] }] : [],
  );
  const start = headings.findIndex((heading) => heading.version === release);
  if (start === -1) return undefined;
  // This release's section first, then older ones: a release that did not
  // touch iso-codes still ships the one its predecessor updated to.
  for (let i = start; i < headings.length; i++) {
    const section = lines.slice(headings[i]!.index, headings[i + 1]?.index ?? lines.length).join('\n');
    const match = /iso-codes (\d+(?:\.\d+)+)/.exec(section);
    if (match) return match[1];
  }
  return undefined;
}
