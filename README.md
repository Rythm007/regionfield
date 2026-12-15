# regionfield

Country and region dropdowns that follow each country's address rules.
Current ISO 3166-2 data, under 8 KB, no dependencies.

```html
<script src="https://cdn.jsdelivr.net/npm/regionfield"></script>

<select name="country" data-country></select>
<select name="region" data-region></select>
```

![The demo page: Türkiye, the United States and Japan get a required region list, Mexico an optional one, Germany none](examples/demo.png)

That is the whole setup. Pick a country and the region field follows it:

| Country                         | Region field                                                           |
| ------------------------------- | ---------------------------------------------------------------------- |
| Türkiye                         | 81 provinces, in Turkish alphabetical order, required                  |
| United States                   | 50 states, DC and 5 territories, labelled "State", required            |
| Japan                           | 47 prefectures in official order, labelled "Prefecture"                |
| Spain                           | 50 provinces plus Ceuta and Melilla, not the 17 autonomous communities |
| Germany, France, United Kingdom | hidden: their addresses have no region line                            |

## Why

- **The right list.** ISO 3166-2 lists every level a country has: Spain has 17 autonomous
  communities, 50 provinces and 2 autonomous cities. A checkout form needs one level, the one
  written on envelopes. regionfield picks it for every country, using Google's address
  metadata to find the level and ISO for the list itself.
- **The field knows when it is not needed.** Most countries have no region on their
  addresses. regionfield hides the field there, marks it required where the post needs it,
  and names it the way the country does: state, province, prefecture, county, parish…
- **Current data.** Built from Debian's iso-codes and refreshed monthly. The npm package
  named `iso-3166-2`, still in wide use, was last released in 2017: checked against current ISO data, 623 of its codes no longer exist and
  570 are missing (`regionfield/compat` moves code over in one line). Every change to the
  data, and every reform ISO has not caught up with yet, is logged in
  [World subdivision changes](docs/changes.md).
- **Small and plain.** One script of 7.5 KB gzipped; each country's list loads when it is
  picked (Türkiye is 0.8 KB). No framework, no build step, works with any back end.

## In HTML

Add the script once, then mark your selects. Every attribute is optional except
`data-country` and `data-region`.

```html
<form>
  <label for="country">Country</label>
  <select id="country" name="country" data-country data-selected="auto"></select>

  <div data-region-field>
    <label for="region" data-region-label>Region</label>
    <select id="region" name="region" data-region></select>
  </div>
</form>
```

| Put it on          | Attribute                   | What it does                                                               |
| ------------------ | --------------------------- | -------------------------------------------------------------------------- |
| country `<select>` | `data-country`              | Fills it with every country, named and sorted in the page language         |
|                    | `data-countries="TR,DE,US"` | Offers only these countries                                                |
|                    | `data-exclude="RU,BY"`      | Offers every country but these                                             |
|                    | `data-top="TR,DE"`          | Puts these first, in this order, above a separator line                    |
|                    | `data-selected="TR"`        | Starts with this country; `auto` guesses from the browser language         |
|                    | `data-format="name"`        | Option values are country names instead of codes (`TR`)                    |
| region `<select>`  | `data-region`               | Filled for the chosen country; hidden when that country has no region line |
|                    | `data-selected="TR-34"`     | Starts with this region, e.g. when editing a saved address                 |
|                    | `data-format="short"`       | Option values like `34` or `CA` instead of `TR-34` or `US-CA`              |
|                    | `data-format="name"`        | Option values are region names                                             |
|                    | `data-show="always"`        | Offers the list for every country that has one, e.g. for shipping zones    |
| any wrapper        | `data-region-field`         | Shown and hidden together with the region select                           |
| any element        | `data-region-label`         | Its text becomes the country's word: State, Province, Prefecture…          |

Good to know:

- **What gets submitted.** A hidden region select is also disabled, so it is neither
  submitted nor validated. `required` follows the country; put `required` on the select
  yourself to make it required whenever it is shown. With `data-show="always"` the list
  appears in countries whose addresses do not need it (Romania, Russia, the UAE…), and
  stays optional there.
- **Saved values.** Options you render as `selected` and `data-selected` values are kept,
  and resetting the form goes back to them.
- **Two addresses in one form.** Billing and shipping fields pair up in document order. To
  pair them explicitly, give both the same name: `data-country="shipping"` and
  `data-region="shipping"`.
- **Fields added later.** Call `regionfield.enhance()` after inserting them.
- **Setting the country from code.** Set the value, then tell the field:
  `select.dispatchEvent(new Event('change'))`.
