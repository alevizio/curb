# Malmö

Built 15 December 2026 (`scripts/cities/malmo.mjs` → `data/malmo/`), following [city-build.md](city-build.md) and Stockholm's build
([stockholm.md](stockholm.md)): OpenStreetMap streets, the Swedish layer. **Public since 15 December 2026** (`scripts/cities/public.mjs`). Every number below is in
`data/malmo/report.json`. No people's names.

## Short version

- **Malmö's street cleaning ban is monthly, not weekly**: miljöparkering, a parking ban a few hours **once a month, on a date**: "8-12
  Gäller den 24:e varje månad" on the plate (Street View). Every date of the month from the 1st to the 30th is some curb's day (none the
  31st), in one of three windows: 8 to 12 (1,113 lines), 12 to 16 (567) or 18 to 22 (600). No season.
- **The data**: the City's Miljöparkering dataset (opendata.malmo.se, CC0, updated continuously; this build read the 14 December
  file): 2,280 lines drawn along the curb they apply to, each with its day of the month and window. No street names, no side labels.
- **The map**: 978 blocks, 1,463 sides (485 blocks with both), 1,481 rules, on OpenStreetMap's streets (ODbL, the file marked). The lines
  fit the streets well: 116.7 of 116.7 km placed, 4.4 m from the street's centerline on average (on the curb), 4 of 2,280 lines with
  under 90% of their length on one side. 1.2 km lies along roads with no name or car park aisles and is left out.
- **Holidays and weekends change nothing**: the City's page says "Miljöparkering gäller även helger och röda dagar", so every rule runs
  on them (flag 1), and a date that falls on a Saturday or Sunday keeps its ban.
- **The fine** is the City's felparkeringsavgift for parking where a local order bans it: SEK 800. Neither the signs nor the City's
  miljöparkering page mention a tow (its towing page names cars that endanger or block traffic).
