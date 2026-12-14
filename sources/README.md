# sources/

Unmodified upstream data, refreshed by `npm run sources` (monthly in CI).
Do not edit these files by hand: change `scripts/update-sources.ts` instead.

| File | Upstream | License |
| --- | --- | --- |
| `iso3166-1.json`, `iso3166-2.json` | Debian [iso-codes](https://salsa.debian.org/iso-codes-team/iso-codes), taken from the [pycountry](https://pypi.org/project/pycountry/) wheel (SHA-256 checked) | LGPL-2.1-or-later, see `../LICENSE-DATA` |
| `google-address.json` | Google [libaddressinput](https://github.com/google/libaddressinput) `testdata/countryinfo.txt`, country records only, five fields kept | Apache-2.0, see `LICENSE-libaddressinput` |
| `sources.json` | Versions and checksums of the above | — |

Records are sorted and written one per line so that a data update reads well as a diff.
