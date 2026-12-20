# Currencies

Open dataset, static API, and web explorer for the exchange rates of every currency in the world, from the oldest data available to today. Built with Astro and updated daily via GitHub Actions.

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

Everything is free to use with no API key or login:

1. **Read directly from this repo**: all raw files are CSV and JSON under `data/`. Start with `data/currencies.json` for the list of currencies.
2. **Download ZIP archives**: grab `rates.zip` (or `rates-1.zip`, `rates-2.zip`, ... when one zip would be too large) at [fx.risanb.com/download/](https://fx.risanb.com/download/).
3. **Call the read-only API**: static JSON and CSV endpoints with open CORS (`Access-Control-Allow-Origin: *`), documented at [fx.risanb.com/api/](https://fx.risanb.com/api/).

## What's Included

| File | Contents |
|---|---|
| `data/currencies.json` | One entry per currency: `code`, `name`, `kind` (`fiat`, `retired`, `sdr`, `metal`, `crypto`), `start`, `end`, `latest` (`date`, `value`, `source`), `frequency`, `sources`, and `official` (whether the latest value is from an official source) |
| `data/sources.json` | Every source: `id`, `name`, `url`, `official`, `frequency` |
| `data/sources/<source>/<CODE>.csv` | Raw series from each source (`bis-daily`, `bis-monthly`, `ecb`, `coinmetrics`, `imf-monthly`, `worldbank-monthly`, `yahoo`, `market`), `date,value`, units per 1 USD |
| `data/rates/<CODE>.csv` | The history of one currency, oldest first, with the header `date,value,source` |

Every value is **units of the currency per 1 USD**. USD is the base: it has no file and is always 1 (the site and `/api/currencies.json` list it anyway). Older dates are monthly averages dated the first of the month (`bis-monthly`, `imf-monthly`, `worldbank-monthly`); later dates are daily. The sources `market` and `yahoo` are unofficial and are labeled "unofficial" wherever their values are shown.

The explorer computes any pair as a cross rate, `value(quote) / value(base)`, on the dates both currencies have. When a series is monthly at a date, the pair is aligned on that month.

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
```

The site reads `data/` at build time. `npm run build` needs `data/currencies.json`, `data/sources.json`, and `data/rates/*.csv`.

## Updating the Data

GitHub Actions runs the scrapers every day and commits any changes to `data/`. The scrapers and the merge step are npm scripts:

```bash
npm run scrape:bis      # BIS (monthly and daily)
npm run scrape:ecb      # ECB euro reference rates
npm run scrape:coinmetrics  # Coin Metrics BTC and ETH daily prices (from 2010 and 2015)
npm run scrape:imf          # IMF monthly gold and silver prices (from 1992)
npm run scrape:worldbank    # World Bank Pink Sheet monthly gold and silver prices (from 1960)
npm run scrape:yahoo        # Yahoo Finance daily gold and silver futures (from 2000-08, unofficial)
npm run scrape:market       # Free market aggregator (unofficial)
npm run merge               # Merge all sources into data/currencies.json and data/rates/
```

The workflow ([`.github/workflows/update.yml`](.github/workflows/update.yml)) runs at 04:20 and 16:20 UTC. Each source runs even when another fails; a failed source shows red in the run, and the merge still uses the files already in `data/sources/`.

How the merge picks one value per date (`scripts/merge.js`):

1. Official daily sources win in order: BIS daily, then ECB (which fills the last few days because BIS daily data lags about 5 days), then Coin Metrics (crypto).
2. Monthly averages (dated the 1st of the month) cover the years before the first daily value: BIS monthly, then IMF monthly, then World Bank Pink Sheet monthly (gold and silver from 1960).
3. When no official source has a daily value from the last 30 days, unofficial daily feeds fill dates after the last official daily value (`market` wins over `yahoo` futures on shared dates, so `yahoo` fills 2000-08 to 2024-03 and any missing `market` day).

Retired euro-area currencies (DEM, FRF, ITL, and 17 more) are rebuilt from BIS's euro-converted history with the EU's irrevocable conversion rates, up to the day each country adopted the euro.

## Deployment

The site is a set of static assets served by a Cloudflare Worker with no script (`wrangler.toml`: name `currencies`, assets from `./dist`, `not_found_handling = "404-page"`). The custom domain `fx.risanb.com` is attached to the Worker in Cloudflare, not in `wrangler.toml`. Cloudflare Workers Builds deploys from `main` after every push, including the data commits:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`

`scripts/check-dist.js` runs after the build and fails it when `dist/` has more than 19,000 files, a file over 24 MiB, or no `404.html` / `id/404.html` (Cloudflare's free plan allows 20,000 files of up to 25 MiB). `public/_headers` sets open CORS on `/api/*`, `/csv/*`, and `/download/*`.

## Sources & Credits

Every row of every series names its source; the full list with links and official or unofficial status is on [fx.risanb.com/sources/](https://fx.risanb.com/sources/) and in `data/sources.json`. Fonts: Schibsted Grotesk and Fragment Mono via Fontsource. Charts: uPlot. Zip files: fflate.

Not financial advice. Check a rate with your bank or broker before you trade.
