# Handoff: currencies site (2026-12-20, 15:50 WIB)

## State
- Live: https://fx.risanb.com (Worker `currencies`, personal Cloudflare account, `cf` profile `risan`).
- Repo: https://github.com/risan/currencies (public), branch `main`.
- Data: 186 currencies from BIS (daily + monthly, back to 1791), ECB, and the unofficial market feed. Rules: `scripts/merge.js`, README "Updating the Data".
- Daily update: `.github/workflows/update.yml` at 04:20 and 16:20 UTC. One manual run passed and committed data.
- Auto-deploy: Workers Builds connected to the repo on 2026-12-20 (build `npm run build`, deploy `npx wrangler deploy`, build token same as reksadana-id, previews off). Its first build was still running at handoff; check it with `cf builds list --worker 0c0d1a65d741495aafc429e1999536ad --profile risan`.
- Custom domain `fx.risanb.com` is attached to the Worker outside `wrangler.toml` (first deploy used `cf deploy --prebuilt` with `domains` in the build output config).
- Never deploy with local `wrangler`: it is logged in to the JB Warranties account. The stray Worker created there by mistake was deleted.
- The user said no `sol` review for this project.

## Next: complete metal and crypto history (user asked; not started in code)
Today XAU, XAG, BTC, and ETH only start 2024-03-02, from the unofficial market feed.

Sources checked, all free, no key:

| Asset | Source | Coverage | Notes |
|---|---|---|---|
| BTC, ETH | Coin Metrics community API `https://community-api.coinmetrics.io/v4/timeseries/asset-metrics?assets=btc,eth&metrics=PriceUSD&frequency=1d&page_size=10000&paging_from=start` | BTC from 2010-07, ETH from 2015-08, daily | License CC BY-NC 4.0: credit Coin Metrics, non-commercial use. Follow `next_page_url`. |
| XAU, XAG | IMF Primary Commodity Prices (PCPS) `https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/PCPS/+/*.PGOLD+PSILVER.*.M?attributes=none&measures=all` with header `Accept: application/vnd.sdmx.data+csv;version=2.0.0` | Monthly from 1992-01, USD per troy ounce (rows with DATA_TRANSFORMATION `USD`) | Official (IMF). TIME_PERIOD looks like `1992-M01`. |
| XAU, XAG | Yahoo Finance chart API, `GC=F` and `SI=F` | Daily from 2000-08 | Futures prices; reuse `reksadana-id/scrapers/assets.js` (YAHOO_HOSTS, timestamp handling). Mark as unofficial market data. |
| XAU | Bundesbank BBEX3 | Only DEM per kg, Frankfurt, until 1998 | Not useful. |
| XAU, XAG | LBMA JSON (prices.lbma.org.uk) | Daily from 1968 | Not used: redistribution rights unclear. |

Suggested build:
1. Add `scrapers/coinmetrics.js`, `scrapers/imf.js`, `scrapers/yahoo.js`. Each writes `data/sources/<id>/<CODE>.csv` as units per 1 USD (so value = 1 / price).
2. Add the sources to `data/sources.json` (Coin Metrics and IMF official; Yahoo unofficial).
3. In `scripts/merge.js`, extend the daily priority list (BIS daily, ECB, Coin Metrics, Yahoo) and treat IMF monthly like BIS monthly. Add tests in `scripts/merge.test.js`.
4. Add the scrapers as steps in `.github/workflows/update.yml` and as npm scripts; update README tables and the sources page credits.

## Other follow-ups
- README "Deployment" still says `wrangler.toml` sets the custom domain; it no longer does (see State).
- Retired currencies on the home page are compared against today's base value, so dates differ; the page says so, but a "last value" note per row would be clearer.
- Light/dark toggle (reksadana-id has one; this site follows the system theme).
