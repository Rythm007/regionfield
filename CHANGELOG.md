# Changelog

## 0.1.0 (2026-12-15)

First version.

- `getCountries`, `getCountry`, `getRegions`, `getSubdivisions`, `getRegion`, `getAddressField`.
- `checkRegion(country, value)`: server-side check of a submitted region. Takes the code, the
  short code or the name (case and accents forgiven when the match is unique). Also async in
  `regionfield/lazy`.
- `regionfield/lazy`: `loadRegions`, `loadAddressField`, one chunk per country.
- `regionfield/compat`: the API of the `iso-3166-2` package (`subdivision`, `country`, `data`,
  `codes`) on current data, for a one-line move.
- `regionfield/widget` and the `<script>` build: `data-country` / `data-region` selects that
  fill, label, require and hide themselves per country.
  - `data-top` pins countries to the top of the list; `data-exclude` leaves countries out.
  - `data-show="always"` offers the list wherever there is one, even where addresses do not
    need it (shipping zones, tax).
  - Field words in 8 languages: English, Deutsch, Español, Français, Italiano, Nederlands,
    Português, Türkçe.
- Data: iso-codes 4.20.1 (249 countries, 5,046 subdivisions); region field shown for 45
  countries.
  - Viet Nam: field hidden until ISO follows the 2025 merger into 34 provinces.
  - China: Hong Kong, Macao and Taiwan left out of the list (they have country codes of their
    own); still reachable through `getRegion`.
  - Romania: labelled "county" rather than ISO's "department".
  - Labels come from the most common kind of region in each list; `canton`, `emirate` and
    `governorate` added.
  - Overrides can pin the ISO subdivision count (`isoCount`), so the build fails and the
    override gets reviewed when ISO changes that country.
- `docs/changes.md`: reforms ISO has not published yet, and a change log the monthly data
  update writes itself.
- `docs/sources.md`: how the data compares with Google, Shopify, CLDR and the old
  `iso-3166-2` package, country by country.
