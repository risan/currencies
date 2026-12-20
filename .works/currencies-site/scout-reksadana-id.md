# Scout: reksadana-id (/home/risan/projects/code/reksadana-id)

## Repo rules
- No AGENTS.md or CLAUDE.md in the repo (root listing). Style rules live in the user's global CLAUDE.md and are echoed in `.works/ui-redesign/spec.md` section 0: braces always, blank line after a block, comments only for non-obvious why, no abstraction without a second caller.
- Every new UI text goes into BOTH `messages/id.json` and `messages/en.json`; `npm test` checks keys — `.works/ui-redesign/spec.md` section 0.
- Scrapers have zero npm deps (only `pdfjs-dist` for PDFs); Node >=22 — `package.json` engines, README "Run Locally".

## Map
- `data/` — committed CSV/JSON dataset (231 MB; `dist/` built is 975 MB, 13,734 files — measured with du/find).
- `scrapers/*.js` (+ `*.test.js`, `fixtures/`) — one scraper per source; `scrapers/lib.js` shared helpers.
- `scripts/` — `scrape-all.js`, `decide-sources.sh`, `link-funds.js`, `write-redirects.js`, `check-dist.js`, `check-funds.js`.
- `.github/workflows/scrape.yml` — the only workflow (no CI test workflow exists).
- `src/pages/` — Astro routes; `src/lib/` — data loading + browser logic; `src/worker.js` — Cloudflare Worker.
- `public/_headers`, `wrangler.toml`, `astro.config.mjs`, `project.inlang/`, `messages/{id,en}.json` — deploy/i18n config.
- `src/styles/global.css`, `explorer.css`, `.works/ui-redesign/spec.md` — design system.
- `home-fetcher/` (Rust) + `scripts/home-fetch.sh` — fetcher run from a home network for sources that block GitHub.

## Current behavior

### 1. Product surface
- Routes in `src/pages`: `[...lang]/index.astro` (home explorer), `[...lang]/funds/[id].astro` (detail), `[...lang]/compare/index.astro`, `[...lang]/download/index.astro`, `[...lang]/api/index.astro` (API docs), `[...lang]/404.astro`; machine routes `explorer.json.js`, `fund-ids.json.js`, `api/funds.json.js`, `api/funds/[id].json.js`, `api/types.json.js`, `api/benchmarks.json.js`, `api/benchmarks/[id].json.js`, `csv/funds.csv.js`, `download/[archive].zip.js`. Nav links: funds `/`, compare, download, api — `src/layouts/Base.astro` NAV_LINKS.
- Locales: Indonesian default at `/`, English at `/en/`: `astro.config.mjs` i18n (`defaultLocale: 'id'`, `prefixDefaultLocale: false`); Paraglide `project.inlang/settings.json` (`baseLocale: id`, message-format plugin, `messages/{locale}.json`). Compiled into `src/paraglide/` by vite plugin with strategy `['globalVariable','baseLocale']`; locale set per page at build time in `src/middleware.js`. `pretest` script recompiles with `paraglide-js compile` (`package.json`). Pages call `m.key()`; helper `src/lib/i18n.js` (`localizeHref`, `unlocalizedPath`). Language switch + `lang` cookie read in `src/worker.js` `chosenLanguage`.
- Home explorer: client-side table fed by `/explorer.json` (compact encoded summaries, `src/pages/explorer.json.js`, decoded by `decodeSummaries`); state in URL (`parseState`/serialize in `src/lib/explorer.js`): free-text search split into words matched against names+id+manager (`searchTerms`, `filterFunds`, `fund.search`), sort keys (`SORT_KEYS` explorer.js:63), page sizes 25/50/100 (`PAGE_SIZES` explorer.js:8), many numeric/chip filters (messages `filter_*`), column picker (`explorer-columns.js`), CSV export of the filtered list (`explorer-csv.js`), saved preferences (`explorer-preferences.js`). Missing values sort last regardless of direction (explorer.js `sortFunds`). Size budget noted: `dist/explorer.json` "must not grow; aim for under 1.5 MB raw" — `.works/ui-overhaul/spec.md:161`.
- Detail page: uPlot chart (`src/lib/fund-charts.js`) with range buttons `1M 3M 6M YTD 1Y 3Y 5Y All` (fund-charts.js:10), default 1Y, falls back to All; a range button is disabled when history does not reach back that far (fund-charts.js:494-497). Benchmarks (indices, gold, crypto, BI-Rate, FX) can be overlaid, rebased to fund start (`rebaseBenchmark` in `src/lib/benchmarks.js`), fetched lazily from `/api/benchmarks/<id>.json` and cached in memory (`.works/ui-overhaul/phase-c-report.md:131`). Returns table over periods (`computeReturns` in `series.js`). Download buttons per page: NAV CSV `/csv/nav/<id>.csv`, AUM CSV (`[id].astro:870`).
- Compare page: 2-5 funds (`MIN_FUNDS`/`MAX_FUNDS` compare.js:5-6), chart ranges `CHART_RANGES` (compare.js:7), selection in URL `f=` param plus a localStorage tray (`compare-tray.js`); FX conversion between currencies with `MAX_FX_GAP_DAYS = 14` (compare.js:12, comment about Lebaran holidays pausing JISDOR).
- Download page: table of files and zip archives with size and download buttons (`[...lang]/download/index.astro:156`). Theme toggle light/dark/system (`Base.astro` inline script, `localStorage 'theme'`, `data-theme` attribute, `color-scheme` meta).