- **Language.** Country names come from the browser in any language (the page's `lang`).
  The words regionfield writes itself (State, Province, Select…) ship in English, Dutch,
  French, German, Italian, Portuguese, Spanish and Turkish. For other languages, or other
  words, set them in an event listener:

  ```js
  const words = { state: 'Stan', province: 'Prowincja', region: 'Region' };

  document.addEventListener('regionfield:update', (event) => {
    const { field } = event.detail; // also: country, regions
    if (field?.show) document.querySelector('[data-region-label]').textContent = words[field.label] ?? 'Region';
  });
  ```

- **Hosting it yourself.** Copy `dist/auto.js` and `dist/regions/` side by side. With a
  Content Security Policy, allow the script's origin in `script-src` and `connect-src`.
- **Pinning a version.** `https://cdn.jsdelivr.net/npm/regionfield@0.1.0/dist/auto.js`
  never changes, so it can carry an `integrity` hash (with `crossorigin="anonymous"`); the country files it loads come
  from the same pinned folder. The script writes text only, never HTML.

## In JavaScript

```sh
npm install regionfield
```

```js
import { checkRegion, getAddressField, getCountries, getRegion, getRegions } from 'regionfield';

getRegions('TR'); // [{ code: 'TR-01', name: 'Adana', type: 'Province' }, … 81 provinces]
getAddressField('US'); // { show: true, required: true, label: 'state' }
getAddressField('DE'); // { show: false, required: false, label: 'state' }
getRegion('tr-34'); // { code: 'TR-34', name: 'İstanbul', type: 'Province' }
checkRegion('TR', '34'); // { valid: true, region: { code: 'TR-34', … } }
getCountries('de'); // [{ code: 'AF', alpha3: 'AFG', numeric: '004', name: 'Afghanistan' }, …]
```

| Function                      | Returns                                                                |
| ----------------------------- | ---------------------------------------------------------------------- |
| `getCountries(locale?)`       | All 249 ISO 3166-1 countries, named and sorted in `locale`             |
| `getCountry(code, locale?)`   | One country, by `TR`, `TUR` or `792`                                   |
| `getRegions(country)`         | The regions an address form should offer, sorted for display           |
| `getSubdivisions(country)`    | Every ISO 3166-2 subdivision of the country, all levels, in code order |
| `getRegion(code)`             | One subdivision, at any level, by its ISO 3166-2 code                  |
| `getAddressField(country)`    | `{ show, required, label }` for the country's region field             |
| `checkRegion(country, value)` | Whether a submitted region may be stored; see below                    |
| `dataVersion`                 | The iso-codes release the data comes from                              |

Codes are case-insensitive. Bad input gives `[]` or `undefined`; nothing throws. Regions
nested in another region carry its code as `parent`. Every call returns new objects, so
changing them is safe.

Checking a submitted address on the server: `checkRegion` takes whatever the form sent (the
code `TR-34`, the short code `34` or the name `İstanbul`, in any case) and answers
`{ valid, error?, region? }`. `error` is `"country"` for an unknown country, `"required"`
when the value is empty but the country needs a region, and `"region"` when the value is
not one of the country's regions.

```js
const result = checkRegion(body.country, body.region);
if (!result.valid) return reply.status(400).send({ field: 'region', error: result.error });
saveAddress({ ...body, region: result.region?.code ?? '' });
```

### React, Vue and other frameworks

Let the framework render the options; use the data functions, not the HTML widget:

```jsx
import { getAddressField, getCountries, getRegions } from 'regionfield';

function RegionSelect({ country, value, onChange }) {
  const field = getAddressField(country);
  if (!field?.show) return null;
  return (
    <select required={field.required} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select…</option>
      {getRegions(country).map((r) => (
        <option key={r.code} value={r.code}>
          {r.name}
        </option>
      ))}
    </select>
  );
}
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
  "regions": [
    ["TR-01", "Adana", "Province"],
    ["TR-02", "Adıyaman", "Province"]
  ]
}
```

Each region is `[code, name, type]`, with the parent code as a fourth item when it has one.

## Moving from `iso-3166-2`

The `iso-3166-2` package was last released in 2017. `regionfield/compat` has the same
functions on current data, so moving over is one line:

```diff
- import iso3166 from 'iso-3166-2';
+ import iso3166 from 'regionfield/compat';
```

`subdivision(code)`, `subdivision(country, codeOrName)`, `country(codeOrName)`, `data` and
`codes` work as before. Checked against every one of the old package's 5,099 codes: the 4,476
that ISO still uses come back the same, and the 623 that ISO has withdrawn now give `null`
instead of a region that no longer exists. Other differences:

- A miss is always `null` (the old package returned `{}` for a malformed code), and input of
  the wrong type gives `null` instead of throwing.
- Case, spaces and accents are forgiven: `subdivision('TR', 'istanbul')` finds İstanbul.
- Names follow current ISO spelling ("Telangāna"), so a name stored from the old data may no
  longer match; codes are the safer key.
- Each call returns new objects; the shared data is never changed.
- `require('regionfield/compat')` needs Node 20.19 or later (or any bundler); `import` works
  everywhere.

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
- regionfield follows ISO, and ISO is sometimes years behind a reform. Viet Nam merged its 63
  provinces into 34 on 1 July 2025 and ISO still lists 63, so its field is hidden until ISO
  catches up; the build fails as soon as ISO changes, so this is revisited then.
- US military addresses (AA, AE, AP) are not ISO codes and are not in the US list.

Sources often disagree: Google and Shopify have no province line for Türkiye; Shopify
still uses India's pre-2023 codes; CLDR's Iranian codes predate ISO's renumbering.
[docs/sources.md](docs/sources.md) compares seven sources country by country and explains
each choice.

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

## Found wrong data?

Open a [data issue](https://github.com/Rythm007/regionfield/issues/new?template=wrong-data.yml)
with a link to an official source. Every report that changes the data is thanked by name in
the [change log](docs/changes.md).

## License

The code is MIT ([LICENSE](LICENSE)). The data comes from iso-codes and stays under
LGPL-2.1-or-later ([LICENSE-DATA](LICENSE-DATA)); [NOTICE](NOTICE) lists the sources.
