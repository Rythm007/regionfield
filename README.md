# regionfield

Country and region dropdowns that follow each country's address rules.
Current ISO 3166-2 data, about 7 KB, no dependencies.

```html
<script src="https://cdn.jsdelivr.net/npm/regionfield"></script>

<select name="country" data-country></select>
<select name="region" data-region></select>
```

![Three address forms: Türkiye shows a required Province list, the United States a required State list, Germany no region field at all](examples/demo.png)

That is the whole setup. Pick a country and the region field follows it:

| Country | Region field |
| --- | --- |
| Türkiye | 81 provinces, in Turkish alphabetical order, required |
| United States | 50 states, DC and 5 territories, labelled "State", required |
| Japan | 47 prefectures in official order, labelled "Prefecture" |
| Spain | 50 provinces plus Ceuta and Melilla, not the 17 autonomous communities |
| Germany, France, United Kingdom | hidden: their addresses have no region line |

## Why

- **The right list.** ISO 3166-2 lists every level a country has: Spain has 17 autonomous
  communities, 50 provinces and 2 autonomous cities. A checkout form needs one level, the one
  written on envelopes. regionfield picks it for every country, using Google's address
  metadata to find the level and ISO for the list itself.
- **The field knows when it is not needed.** Most countries have no region on their
  addresses. regionfield hides the field there, marks it required where the post needs it,
  and names it the way the country does: state, province, prefecture, county, parish…
- **Current data.** Built from Debian's iso-codes and refreshed monthly. The npm package
  named `iso-3166-2`, still downloaded hundreds of thousands of times a week, was last
  released in 2017: checked against current ISO data, 623 of its codes no longer exist and
  570 are missing.
- **Small and plain.** One script of about 7 KB gzipped; each country's list loads when it is
  picked (Türkiye is 0.8 KB). No framework, no build step, works with any back end.

## In HTML

Add the script once, then mark your selects. Every attribute is optional except
`data-country` and `data-region`.

```html
<form>
  <label>Country <select name="country" data-country data-selected="auto"></select></label>

  <div data-region-field>
    <label for="region" data-region-label>Region</label>
    <select id="region" name="region" data-region></select>
  </div>
</form>
```

| Put it on | Attribute | What it does |
| --- | --- | --- |
| country `<select>` | `data-country` | Fills it with every country, named and sorted in the page language |
| | `data-countries="TR,DE,US"` | Offers only these countries |
| | `data-selected="TR"` | Starts with this country; `auto` guesses from the browser language |
| | `data-format="name"` | Option values are country names instead of codes (`TR`) |
| region `<select>` | `data-region` | Filled for the chosen country; hidden when that country has no region line |
| | `data-selected="TR-34"` | Starts with this region, e.g. when editing a saved address |
| | `data-format="short"` | Option values like `34` or `CA` instead of `TR-34` or `US-CA` |
| | `data-format="name"` | Option values are region names |
| any wrapper | `data-region-field` | Shown and hidden together with the region select |
| any element | `data-region-label` | Its text becomes the country's word: State, Province, Prefecture… |

Good to know:

- **What gets submitted.** A hidden region select is also disabled, so it is neither
  submitted nor validated. `required` follows the country; put `required` on the select
  yourself to make it required whenever it is shown.
- **Saved values.** Options you render as `selected` and `data-selected` values are kept,
  and resetting the form goes back to them.
- **Two addresses in one form.** Billing and shipping fields pair up in document order. To
  pair them explicitly, give both the same name: `data-country="shipping"` and
  `data-region="shipping"`.
- **Fields added later.** Call `regionfield.enhance()` after inserting them.
- **Setting the country from code.** Set the value, then tell the field:
  `select.dispatchEvent(new Event('change'))`.
