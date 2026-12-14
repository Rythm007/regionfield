/**
 * The country + region field. It turns plain <select> elements marked with
 * data-country and data-region into a pair that follows the address rules
 * of the chosen country: the region list is filled, labelled, made required
 * or hidden as that country needs.
 *
 * The data loader is passed in, so the same code runs with dynamic imports
 * (bundlers) and with fetch (the <script> build).
 */
import { getCountries } from './countries.ts';
import { UI_TEXT, uiLanguage, type UiLanguage } from './labels.ts';
import { countryCode, toRegion } from './shared.ts';
import type { AddressField, Country, CountryFile, Region } from './types.ts';

export type Loader = (country: string) => Promise<CountryFile> | undefined;

/** Detail of the "regionfield:update" event fired on the region select after every update. */
export interface UpdateDetail {
  /** The chosen country ("" when none). */
  country: string;
  /** Its address rules; undefined when no country is chosen or its data failed to load. */
  field: AddressField | undefined;
  /** The regions now offered (empty when the field is hidden). */
  regions: Region[];
}

export const UPDATE_EVENT = 'regionfield:update';

type Format = 'code' | 'short' | 'name';

interface Pair {
  country: HTMLSelectElement;
  region: HTMLSelectElement;
  language: UiLanguage;
  countryFormat: 'code' | 'name';
  regionFormat: Format;
  /** Option value -> country code, for data-format="name". */
  codeByValue: Map<string, string>;
  regionPlaceholder: HTMLOptionElement;
  hideTargets: HTMLElement[];
  labelTargets: HTMLElement[];
  authorRequired: boolean;
  authorDisabled: boolean;
  /** data-show="always": offer the list wherever there is one, even if addresses do not need it. */
  alwaysShow: boolean;
  /** Region to select on the next fill (saved address), consumed once. */
  initialRegion: string | undefined;
  /** The region the page started with, restored when its form is reset. */
  startRegion: string | undefined;
  /** Country whose regions are currently shown. */
  shownCountry: string;
  /** Increases on every update, so a late answer for an old choice is ignored. */
  token: number;
}

const enhanced = new WeakSet<HTMLSelectElement>();
/** Inline display value and priority an element had before we hid it. */
const savedDisplay = new WeakMap<HTMLElement, [string, string]>();
const warned = new Set<string>();

export function createEnhancer(load: Loader) {
  /** Finds every unenhanced country select under root and wires it up. Safe to call again. */
  return function enhance(root: ParentNode = document): void {
    const selects = [...root.querySelectorAll<HTMLSelectElement>('select[data-country]')];
    for (const country of selects) {
      if (enhanced.has(country) || country.multiple) continue;
      const region = findRegionSelect(country);
      if (!region) continue;
      enhanced.add(country);
      enhanced.add(region);
      const pair = setUp(country, region);
      country.addEventListener('change', () => update(pair, load));
      // The reset event fires before the form puts its values back.
      country.form?.addEventListener('reset', () =>
        setTimeout(() => {
          pair.initialRegion = pair.startRegion;
          update(pair, load);
        }),
      );
      update(pair, load);
    }
  };
}

/**
 * The region select for a country select: the one with the same
 * data-region name when data-country has a name, otherwise the first
 * unpaired one in the nearest enclosing element that has one. Country
 * selects are paired in document order, so a form with billing and
 * shipping fields pairs each country with its own region.
 */
function findRegionSelect(country: HTMLSelectElement): HTMLSelectElement | undefined {
  const usable = (element: HTMLSelectElement) => !element.multiple && !enhanced.has(element);
  const group = country.getAttribute('data-country') ?? '';
  if (group !== '') {
    return [...country.ownerDocument.querySelectorAll<HTMLSelectElement>('select[data-region]')].find(
      (element) => element.getAttribute('data-region') === group && usable(element),
    );
  }
  for (let scope = country.parentElement; scope; scope = scope.parentElement) {
    const candidates = [...scope.querySelectorAll<HTMLSelectElement>('select[data-region]')].filter(
      (element) => (element.getAttribute('data-region') ?? '') === '' && usable(element),
    );
    if (candidates.length > 0) return candidates[0];
  }
  return undefined;
}

