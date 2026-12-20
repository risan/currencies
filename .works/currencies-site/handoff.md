# Currencies site handoff · 2026-12-20

**Original handoff complete.** Both follow-up commits reached main. Cloudflare Workers Builds reported success for `703a0ad` at 18:48:56 WIB. The session recorded 24 passing tests and 384 built pages. Live checks found the English and Indonesian date notes, theme control and metal histories.

- [x] Extend BTC and ETH history and add IMF monthly metal prices in `5fd6ba5` and `2a3409d`.
- [x] Extend daily and monthly gold and silver history in `df65b52`.
- [x] Add retired-currency dates and the theme switch in `703a0ad`.

The [source audit](source-audit.md) and [186-series coverage table](source-coverage.csv) describe the pre-migration snapshot. The implementation is on `feat/rate-quality`. The production details below refer to the prior release.

## State
- Live: https://fx.risanb.com (Worker `currencies`, personal Cloudflare account, `cf` profile `risan`).
- Repo: https://github.com/risan/currencies (public), branch `main`.
- Data: 186 stored series plus USD as the unit base. BIS history reaches 1791. See `data/sources.json` for all eight feeds. Rules: `scripts/merge.js`, README "Updating the Data".
- Daily update: `.github/workflows/update.yml` at 04:20 and 16:20 UTC. One manual run passed and committed data.
- Auto-deploy: Workers Builds connected to the repo on 2026-12-20 (build `npm run build`, deploy `npx wrangler deploy`, build token same as reksadana-id, previews off).
- Custom domain `fx.risanb.com` is attached to the Worker outside `wrangler.toml` (first deploy used `cf deploy --prebuilt` with `domains` in the build output config).
- Never deploy with local `wrangler`: it is logged in to the JB Warranties account. The stray Worker created there by mistake was deleted.
- The user said no `sol` review for this project.

## Done after the first handoff draft (15:51)
- BTC and ETH: full daily history from Coin Metrics (BTC from 2010-07-18, ETH from 2015-08), `scrapers/coinmetrics.js`. License CC BY-NC 4.0, credited in `data/sources.json`.
- XAU and XAG: IMF monthly averages from 1992-01, `scrapers/imf.js`; the market feed covers daily values from 2024-03-02.
- Workers Builds: first automatic build succeeded.

## Done (2026-12-20, 18:48 WIB)
- XAU and XAG daily history before 2024: Yahoo Finance COMEX futures (`GC=F`, `SI=F`) from 2000-08-30, `scrapers/yahoo.js`, labeled unofficial. `market` takes priority on 2024-03-02+ and `yahoo` fills 2000-08-30 to 2024-03-01 plus any missing `market` day.
- XAU and XAG monthly history before 1992: World Bank Pink Sheet monthly averages from 1960-01 (CC BY 4.0), `scrapers/worldbank.js` (resolves the monthly-changing `.xlsx` URL from the commodity-markets page and parses it with Node built-ins only). IMF monthly still wins from 1992-01 onward; World Bank covers 1960-01 to 1991-12.
- Home page retired currencies: per-row `last <date>` / `terakhir <date>` muted note below the rate with tooltip explaining it is compared against the base currency's latest value.
- Light/dark/system theme toggle matching `reksadana-id`: no-flash head script, cycling button in header, `localStorage` persistence, and `themechange` event redrawing uPlot charts.

## Implemented on the rate-quality branch · pending publication

- [x] Replace Yahoo futures and the market aggregator with Frankfurter v2 calculated references. The daily gold and silver series begin on 1991-02-19. Retain World Bank monthly data back to 1960. The IMF monthly files remain available for comparison.
- [x] Import the IMF daily representative and SDR tables from November 2026. These add 35 currencies and XDR as inputs. Direct BIS and ECB daily rates still win. Frankfurter calculations are labelled unofficial. The December 20 refresh compared 92 codes with matching-date institutional contributors without storing their original figures.
- [x] Replace MNT and VES spikes, separate Syrian pound regimes, enforce retirement dates, exclude invalid crypto fallback, and recover 319 dated SSP observations during the old 455-day gap. KPW uses a calculated institutional reference. It does not represent an executable retail quote.
- [x] Refresh ten older gaps and add dated references for lagging ARS, BAM, MKD and RSD. The new catalogue contains 186 series plus synthetic USD and 1,106,546 observations. All active latest dates fall between 14 and 20 December 2026.
- [x] Gate automation on all tests, feeds, merge and validation. Verify the snapshot in production builds. Show both legs, mixed-frequency calculations, rate sources, break warnings and retry controls in both languages.

### Publication and outstanding limitations

The changes affect financial data and the publication workflow. Obtain approval before merging or deploying. The main checkout contains earlier planning files. Preserve unrelated local changes when integrating.

- The active dataset no longer redistributes Yahoo files. Existing public Git history is unchanged. Confirm acceptable terms for any public bulk mirror of Frankfurter exports. The source links and terms are in `data/sources.json`. Coin Metrics remains noncommercial.
- The daily metals are calculated references. A 2000-06-15 spot check found only CBR for silver, so daily references may diverge from London benchmarks. An earlier daily LBMA or Perth Mint redistribution licence has not been obtained.
- IQD, LRD and ZMW historical BIS scale changes remain unresolved. The catalogue and charts flag these breaks. IRR and YER may use different markets on either side of their marked breaks. Keep the original observations until independently verified.