- **Street View: 11 signs read, 10 agreed** with the map as first built; the eleventh (Bennets väg's north side) showed the order's own
  day, not the City's field, and the build now reads it: 11 of 11.
- **Swedish** through Stockholm's layer (lib/i18n-sv.js) with Malmö's own word for the rule, miljöparkering where Stockholm's signs say
  servicetid (city.json `words_sv.terms`), on the page, the readable pages and the pushes.

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| Cleaning days | [Miljöparkering](https://opendata.malmo.se/@malmo/miljoparkering) (Fastighets- och gatukontoret; GeoJSON, GeoPackage, CSV) | 2,280 LineStrings, one per stretch of curb: `day` (1 to 30), `tid` ("0800 - 1200", "1200 - 1600", "1800 - 2200"), `copy_value` (the local traffic order's words: "Parkering förbjuden klockan 12.00 - 16.00 den 7:e i månaden."), `value` (the kind of space: "Parkering, service, avgift" 1,502, "Parkering, avgift" 600, "Förbud mot att parkera fordon" 113, "Parkering, tidsbegränsad" 37, "Parkering, service" 26, "Parkering, motorcykel" 2), `ikraftadanadedatum` (in force since: 2014 to 2026), `timestamp`. Licence CC0; the portal: "Datan är fri att återanvändas, modifieras och delas" |
| The rule | [Miljöparkering](https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Miljoparkering.html) (malmo.se was unreachable on 15 December; read through the Web Archive's 26 October 2026 copy, page updated 12 August 2024) | "Miljöparkering är ett parkeringsförbud som gäller under några timmar en gång i månaden", for street cleaning and other work (asphalt, snow and ice). "Det är alltid förbjudet att parkera under hela den tiden som vägmärket för miljöparkering visar". "Miljöparkering gäller även helger och röda dagar". The City's map "kan innehålla felaktigheter ... Titta alltid på det aktuella vägmärket" |
| Fines | [Parkeringsanmärkning](https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Parkeringsanmarkning.html) (same archive) | "Lokal trafikföreskrift, parkeringsförbud" (10 kap 1 §): **800 kr**; the table updated 9 April 2021 |
| Towing | [Flytt av felparkerade fordon](https://malmo.se/Bo-och-leva/Stadsmiljo-och-trafik/Parkering/Flytt-av-felparkerade-fordon.html) (same archive) | The City moves cars that endanger or stop traffic, or stand long; 800 kr plus 3,400 kr for a car. Neither this page nor the signs mention a tow for miljöparkering (city.json `tow: 'no'`) |
| Neighborhoods | [Delområden](https://opendata.malmo.se/@malmo/delomraden) (Stadsbyggnadskontoret, CC0, TopoJSON) | 136 areas; a block's is the one its middle lies in ("Möllevången", "Gamla staden", "Norra Sofielund") |
| Streets | OpenStreetMap (ODbL 1.0), every highway over the City through Overpass (9 tiles; overpass-api.de answered, the mirrors were down) | The dataset has no street names or centerlines |

The City answered CURB's question on 15 December (a GIS engineer at Fastighets- och gatukontoret) pointing to this dataset. Not written to.

## The rule

A street's miljöparkering is a local traffic order banning parking on one date of every month at set hours, so the street can be
cleaned. The sign (Street View, eleven read): a yellow plate under the parking sign or under a parking ban sign, with the ban symbol,
the hours and the date, **"8-12 / Gäller den 24:e varje månad"** ("Applies on the 24th of every month"). Most stand under the paid
parking and residents' plates ("Avgift Taxa B", "Boende GK-D"). Housing streets are cleaned by day (8 to 12, 12 to 16), shopping streets
in the evening (18 to 22), as the City's page says.

| Kind | Lines | On the map |
|---|---|---|
| A day of the month and a window, all year | 2,278 | a rule on listed dates: the file's `dates`, "d24" = every 24th from the first of the build's month to the end of next year (13 dates now) |
| An order giving each side its own day ("den 11:e ... på den södra sidan ... den 12:e ... på den norra sidan": Bennets väg) | 2 | each side its day, from the order's words (the City's field gives both the first) |
| A motorcycle bay | 2 | left out (4 m each, no car's curb) |

**The City's fields against the order's words** (`copy_value`): 2,262 lines agree on the day and the hours, none differ; 16 give no one
day and window: the two Bennets väg lines above; 9 on Pilåkersvägen that say "den 16:e oktober" where the field says the 16th and the
sign reads "Gäller den 16:e varje månad" (the order's typo; the field and the sign agree); and 5 whose text is another paragraph of the
order (paid hours, a weekday ban). The build uses the fields.

**Why the lists start on the month's first**: the page reads a side whose next date comes after two months with none as off season
("No sweeping until January"). Lists from the build day left a side swept on the 9th with no date in December or before it, and 623
sides read that way on 15 December; from the 1st, this month's past date counts and every side keeps its countdown (malmo.test.mjs).

**Holidays and weekends**: the City says the ban holds on weekends and public holidays ("röda dagar") too, and the signs name only the
date. So every rule carries flag 1, the about page lists Sweden's helgdagar (the same as Stockholm's) and says so, and a date that falls
on a Saturday or a Sunday is a cleaning date like any other. February has no 29th (2027) and no 30th: those sides skip it.

## How it was built

- **Streets**: 13,523 OpenStreetMap ways: 5,464 named ones cut at junctions and where the name changes (Stockholm's `buildBlocks`):
  7,527 blocks, ids `o<node>-<node>`, cross streets from the names at their ends, compass side labels ("North side"). The 4,688 roads
  with no name or a car park's aisles are kept too, so a line along one lands there and is left out instead of on the street beside it.
- **Lines to sides**: each line, every 4 m of it, on the nearest block line within 20 m that runs its way (within about 37°, so a corner's
  metres don't go to the cross street: santa-monica.mjs `matchCurbs`), on the side it lies. A side keeps a day where its lines cover 15 m of
  its curb, or 15% of the block (a short block: 60%); 67 days over a few metres of a long side are left out (the report lists them).
- **How well it fits**: the lines lie 4.4 m from the centerline on average (median per line 4.3 m, 95% within 9.1 m): they are drawn on
  the curb, so the side is clear. 48 lines lie within 1.5 m of the centerline (a narrow street, or the line drawn in the middle); 4 of
  2,280 have under 90% of their length on one side. 34 lines (1.2 km) lie along roads with no name or car park aisles.
- **Two days on one side**: 18 sides keep two days or more (different stretches of the curb): the map shows every one, the stricter reading.
- **Neighborhoods**: the City's delområden, by each block's middle: 51 hold 20 block points or more (the welcome card's list).
- **The data's licence**: segments.json's blocks are OpenStreetMap's ways, so the file is offered under the ODbL (its `_meta.license`,
  city.json's source marked `derived`); the City's data is CC0, credited "Malmö stad".

## Result (15 December 2026)

978 blocks, 1,463 sides, 1,481 rules: 8 to 12 732, 12 to 16 366, 18 to 22 383; 30 date lists (d1 to d30); segments.json 0.29 MB; the
basemap cut from planet 20261214 (z0 to 13). The opening view is Möllevången and Södra Innerstaden.

## Street View checks (15 December 2026)

Eleven sides, read in Google Street View (crops in ~/Documents/curb-next-cities/shots/malmo-sv/):

| # | Street, side (block) | The sign | Imagery | The map | Verdict |
|---|---|---|---|---|---|
| 1 | Kopparbergsgatan, south (Norra Grängesbergsgatan to Lantmannagatan) | P, Avgift Taxa D, **8-12 Gäller den 24:e varje månad** | Oct 2025 | the 24th, 8 to 12 | agrees |
| 2 | Kungsgatan, southeast (at Celsiusgatan) | P, Avgift Taxa B, Boende GK-J, **18-22 Gäller den 11:e varje månad** | Jun 2022 | the 11th, 18 to 22 | agrees |
| 3 | Kungsgatan, northwest (same block) | P, Avgift Taxa B, Boende GK-J, **18-22 Gäller den 26:e varje månad** | May 2024 | the 26th, 18 to 22 | agrees, the other side's day |
| 4 | Pilåkersvägen, west (Ribevägen to John Ericssons väg) | P, Avgift Taxa D, Boende GK-T, **8-12 Gäller den 16:e varje månad** | Oct 2025 | the 16th, 8 to 12 | agrees (the order's words say "den 16:e oktober") |
| 5 | Ahlmansgatan, south (Claesgatan to Bangatan) | P, Avgift Taxa C, Boende GK-C, **18-22 Gäller den 19:e varje månad** | Oct 2025 | the 19th, 18 to 22 | agrees |
| 6 | Österportsgatan, west (Östra Tullgatan to Grönegatan) | P, Avgift Taxa A, Boende GK-A, **18-22 Gäller den 23:e varje månad** | Apr 2026 | the 23rd, 18 to 22 | agrees |
| 7 | Västergatan, north (Lilla Bruksgatan to Gråbrödersgatan) | P, Avgift Taxa A, **18-22 Gäller den 23:e varje månad** | Apr 2026 | the 23rd, 18 to 22 | agrees |
| 8 | Kapellgatan, east (Möllevångsgatan to Smedjegatan) | P, Avgift Taxa B, Boende GK-D, **18-22 Gäller den 12:e varje månad** | Apr 2026 | the 12th, 18 to 22 | agrees |
| 9 | Kapellgatan, west (Friisgatan to Möllevångsgatan) | P, Avgift Taxa B, Boende GK-D, **18-22 Gäller den 20:e varje månad** | Apr 2026 | the 20th, 18 to 22 | agrees, the other side's day |
| 10 | Thomsons väg, south (at Östra Kyrkogårdsstigen) | parking ban sign, **8-12 Gäller den 12:e varje månad** | Apr 2026 | the 12th, 8 to 12 | agrees |
| 11 | Bennets väg, northeast (at Västra Kattarpsvägen) | P, 30 min with a P-skiva, **12-16 Gäller den 12:e varje månad** | Jun 2022 (Oct 2025: signs bagged for roadworks) | first built: the 11th (the City's field); now the 12th | disagreed, fixed from the order's words |

10 of 11 agreed with the map as first built (1 in 11 disagreed, under the 1 in 6 the owner set); with the order's own day per side, 11
of 11. Not counted: Kopparbergsgatan's north side and Västra Kattarpsvägen (no sign near enough to read), Almbacksgatan (only a disabled
bay's sign in view), Eriksfältsgatan (its order, March 2026, is newer than the imagery) and Rosenholms allé (no imagery). What the signs
teach: the plate names only the date and the hours, never a weekday or a holiday exception, and the two sides of a street get different
dates (Kungsgatan, Kapellgatan), which the map tells apart.

## What the page and the push say

In English, a side reads like Chicago's dated sides: the verdict and the next date ("Park until / Thu 8AM"), the badge the next date
("DEC 24"), the schedule line the dates after it ("then Jan 24 and Feb 24"), and the line under the facts: "Miljöparkering holds on weekends
and holidays too. A parked car gets a SEK 800 fine." The street pages say "8 AM to 12 PM on the 24th of every month"
(city-hoods.mjs, a day of the month month after month).

In Swedish (lib/i18n-sv.js with city.json `words_sv.terms`: miljöparkering, miljöparkeringen, miljöparkeringar, städdag where Stockholm's
layer says servicetid, servicetiden, servicetider, servicedag, in the case it writes them): a side in its window reads "PARKERINGSFÖRBUD /
MILJÖPARKERING NU", a free one "PARKERA TILL / LÖR KL. 18"; the facts "STÄDNING tis 18–22 · SLUTAR OM 3 tim · AVGIFT 800 kr · ANDRA SIDAN
lör kl. 18" (the card's label is `words_sv.fact`, "Städning": "Miljöparkering" runs into the next column); "24 DEC", "sedan 24 jan och 24
feb"; "Miljöparkeringen gäller även på helger och röda dagar. En parkerad bil får en felparkeringsavgift på 800 kr."; and on the street
pages the signs' words, "8–12 den 24:e varje månad". A watch saved from the
Swedish page carries `lang: 'sv'` and its pushes say miljöparkering (lib/notify-core.js, the terms through lib/city-configs.js):
"🧹 Miljöparkering i morgon" / "Kopparbergsgatan (södra sidan): miljöparkering kl. 8–12. Flytta bilen i kväll och slipp stressen i
morgon."; "Nästa miljöparkering: sön 24/1 kl. 8."

## What the map can and cannot say

- It can say: each side's date of the month and its hours, both sides told apart, that weekends and holidays don't stop it, the fine.
- It cannot say (yet): paid hours (Avgift, Taxa A to D), residents' zones (Boende GK-…), other bans and time limits, temporary signs. A
  side with no miljöparkering is not a side where parking is free.

## Open questions

For the owner:
1. Malmö's dates are a new pattern: listed dates today (the badge shows the next date). A sheet line in the signs' words ("den 24:e
   varje månad") instead of "then Jan 24 and Feb 24" would need a page change; the street pages already say it.

For the City (none sent):
1. Bennets väg: the order gives the south side the 11th and the north side the 12th, the dataset both the 11th: is the field a slip?
2. Pilåkersvägen's nine lines say "den 16:e oktober" in the order's words, the sign "den 16:e varje månad": the same slip?

## Launch (15 December 2026)

`malmo` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
malmo` (the share card in Swedish: "Vet var du kan parkera i Malmö", a "MILJÖPARKERING / DEN 24:E VARJE MÅNAD / 8–12" sign, "med data
från Malmö stad") and `npm run build:llms`, with: Malmö on /cities under Sweden beside Stockholm and on Europe's picture, Request a city's
names (Malmö, Malmo, Malmø, Malmoe, by Sweden or Skåne, never for Malmo, Nebraska or Minnesota: api/_live-cities.js), the first visit
checks' sixteenth map in Europe, and the README's and /about's 62 cities. App events from Sweden already counted (Stockholm). Before it,
the rebase onto Copenhagen's launch, its generated pages built again rather than merged.

## Build

`node scripts/cities/malmo.mjs` (add `--refresh` to fetch again; the dataset's 1.2 MB, the delområden and 9 OpenStreetMap tiles cached in
`private/cache/malmo/`, gitignored), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/malmo.pmtiles`, cut with
`pmtiles extract` from planet 20261214 over the region basemap-city.mjs uses, z0 to 13; its line in `basemap/cities/index.json`),
`node scripts/cities/city-page.mjs malmo`, `node scripts/cities/og-city.mjs malmo` and `node scripts/check-city.mjs malmo <site>`. Tests:
`scripts/cities/malmo.test.mjs`, `lib/i18n-sv.test.mjs` (Malmö's words, its readable pages), `lib/notify-core-sv.test.mjs` (its pushes).
