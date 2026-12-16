# Contributing

Thank you for helping. Bug reports with a country code and what you expected are the most
useful thing you can send: "Country XX lists Y, but addresses there use Z".

## Run it locally

With Node.js 22 or newer:

```sh
npm install
npm run demo
```

Then open http://localhost:5173/examples/, the same demo page as the published one, served
from your checkout. Edit `src/`, stop with Ctrl+C and run `npm run demo` again to see the change.

## How the pieces fit

```
sources/           upstream data, downloaded by `npm run sources` (never edited by hand)
data/overrides.json   hand corrections, each with a reason
scripts/build-data.ts → src/generated/   per-country data, plus data/report.md
src/               the library: index (sync), lazy, widget, auto (<script> build)
scripts/build.ts   → dist/                 what npm and the CDN serve
```

- `scripts/lib/address-list.ts` decides which subdivisions a country's address form offers.
  Read its header comment before changing it; `test/unit/address-list.test.ts` holds the
  cases it was built from (Ireland, Spain, Iraq…).
- To correct one country, prefer an entry in `data/overrides.json` with a clear `reason`.
  The build fails if an override is malformed or no longer changes anything.
- Where the override answers a reform ISO has not caught up with, add `isoCount`: the number
  of ISO subdivisions it was written for. The build fails when ISO changes that country, so
  the override is reviewed rather than left stale. `docs/sources.md` lists the reforms known
  so far and where other sources disagree.
- When a fix comes from someone's report, add a line to the newest entry of `docs/changes.md`
  that thanks them by name and links the issue.
- `data/report.md` is generated. Commit it with any data change; CI checks it is current.

## Before opening a pull request

```sh
npm run check
```

It type-checks, runs the unit tests, builds, drives Chromium through every country, and
checks the size budgets. New behaviour needs a test that fails without it.

## Releasing

1. Update the version in `package.json` and add a section to `CHANGELOG.md`.
2. Push to `main`.
3. The Release workflow sees a version that is not on npm yet, runs the full check and
   publishes with provenance. Pushes that keep the version stop after that first look.

The workflow uses npm trusted publishing: on npmjs.com, under the package's settings, add
this repository and `release.yml` as a trusted publisher. npm only offers that for a package
that already exists, so the very first version goes out with an `NPM_TOKEN` secret, which is
deleted afterwards.
