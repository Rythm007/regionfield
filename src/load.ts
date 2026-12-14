import { loaders } from './generated/loaders.ts';
import { countryCode, hasKey } from './shared.ts';
import type { CountryFile } from './types.ts';

const files = new Map<string, Promise<CountryFile>>();

/**
 * Loads one country's data file through a dynamic import, so a bundler
 * ships each country as its own small chunk. Undefined for bad input.
 * A failed load is forgotten, so the next call tries again.
 */
export function loadCountryFile(country: unknown): Promise<CountryFile> | undefined {
  const code = countryCode(country);
  if (code === undefined || !hasKey(loaders, code)) return undefined;
  let file = files.get(code);
  if (!file) {
    file = (loaders[code] as () => Promise<{ default: CountryFile }>)().then((module) => module.default);
    files.set(code, file);
    file.catch(() => files.delete(code));
  }
  return file;
}
