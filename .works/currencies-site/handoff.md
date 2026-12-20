# Currencies site handoff · 2026-12-20

**Original handoff complete.** Both follow-up commits reached main. Cloudflare Workers Builds reported success for `703a0ad` at 18:48:56 WIB. The session recorded 24 passing tests and 384 built pages. Live checks found the English and Indonesian date notes, theme control and metal histories.

- [x] Extend BTC and ETH history and add IMF monthly metal prices in `5fd6ba5` and `2a3409d`.
- [x] Extend daily and monthly gold and silver history in `df65b52`.
- [x] Add retired-currency dates and the theme switch in `703a0ad`.

The [source audit](source-audit.md) and [186-series coverage table](source-coverage.csv) document newly identified issues. No rate corrections or source replacements have been applied.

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

## New work from the audit

1. Resolve SYP units, quarantine MNT and VES errors, and stop post-retirement updates. Check the KPW rate definition before changing it.
2. Review redistribution rights, starting with Yahoo. Separate futures, spot and reference prices in the data and UI.
3. Evaluate the verified 1991 daily metals backfill and named central-bank sources in the audit. The earlier LBMA archive remains deferred pending licensing.
