# Currencies

Historical currency reference rates, a static API and a web explorer. Coverage and reuse rights vary by source. Built with Astro and updated daily via GitHub Actions.

**Live site:** [fx.risanb.com](https://fx.risanb.com) (English at `/`, Indonesian at `/id/`)

## Table of Contents

- [Get the Data](#get-the-data)
- [What's Included](#whats-included)
- [API Reference](#api-reference)
- [Run Locally](#run-locally)
- [Updating the Data](#updating-the-data)
- [Deployment](#deployment)
- [Sources & Credits](#sources--credits)

## Get the Data

Access requires no API key or login. See [source terms](#sources--credits) before reusing data.

1. **Read directly from this repo**: all raw files are CSV and JSON under `data/`. Start with `data/currencies.json` for the list of currencies.
2. **Download ZIP archives**: grab `rates.zip` (or `rates-1.zip`, `rates-2.zip`, ... when one zip would be too large) at [fx.risanb.com/download/](https://fx.risanb.com/download/).
3. **Call the read-only API**: static JSON and CSV endpoints with open CORS (`Access-Control-Allow-Origin: *`), documented at [fx.risanb.com/api/](https://fx.risanb.com/api/).

## What's Included

| File | Contents |
|---|---|
| `data/currencies.json` | One entry per currency: `code`, `name`, `kind` (`fiat`, `retired`, `sdr`, `metal`, `crypto`), `start`, `end`, `latest` (`date`, `value`, `source`), `frequency`, `sources`, and `official` (whether the latest value is from an official source) |
| `data/sources.json` | Every source: `id`, `name`, `url`, `official`, `frequency` |
| `data/sources/<source>/<CODE>.csv` | Normalized input series from each source (`bis-daily`, `bis-monthly`, `ecb`, `coinmetrics`, `imf-monthly`, `worldbank-monthly`, `imf-daily`, `frankfurter`), `date,value`, units per 1 USD |
| `data/rates/<CODE>.csv` | The history of one currency, oldest first, with the header `date,value,source` |

Every value is **units of the currency per 1 USD**. USD is the base: it has no file and is always 1 (the site and `/api/currencies.json` list it anyway). Older dates are monthly averages dated the first of the month (`bis-monthly`, `imf-monthly`, `worldbank-monthly`); later dates are daily. Frankfurter calculations and private Coin Metrics prices are labelled unofficial. The catalogue includes observation counts, an exclusive `retiredFrom` date where applicable, and `breaks` for known changes in scale or reference convention.

The explorer computes any pair as a cross rate, `value(quote) / value(base)`, on the dates both currencies have. A monthly observation pairs with the other side’s monthly value or the arithmetic mean of its available daily observations that month. The result is a ratio of averages. The home table compares each leg’s latest available observation and shows their dates.

## API Reference

All endpoints live under `https://fx.risanb.com`:

| Endpoint | Description |
|---|---|
| `GET /api/currencies.json` | The list of currencies with kind, date range, frequency, sources, and latest value |
| `GET /api/sources.json` | Every source with its link, whether it is official, and its frequency |
| `GET /api/rates/<CODE>.json` | `{ code, base: "USD", sources: [ids], rows: [[date, value, sourceIndex], ...] }`, oldest first |
| `GET /csv/rates/<CODE>.csv` | Copy of `data/rates/<CODE>.csv` |
| `GET /download/rates.zip` | All data files; a numbered set (`rates-1.zip`, ...) when one zip would exceed 20 MiB |

`<CODE>` is the upper-case code, for example `GBP`. `sourceIndex` points into the `sources` array of the same file.

## Run Locally

Requires **Node.js 22+** (`.node-version` pins Node 24 for CI and deployment).

```bash
npm ci
npm run dev      # Local dev server at http://localhost:4321
npm run build    # Build static site to dist/ and check the Cloudflare limits
npm run preview  # Preview dist/ locally with Cloudflare Wrangler
npm test         # Unit tests (node --test)
npm run test:e2e # Browser tests of dist/ (Playwright), after a build; once before: npx playwright install chromium
npm run lint     # Lint JavaScript, Vue, and Astro source with Oxlint
npm run format:check # Check formatting with Oxfmt
```

The explorer uses Vue 3, TanStack Table and Reka UI, with 50 rows per page by default. Its search uses Fuse.js. The texts are in `messages/{en,id}.json`, which Paraglide JS turns into functions. Oxfmt covers tooling config, `package.json`, components under `src/components`, `src/styles/grid.css`, and `src/lib/{columns,currency-icons,search,sparkline-geometry,trend,use-grid}*.js`, and the browser tests; `npm run format` applies formatting to that scope.

### Shared design

This site, [saham-id](https://github.com/risan/saham-id) and [reksadana-id](https://github.com/risan/reksadana-id) have one design. These files are the same in all three, so change them in all three:

- `src/styles/global.css`: colors, type, spacing and controls.
- `src/styles/grid.css`: the explorer, from its sticky toolbar and table head to the cards on a phone.
- `src/lib/use-grid.js` and `src/lib/sparkline-geometry.js`.
- `playwright.config.js`, `e2e/fixtures.js` and `e2e/grid.spec.js`: the browser tests that the three have in common.
- `GridIntro.vue`, `StatStrip.vue`, `SegFilter.vue`, `SortPicker.vue`, `GridSelect.vue`, `GridPager.vue`, `SortButton.vue` and `Sparkline.vue` in `src/components`.

Tailwind CSS v4 only supplies utilities, without its reset.

The site reads `data/` at build time. `npm run build` needs `data/currencies.json`, `data/sources.json`, and `data/rates/*.csv`.

## Updating the Data

GitHub Actions runs the scrapers every day and commits any changes to `data/`. The scrapers and the merge step are npm scripts:

```bash
npm run scrape:bis      # BIS (monthly and daily)
npm run scrape:ecb      # ECB euro reference rates
npm run scrape:coinmetrics  # Coin Metrics BTC and ETH daily prices (from 2010 and 2015)
npm run scrape:imf          # IMF monthly gold and silver prices (from 1992)
npm run scrape:worldbank    # World Bank Pink Sheet monthly gold and silver prices (from 1960)
npm run scrape:imf-daily    # IMF representative exchange rates and SDR per USD
npm run scrape:frankfurter  # Calculated reference rates and institutional checks
npm run merge               # Rebuild per-code CSVs and the catalogue
npm run validate            # Verify against the last Git commit before publication
```

The [workflow](.github/workflows/update.yml) runs at 04:20 and 16:20 UTC. Every feed gets an attempt. A failed test, source, merge or validation prevents the data commit. The update pauses if live crypto is more than four days old or another active series is more than fourteen days old. The build also validates the snapshot without needing Git. After a failure, inspect the source outcome and affected rows before retrying. Do not bypass the gate or replace missing observations with yesterday's rate.

Every pull request to `main`, and every merge, runs the lint, the format check, the tests, a full build and the browser tests ([`.github/workflows/check.yml`](.github/workflows/check.yml)).

### Choosing a rate

- For the same daily date, BIS wins, followed by ECB, IMF representative rates and Frankfurter. The IMF SDR table reports XDR per USD directly. Coin Metrics is the only accepted crypto feed.
- Before the first daily month, prefer BIS monthly, then IMF and World Bank. Monthly snapshots remain available in the input files even when daily rows supersede them.
- Frankfurter v2 supplies calculated institutional blends and pegs in units per USD. The updater checks recent matching dates against named contributors without republishing their individual quotes. It refreshes at least 45 days each run. ARS, BAM, MKD and RSD receive calculated quotes from November 2026 on dates without an official observation. Use `npm run scrape:frankfurter -- --full` for the full backfill, also scheduled on the first of the month.
- Gold and silver are troy ounces per USD. Monthly World Bank history begins in January 1960. Daily calculated references begin on 19 February 1991. They can diverge from London spot prices, especially when only one contributor is available. Yahoo futures and the old market feed have been removed from the active dataset.
- [Currency boundaries](scrapers/validity.js) apply across feeds. SLL restores old leones from the BIS backcast using 1,000 old leones per new leone. ZWL displays the 2019 currency regime through 4 April 2024. Earlier Zimbabwe histories remain in BIS source files. Retired euro currencies use BIS euro history and the irrevocable conversion rates.
- [Syrian pound reform](https://sana.sy/en/syria/2286703/) exchanged 100 old pounds for one new pound. SYP retains the units of each period and omits mixed observations on January 1–6, 2026. KPW, IRR and YER can reflect different markets. IQD, LRD and ZMW have unresolved historical scale changes. Consult `breaks` before comparing across these dates.

## Deployment

The site is a set of static assets served by a Cloudflare Worker with no script (`wrangler.toml`: name `currencies`, assets from `./dist`, `not_found_handling = "404-page"`). The custom domain `fx.risanb.com` is attached to the Worker in Cloudflare, not in `wrangler.toml`. Cloudflare Workers Builds deploys from `main` after every push, including the data commits:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

`scripts/check-dist.js` runs after the build and fails it when `dist/` has more than 19,000 files, a file over 24 MiB, or no `404.html` / `id/404.html` (Cloudflare's free plan allows 20,000 files of up to 25 MiB). `public/_headers` sets open CORS on `/api/*`, `/csv/*`, and `/download/*`.

## Visits

[Pagepulse](https://github.com/risan/pagepulse), the site owner's own analytics at `stats.risanb.com`, counts the visits without cookies, and clicks on the buttons with a name in `data-pagepulse-click`. The script tag is in [`src/layouts/Base.astro`](src/layouts/Base.astro). Pagepulse accepts visits only from `fx.risanb.com`, and the script does nothing on localhost.

## Error reports

Errors in the browser go to [Ooops!](https://github.com/risan/ooops), the site owner's own error tracker at `errors.risanb.com`. This happens only on `fx.risanb.com`, never on localhost or a preview. [`src/lib/errors.js`](src/lib/errors.js) starts it.

A report holds the error and its stack, the page address without the part after `?` or `#`, the browser, the screen and window size, and up to 15 recent steps: pages opened, the kind of control clicked, and failed requests. Quoted text, links, email addresses and numbers are removed from error messages, because they can hold what a visitor typed.

The build makes source maps, so that a report shows the original file and line. A build of `main` in Workers Builds uploads them with the build secret `OOOPS_UPLOAD_TOKEN`, which only production builds may have. Every build then deletes the maps from `dist/`, because they are not public.

Do not edit `src/vendor/ooops`: a test compares it with its `manifest.json`. To update it, run `npm run export:app -- <this folder>/src/vendor/ooops` in a clean checkout of Ooops!.

## Sources & Credits

Access does not confer a blanket licence. Each ZIP includes the source registry. Retain attribution and follow the linked provider terms.

- [BIS](https://www.bis.org/about/legal/permitted-use-statistics) supplies bilateral exchange rates. The Indonesian text is an independent translation. [ECB](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) euro reference rates are converted through same-date EUR/USD.
- [IMF terms](https://www.imf.org/en/about/copyright-and-terms) apply to representative rates, SDR valuations and primary commodity data. Check permission for commercial reuse. [World Bank Pink Sheet](https://www.worldbank.org/en/research/commodity-markets) monthly metal prices are inverted from USD per troy ounce.
- [Coin Metrics Community](https://coinmetrics.io/community-network-data/) prices are inverted from USD and credited under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Noncommercial use only.
- [Frankfurter](https://frankfurter.dev/#faq) permits storage and commercial use of calculated blends including exports. Its provider-specific figures carry separate terms. Confirm permission for bulk republication before distributing a mirror.

Every row of every merged series names its source; the full list with links and official or unofficial status is on [fx.risanb.com/sources/](https://fx.risanb.com/sources/) and in `data/sources.json`. Fonts: Schibsted Grotesk and Fragment Mono via Fontsource. Charts: uPlot. Zip files: fflate.

Not financial advice. Check a rate with your bank or broker before you trade.
