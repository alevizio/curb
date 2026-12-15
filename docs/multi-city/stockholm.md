# Stockholm

Built 15 December 2026 (`scripts/cities/stockholm.mjs` → `data/stockholm/`), following [city-build.md](city-build.md) and the European
groundwork of [europe.md](europe.md), with OpenStreetMap streets as Camden's build places its bays. CURB's first city in Swedish,
**public since 15 December 2026** (`scripts/cities/public.mjs`). Every number below is in `data/stockholm/report.json`. No people's names.

## Short version

- **The City publishes every service time as a line on the curb it applies to** (Servicedagar, the City's parking API, 12,792
  lines in 110 districts, free to reuse without a licence). Each is a local traffic order: a weekday, its hours, often a season, a
  link to the order in Transportstyrelsen's register. Inner city nights are mostly 00:00 to 06:00 (3,297 lines), outer areas
  08:00 to 16:00 (7,332), many inner streets 09:00 to 14:00 (1,548); 7,617 lines run 1 November to 15 May.
- **The map**: 7,544 blocks, 8,803 sides, 9,025 rules, on OpenStreetMap's streets (ODbL, the file marked). 11,845 of the 12,792 lines
  are placed (92.6%); most of the rest are a few metres long (a motorcycle bay) or lie past the end of the street OpenStreetMap draws.
- **Holidays change nothing**: the City's page says the ban holds on public holidays and the days before them too, so every rule runs
  on them (flag 1); the about page lists Sweden's helgdagar and says so.
- **The fine** is the City's felparkeringsavgift for parking where it is banned: SEK 1,100. A car in the way of the work can be moved
  (from SEK 2,750).
- **Street View: 10 signs read, 10 agree** with the map (weekday, hours, season, odd weeks), imagery 2020 to 2026. The plates read
  "Onsd 0-6", "Tisdag 8-16 1/11-15/5", "Torsd 0-6 Gäller ej jämna veckor 1/5-31/10".
