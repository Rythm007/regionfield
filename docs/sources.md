# Where sources disagree

regionfield takes its lists from ISO 3166-2 and its address rules from Google. This page
compares them with five other sources, country by country, and records what regionfield
does where they disagree. Checked in December 2026.

## In short

- **The codes are current.** All 5,046 ISO 3166-2 codes in regionfield match the
  `iso3166-2` PyPI package (1.8.4, August 2026), which tracks ISO's online platform. ISO's
  change log shows no subdivision changes since November 2024.
- **ISO itself lags behind some reforms.** Viet Nam (2025), Norway (2024), Angola (2024),
  Ethiopia (2023) and Sardinia (2025) have reorganised, and ISO has not published new codes.
  Only Viet Nam affects an address form; its region field is hidden until ISO catches up.
- **Google and Shopify disagree on the region field in 54 countries.** In 30, Shopify
  simply has no list for the country. In 10, Shopify asks for a region that Google leaves
  out; `data-show="always"` offers it there. In 13, both ask but only Shopify requires an
  answer (Argentina, Mexico, the Philippines…); regionfield follows Google and leaves it
  optional. Google asks for an optional county in the United Kingdom; Royal Mail does not
  need it, Shopify leaves it out, and so does regionfield.
- **Popular datasets carry old codes.** Shopify still uses India's pre-2023 codes and the
  Philippines' pre-2023 Maguindanao; the 2017 `iso-3166-2` npm package has 623 codes that
  no longer exist.

## The sources

| Source                                                                                        | Version          | Used for                                    |
| --------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------- |
| [iso-codes](https://salsa.debian.org/iso-codes-team/iso-codes) (Debian), via pycountry        | 4.20.1           | **Every list and name in regionfield**      |
| [libaddressinput](https://github.com/google/libaddressinput) (Google)                         | master           | **Which level, shown, required, label**     |
| [Shopify worldwide](https://github.com/Shopify/worldwide)                                     | main, 240 of 249 | Comparison only                             |
| [CLDR](https://github.com/unicode-org/cldr) subdivision validity and English names            | main             | Comparison only                             |
| [countries-states-cities-database](https://github.com/dr5hn/countries-states-cities-database) | December 2026    | Comparison only                             |
| [country-region-data](https://www.npmjs.com/package/country-region-data)                      | 4.1.0            | Comparison only                             |
| [iso-3166-2](https://www.npmjs.com/package/iso-3166-2) (npm)                                  | 1.0.0, 2017      | Comparison only                             |
| [iso3166-2](https://pypi.org/project/iso3166-2/) and iso3166-updates (PyPI)                   | 1.8.4, 1.8.8     | Checking that the ISO data is current       |
| [address-formatting](https://github.com/OpenCageData/address-formatting) (OpenCage)           | master           | Tried as a tie-breaker and rejected (below) |

## Where the region field differs

"Shown" means the address form asks for a region. Shopify counts as asking when its form
has a province line and the country has a province list.

| Country                                                              | Google                    | Shopify            | regionfield                  | Why                                                                                                  |
| -------------------------------------------------------------------- | ------------------------- | ------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Türkiye                                                              | not shown                 | not shown (hidden) | **shown, required**          | Turkish addresses end with ilçe/il, and Turkish checkouts and couriers ask for the province          |
| Viet Nam                                                             | shown, optional (64)      | no line            | **hidden**                   | ISO's 63 provinces became 34 on 1 July 2025; the old list would offer provinces that no longer exist |
| China                                                                | 34 incl. HK, MO, TW       | 31                 | **31**                       | Hong Kong, Macao and Taiwan are countries in the list, and mail to them is international             |
| UAE, Kuwait                                                          | not shown                 | shown, required    | hidden; `data-show="always"` | Following Google; Shopify's choice is available as an option                                         |
| Romania, Russia, Peru, Portugal, South Africa, Guatemala, Costa Rica | not shown                 | shown, required    | hidden; `data-show="always"` | Same                                                                                                 |
| New Zealand                                                          | not shown                 | shown, optional    | hidden; `data-show="always"` | Same                                                                                                 |
| Hong Kong                                                            | shown, required (3 areas) | shown, required    | hidden                       | ISO has no subdivisions for Hong Kong, and regionfield only lists ISO codes                          |
| 20 others (Andorra, Belarus, Iran, Kazakhstan, Taiwan…)              | shown                     | no data            | shown, as Google             | Shopify has no province list for them, so it does not disagree                                       |

## Where the lists differ

| Country     | regionfield (ISO)                   | Other sources                                                                                          |
| ----------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| India       | 36, current codes (CG, OD, TS, UK)  | Shopify: 37 with codes ISO replaced in 2023 (CT, OR, TG, UT) and both halves of DH/DD                  |
| Philippines | 83, Maguindanao split (MGN, MGS)    | Shopify: 82 with the single pre-2023 MAG                                                               |
| Indonesia   | 38, the four 2022 Papuan provinces  | Shopify 34, Google 33, country-region-data 33                                                          |
| Egypt       | 27                                  | Shopify 29 with Helwan and 6th of October, both abolished in 2011                                      |
| Panama      | 14 with Naso Tjër Di (2020)         | Shopify 13, country-region-data 13                                                                     |
| Italy       | 107 with Sud Sardegna (SU)          | Sardinia reorganised in 2025 and ISO has not followed; Shopify lists the pre-2016 CI, OG, OT, VS       |
| Thailand    | 77 provinces                        | Shopify 78: it adds Pattaya, a city inside Chon Buri; regionfield removes it                           |
| Norway      | 11 counties (field hidden)          | 15 since 2024; ISO has not followed; countries-states-cities uses Norway's own county numbers          |
| Angola      | 18 provinces (field hidden)         | 21 since September 2024 (Cuando, Cubango, Icolo e Bengo, Moxico Leste); ISO has not followed           |
| Ethiopia    | 13, still with SNNPR (field hidden) | SNNPR split into South and Central Ethiopia in 2023; ISO has not followed                              |
| US          | 50 states, DC, 5 territories        | Google, Shopify and country-region-data add the military AA, AE, AP; CLDR prefers PR, GU… as countries |

## Names

regionfield keeps ISO's names, in each country's own language. CLDR's English names were
considered as an option and rejected: 257 of the 1,329 names on shown lists differ, and
beyond exonyms (Firenze/Florence) some are wrong for ISO's codes. CLDR still uses Iran's
codes from before ISO renumbered them, so 28 of 31 Iranian names land on the wrong
province; it swaps Chiayi City and Chiayi County in Taiwan; and it keeps old names such as
Vargas (now La Guaira) and Compostela Valley (now Davao de Oro).

## The old iso-3166-2 package

Compared with today's ISO data, the 2017 package differs in 111 countries: 623 of its codes
no longer exist and 570 current codes are missing. The largest changes are North Macedonia,
Estonia and Latvia (municipal reforms), China (new code letters), Czechia, Iceland, Greece,
France and the United Kingdom. It has no address rules: it cannot tell a form which level
to ask for, whether to ask at all, or what to call the field.

## Rejected tie-breaker

OpenCage's address-formatting templates were tested as a third vote on whether a country's
addresses have a region line. They are display templates built on OpenStreetMap terms, where
an Italian or Spanish province is a "county", not a "state", so they vote "no region" for
Italy and Spain, whose addresses do carry the province. They are not used.
