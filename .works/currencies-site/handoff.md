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

## Done after the first handoff draft (15:51)
- BTC and ETH: full daily history from Coin Metrics (BTC from 2010-07-18, ETH from 2015-08), `scrapers/coinmetrics.js`. License CC BY-NC 4.0, credited in `data/sources.json`.
- XAU and XAG: IMF monthly averages from 1992-01, `scrapers/imf.js`; the market feed covers daily values from 2024-03-02.
- Workers Builds: first automatic build succeeded.

## Next
- Daily gold and silver before 2024: Yahoo Finance `GC=F` and `SI=F` from 2000-08 (reuse `reksadana-id/scrapers/assets.js`), labeled unofficial. Older daily (LBMA, from 1968) has unclear redistribution rights.
- Gold and silver before 1992: World Bank Pink Sheet monthly (from 1960, CC BY 4.0) is an xlsx file whose URL changes each month.

## Other follow-ups
- Retired currencies on the home page are compared against today's base value, so dates differ; the page says so, but a "last value" note per row would be clearer.
- Light/dark toggle (reksadana-id has one; this site follows the system theme).