### 2. Data layout
- One CSV per series, `data/<source>/nav/<id>.csv` (e.g. `data/bareksa/nav/3569.csv`); list files `data/<source>/funds.csv`; master `data/funds.csv` and `data/fund-ids.csv` (registry of retired -> current IDs) built by `npm run link` (`scripts/link-funds.js`).
- Macro FX CSVs: `data/macro/usd-idr.csv` header `date,idr_per_usd` (3,291 rows from 2013-05-20); `sgd|gbp|eur|chf|myr-idr.csv` header `date,idr_per_<ccy>,buy,sell` (6,338 rows from 2001-01-24); `bi-rate.csv` `date,rate`; `inflation.csv` `month,yoy_percent`. Headers defined in `scrapers/macro.js` (`USD_IDR`, `fxSeriesConfig`, `BI_RATE`, `INFLATION`).
- Benchmarks: `data/benchmarks/<id>.csv` header `date,value`, plus `benchmarks.json` metadata array `{id, name:{id,en}, description:{id,en}, kind, source, publisher, currency, start_date}` (`data/benchmarks/benchmarks.json`).
- Fetch (`scrapers/macro.js`): BI SOAP-ish web service POSTs — JISDOR `getSubKursJisdor3` (first date 2013-01-01) and Kurs Transaksi `getSubKursLokal3` (first date 2001-01-01), XML parsed by regex (`parseJisdorRows`, `parseKursLokalRows`); BI-Rate/inflation are ASP.NET WebForms HTML tables paged by `__doPostBack` (`findNextPageTarget`, `fetchPagedRows`, `MAX_PAGES=100`). Mid rate = (buy+sell)/2 per `nil_subkurslokal` unit, rounded 4 dp.
- Incremental vs full: `updateFile` reads stored rows; if the file is empty/missing it fetches from the `*_FIRST_DATE` (full backfill), otherwise only the last `JISDOR_RECENT_DAYS = 30` days; BI tables fetch only page 1 unless first run (`macro.js` `main`, `updateFile`).
- Merge/dedupe: `mergeRowsByDate(stored, new)` in `scrapers/lib.js` keyed by column 0 (date), new row replaces stored by date but an empty new cell never erases stored value; output sorted by date string. Atomic write via `.tmp` + rename (`writeFileAtomic`). Failure of one series does not stop others: `runTask` collects messages, then `process.exitCode = 1` (`macro.js` main).
- Same pattern for gold/crypto: `scrapers/assets.js` `SERIES` with `firstDate` per series, Yahoo (two host fallback, `query2` then `query1`) and Coinbase (290-day windows `COINBASE_WINDOW_DAYS`).
- Fund-level NAV merge across sources is the complicated part: `pickNavHistory` in `src/lib/series.js:294` (primary source by priority, other sources extend both ends only when they agree where they overlap; spike dropping, `cleanPoints`, `alignKontan`). Output history points carry a `source` per row.

