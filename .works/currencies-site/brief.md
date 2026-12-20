# World currencies: open dataset, static API, and web explorer

Status: ready
Type: feature
Route: initiative — a new project with several distinct workstreams (one scraper per source, a merge step that builds one series per currency, a static API and downloads, a web explorer, CI and deployment); it cannot be listed without decomposing it
Next: decompose
Scout: scout-reksadana-id.md

## Request
"Checkout @../reksadana-id I want you to create something similar but for all currencies in the world! From the oldest data available to the current one. It needs to be periodically updated from reputable sources, at least once a day"

## Goal
A new, separate project in `/home/risan/projects/code/currencies` that does for world currencies what reksadana-id does for Indonesian mutual funds: an open dataset in the repo, a free read-only static API, and a web explorer. It covers every currency that a reputable source publishes, with the longest history any source has, and refreshes itself at least once a day.

## Source facts (probed 2026-12-20)
- BIS `WS_XRU` (Bank for International Settlements, SDMX API, no key): 147 currencies monthly and annual, 61 daily. History reaches 1791 (GBP monthly) and 1953 (GBP daily). Daily data lags about 5 days (latest 2026-12-15 on 2026-12-20).
- ECB euro reference rates: about 30 active currencies, daily since 1999, published the same working day (latest 2026-12-18).
- US Federal Reserve H.10: 21–23 currencies, daily since 1971, released weekly.
- National Bank of Poland: table A has 32 currencies daily; table B has 116 currencies weekly (Wednesday).
- About 86 of the 147 BIS currencies have no official daily source among these (for example NGN, VND, EGP, KES, XOF). Daily values for them need either many single central-bank scrapers or a commercial aggregator.

## Acceptance criteria
- [ ] AC1 — The dataset holds one series per currency for every currency in the chosen sources, from its oldest available observation to the latest one. Each row records its date, value, and source.
- [ ] AC2 [Q1] — Every currency series states its frequency (daily, weekly, monthly) and its source; no gap is filled with invented values. A currency with no official daily source also gets a daily series from a free market aggregator, labeled "unofficial" in the data, the API, and the site. On any date where an official value exists, the merged series uses the official value.
- [ ] AC3 — A scheduled job runs at least once a day, fetches new data from each source, and commits changes. One failing source does not stop the others, and the failure is visible in the run.
- [ ] AC4 — A static read-only API (JSON and CSV, open CORS, no key) serves the currency list with latest values and the full history of each currency.
- [ ] AC5 — Raw data is downloadable from the repo and as archives from the site.
- [ ] AC6 [Q2] — The web explorer lists all currencies with search, and each currency has a page with a history chart, range selection, and download links. The user can pick any base and quote currency (for example IDR per JPY); the site and API compute the pair as a cross rate from the stored data, on dates both currencies have values.
- [ ] AC7 [Q5] — The code and data live in a public GitHub repo, and the site builds as static assets and deploys on Cloudflare Workers at `fx.risanb.com`, like reksadana-id. It stays within the Cloudflare free-plan limits (fewer than 20,000 files, each under 25 MiB).
- [ ] AC8 — The site credits each source and links to it.
- [ ] AC9 [Q3] — Besides today's national currencies, the dataset and site include retired currencies (for example DEM, FRF, ITL) with their full history and their end date, the IMF SDR (XDR), gold and silver (XAU, XAG), and crypto (BTC, ETH). Each is marked by kind, so the list can tell them apart.
- [ ] AC10 [Q4] — The site is in English at `/` and Indonesian at `/id/`, with a language switch on every page.

## Out of scope
- Intraday, bid/ask, or real-time quotes: the dataset is daily at best.
- Paid data sources and sources that need an API key.
- Financial advice, conversion fees, or remittance price comparison.
- Any change to reksadana-id itself.

## Assumptions
- The project mirrors reksadana-id's stack and conventions (Astro static site, Node scrapers with few dependencies, data committed under `data/`, GitHub Actions cron, Cloudflare Workers Builds). Evidence: the request says "something similar"; `reksadana-id/README.md`.
- Where several sources cover the same currency and date, the merged series keeps one value with its source named on the row, and each source's own series also stays available. Evidence: reksadana-id merges NAV history the same way (`/csv/nav/<id>.csv` has `date,nav,source`).
- Rates are stored as units of the currency per 1 USD, the common base of BIS and the Fed; ECB rates convert through EUR/USD on the same date. Evidence: BIS `WS_XRU` is "Exchange rates against USD".

## Questions
- Q1 [RESOLVED] — How should currencies without an official daily source get their data? — Decision: B, official sources plus a free market aggregator for a daily value, labeled "unofficial"; official values win where both exist (user answer, 2026-12-20).
- Q2 [RESOLVED] — Which base currency does the site show? — Decision: A, any pair, computed as cross rates (user answer, 2026-12-20).
- Q3 [RESOLVED] — Which instruments beyond today's national currencies are included? — Decision: all four: retired currencies, IMF SDR (XDR), gold and silver, crypto (BTC, ETH) (user answer, 2026-12-20).
- Q4 [RESOLVED] — Which languages does the site use? — Decision: B, English at `/`, Indonesian at `/id/` (user answer, 2026-12-20).
- Q5 [RESOLVED] — Where is it published? — Decision: A, public GitHub repo, site at `fx.risanb.com` (user answer, 2026-12-20).
