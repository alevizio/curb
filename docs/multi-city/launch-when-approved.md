# Five cities waiting on a yes (13 December 2026)

Buenos Aires, Mendoza, Mar del Plata, Córdoba and San Mateo are built, checked on Street View where it could settle
something, and waiting on their City. Their code is in main (build scripts, tests, the shared page work: kinds of
curb, paid parking, Spanish, Spanish alerts). Their data is not: Buenos Aires's layer says personal use only, and
Mendoza's and Córdoba's layers state no license, so nothing built from them is committed until the City says yes.

| City | Asked | What the yes unlocks | Private preview |
|---|---|---|---|
| Buenos Aires | BA Data, 13 Dec | the IDECABA curb layer (personal use only today) | curb-ba-preview.vercel.app/buenos-aires |
| Mendoza | the data portal, 13 Dec | the ArcGIS paid, signs and streets layers (no license stated) | curb-previews.vercel.app/mendoza |
| Mar del Plata | Modernización e Información Estratégica, 13 Dec | nothing blocks it (ODbL and ordinances); the answer settles both sides of the boundary streets | curb-previews.vercel.app/mar-del-plata |
| Córdoba | the help desk, to forward, 13 Dec | the geoportal's paid traces and corridors (no license stated) | curb-previews.vercel.app/cordoba |
| San Mateo | Public Works, 13 Dec | which streets are posted today, and their hours | curb-previews.vercel.app/san-mateo |

Each city's page says what the map can and can't say: `docs/multi-city/<id>.md`, with its Street View checks.

## When a City says yes

On a Mac with this repo, from main:

1. Build the data: `node scripts/cities/<id>.mjs`. The scripts download what they need into `private/cache/<id>/`
   (gitignored). Buenos Aires's paid block PDF is the exception: the City's page answers 403 to scripts, so download
   it by hand into `private/cache/buenos-aires/` (see buenos-aires.md, "Paid parking").
2. The basemap: `node scripts/cities/basemap-city.mjs <id>`. Where `@protomaps/basemaps` isn't installed, cut it from a
   Protomaps daily build instead, with a box a little larger than city.json `bounds`:
   `pmtiles extract https://build.protomaps.com/<yyyymmdd>.pmtiles basemap/cities/<id>.pmtiles --bbox=<w,s,e,n> --maxzoom=13`,
   then add `"<id>": { "build": "<yyyymmdd>", "maxzoom": 13, "bytes": <size> }` to `basemap/cities/index.json`.
3. Add the id to `PUBLIC` in `scripts/cities/public.mjs` with the date and the City's answer, then run the generators
   that file lists, in order:
   `node scripts/cities/configs.mjs && node scripts/cities/city-page.mjs && node scripts/cities/boston-page.mjs && node scripts/cities/city-pages.mjs && node scripts/cities/city-hoods.mjs && npm run build:hoodpages`
   then `node scripts/cities/og-city.mjs <id>` and `npm run build:llms`.
4. Check it: `npm test`. Mendoza, Mar del Plata and Córdoba have no parking rules (flag 32), so their id joins `BANS` in
   `lib/notify-core.test.mjs` once their alert wording has been read in both languages, as Buenos Aires's did; until then
   that test fails for them on purpose. While a preview's data sits uncommitted in a checkout, that test and the preview
   check in `scripts/cities/launch.test.mjs` fail there too: run the suite on a clean checkout. Then with `npm run dev` running, `node scripts/check-city.mjs <id> http://localhost:3077` and
   the verify.yml checks. A city with no free sides (Mendoza, Mar del Plata) fails "a free side exists", and one with no
   sides that take alerts (Mendoza, Córdoba) fails the calendar and alert checks: both by design.
5. Commit `data/<id>/`, the pmtiles, the generated pages and files, then push to main.

## Decisions waiting for launch (not code)

- **/cities' picture is North America.** Since 13 December the four Argentine cities are in progress (`IN_PROGRESS` in
  `scripts/cities/public.mjs`): a dashed "soon" pin each on every map zoomed out, whose outlines now reach South America, and
  a line under "Coming next" on /cities. The /cities picture pins only public cities and stops at the US and southern Canada,
  so the first Argentine city to go public needs a South America inset or a second picture there
  (`scripts/cities/hub-map.mjs`), and the list an "Argentina" group. Going public drops a city from "Coming next" by itself.
- **The /<id>/about pages** of a kinds city (city-pages.mjs, since Austin went public on 14 December) keep every city's
  frame in its own terms, from city.json: `words.faq` (its own questions and answers), `words.holidays` and `fineNote`.
  The Argentine cities need those words, the left side rule among them, and the page in Spanish: it is English only.
- **about.html** (by hand) counts the cities and lists them by state.
- **The share text and the App Store listing** say "US and Canada".