function setUp(country: HTMLSelectElement, region: HTMLSelectElement): Pair {
  const lang = country.closest('[lang]')?.getAttribute('lang') || navigator.language || undefined;
  const language = uiLanguage(lang);
  const countryFormat = country.getAttribute('data-format') === 'name' ? 'name' : 'code';
  const regionFormatAttribute = region.getAttribute('data-format');
  const regionFormat: Format =
    regionFormatAttribute === 'short' || regionFormatAttribute === 'name' ? regionFormatAttribute : 'code';

  const container = region.closest<HTMLElement>('[data-region-field]');
  const labels = [...(region.labels ?? [])] as HTMLElement[];
  const hideTargets = container ? [container] : [region, ...labels];
  const labelSources = container ? [container] : labels;
  const labelTargets = labelSources
    .flatMap((source) => [
      ...(source.hasAttribute('data-region-label') ? [source] : []),
      ...source.querySelectorAll<HTMLElement>('[data-region-label]'),
    ])
    .filter((element) => !element.contains(region));

  const initialRegion = region.value || region.getAttribute('data-selected') || undefined;
  const pair: Pair = {
    country,
    region,
    language,
    countryFormat,
    regionFormat,
    codeByValue: new Map(),
    regionPlaceholder: placeholder(region, UI_TEXT[language].choose),
    hideTargets,
    labelTargets,
    authorRequired: region.required,
    authorDisabled: region.disabled,
    alwaysShow: region.getAttribute('data-show') === 'always',
    initialRegion,
    startRegion: initialRegion,
    shownCountry: '',
    token: 0,
  };
  fillCountries(pair, lang);
  return pair;
}

function fillCountries(pair: Pair, lang: string | undefined) {
  const { country } = pair;
  const initial = country.value || country.getAttribute('data-selected') || '';
  const allowed = parseCodes(country.getAttribute('data-countries'));
  const excluded = parseCodes(country.getAttribute('data-exclude'));
  const listed = getCountries(lang).filter((entry) => (!allowed || allowed.has(entry.code)) && !excluded?.has(entry.code));
  // data-top: these first, in the author's order, then a separator and the rest.
  const top = [...(parseCodes(country.getAttribute('data-top')) ?? [])]
    .map((code) => listed.find((entry) => entry.code === code))
    .filter((entry): entry is Country => entry !== undefined);
  const rest = listed.filter((entry) => !top.includes(entry));
  const countries = [...top, ...rest];
  const first = placeholder(country, UI_TEXT[pair.language].choose);
  const options = countries.map((entry) => {
    const value = pair.countryFormat === 'name' ? entry.name : entry.code;
    pair.codeByValue.set(value, entry.code);
    return option(country.ownerDocument, entry.name, value);
  });
  // Browsers that draw <hr> in a select show a line; older ones ignore it.
  const separator = top.length > 0 && rest.length > 0 ? [country.ownerDocument.createElement('hr')] : [];
  country.replaceChildren(first, ...options.slice(0, top.length), ...separator, ...options.slice(top.length));

  const available = new Set(countries.map((entry) => entry.code));
  let code = initial.toLowerCase() === 'auto' ? detectCountry(available) : (countryCode(initial) ?? '');
  if (!available.has(code)) code = pair.codeByValue.get(initial) ?? '';
  const match = countries.find((entry) => entry.code === code);
  // Marked as the default, so resetting the form returns to it.
  const chosen = match ? options[countries.indexOf(match)] : first;
  if (chosen) chosen.defaultSelected = chosen.selected = true;
}

function update(pair: Pair, load: Loader) {
  const token = ++pair.token;
  const code = pair.codeByValue.get(pair.country.value) ?? '';
  const keep = pair.initialRegion ?? (code !== '' && code === pair.shownCountry ? pair.region.value : '');
  const loading = code === '' ? undefined : load(code);
  if (!loading) {
    render(pair, code, undefined, '');
    return;
  }
  loading.then(
    (file) => {
      if (token === pair.token) render(pair, code, file, keep);
    },
    (error: unknown) => {
      if (token !== pair.token) return;
      if (!warned.has(code)) {
        warned.add(code);
        console.warn(`regionfield: could not load the regions of ${code}; the region field stays hidden.`, error);
      }
      render(pair, code, undefined, '');
    },
  );
}

