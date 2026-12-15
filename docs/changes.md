# World subdivision changes

Countries redraw their provinces, merge states and rename counties more often than most
address forms notice. This page tracks two things: reforms that have happened but that ISO
3166-2 has not published yet, and every change that reaches regionfield's data.

The change log below is written by the monthly data update, from a diff of ISO 3166-2
(Debian's iso-codes) and Google's address rules. To follow it, subscribe to
[this file's history as a feed](https://github.com/Rythm007/regionfield/commits/main/docs/changes.md.atom)
or watch the repository's releases.

## Waiting for ISO

Reforms in force that ISO 3166-2 does not show yet. When ISO publishes codes for them, the
monthly update picks them up; where regionfield had to work around the gap, the build stops
until the workaround is reviewed.

| Country  | What changed                                                                                | Since          | What regionfield does                                 |
| -------- | ------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------- |
| Viet Nam | 63 provinces merged into 34                                                                 | July 2025      | Hides the region field rather than offer the old list |
| Italy    | Sardinia reorganised: Sud Sardegna abolished, Gallura Nord-Est Sardegna and others restored | 2025           | Lists ISO's provinces, with Sud Sardegna (SU)         |
| Angola   | 18 provinces became 21 (Cuando, Cubango, Icolo e Bengo, Moxico Leste)                       | September 2024 | Field hidden, as in Google's address rules            |
| Norway   | 11 counties became 15                                                                       | January 2024   | Field hidden, as in Google's address rules            |
| Ethiopia | Southern Nations, Nationalities and Peoples' Region split into South and Central Ethiopia   | 2023           | Field hidden, as in Google's address rules            |

How each source handles these, and where else sources disagree, is in
[Where sources disagree](sources.md).

## Change log

### 2026-12-15 · iso-codes 4.20.1

- First snapshot: 249 countries and 5,046 subdivisions. Changes are recorded from here on.