- **Language.** Country names come from the browser in any language (the page's `lang`).
  The words regionfield writes itself (State, Province, Select…) ship in English and
  Turkish; for others, set them in an event listener:

  ```js
  const words = { state: 'Bundesland', province: 'Provinz', county: 'Grafschaft' };

  document.addEventListener('regionfield:update', (event) => {
    const { field } = event.detail; // also: country, regions
    if (field?.show) document.querySelector('[data-region-label]').textContent = words[field.label] ?? 'Region';
  });
  ```

- **Hosting it yourself.** Copy `dist/auto.js` and `dist/regions/` side by side. With a
  Content Security Policy, allow the script's origin in `script-src` and `connect-src`.

## In JavaScript

```sh
npm install regionfield
```

```js
import { getAddressField, getCountries, getRegion, getRegions } from 'regionfield';

getRegions('TR');      // [{ code: 'TR-01', name: 'Adana', type: 'Province' }, … 81 provinces]
getAddressField('US'); // { show: true, required: true, label: 'state' }
getAddressField('DE'); // { show: false, required: false, label: 'province' }
getRegion('tr-34');    // { code: 'TR-34', name: 'İstanbul', type: 'Province' }
getCountries('de');    // [{ code: 'AF', alpha3: 'AFG', numeric: '004', name: 'Afghanistan' }, …]
```

| Function | Returns |
| --- | --- |
| `getCountries(locale?)` | All 249 ISO 3166-1 countries, named and sorted in `locale` |
| `getCountry(code, locale?)` | One country, by `TR`, `TUR` or `792` |
| `getRegions(country)` | The regions an address form should offer, sorted for display |
| `getSubdivisions(country)` | Every ISO 3166-2 subdivision of the country, all levels, in code order |
| `getRegion(code)` | One subdivision, at any level, by its ISO 3166-2 code |
| `getAddressField(country)` | `{ show, required, label }` for the country's region field |
| `dataVersion` | The iso-codes release the data comes from |

Codes are case-insensitive. Bad input gives `[]` or `undefined`; nothing throws. Regions
nested in another region carry its code as `parent`. Every call returns new objects, so
changing them is safe.

Checking a submitted address on the server:

```js
const field = getAddressField(country);
const valid = field !== undefined && (!field.show || getRegions(country).some((r) => r.code === region));
```

### Smaller browser bundles

The main entry holds every country (54 KB gzipped), which suits servers. In a browser
bundle, load one country at a time; bundlers split each country into its own chunk:

```js
import { loadAddressField, loadRegions } from 'regionfield/lazy';

const regions = await loadRegions('TR'); // loads only Türkiye
```

The form behaviour without the CDN script:

```js
import { enhance } from 'regionfield/widget';

enhance(); // wires every <select data-country> on the page
```

### Plain JSON

Each country is also a JSON file, handy from any language:
`https://cdn.jsdelivr.net/npm/regionfield/dist/regions/TR.json`, or
`regionfield/regions/TR.json` from npm.

```json
{
  "field": { "show": true, "required": true, "label": "province" },
  "regions": [["TR-01", "Adana", "Province"], ["TR-02", "Adıyaman", "Province"]]
}
```

Each region is `[code, name, type]`, with the parent code as a fourth item when it has one.

## Where the data comes from

1. **ISO 3166-1 and 3166-2** from Debian's [iso-codes](https://salsa.debian.org/iso-codes-team/iso-codes),
   taken from the pycountry release on PyPI with its checksum verified. Names are ISO's,
   in each country's own language, with two touches: the alternate names iso-codes adds in
   brackets are dropped ("Barcelona [Barcelona]" becomes "Barcelona"), and a name that
   appears twice in one list gets its type ("Chiayi (City)" and "Chiayi (County)").
2. **Address rules** from Google's [libaddressinput](https://github.com/google/libaddressinput)
   metadata: which level appears on addresses, and whether the line is shown, required and
   what it is called.
3. **[`data/overrides.json`](data/overrides.json)**: a short list of corrections, each with its
   reason. For example, Google's format for Türkiye has no province line, yet every Turkish
   checkout and courier form asks for the province.

[`data/report.md`](data/report.md) lists the outcome for every country. A monthly job
refreshes the sources and opens a pull request with the changes.

Known limits:

- Places that ISO does not subdivide (Hong Kong, the Cayman Islands…) get no list, so their
  region field stays hidden.
- regionfield follows ISO. When a country reorganises, its list changes once ISO publishes
  the change: Viet Nam merged its 63 provinces into 34 in 2025, and the list still has 63.

## Development

Requires Node.js 22.18 or newer, which runs the TypeScript sources directly.

```sh
npm install
npm test               # unit tests
npm run test:browser   # builds, then drives Chromium through every country
npm run check          # everything CI runs, including size budgets
npm run sources        # download fresh upstream data into sources/
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the data pipeline fits together.

## License

The code is MIT ([LICENSE](LICENSE)). The data comes from iso-codes and stays under
LGPL-2.1-or-later ([LICENSE-DATA](LICENSE-DATA)); [NOTICE](NOTICE) lists the sources.