function render(pair: Pair, code: string, file: CountryFile | undefined, keep: string) {
  const { region } = pair;
  const field = file?.field;
  const show = Boolean(field?.show || (field && pair.alwaysShow)) && (file?.regions.length ?? 0) > 0;
  const regions = show && file ? file.regions.map(toRegion) : [];

  const valueOf = (entry: Region) =>
    pair.regionFormat === 'short' ? entry.code.slice(3) : pair.regionFormat === 'name' ? entry.name : entry.code;
  region.replaceChildren(
    pair.regionPlaceholder,
    ...regions.map((entry) => option(region.ownerDocument, entry.name, valueOf(entry))),
  );
  const wanted = keep.trim();
  const chosen = regions.find((entry) => entry.code === wanted.toUpperCase() || valueOf(entry) === wanted);
  if (chosen) region.value = valueOf(chosen);
  else pair.regionPlaceholder.selected = true;

  for (const target of pair.hideTargets) setHidden(target, !show);
  region.disabled = !show || pair.authorDisabled;
  region.required = show && (pair.authorRequired || Boolean(field?.show && field.required));
  if (show && field) {
    const text = UI_TEXT[pair.language].labels[field.label] ?? UI_TEXT[pair.language].labels.region;
    for (const target of pair.labelTargets) target.textContent = text;
  }

  if (file || code === '') pair.initialRegion = undefined;
  pair.shownCountry = code;
  const detail: UpdateDetail = { country: code, field: field && { ...field }, regions };
  region.dispatchEvent(new CustomEvent(UPDATE_EVENT, { bubbles: true, detail }));
}

/**
 * Hides with the hidden attribute and an inline display:none !important:
 * the attribute alone loses to any stylesheet rule that sets display
 * (".row { display: flex }"). Showing puts the author's inline value back.
 */
function setHidden(target: HTMLElement, hidden: boolean) {
  target.hidden = hidden;
  const { style } = target;
  if (hidden) {
    if (!savedDisplay.has(target))
      savedDisplay.set(target, [style.getPropertyValue('display'), style.getPropertyPriority('display')]);
    style.setProperty('display', 'none', 'important');
    return;
  }
  const saved = savedDisplay.get(target);
  if (!saved) return;
  savedDisplay.delete(target);
  if (saved[0] === '') style.removeProperty('display');
  else style.setProperty('display', saved[0], saved[1]);
}

/** The author's empty-value option if there is one, otherwise a new one. */
function placeholder(select: HTMLSelectElement, text: string): HTMLOptionElement {
  return [...select.options].find((entry) => entry.value === '') ?? option(select.ownerDocument, text, '');
}

function option(document: Document, text: string, value: string): HTMLOptionElement {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}

function parseCodes(list: string | null): Set<string> | undefined {
  if (list === null || list.trim() === '') return undefined;
  return new Set(
    list
      .split(/[\s,]+/)
      .map(countryCode)
      .filter((code): code is string => code !== undefined),
  );
}

/**
 * The visitor's country guessed from the browser languages: an explicit
 * region first ("tr-TR" -> TR), then the likeliest one ("tr" -> TR).
 */
function detectCountry(available: Set<string>): string {
  if (typeof Intl === 'undefined' || typeof Intl.Locale !== 'function') return '';
  const tags = navigator.languages?.length ? navigator.languages : [navigator.language];
  const locales = tags.flatMap((tag) => {
    try {
      return [new Intl.Locale(tag)];
    } catch {
      return [];
    }
  });
  for (const pick of [(locale: Intl.Locale) => locale.region, (locale: Intl.Locale) => locale.maximize().region]) {
    for (const locale of locales) {
      const region = pick(locale);
      if (region && available.has(region)) return region;
    }
  }
  return '';
}
