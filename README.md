# CURB

**Street sweeping and parking maps for 73 cities in the US, Canada, Spain, the UK, Sweden, the Netherlands, Belgium, France, Italy, Portugal, Denmark, Switzerland, Austria, Australia, the Czech Republic and Brazil.** Live at **[curb.guide](https://curb.guide)**.

[![License: MIT](https://img.shields.io/badge/license-MIT-2F5BD0)](LICENSE)
[![Live](https://img.shields.io/badge/live-curb.guide-1F9E5A)](https://curb.guide)
[![Data: city open data](https://img.shields.io/badge/data-city%20open%20data-E0322E)](https://curb.guide/cities)

![CURB — every SF curb colored by its next street sweep, with the times tickets actually land on each block](docs/curb-screenshot.png)

Every curb side is colored by its next street sweep (or the city's other towable or ticketed rule, like alternate
side or winter night parking), with free alerts the evening before and 30 minutes before. No account, no ads. Each map
is built from the schedule its city publishes, and the posted street sign always has the final word. On the web at
[curb.guide](https://curb.guide), in the [iPhone app](https://apps.apple.com/app/id6780998238) and in the
[Android beta](https://curb.guide/android).

It started in San Francisco, which posts a 2-hour street-cleaning window. We pulled **about 1.35 million real
citations** (over a million matched to their exact blocks): on the median block, most of the tickets land inside a
**~20-minute span**. CURB puts that on a map — every curb in SF colored by its next
sweep, with the posted schedule AND the times tickets are actually written there,
plus permit (RPP) areas, meters, loading zones (including the unmetered white school
zones the city doesn't publish on DataSF), and one-tap Web Push move-your-car alerts.

The whole app is **one static `index.html`** — vanilla JS + Leaflet, no framework, no
build step — plus a few Vercel serverless functions for push and share pages, and
precomputed JSON data assets rebuilt by `scripts/build-*.mjs`. Everything runs on
free tiers. Free, no accounts, no ads, no cookies.

Read the data story: **[curb.guide/tickets](https://curb.guide/tickets)** · How it
works: **[curb.guide/about](https://curb.guide/about)** · Contributions welcome —
see [CONTRIBUTING.md](CONTRIBUTING.md) · Security: [SECURITY.md](SECURITY.md)

## Cities

**United States**

- **California:** [San Francisco](https://curb.guide/), [Berkeley](https://curb.guide/berkeley), [Culver City](https://curb.guide/culver-city), [Glendale](https://curb.guide/glendale), [Los Angeles](https://curb.guide/los-angeles), [Oakland](https://curb.guide/oakland), [Riverside](https://curb.guide/riverside), [Sacramento](https://curb.guide/sacramento), [San Diego](https://curb.guide/san-diego), [San Jose](https://curb.guide/san-jose), [Santa Ana](https://curb.guide/santa-ana), [Santa Barbara](https://curb.guide/santa-barbara), [Santa Monica](https://curb.guide/santa-monica), [Unincorporated LA County](https://curb.guide/la-county)
- **Colorado:** [Denver](https://curb.guide/denver)
- **District of Columbia:** [Washington, DC](https://curb.guide/washington-dc)
- **Illinois:** [Chicago](https://curb.guide/chicago)
- **Massachusetts:** [Boston](https://curb.guide/boston), [Everett](https://curb.guide/everett), [Malden](https://curb.guide/malden), [Revere](https://curb.guide/revere), [Somerville](https://curb.guide/somerville)
- **Michigan:** [Grand Rapids](https://curb.guide/grand-rapids)
- **Minnesota:** [Duluth](https://curb.guide/duluth), [Rochester](https://curb.guide/rochester-mn), [Saint Paul](https://curb.guide/saint-paul)
- **New Jersey:** [Hoboken](https://curb.guide/hoboken), [Lodi](https://curb.guide/lodi), [Paterson](https://curb.guide/paterson)
- **New York:** [Buffalo](https://curb.guide/buffalo), [New York City](https://curb.guide/new-york), [Syracuse](https://curb.guide/syracuse)
- **Pennsylvania:** [Philadelphia](https://curb.guide/philadelphia), [Pittsburgh](https://curb.guide/pittsburgh)
- **Texas:** [Austin](https://curb.guide/austin)
- **Virginia:** [Norfolk](https://curb.guide/norfolk)
- **Wisconsin:** [Madison](https://curb.guide/madison), [Milwaukee](https://curb.guide/milwaukee)

**Canada**

- **Alberta:** [Calgary](https://curb.guide/calgary), [Edmonton](https://curb.guide/edmonton)
- **Manitoba:** [Winnipeg](https://curb.guide/winnipeg)
- **Ontario:** [Ottawa](https://curb.guide/ottawa), [Toronto](https://curb.guide/toronto)
- **Quebec:** [Montréal](https://curb.guide/montreal), [Sherbrooke](https://curb.guide/sherbrooke), [Trois-Rivières](https://curb.guide/trois-rivieres)

**Spain**

- **Catalonia:** [Barcelona](https://curb.guide/barcelona)
- **Community of Madrid:** [Madrid](https://curb.guide/madrid)
- **Valencian Community:** [Valencia](https://curb.guide/valencia)

**United Kingdom**

- **England:** [Camden (London)](https://curb.guide/camden)

**Sweden**

- **Skåne County:** [Malmö](https://curb.guide/malmo)
- **Stockholm County:** [Stockholm](https://curb.guide/stockholm)

**Netherlands**

- **North Holland:** [Amsterdam](https://curb.guide/amsterdam)
- **South Holland:** [Den Haag](https://curb.guide/den-haag)

**Belgium**

- **Brussels-Capital Region:** [Brussels](https://curb.guide/brussels)
- **East Flanders:** [Gent](https://curb.guide/gent)

**France**

- **Brittany:** [Rennes](https://curb.guide/rennes)
- **Grand Est:** [Strasbourg](https://curb.guide/strasbourg)
- **Île-de-France:** [Paris](https://curb.guide/paris)

**Italy**

- **Tuscany:** [Florence](https://curb.guide/florence)

**Portugal**

- **Lisbon District:** [Lisbon](https://curb.guide/lisbon)

**Denmark**

- **Capital Region:** [Copenhagen](https://curb.guide/copenhagen)

**Switzerland**

- **Canton of Geneva:** [Geneva](https://curb.guide/geneva)

**Australia**

- **New South Wales:** [Sydney](https://curb.guide/sydney) (Waverley, the Chatswood CBD and the New Year's Eve clearways)
- **Northern Territory:** [Darwin](https://curb.guide/darwin) (the City of Darwin's CBD: Zones A, B and C, 1/4P and loading zones)
- **Queensland:** [Brisbane](https://curb.guide/brisbane), [Gold Coast](https://curb.guide/gold-coast) (the City's parking bays: meters, time limits and loading zones)
- **Victoria:** [Melbourne](https://curb.guide/melbourne) (the City of Melbourne's meters and loading zones: the CBD, Carlton, East and West Melbourne), [Casey](https://curb.guide/casey) (the City of Casey's no stopping zones, school zones and time limits: Narre Warren, Berwick, Cranbourne and the rest)
- **Western Australia:** [Perth](https://curb.guide/perth) (the City of Perth's streets, mostly the CBD)

**Brazil**

- **São Paulo:** [São Paulo](https://curb.guide/sao-paulo) (the Zona Azul's paid curbs)

Each city's rule, fine, holidays and sources: **[curb.guide/cities](https://curb.guide/cities)**. Not on the list?
[Ask for your city](https://curb.guide/cities#request).

## Run locally
```bash
npm install            # for the web-push dep used by the API
npm run dev            # = npx serve . -l 3077  (http://localhost:3077)
```
Open http://localhost:3077. A localhost origin is needed for geolocation + service worker.

## Deploy
```bash
npm run deploy         # = vercel
```

## Push notifications (wired end-to-end)
The "🔔 Sweep alerts" button in the detail sheet subscribes the device to Web Push and
saves its spot; a scheduled sender (Upstash QStash every 15 min, GitHub Actions as backup) pushes
"move your car" before the next sweep.

Setup (one time):
1. **VAPID keys** — `npx web-push generate-vapid-keys`. The public key is embedded in
   `index.html` (`VAPID_PUBLIC_KEY`); both keys go in env (see `.env.example`). If you
   rotate keys, update the constant in `index.html` too.
2. **Subscription store** — add the **Upstash for Redis** integration on Vercel (Storage
   tab). It sets `KV_REST_API_URL` / `KV_REST_API_TOKEN` automatically. `api/_store.js`
   also accepts `UPSTASH_REDIS_REST_URL` / `_TOKEN` for a standalone Upstash DB.
3. **Env vars on Vercel** — `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`,
   `CRON_SECRET`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, optional `HC_PING_URL`,
   plus the KV vars from step 2. The sender refuses to run unless a QStash signature or the
   CRON_SECRET bearer checks out.
4. **Scheduler** — two timers plus a backup. **Vercel Cron** in `vercel.json` runs at :07/:22/:37/:52 (needs Vercel Pro;
   remove the `crons` block before any move to Hobby, which rejects sub-daily crons).
   - **Primary: Upstash QStash** (Upstash console → QStash → Schedules): destination
     `https://curb.guide/api/send-notifications` (exactly — no query string), cron `*/15 * * * *`,
     method POST, **empty body**, retries 0-1. Copy the QStash signing keys into the two env vars above;
     the endpoint verifies every call's signature, so QStash never needs `CRON_SECRET`.
   - **Backup: GitHub Actions** — `.github/workflows/sweep-alerts-cron.yml` curls the endpoint with
     `Authorization: Bearer <CRON_SECRET>` (repo secret). GitHub schedules are best-effort (they ran
     ~7x/day in Sep 2026), so it only fills gaps. Overlapping runs never double-notify.
   - **Watching it**: `HC_PING_URL` = a healthchecks.io check (period 15 min, grace ~30 min); the
     endpoint pings it after every successful QStash run and `/fail` on errors.
     `GET /api/send-notifications?status=1` with the CRON_SECRET bearer shows the last run, and the
     monitor workflow alerts when the latest run failed or, once QStash has run, when no QStash run
     succeeded for 40 min. Until QStash first runs, only the GitHub backup sends, hours apart, so the
     monitor then alerts only after 8 h without a successful run.
   - **Monitor via QStash** (optional): two more QStash schedules dispatch
     `.github/workflows/monitor.yml` through the GitHub API — smoke every 30 min, nightly once a day
     (exact request in that file's header). About 145 QStash messages a day in total.

iOS — two paths:
- **Native app** (the iOS build is a WKWebView wrapper with native **APNs**): the "🔔 Sweep
  alerts" button is diverted to the native bridge, so no Home-Screen install is needed. Set
  `APNS_KEY_P8_B64` (or `APNS_KEY_P8`), `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` on Vercel
  (see `.env.example` / `docs/native-push-plan.md`).
- **Mobile Safari (PWA)**: Web Push only works once CURB is installed to the Home Screen (the app
  shows an "Add to Home Screen" hint for un-installed iPhones).

## Map basemap (Google Maps, optional)
With a Google **Map Tiles API** key the basemap uses official Google tiles; without one it
falls back to keyless CARTO Voyager. The key is a *client* key — **restrict it by HTTP referrer
+ API** in Google Cloud Console (add `http://localhost:3077/*`, `https://*.vercel.app/*`, and
your domain).

The key is kept out of this public repo:
- **Local:** copy `config.example.js` → `config.js` (gitignored) and paste your key.
- **Deployed:** set `GMAPS_KEY` in your Vercel env. `api/config.js` serves it to the client and
  `vercel.json` rewrites `/config.js` → `/api/config`, so nothing changes in `index.html`.

## Data
- Street sweeping: DataSF `yhqp-riqs`
- Parking meters: DataSF `8vzz-qzz9`
- Parking regulations / RPP: DataSF `hi6h-neyh` (2017 set; may be incomplete)
- Address search + block ranges: DataSF `3mea-di5p` (Enterprise Addressing System, nightly)
- Loading / color-curb zones: DataSF `6cqg-dxku` (Meter Operating Schedules) ⋈ meters
- Unmetered white zones (passenger loading, school zones): SFMTA Digital Curb on the
  city ArcGIS hub — snapshot via `npm run build:whitezones` (data DataSF excludes)
- Enforcement history: SFMTA street-cleaning citations with GPS, records request #26-5453 (the public feed is DataSF `ab4h-6ztd`) — precomputed into
  `data/enforcement.json` by `npm run build:enforcement` (see `scripts/build-enforcement-records.py`)
- /tickets aggregates: `npm run build:stats` → `data/stats.json` (yearly fines,
  violations, hour histograms, neighborhood totals + five-year surge)
- Neighborhood boundaries: DataSF `j2bu-swwd` (Analysis Neighborhoods) — /tickets + the per-hood pages

All DataSF datasets are published under the Open Data Commons PDDL; the code here is
MIT (see [LICENSE](LICENSE)).

The posted street sign is always the source of truth. "Ticketed ~" times are historical
guidance from past citations, not a guarantee. There is no live space-availability data
for SF (SFpark sensors retired in 2014).

See `CLAUDE.md` for architecture and data schemas, `docs/` for the sweeper-data research
and ready-to-send public-records requests.

## How the ticket times are reconstructed

The headline finding — *"the median block is ticketed within ~20 minutes"* — is built offline by
`scripts/build-enforcement-records.py` + `scripts/build-stats.mjs`:

1. **Pull the citations.** The 2024–2026 street-cleaning citations came via SFMTA public-records request
   **#26-5453** — about 1.35 million rows, **with GPS coordinates** from the handheld (the public DataSF feed
   `ab4h-6ztd` places each ticket only by its typed address). The older address-only path — normalize to
   `stripZeros(number)|UPPERCASE(street)` and join to a block (CNN) via the Enterprise Addressing System
   `3mea-di5p`, in `scripts/build-enforcement.mjs` — survives only as a pre-2024 fallback.
2. **Match by GPS, not address strings.** Each citation's GPS point is matched to the nearest street
   segment (CNN) within ≤40 m (`yhqp-riqs` geometry), recovering **~1,050,000 of ~1,350,000** tickets — far
   more, and more accurately, than the lossy address join.
3. **Reduce to a per-block-side distribution.** `data/enforcement.json` stores, per block side,
   `[count, mean-minute-of-day, earliest, latest]`. The window is really **~20 minutes** — the median
   ticket lands ~25 min in, and **~77% of tickets fall within the first 45 minutes (~90% within the first
   hour)**. A companion dataset — the city's actual **sweeper GPS** (request **#26-5451** → `data/sweeps.json`
   via `scripts/build-sweeps.py`) — shows tickets land a median of **~19 minutes after** the sweeper passes.

**Known limits (also stated on the About page):** it's a GPS point snapped to the nearest street segment (within 40 m), so any
single block can be off; the distribution is conditional on enforcement happening — it shows *when*
tickets land, not *whether* a block is swept (survivorship); the ticket times are a June 2026 snapshot rebuilt by hand, not by the monthly refresh; and it's
predictive from history, never live (SF publishes no real-time sweeper GPS). The posted sign is always
the source of truth.

The inferred truck-route layer is a **Beta estimate**: blocks sharing a corridor + sweep window are
ordered by their mean ticket time; runs whose time-vs-position correlation is weak (`|r| < 0.35`) are
not drawn.

## Regenerating derived assets
```bash
npm run og                  # rebuild og.png (1200x630 social card) from og/template.html
npm run build:enforcement   # rebuild data/enforcement.json from ~2yr of citations (~2 min)
```