### 3. Static API and Worker
- Endpoints (README "API Reference"): `/api/funds.json`, `/api/funds/<id>.json`, `/csv/funds.csv`, `/csv/nav/<id>.csv`, `/csv/aum/<id>.csv`, `/api/types.json`, `/api/benchmarks.json`, `/api/benchmarks/<id>.json`, `/fund-ids.json`. Conventions: returns are decimals, ISO dates, missing = `null`/`[]`.
- Static generation via Astro endpoints with `getStaticPaths`: `src/pages/api/benchmarks/[id].json.js` (one file per series, `{...metadata, points:[{date,value}]}` oldest first); `api/benchmarks.json.js` strips `points` and adds `end_date`, `latest_value`, `points_count`; `csv/funds.csv.js` returns `data/funds.csv` verbatim.
- ZIP: `src/pages/download/[archive].zip.js` serves `zipArchive()` from `src/lib/archives.js`, built with `fflate` `zipSync` level 9, paths kept as `data/...`. Archives are one per source folder; the biggest (Bareksa NAV) is split by raw size 60 MB (`MAX_NAV_ARCHIVE_BYTES`) then recursively halved until zip <= 20 MiB (`SPLIT_ZIP_BYTES`); build errors if any zip > 24 MiB (`archives.js:8-12`, `assertFitsLimit`). Comment: "Cloudflare's free plan allows 25 MiB per file ... these CSV files compress to about a fifth".
- CORS/caching headers: `public/_headers` — `/api/*`, `/csv/*`, `/download/*` get `Access-Control-Allow-Origin: *` and `Cache-Control: public, max-age=3600`; `/_astro/*` immutable 1 year.
- Worker `src/worker.js` (3 jobs, header comment lines 1-8): (1) `/` redirects to `/en/` (302, `Vary: Cookie`) when `request.cf.country` is not ID or cookie `lang=en`, skipping crawler UAs (`CRAWLER_USER_AGENT`); (2) retired fund page 301 redirect resolved via `/fund-ids.json` because static `_redirects` has a 2,000-line limit; (3) per-fund `/csv/nav|aum/<id>.csv` generated on demand from `/api/funds/<id>.json` `history`, with CSV headers set in the Worker because static headers can't apply. Only GET/HEAD (405 otherwise). Reason documented: building those CSVs as files would add two files per fund and the free plan allows 20,000 files per deployment.
- `wrangler.toml`: `run_worker_first = ["/", "/funds/*", "/en/funds/*", "/csv/nav/*", "/csv/aum/*"]`, `not_found_handling = "404-page"`, assets binding `ASSETS`, `[previews]` block required for Workers Builds PR previews.
- 404 pages: Astro emits only root `404.html`; `astro.config.mjs` hook `english-not-found-page` moves `en/404/index.html` to `en/404.html` because Cloudflare serves the nearest 404.html.

### 4. Update pipeline
- `.github/workflows/scrape.yml`: cron `'17 22 * * *'` daily (comment: not on the hour because GitHub delays top-of-hour schedules by hours); `workflow_dispatch` with a `sources` choice input; `permissions: contents: write`; `concurrency: group: scrape, cancel-in-progress: false`; `timeout-minutes: 180`; actions checkout@v7, setup-node@v7 with `node-version-file: .node-version`.
- `scripts/decide-sources.sh [requested] [date]` prints `name=true|false` lines to `$GITHUB_OUTPUT`; empty input = by date. Run day = now minus 12 h (comment: GitHub may start the run hours late, even after midnight). Daily: bibit, bareksa_profiles, benchmarks, assets, macro; Saturday adds makmur/bareksa_nav_all/kontan; day 1 adds bareksa; Sunday prospectus; day 8-15 ojk. Tested in `scripts/decide-sources.test.js`.
- Failure handling: each scrape step has `if: (success() || failure()) && outputs.X == 'true'`, so one failing source does not skip later ones; the step itself shows red. A "Link funds" step runs `npm run link` then `node scripts/check-funds.js`; commit step runs only if `steps.link.outcome == 'success'` ("If the linker fails, nothing is committed"). No external alerts: a job summary table (`GITHUB_STEP_SUMMARY`) lists outcome and changed file count per source; failed runs rely on GitHub's default failure e-mail (not configured in repo — Unknown).
- Commit pattern: `git add data`, commit "Update data YYYY-MM-DD" as `github-actions[bot]` direct to the triggering branch (main), then up to 3 attempts of `git pull --rebase` + `git push` with `sleep $((attempt*10))`. Skips when `git status --porcelain data` is empty.
- Per-fund failure tolerance: `reportFailures` in `scrapers/lib.js` warns (`::warning::`) below 5% failed (`FAILURE_TOLERANCE`), sets `process.exitCode = 1` above. `runPool` collects failures without stopping; `stopAfterForbidden(worker, limit)` stops after N consecutive 403s.
- `scrapers/lib.js` helpers: `withRetries` (5 attempts, exponential `2**attempt*1000` ms, retries on 429/5xx/network/timeouts, not on 4xx), `HttpError`, `createTextFetcher({headers,timeoutMs,delayMs})`, `writeFileAtomic`, `toCsv` (RFC quoting), `readCsvRows`/`readCsvRecords` (missing file = no rows), `mergeRowsByDate`, `runPool`, `decodeHtml`, `readFormFields`. User agent used in macro/assets: `'Mozilla/5.0 (X11; Linux x86_64) reksadana-id-scraper'`; delay 500-1000 ms per request, 60 s timeout.
- `scripts/scrape-all.js` is the `npm run scrape` entry (not read in depth).
- Tests: `node --test`, fixtures in `scrapers/fixtures/` (saved XML/HTML/JSON responses); parsers are exported and tested against fixtures with `assert.deepEqual` (`scrapers/macro.test.js`: JISDOR, Kurs Transaksi incl. zero-row skip and midpoint, BI-Rate, inflation, pager). `main()` guarded by `if (process.argv[1] === import.meta.filename)` so imports in tests do not run it.