- **Swedish**: the interface, the readable pages and the push alerts (lib/i18n-sv.js, lib/notify-core.js COPY_SV), with the French
  pages' rule: the ⓘ menu switches, Swedish unless the browser's first language is English.

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| Service times | [Servicedagar](https://openparking.stockholm.se/LTF-Tolken/v1/servicedagar/all?outputFormat=json) (the parking API, [documentation](https://openparking.stockholm.se/Home/Parking); also WFS layer LTFR_SERVICEDAG) | 12,792 lines, each a LineString or MultiLineString drawn on the side of the street it governs: START_WEEKDAY (måndag to fredag), START_TIME and END_TIME (800, 1600, 0, 600), START/END_MONTH and DAY (the season), ODD_EVEN ("udda veckor", "jämna veckor": 195 lines), VALID_FROM and VALID_TO (6 orders that end), STREET_NAME, CITY_DISTRICT (110), PARKING_DISTRICT, VF_PLATS_TYP (the kind of space), CITATION and RDT_URL (the order). No address, house numbers or side label. Read with no key |
| Terms | [openstreetgs.stockholm.se](https://openstreetgs.stockholm.se/home/) (openparking.stockholm.se redirects there) | "Datainnehåll i dessa tjänster får vidareutnyttjas fritt och tillhandahållas licensfritt om inget annat anges." No licence, no attribution required; CURB credits the City anyway |
| The rule in words | [Servicetider](https://parkering.stockholm/parkeringsregler/servicetider/) ([English](https://parkering.stockholm/en/parking-regulations/scheduled-street-maintenance/)) | "På servicetiden utför vi arbeten på en gata, till exempel städning eller snöröjning. Då är det parkeringsförbud. Det gäller även om det är helgdag eller dag före helgdag." The ban is the weekday and hours on the signs at the street |
| Fines | [Parkeringsanmärkning](https://parkering.stockholm/felparkering/parkeringsanmarkning/) | 900 kr not paying, **1 100 kr parking where it is banned** (a service time is a parking ban), 1 300 kr stopping where it is banned |
| Moving a car | [Fordonsflytt](https://parkering.stockholm/felparkering/fordonsflytt/) | A car that blocks or endangers can be moved: 3 450 kr a short move or at once, 2 750 kr to the pound within 24 hours, then 150 kr a day |
| Holidays | [Parkering på helger](https://parkering.stockholm/parkeringsregler/parkering-pa-helger/) | The helgdagar and the days before them, as the City lists them for parking |
| Streets | OpenStreetMap (ODbL 1.0), named highways over the City through Overpass (16 tiles; two mirrors were down on 15 December) | The API has no centerlines or cross streets; the City's WFS has only the primary network |

Contact for the data: funktionsbrevlada.tk.open.data@stockholm.se (not written to).

## The rule

A street's service time (servicetid; servicedag the day) is a parking ban for street work, cleaning or snow clearing, on one weekday
a week at set hours, on the side the sign stands. It is one local traffic order per stretch of curb ("Parkering är dock förbjuden
onsdag klockan 09.00 - 14.00", Tavastgatan 0180 2017:04113), signed as a yellow plate with the parking ban symbol under the P
sign ("Onsd 0-6") or alone under a parking ban sign ("Tisdag 8-16 1/11-15/5").

| Kind | Lines | On the map |
|---|---|---|
| A weekday and its hours, all year | 4,722 | a weekly rule (flag 1) |
| A season of whole months (1/11 to 30/4, 1/5 to 31/10) | about 390 | `months` |
| A season that starts or ends inside a month (1/11 to 15/5: 7,617; 16/8 to 14/6; 1/12 to 15/5) | about 7,680 | `months` and the days at rule[8], "11-01/05-15" (lib/city.js: a date outside it is out of season) |
| Odd or even ISO weeks ("udda veckor", "jämna veckor": Fredhäll, Marieberg, Kristineberg, mostly in summer) | 195 | listed dates (the file's `dates`, through 2027) |
| An order that ends (VALID_TO) | 6 | listed dates to its last day, or dropped where a weekly rule on the side holds it |

**A night from midnight is the night before**, as CURB's night wording does: the City's "onsdag 00-06" is Tuesday night. In English
"Tue night 12/15 → Wed 12 to 6 AM"; in Swedish "natten mot ons 16/12, kl. 0–6", the Swedish way to name that night (no Swede reads
it as Wednesday evening). The push for it lands around 9 PM the evening before.

**Holidays**: the City's service time page, in Swedish and English, says the ban holds on holidays and on the days before them, and
the orders read name a weekday with no holiday exception ("onsdag"; contrast "vardag utom vardag före sön- och helgdag" for the paid
hours in the same order). So no service time stops on a holiday (every rule carries flag 1), and the about page says so over the
helgdagar of 2026 and 2027 (Nyårsdagen to Annandag jul, as the City's holiday page lists them: Midsommardagen the Saturday 20 to 26
June, Alla helgons dag the Saturday 31 October to 6 November).

## How it was built

- **Streets**: 29,853 named OpenStreetMap ways cut at junctions and where the name changes (Camden's `buildBlocks`): 35,610 blocks,
  ids `o<node>-<node>`, cross streets from the names at their ends, compass side labels ("North side"). No house numbers.
- **Lines to sides**: each line, a point every 4 m, on the block of its own street nearest to it within 30 m and inside the block's
  length; the side most of its points lie on, the stretch they cover. A line along several blocks is shared among them (376 lines
  span two, 82 more). Names a letter or two apart (OpenStreetMap's "Hæffnersvägen", "Victor Balcks väg") match: 29 lines; a line
  with no street name goes to a street within 8 m: 114.
- **A side's rules**: each kept where its lines cover 15 m of curb or a quarter of the side's lines (28 dropped: a motorcycle bay's
  5 m on a 200 m block). A rule another one on the side already holds is dropped (10: Floragatan's Monday night from 16 August to
  14 June beside the same night all year). 209 sides keep two service times or more (different stretches: Telefonvägen's Tuesday and
  Thursday): the map shows every one, the stricter reading.
- **Districts**: the API's CITY_DISTRICT names each block's stadsdel (the welcome card's 109 and the street pages' areas).
- **The data's licence**: segments.json's blocks are OpenStreetMap's ways, so the file is offered under the ODbL (its
  `_meta.license`, city.json's source marked `derived`).

## Result (15 December 2026)

7,544 blocks, 8,803 sides (1,259 blocks with both), 9,025 rules: 0 to 6 2,128, 8 to 16 5,613, 9 to 14 928, others 356; 5,787 with a
season's days, 117 on listed dates; segments.json 2.3 MB; the basemap 10.6 MB (planet 20261214, z0 to 13).
`scripts/check-city.mjs stockholm` passes, with the Swedish checks.

## Street View checks (15 December 2026)

Ten sides, read in Google Street View (crops in ~/Documents/curb-next-cities/shots/stockholm-sv/):

| # | Street, side (block) | The sign | Imagery | The map | Verdict |
|---|---|---|---|---|---|
| 1 | Krukmakargatan, south (Torkel Knutssonsgatan to Timmermansgatan) | P, Avgift 7-19 (11-17) Taxa 3, **Onsd 0-6**, Boende Sö | Jul 2020 | Wed 0 to 6, all year | agrees |
| 2 | Rådmansgatan, northwest (Upplandsgatan to Västmannagatan) | **Torsd 0-6** | Apr 2026 | Thu 0 to 6 | agrees |
| 3 | Upplandsgatan, southwest (Rådmansgatan to Kungstensgatan) | **Onsd 0-6**, Boende Va | Apr 2026 | Wed 0 to 6 | agrees |
| 4 | Gubbängsvägen, south (Högsätesvägen to Kulstötarvägen) | parking ban, **Tisdag 8-16 1/11-15/5** | Jun 2026 | Tue 8 to 16, 1 November to 15 May | agrees, with the season's day |
| 5 | Tavastgatan, north (Bellmansgatan to Skolgränd) | **Onsd 9-14**, Boende Sö | Apr 2026 | Wed 9 to 14 | agrees (and its order, 0180 2017:04113) |
| 6 | Floragatan, east (Karlavägen to Östermalmsgatan) | **Månd 0-6**, Boende Ö | Apr 2026 | Mon 0 to 6 | agrees |
| 7 | Rålambsvägen, south (Signalgränd to Gjörwellsgatan) | **Torsd 0-6, Gäller ej jämna veckor 1/5-31/10** | Jun 2024 | Thu 0 to 6 November to April, odd weeks May to October | agrees, odd weeks included |
| 8 | Skånegatan, north (Borgmästargatan to Renstiernas Gata) | **Tisd 0-6**, Boende Sö | Jul 2024 | Tue 0 to 6 | agrees |
| 9 | Skånegatan, south (same block) | **Tisd 0-6** (beside an EV charging bay, 3 tim) | Jul 2024 | Tue 0 to 6 | agrees |
| 10 | Hökmossevägen, northwest (Borrvägen to Mejselvägen) | **Onsd 8-16 1/11-15/5**, Boende Hä | May 2026 | Wed 8 to 16, 1 November to 15 May (the southeast side Tuesday) | agrees, side included |

10 of 10 agree, well inside the 1 in 6 the owner set. Not counted: Hökmossevägen near Korpmossevägen, Blåsutvägen, Sigfridsvägen
(a building site in May 2026) and Fleminggatan, where no service day sign showed in the imagery. Two things the signs teach: the
plates abbreviate the day ("Onsd", "Torsd", "Månd"), which the Swedish badges now copy ("ONSD 0–6"); and #10 confirms a two-day
street's sides (Wednesday northwest, Tuesday southeast) land on the right side.

## What the page and the push say in Swedish

`lib/i18n-sv.js` (loaded on a city whose city.json lists `languages: ['sv', 'en']` and `words_sv`) rewrites the page as it renders,
as lib/i18n-fr.js does French: "Parkera till / Natten mot ons" in the verdict, "SERVICETID ons 0–6 · NÄR i natt · AVGIFT 1 100 kr" in
the facts, "ONSD 0–6" on a badge, "ons 0–6 · varje vecka · i natt" on the schedule line, "Servicetid 1 november–15 maj." and
"Servicetiden gäller även på helgdagar. En parkerad bil får en felparkeringsavgift på 1 100 kr och kan flyttas." under it, "Ingen
servicetid förrän november · nästa: tis 2/11" off season, dates day first ("tis 15 dec", "16/12"), the 24 hour clock ("kl. 21"),
"Norra sidan", "Stadsdelar", "Aviseringar", the parking timer, the share text and the calendar event. The ⓘ menu's language item
says "English" / "Svenska"; the choice is localStorage `curbLang`, else Swedish unless the browser's first language is English. The
readable pages (/stockholm/about, /stockholm/n) load the same layer, with an "In English" / "På svenska" link by the breadcrumb.

A watch saved from the Swedish page carries `lang: 'sv'` (api/_spot.js), and its pushes come from COPY_SV in every voice, with the
whole window: "🌙 Flytta bilen i kväll" / "Krukmakargatan (södra sidan): servicetid i natt kl. 0–6. Flytta den innan du lägger dig och
vakna utan p-bot." for a night; "🧹 Servicetid i morgon" / "Bergviksvägen (nordöstra sidan): servicetid kl. 8–16. Flytta bilen i
kväll och slipp stressen i morgon." the evening before a day; the button "Jag har flyttat bilen"; its answer "Uppfattat" / "Inga fler
aviseringar … Nästa servicetid: natten mot ons 23/12."; the test push "Test · Kvällen före (mån kl. 20)".

## What the map can and cannot say

- It can say: this side's service time, night or day, its season to the day, odd weeks, that a holiday doesn't stop it, the fine.
- It cannot say (yet): paid hours (avgift, taxa 1 to 5), boendeparkering zones, other parking bans and time limits (the API's
  `ptillaten` and the WFS's parking bans, next), temporary signs. A side with no service time is not a side where parking is free.

## Open questions

Answered (15 December): the 209 sides with two service times keep the stricter reading; "natten mot ons" stays (Stockholm's
signs say "natt mot onsdag"); the readable pages stay translated as they render, like Montréal's and Barcelona's (static Swedish
pages with hreflang are on the owner's list); the native read and paid parking come after launch.

For the City (none sent):
1. Do service times stop on any day at all (Christmas, Midsommar), or always hold, as the page says?
2. 930 short lines lie past the end of the street OpenStreetMap draws, or are a few metres long: is there a street centerline set
   (with the stretch's street name) the City can share?

## Launch

Public on 15 December, after Camden. Its page, about pages and alerts in Swedish, and with it:
- /cities' Europe picture reaches north to 61° (hub-map.mjs), with Sweden and Denmark drawn as CURB's countries: Stockholm's pin
  lands top right, 7% under the top edge, with its label on a desktop and on a tap on a phone; Gothenburg, Malmö and Copenhagen
  fit too (scripts/cities/launch.test.mjs). Barcelona's pin moves down the taller picture and reads as before.
- The share card in Swedish (`og-stockholm.png`, city.json `og`): "Vet var du kan parkera i Stockholm", the sign "SERVICETID /
  NATT MOT ONSDAG / 0–6", the plate "Parkera till natten mot ons".
- Request a city knows Sweden ("Sverige", "SE") and Stockholm's county ("Stockholms län"): a request for Stockholm is answered
  with its map (api/_live-cities.js), and app events from Sweden count (api/client-error.js).
- /about, the README and llms.txt count 49 cities in the US, Canada, Spain, the UK and Sweden; a first visit inside Stockholm's
  bounds opens /stockholm.

The launch commit: `stockholm` into `PUBLIC` in scripts/cities/public.mjs, then the generators in its order (configs.mjs,
city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`) and `npm run build:llms`;
about.html's count and list by hand.

After launch: the paid and allowed parking rules (`ptillaten`, taxa, boende) on the shared paid card, and a native reader's pass
over lib/i18n-sv.js and COPY_SV. Still English on the Swedish page: San Francisco's own layers and tickets (hidden on a city
page), a kinds city's paid and loading words (Stockholm has none yet), and the iPhone app's auto-save steps (San Francisco
only). The messages for a blocked location, notifications off in Settings, a save that failed and the timer's toasts read
Swedish (the French and Spanish pages leave those in English).

## Build

`node scripts/cities/stockholm.mjs` (add `--refresh` to fetch again; the API's 12 MB and 16 OpenStreetMap tiles cached in
`private/cache/stockholm/`, gitignored), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/stockholm.pmtiles`, cut
with `pmtiles extract` from planet 20261214 over the region basemap-city.mjs uses, z0 to 13; its line in `basemap/cities/index.json`),
`node scripts/cities/city-page.mjs stockholm`, and `node scripts/check-city.mjs stockholm <site>`. Tests: `scripts/cities/stockholm.test.mjs`,
`lib/i18n-sv.test.mjs`, `lib/notify-core-sv.test.mjs`, `lib/city-season.test.mjs`.
