# Perth

Built 15 December 2026 (`scripts/cities/perth.mjs` → `data/perth/`), following [city-build.md](city-build.md), Brisbane's Australian
English and its "paid, then clearway" view ([brisbane.md](brisbane.md)) and Sydney's time limit kind ([sydney.md](sydney.md)). CURB's
third city in Australia and its first in Western Australia (Australia/Perth: UTC+8 all year, no daylight saving). **Public since 16
December 2026 (UTC)** (`scripts/cities/public.mjs`; owner: data + licence + gates + Street View = publish). It covers the City of
Perth's own streets, mostly the CBD, and says so. Every number below is in `data/perth/report.json`. No people's names.

## Short version

- **1,067 kerb sides on 621 blocks** (853 blocks and pieces; 514 blocks cut where a rule begins or ends), from the City's bays:
  - **Metered**, 861 sides (28.1 km): the shared paid card with the fee schedule's rate by area, "$7.00 an hour · 3 hours max", the
    side's hours, "Central City (CBD) · $2 minimum".
  - **Metered, then clearway**, 59 sides (1.9 km): metered kerbs that are clearways in the peaks (Adelaide Terrace, Wellington Street,
    Newcastle Street: "C 7-9, 4:15-6 MON-FRI" over "1P FEE PAYABLE 9-4:15"), Brisbane's view; Main Roads WA tows in the clearway's hours.
  - **Time limited**, 109 sides (3.5 km): free with a time limit, the time limit kind ("Free for 2 hours / Until 2pm"), Crawley, Nedlands,
    East and West Perth's one hour free streets.
  - **Permit holders only**, 30 sides (1.2 km): "NO STANDING AT ALL TIMES RESIDENT PERMITS EXCEPTED AREA 1" (East Perth).
  - **No standing at any time**, 8 sides: "NO STANDING AT ALL TIMES" with police, ambulances or other vehicles excepted.