### 5. Build checks
- `npm run build` = `astro build && node scripts/write-redirects.js && node scripts/check-dist.js && node scripts/check-funds.js` (`package.json`).
- `scripts/check-dist.js`: file count <= 19,000 (`MAX_FILES`, Cloudflare free 20,000); no file > 24 MiB (limit 25 MiB); `_redirects` <= 2,000 lines, warns > 1,800; `404.html` and `en/404.html` exist.
- `scripts/check-funds.js`: fund ID uniqueness, registry rows point to live funds (or excluded alias), no source record in two funds, `data/funds.csv` and each `data/<source>/funds.csv` list the same records, plus hard-coded regression assertions on specific funds (RD1983 history starts 2011, RD6436 names, etc.). Fund-domain specific; only the structural checks (uniqueness, registry integrity) are reusable.
- `scripts/write-redirects.js` writes `dist/_redirects` from `data/fund-ids.csv` (retired -> current); `buildRedirects` tested in `write-redirects.test.js`.

### 6. Design system
- `src/styles/global.css` tokens ("nila and soga": indigo + soga brown on unbleached paper); CSS variables for color, type scale (`--fs-2xs`..`--fs-2xl`), spacing `--s-1..7`, radius `--r-1: 2px`/`--r-2: 4px`, flat panels with 1px rules; light + dark palettes in the spec table (`.works/ui-redesign/spec.md` 1.2); chart series colors `--series-1..5` with lightened dark variants.
- Fonts: `@fontsource-variable/schibsted-grotesk` (UI, `tabular-nums` for numbers) and `@fontsource/fragment-mono` (IDs/code), main woff2 preloaded (`Base.astro`). Icons: Lucide paths in `src/lib/icons.js`.
- Owner's design verdict (spec lines 1-12): no heavy rounded radius, compact density, unique fonts/palette, readable charts, scannable tables; 48px header, 1360px max width, controls 32px (36px coarse pointer), shadow only on popovers/dialogs.
- Theme: light/dark/system via `data-theme` + `prefers-color-scheme` (`Base.astro:51-59`).

### 7. Deployment
- Cloudflare Workers Builds from `main`: build `npm run build`, deploy `npx wrangler deploy` (README "Deployment"). `wrangler.toml` name "reksadana-id" ("Must match the Worker name you create in the Cloudflare dashboard"), `main = "src/worker.js"`, `compatibility_date = "2026-10-01"`. `astro.config.mjs` `site: 'https://reksadana.risanb.com'`, `output: 'static'`, `build.concurrency: 1`. `.node-version` = `24`; README says Node 22.12+ required locally. `npm run preview` = `wrangler dev`. Domain pattern: subdomain of `risanb.com` (`reksadana.risanb.com`). `.gitignore` excludes `dist/`, `.astro/`, `.wrangler/`, `node_modules`.

### 8. Pitfalls stated in repo
- Kontan returns 403 to GitHub runners; scraper warns and exits green; refresh from a home connection (`scrapers/kontan.js:34,132`; README "Manual tasks"). OJK likewise; Rust `home-fetcher/` and `scripts/home-fetch.sh` push `data/kontan data/ojk` by commit from home.
- Cron timing: top-of-hour runs delayed by hours (scrape.yml comment) and runs may start after midnight (decide-sources.sh comment).
- First full Bareksa run >1.5 h, done locally and committed (scrape.yml comment on `timeout-minutes`). Bareksa full NAV needs a login cookie (`BAREKSA_COOKIE`, README).
- Limits: 20,000 files / 25 MiB per file / 2,000 redirects on Cloudflare free (`check-dist.js:4-9`, `worker.js:1-8`, `archives.js:8-12`).
- JISDOR pauses ~10 days over Lebaran (compare.js:10-12). BI HTML pagers change layout; parsers find cells by content not position ("BI adds columns now and then", macro.js `findCell` comment). BI lists 0.00% inflation for 2002-12 so series starts 2003-01 (`INFLATION_FIRST_MONTH`).
- Linker memory: home-fetch.sh comment "this box never runs the 694 MB Node linker".
- Browser cache: records can be an hour stale after a deploy, so `fetchFundRecord` reloads when shape is old (`src/lib/fetch-json.js`).

## Pattern
- `scrapers/lib.js` `withRetries`, `mergeRowsByDate`, `toCsv`, `readCsvRows`, `writeFileAtomic`, `reportFailures` — copy as the scraper kernel — `scrapers/lib.js`.
- `scrapers/macro.js` `updateFile` + `runTask` + `*_FIRST_DATE` constants — first run backfills from the oldest date, later runs refetch only the last 30 days and merge by date; one failed series does not block the others — `scrapers/macro.js` main.
- Parsers exported and tested against saved fixtures; `main()` guarded by `process.argv[1] === import.meta.filename` — `scrapers/macro.test.js`, `macro.js` end.
- `scripts/decide-sources.sh` + `workflow_dispatch` choice input + `(success() || failure())` step guards + job summary + rebase-retry push — `.github/workflows/scrape.yml`.
- Static JSON API from `getStaticPaths` endpoints and `Response.json` — `src/pages/api/benchmarks/[id].json.js`; shared headers in `public/_headers`.
- Zip downloads with recursive split to stay under 24 MiB — `src/lib/archives.js`.
- Worker generating per-item CSV from the item JSON to avoid per-file counts — `src/worker.js`; build guard on limits — `scripts/check-dist.js`.
- Data loading memoized at module level (`loadBenchmarks`, `let benchmarkSeries = null`) — `src/lib/data.js:628`.
- Locale via Astro i18n + Paraglide with `globalVariable` strategy and middleware `setLocale` — `src/middleware.js`, `astro.config.mjs`.

## Tests
- Framework: Node built-in test runner (`node:test`, `node:assert/strict`).
- Command: `npm test` (= `paraglide-js compile ...` pretest, then `node --test scrapers/*.test.js scripts/*.test.js src/*.test.js src/lib/*.test.js`) — `package.json`. Not run by me. No CI workflow runs tests (only `scrape.yml` exists).
- Closest test: `scrapers/macro.test.js` — fixture-based parser tests for FX/rate sources — lines 1-30; fixtures `scrapers/fixtures/jisdor.xml`, `kurs-lokal.xml`.

## Contracts
- FX CSV row shape `date,idr_per_<ccy>,buy,sell`, benchmark CSV `date,value`, `benchmarks.json` metadata shape — see Current behavior 2.
- Series API JSON `{...metadata, points:[{date,value}]}`; list API adds `end_date`, `latest_value`, `points_count` — `src/pages/api/benchmarks*.json.js`.
- Series `kind` values seen: `stock`, `rate`, `fx` (`benchmarks.js`, `data.js:637-648`).
- Cloudflare free-plan limits encoded in `scripts/check-dist.js`.

## Must not change
- None applicable: reksadana-id is the reference only, read-only for this task.

## Open decisions
- Repo gives no multi-provider source policy for FX: it uses a single central bank per currency (BI) plus Yahoo/Coinbase; "all currencies in the world" needs different sources (not determined by repo).
- reksadana-id stores one CSV per series and builds one JSON per series; with ~170 currencies and pairs the file-count/size limits (19,000 files, 24 MiB) are the constraint to design around; repo does not say how to shard.
- Failure alerting beyond GitHub's default is not configured; whether to add it is open.
- Whether the new site keeps ID/EN locales is not determined by the repo.