- **No plain clearway side**: every clearway in the data is on a bay that is paid or time limited between the peaks. Those time limited
  between them (St Georges Terrace's, 32 bays) are left out: the page has no view for a time limit around a clearway, and Street View
  showed their data wrong (below).
- **Left out, blank on the map** (a blank kerb is not in the data, not free): 881 bays paid on weekdays and free with a time limit at
  other hours ("3 HOUR MON - FRI 8AM-6PM (FEE), SAT-SUN 9AM-9PM (NO FEE)", "1 HOUR FEE PAYABLE, MON-SAT 8AM-6PM, SUN 12PM-6PM NO FEE": no
  view yet, the owner's call below), loading zones (224 bays: their word, below), bus, taxi, pick up and set down, charter, ACROD,
  motorcycle, work zone and authorised vehicle bays, 151 centre parking bays, and Main Roads' clearways on roads with no City bays.
- **Holidays: Road Traffic Code 2000 r 303.** "Where a traffic sign indicates that an instruction applies on any particular day or days of
  the week, then that instruction does not apply on a day appointed to be observed as a public holiday in the district in which the sign
  is erected, unless the sign specifically indicates that it applies on public holidays." A clearway, a loading zone and a permissive
  parking sign are parking control signs, traffic signs in the Code's definitions, so every sign naming its days stops on WA's public holidays;
  "AT ALL TIMES" signs (permit zones, no standing) run on them. No Perth sign in the data names public holidays.
- **Street View: 10 sides read.** Of the 9 the map draws, 8 agree (3 only in part, their small print unreadable) and 1 disagrees on
  Sunday's fee alone (Newcastle Street: the map asks a fee the sign doesn't, the stricter way). The tenth, St Georges Terrace, showed the
  data's "no fee" wrong between the clearways; its side is now left out.

## Sources

All read 15 December 2026.

| Need | Source | Licence | Notes |
|---|---|---|---|
| Bays | [Parking Bays Restrictions](https://catalogue.data.wa.gov.au/dataset/perth-parking-bays-restrictions) ([layer](https://services7.arcgis.com/v8XBa2naYNQGOjlG/arcgis/rest/services/PS_AST_PARKINGBAYSEXPLODED_PV/FeatureServer/0)) | CC BY 4.0, City of Perth | 8,679 polygons, one per restriction per bay ("exploded"), each with RESTRICT_CODE, RESTRICT_TYPE, FEE (Y/N) and RESTRICT_DESC, the sign's text (188 distinct). Every row's EditDate is 15 December 2026 (the research saw 14 December: a daily republish, it seems). "Some errors and/or duplicates may exist" |
| Prices | [City of Perth Parking: Parking Fees](https://www.cityofperthparking.com.au/parking-fees) and its [2025-26 fee schedule](https://cityofperthparking.com.au/cdn/ff/QqVHiODNk_er40RyDCsojix4lVsIYK-Hki9_cUi30nA/1790820553/public/2026-10/City%20of%20Perth%20Parking%20Fee%20Schedule%202025-26_30%20March%202026_OCM%2024.02.2026_update%2001.10.2026.pdf) (from 30 March 2026, updated 1 October 2026) | City page | Kerbside, "Mon-Sat 8 a.m. - 6 p.m. except where otherwise stated": Central City (CBD) $7.00 an hour; Northbridge $6.00; West Perth, East Perth and Claisebrook $5.40; Claisebrook's Brown Street (Jewell Lane to Mardalup car park) $4.50, $15 a day, Mon-Fri; Crawley / Nedlands $3.00, $16 for 10 hours, Mon-Fri; a $2 minimum. "PUBLIC HOLIDAYS ... On street / kerbside: Please see applicable fee signage" |
| Fines | [City of Perth Parking Amendment Local Law 2023](https://www.legislation.wa.gov.au/legislation/prod/gazettestore.nsf/FileURL/gg2023_167.pdf/$FILE/Gg2023_167.pdf) (Gazette 15 December 2023), [Parking Local Law 2017](https://www.legislation.wa.gov.au/legislation/prod/gazettestore.nsf/FileURL/gg2017_048.pdf/$FILE/Gg2017_048.pdf) | Law | 2.3(1)(c) stopping in a prohibited period $200, 2.3(2)(a) a no stopping area $200, 2.3(1)(d) over the maximum time $60, 4.1 not paying $60, 2.3(1)(b) persons of a different class $120, a loading zone without a commercial vehicle $100; 2.16 removal and impounding |
| Towing | [Main Roads WA: Towing in Perth](https://www.mainroads.wa.gov.au/about-main-roads/what-we-manage/towing/) and its [towing and clearways map](https://www.mainroads.wa.gov.au/globalassets/about-us/what-we-manage/towing/towing-and-clearways-map.pdf) | Main Roads page | "We manage Clearways and Bus Lanes during peak periods and No Stopping zones at all times. These are the only zones in the CBD where towing applies." Compound at 57 John Street, Northbridge; 138 138. The map: CBD clearways "Between 7.30am and 9.00am and 4.15pm to 6.00pm, Monday to Friday". The City's FAQ sends towed drivers to Main Roads |
| Holiday rule | [Road Traffic Code 2000](https://www.legislation.wa.gov.au/legislation/prod/filestore.nsf/FileURL/mrdoc_43926.pdf/$FILE/Road%20Traffic%20Code%202000%20-%20%5B05-u0-00%5D.pdf), r 303 (consolidation as at 23 June 2021; later versions not reached) | Law | Quoted above. The City's local law says nothing of public holidays |
| Holidays | [Public holidays in Western Australia](https://www.wa.gov.au/service/employment/workplace-arrangements/public-holidays-western-australia) (updated 5 November 2026) | WA Government page | 2026 and 2027 with their substitute days; Western Australia Day 1 June 2026 and 7 June 2027; the King's Birthday 28 September 2026 and 27 September 2027 (the metropolitan date). Easter Saturday only from 2028 |
| Streets, fee areas | OpenStreetMap (Overpass): roads over the City's bays; the localities (admin_level 9) | ODbL (segments.json marked) | |

Not used: the Kerb Lines layer (1,784 lines, 2023): the bays place themselves. Contact for the data: info@cityofperth.wa.gov.au (not
written to).

## How it was built

- **Bays**: the polygons joined back into bays by outline (8,679 → 7,833); 15 duplicate rows dropped, and 160 bays drawn twice (outlines
  within 1.5 m, the same restrictions) kept once: 7,673 bays.
- **The sign's text** (`windowsOf`): days first, hours after ("MON-SAT 8AM-6PM, SUN 12-6PM"); hours with no days take the window's before
  them ("MON-FRI 7.30AM-9AM, 4.15PM-6PM"); days with no hours all day ("4 HOUR SAT - SUN"); "AT ALL TIMES" every day, not named. A fee word
  before a window marks it and the next; one after a window marks it ("8AM-6PM (FEE), SAT-SUN 9AM-9PM(NO FEE)"). The row's FEE N makes
  every window free. A Sunday window a FEE Y row doesn't mark "NO FEE" stays paid, the stricter reading of an uncertain fee (the schedule
  charges Mon to Sat "except where otherwise stated"; Newcastle Street's sign says no fee on Sundays: 193 sides ask a Sunday fee).
- **A bay's use** (`bayUse`): paid; paid around a clearway (the paid windows cut by the clearway's); a clearway; a time limit; a resident
  permit zone or no standing at all times; else left out with a reason: a bay a car can't use, a time limit around a clearway, paid at some
  hours and time limited at others, a text it doesn't read.
- **Placing**: each bay on the nearest block within 30 m that most of it lies along, favouring a block its long side runs along (a parallel
  bay near a corner stays on its own street); its side by where most of its outline lies; within 2 m of the centreline it is centre
  parking, left out. Streets: OSM trunk to residential roads and named service roads.
- **A side's rule** (Brisbane's way): a rule drawn where its bays run 12 m or more (two bays), joined across 10 m gaps, run to the block's
  end within 10 m, all the block at 80% of its kerb; on each piece of a block a side takes its strictest rule covering half of it: no
  standing, permit holders, a bay a car can't use (the piece stays blank rather than read free), paid around a clearway, a clearway, paid,
  a time limit.
- **Rules**: paid windows flag 128, their entry in `paid` (rate by the bay's OSM locality: Perth is the CBD's $7.00; Brown Street's in
  East Perth $4.50), a time limit 512 with its longest stay, a clearway 2 | 32, a permit zone seven all-day rules 1 | 32 | 256, no standing
  1 | 32 | 64. A window naming its days stops on public holidays (r 303); one naming none has flag 1.
- **Neighbourhoods**: the OSM locality most of a block's bays lie in ("Perth" shown as "Perth CBD").

## Australian English

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`) with its words: "Clearway" for every no parking window (city.json `words_au.phrases`,
`words_au.ban`), which is why loading zones stay out: a loading zone's hours would read "Clearway". The pushes: "Adelaide Terrace (North
side): clearway 7:30am to 9am, tow away." (lib/notify-core-au.test.mjs). A page with both the time limit kind and the "paid, then
clearway" view, Perth's first, needed one shared edit (`city-page.mjs`: the mixed card's edit reads the time limit kind's line before it);
every other page is byte for byte as before. `check-city.mjs` reads a clearway from 7:30am ("7:30" rules) and, where a city has no plain
clearway side, a metered kerb's clearway in its hours (its line mixedAfterpass).

## Street View

Read on 15 December 2026 in Claude in Chrome, each sign from upstream of its traffic. 10 sides.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | St Georges Terrace, south side, Mercantile Lane to Mill Street (569911291-569911292.1) | First build: a clearway Mon to Fri 7:30 to 9am, 4:15 to 6pm, free between (the data: "1 HOUR ... NO FEE", FEE N) | "CALL 138 138" tow truck; "C NO STOPPING 7:30-9, 4:15-6 MON-FRI"; "1P FEE PAYABLE 9-4:15 MON-FRI, 8-6 SAT, NO FEE PAYABLE 12-6 SUN", EasyPark 37567 | Jan 2024 | The clearway agrees; between the peaks the data's "no fee" is wrong. Fixed: left out (paid, free and a clearway: no view) |
| 2 | Adelaide Terrace, north side, Bennett Street to Plain Street (33390901-1880162818.2) | Clearway Mon to Fri 7 to 9am, 4:15 to 6pm; 1 hour $5.40 Mon to Fri 9am to 4:15pm, Sat 8am to 6pm | "CALL 138 138"; "C 7-9, 4:15-6 MON-FRI"; "1P FEE PAYABLE 9-4:15 MON-FRI, 8-6 SAT", EasyPark 37543 | May 2024 | Agrees |
| 3 | Kings Park Road, north side, Colin Street to Havelock Street (51402073-52173112) | 3 hours, $5.40, Mon to Fri 8am to 6pm | "3P FEE PAYABLE 8-6 MON-FRI", no parking on the verge, EasyPark 37131 | Jul 2024 | Agrees |
| 4 | Kensington Street, north side, East Perth (427509323-561216007) | Permit holders only, any time | A No Standing sign, its plate below too small | Jan 2024 | Agrees (its plate unreadable) |
| 5 | Park Avenue, north side, Crawley (31292576-31292603.1) | Free for 2 hours, Mon to Fri 8am to 5:30pm | "2P 8-5:30 MON-FRI", no fee words, EasyPark 37529 | Jan 2024 | Agrees |
| 6 | Hackett Drive, east side, Crawley (569984694-5224762660.1) | $3.00, Mon to Fri 8am to 6pm, no longest stay | A "TICKETS" sign and a pay station by the bays, its hours unreadable | May 2024 | Agrees in part |
| 7 | Newcastle Street, south-west side, Fitzgerald Street to Harwood Place (4633890944-6218723757.1) | Clearway Mon to Fri 7:30 to 9am, 4:15 to 6pm; 2 hours $6.00 Mon to Fri 9am to 4:15pm, Sat 8am to 6pm, Sun noon to 6pm | "City of Perth CALL 138 138"; "C 7:30-9, 4:15-6 MON-FRI"; "2P FEE PAYABLE 9-4:15 MON-FRI, 8-6 SAT; NO FEE PAYABLE 12 NOON-6 SUN", EasyPark 37578 | Sep 2025 | Disagrees on Sunday's fee only (the data has no "NO FEE"; the map asks a fee, the stricter way) |
| 8 | Adelaide Terrace, south side, Bennett Street to Burt Way (569911315-2501370837.2) | Clearway Mon to Fri 7 to 9am, 4:15 to 6pm; 1 hour $5.40 Mon to Fri 9am to 4:15pm, Sat 8am to 6pm | "CALL 138 138"; "C 7-9, 4:15-6"; "1P 9-4:15, 8-6", EasyPark 37564 | May 2024 | Agrees |
| 9 | Hay Street, south side, Plain Street to Bennett Street, East Perth (32530215-33390899.3) | 2 hours, $5.40, Mon to Sat 8am to 6pm | "2P ... 8-6" beside a No Standing panel; its days and fee words too small | May 2024 | Agrees in part |
| 10 | Adelaide Terrace, south side at Plain Street (563694391-1880162819.1) | Clearway Mon to Fri 7:30 to 9am, 4:15 to 6pm; 1 hour $5.40 Mon to Fri 9am to 4:15pm, Sat 8am to 6pm | "CALL 138 138"; "7:30-9, 4:15-6" C; "1P 9-4:15, 8-6"; No Standing beside | Jan 2024 | Agrees |

Not counted, where the imagery couldn't tell: Museum Street (a shared zone, no sign readable), Parker Street (its sign edge on), Francis
Street, Stirling Street ("2P | P5", too small), Wellington Street in West Perth (user photospheres, a TICKETS sign only), Forrest Avenue
(2019), Clifton Street, Royal Street, Nelson Crescent and Tully Road (sign backs or hidden), Murray Street and Hay Street in West Perth
(TICKETS signs only). Evidence: `curb-next-cities/shots/perth-sv-*.png`.

## What the map can and cannot say

- It can say: the City's metered bays with their area's price and longest stay, its time limits, its resident permit and no standing
  zones, the CBD's clearways on metered kerbs and Main Roads' tow, WA's public holidays as r 303 reads them.
- It cannot say (yet): kerbs paid on weekdays and free with a time limit at weekends or on Sunday afternoons (881 bays, much of the CBD
  and Northbridge), St Georges Terrace's clearways (time limited and paid between them), loading zones, bus, taxi and pick up zones, the
  clearways of Main Roads' roads where the City has no bays, Vincent, Subiaco and South Perth, event parking, temporary signs.

## Open questions

For the owner:
1. **A "paid, then time limited" view**: a kerb paid in set hours and free with its time limit at others (881 bays, most of them Sundays
   noon to 6pm or weekends 9am to 9pm), and St Georges Terrace's 1P between its clearways. Built, it would draw much of the CBD and
   Northbridge. Until then they stay blank.
2. **Sunday afternoons where the data names no fee** (193 sides): kept paid, the stricter reading; Newcastle Street's sign says no fee.
   Either read them free (and leave them out with question 1's) or keep them.
3. **Loading zones**: a car can't stop in one in its hours (local law 2.8), but in Australian English the page words every no parking
   window "Clearway". A loading zone word of its own ("Loading zone") would let them in (224 bays).

For the City (not written to): the FEE flag of "MOTOR VEHICLE 1 HOUR MON-FRI 9AM-4.15PM, SAT 8AM-6PM, SUN 12PM-6PM NO FEE" (St Georges
Terrace, 32 polygons) says no fee where its signs say fee payable; Sunday's fee on the 710 polygons whose text names Sunday without one.

## Launch (16 December 2026, UTC)

`perth` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
perth` (the share card: a CLEARWAY / MON - FRI / 7:30 AM - 9 AM sign, "from City of Perth open data") and `npm run build:llms`, with: its
pin and card on Oceania's map on /cities (the card's tags Perth CBD, Northbridge, East and West Perth, and its note, the City of Perth's own
streets, mostly the CBD), /perth/about and 6 street pages, a first visit in Perth opening it (one in Melbourne shown Oceania's maps),
Request a city knowing Perth by Australia or Western Australia and never answering for Perth, Scotland or Perth, Ontario
(api/_live-cities.js), app events from Perth counting, and the README's and /about's 66 cities.

## Build

`node scripts/cities/perth.mjs` (`--refresh` to fetch again; the bays, the OSM roads and localities cached in `private/cache/perth/`,
gitignored), `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/perth.pmtiles`, 5.2 MB, cut with `pmtiles extract` from planet
20261215 over basemap-city.mjs's region, z0 to 13), `node scripts/cities/city-page.mjs perth`, `node scripts/check-city.mjs perth <site>`.
Tests: `scripts/cities/perth.test.mjs` (the text, the fee words, a bay's use and rules, the fee areas, WA's holidays, Perth's clock and
r 303, the data), `lib/notify-core-au.test.mjs` (Perth's clearway pushes).
