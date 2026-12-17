# The Gold Coast

Built 16 December 2026 (UTC) (`scripts/cities/gold-coast.mjs` → `data/gold-coast/`), following [city-build.md](city-build.md), Perth's way
of placing a City's bays on their kerb ([perth.md](perth.md)) and Brisbane's Queensland ([brisbane.md](brisbane.md)): its holidays, s
318(3) and Australian English. CURB's fourth city in Australia, its second in Queensland (Australia/Brisbane: UTC+10 all year). **Public since 16 December 2026 (UTC)**
(`scripts/cities/public.mjs`; owner: data + licence + gates + Street View = publish). It covers
the City of Gold Coast's parking bays, and says so. Every number below is in `data/gold-coast/report.json`. No people's names.

## Short version

- **1,239 kerb sides on 858 blocks** (1,039 blocks and pieces; 767 blocks cut where a rule begins or ends), from the City's bays:
  - **Time limited**, 694 sides (22.3 km): free up to the sign's limit in its hours, the time limit kind ("Free for 3 hours / Until
    2pm", the cerulean, "3 hours max"); 27 of them only at weekends and on public holidays ("3P 9AM-5PM SAT, SUN & PUBLIC HOLS"), 12 Main
    Beach sides only on the Gold Coast 500's three days in October 2027, and 32 bays the Traffic Areas' limits reach.
  - **Metered**, 342 sides (9.4 km): the shared paid card with the City's fees by area, "$6.20 to $9.40 an hour · 4 hours max" in
    Surfers Paradise, "$4.20 to $6.40" in Southport (Monday to Saturday 9am to 5pm, $10.50 all day), Broadbeach by street ($2.30 to
    $5.50), Bundall $3.20; Burleigh Heads' meters with their hours and longest stay, no price (its page names none today).
  - **Metered, then time limited**, 13 sides: Southport's "4P METER 9AM-5PM MON-SAT AND 1P TIMED 9AM-5PM SUN", the page's shared view.
  - **Loading zones**, 190 sides (3.4 km), 143 of them at all times ("LOADING ZONE ALL VEHICLES 20 MIN MAX": "Loading zone, any time",
    grey): Perth's words, "Loading zone / Until 5pm", "loading zone, 20 min for vehicles loading", a $138 fine.
- **No clearways, no stopping zones or yellow lines**: the City publishes none (and the Gold Coast Highway's clearways are the state's).
  A blank kerb is not in the data, not free; the about page, the data notes and the FAQ say so.
- **Left out, blank on the map**: off-street car parks (bays inside the City's PARKING_OFFSTREET areas, inside an OpenStreetMap car park,
  or on a car park's "street": 13,207 of 24,299), unrestricted bays outside a Traffic Area (free, not drawn: Perth's way), disability,
  bus, taxi, motorcycle, EV, permit, trailer and staff bays, school day, market day and event day signs, passenger (2 minute) loading
  zones and those that are a taxi or bus zone at other hours, timed no stopping ("NSAT"), and Hedges Avenue's "P" signs (below). A
  single bay of one rule among others (under 12 m) takes its neighbours' rule.
- **Holidays**: Queensland's public holidays as Brisbane's, without the Ekka (Brisbane's show day), with the **Gold Coast Show** (Friday
  28 August 2026, Friday 27 August 2027: qld.gov.au's show holidays, "Show (public) holidays", for the City of Gold Coast). Road Rules s
  318(3): a sign naming its days stops on public holidays unless it names them. Kept in force on them, the stricter reading where the
  City's own pages say so (owner, 2026-12-15: an uncertain holiday stays in force): **meters** in Southport, Surfers Paradise, Broadbeach,
  Burleigh Heads and Bundall ("including public holidays, excluding Anzac Day": Anzac Day kept paid, the line says the City's exception)
  and **time limits** in Surfers Paradise, Broadbeach and Burleigh Heads ("normal parking charges and time-limit measures apply on public
  holidays"). A Traffic Area's own limit stops on them ("no time limits on weekends and public holidays", its pages).
- **Street View: 10 sides read, 9 agree, 1 disagreed and is now left out** (Hedges Avenue, the map stricter than the sign).

## Sources

All read 16 December 2026 (UTC).

| Need | Source | Licence | Notes |
|---|---|---|---|
| Bays | [Parking Bays](https://www.arcgis.com/home/item.html?id=545a3e2bd27341faaa262caa62b34c09) (the admin view, [layer](https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/Parking_Bays_view/FeatureServer/0); the hub copy holds the same 24,299) | CC BY 4.0, City of Gold Coast (the hub copy says CC BY 3.0) | One polygon per bay, last edited 6 December 2026: PARKING_TYPE ("2 HOUR TIMED", "ALL DAY PAID", "LOADING ZONE", "UNRESTRICTED"), DESCRIPTION, the sign's text in 955 variants (2,934 empty), STREET_NAME, SUBURB. PARKING_LOCATION is empty on every bay |
| Off-street areas | [Parking Area](https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/Parking_Area_view/FeatureServer/0) | CC BY 4.0, City of Gold Coast | 2,829 polygons, CLASS PARKING_ONSTREET (1,999) or PARKING_OFFSTREET (830); most kerbside bays lie in neither, so only the off-street class is used, to drop bays |
| Traffic Areas | [Traffic_Area](https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services/Traffic_Area/FeatureServer/0) | CC BY 3.0, City of Gold Coast | 11 polygons with PARKING_INTERVAL ("3P 9-5 MF"); their rules from the City's [Traffic areas](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas) pages |
| Signs | [PARKING_SIGNS](https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services/PARKING_SIGNS/FeatureServer/0) | CC BY 3.0 | 8,655 points; not in the build, used to aim Street View |
| Fees | [Metered parking](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Metered-parking) and the area pages: [Southport](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Southport-parking), [Surfers Paradise](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Surfers-Paradise-parking), [Broadbeach](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Broadbeach-parking), [Bundall & Chevron Island](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Bundall-Chevron-Island-parking) | City pages | Southport 0-2 h $4.20 an hour, 2-4 h $6.40, all day $10.50, Mon-Sat 9-5; Surfers Paradise $6.20 then $9.40, Mon-Sun 9-7 "including public holidays, excluding Anzac Day"; Broadbeach's table by street and time of day; Bundall $3.20 (Crombie Avenue's east end and Ouyan Street "or maximum of $8.40 daily", typed under Bundall though their suburb is Surfers Paradise). The [Burleigh Heads page](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Burleigh-Heads-parking) now only says the Mermaid Beach to Burleigh Heads Traffic Area is postponed: no fee. The layer's 2019 tariff table is not used |
| Fines | [Subordinate Local Law No. 2.1 (Regulated Parking) 2006](https://www.goldcoast.qld.gov.au/files/sharedassets/public/v/3/pdfs/local-laws/ll-2-sub-reg-pkg-consolidated_.pdf), schedule 3 (consolidated 29 July 2025); [Penalty units](https://www.goldcoast.qld.gov.au/Services/Report-pay-apply/Appeal-an-infringement-notice/Penalty-units) | Law; City page | Not paying or overstaying (TORUM Act s 106(1)(a), (b); Road Rules s 205(1)(a)) 0.67 units = $115; a loading zone (s 179) 0.8 = $138; no stopping 1.25 = $215 (not on the map); $172.70 a unit from 1 July 2026, "we round the amount down to the nearest dollar" |
| Holiday rule | [Road Rules Regulation 2009](https://www.legislation.qld.gov.au/view/whole/html/inforce/current/sl-2009-0194) s 318(3); the City's [Safe & legal parking](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Safe-legal-parking) and Metered parking pages | Law; City pages | Quoted above. Safe & legal parking: "On public holidays, time-limited parking applies unless signed otherwise ... Normal parking fees apply on public holidays, excluding ANZAC Day" |
| Holidays | [qld.gov.au public holidays](https://www.qld.gov.au/recreation/travel/holidays/public) and [show holidays](https://www.qld.gov.au/recreation/travel/holidays/show) | Queensland Government pages | Brisbane's list (brisbane.mjs holidaysOf) without the Ekka; the Gold Coast Show 28 August 2026 and 27 August 2027; Christmas Eve's part day left out |
| Event days | [Main Beach event day parking](https://www.goldcoast.qld.gov.au/Services/Roads-transport-parking/Parking/Traffic-areas/Main-Beach-event-day-parking); [the 2027 Supercars calendar](https://www.supercars.com/calendar) | City page; organiser's page | "two-hour Traffic Area (2P) on signed event days", activated "In October of each year" for the Gold Coast 500; the organiser lists "22 - 24 Oct, 2027 Boost Mobile Gold Coast 500, Surfers Paradise, QLD" (read in Chrome: supercars.com answers scripts with 403). Neither gives hours: all day, the stricter reading |
| Streets, car parks | OpenStreetMap (Overpass, its z node: the main instance was at capacity), roads and `amenity=parking` outlines in 14 tiles of 0.1° | ODbL (segments.json marked) | |

Contact for the data: the City's open data hub names its custodian, the Manager Transport and Traffic; its contact email is an unfilled
template (not written to).

## How it was built

- **Bays**: off-street ones dropped (above); each bay on the nearest block within 30 m that most of it lies along, favouring a block of
  its own street (STREET_NAME) and one its long side runs along (another street's only within 12 m), on the side most of its outline lies;
  centre parking (within 2 m of the centreline) left out. 10,503 bays placed.
- **The sign's text** (`windowsOf`): a clause at each limit ("1/4P 9AM - 5PM AND 2P 5PM - 10PM (EVERY DAY)"); days before the first time
  go with the times after them ("MON-FRI 9AM-5PM SAT 9AM-12PM"), days after it with the times before them ("9AM-5PM MON-FRI, 9AM-12PM
  SAT", "7-9AM & 2-4PM MON-FRI"); times with no days every day; a limit with no times all day ("4P", "1/4P At any time"); "PUBLIC
  HOLS" and "INCLUDING PUBLIC HOLIDAYS" mark a clause as holding on them. The type gives the limit where the text gives only hours ("9am -
  5pm Mon - Sat" on a 2 HOUR TIMED bay) and the fee where it says neither METER nor TIMED. A word it doesn't read leaves the bay out.
- **Loading zones** (`loadingOf`): their time on the sign, else 20 minutes (30 for a commercial one: Safe & legal parking); no hours, at all
  times; a 2 minute one (passengers) left out. The City's typos read ("COMERCIAL", "VEIHCLES", "LODING ZONNE").
- **Traffic Areas**: an unrestricted bay with no sign of its own ("No Sign", none, "Unrestricted") inside one takes its limit: Central and
  Bundall/Chevron Island 3 hours, Southport, Varsity Lakes and the Health and Knowledge Precinct 2 hours, 9am to 5pm Monday to Friday;
  Southern 4 hours 9 to 5 every day, holidays too. A "P" or "NO LIMIT" sign holds over it. Left out: Mermaid Beach to Burleigh Heads (the
  Council postponed it on 22 October 2026: "The proposed traffic area will not be introduced at this time"; its polygon is still in the
  layer), Robina and Carrara stadiums and Mudgeeraba Showground (owner: no stadium game days). Main Beach's (event days only) on the Gold
  Coast 500's dates: rules on a list of dates, `gc500`, 157 bays.
- **Rules**: paid windows flag 128 (their area's fee at rule[7]), time limits 512 (their limit), loading zones 32 | 1024 (their limit);
  flag 1 as above; a window naming public holidays but only some days takes the holidays on the other days as a list of dates (`hol12345`,
  the weekday holidays for "SAT, SUN & PUBLIC HOLS"). A side's rule as Perth's (12 m or more, gaps of 10 m, the block at 80%), strictest
  first on each piece: a bay a car can't use (blank), a loading zone, paid, paid then time limited, a time limit.

## Australian English

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`), with no city phrases: the Gold Coast has no clearways, so no `words_au` ("No parking"
never shows: its only no parking windows are loading zones, worded by the page as Perth's). Its fine is the commonest, $115; `kindFines`
paid and disc $115, loading $138; `tow: 'no'`. Pushes: "Chalk Street (North side): loading zone 9am to 5pm. Move your car before then."
(lib/notify-core-au.test.mjs). check-city's Australian block reads a metered side on a Wednesday at 10am where a city has no clearway or
no stopping side (its `words_au.ban` and `kindFines.nostop` name which it needs), and takes a rate span ("$4.20 to $6.40").

## Street View

Read on 16 December 2026 (UTC) in Claude in Chrome, aimed at the City's own sign points on the side (gc-signs, scratch). 10 sides.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | The Esplanade (Northcliffe Terrace), west side, Laycock to Trickett Street, Surfers Paradise (1901769923-1901769905) | 4 hours, $6.20 to $9.40, every day 9am to 7pm | "4P METER 9-7", a pay station | Mar 2026 | Agrees |
| 2 | Railway Street, north-west side, Norman to Scarborough Street, Southport (291704760-291704761.3) | Metered all day, $4.20 to $6.40, $10.50 all day, Mon to Sat 9am to 5pm | "P METER 9-5 MON-SAT" | Jun 2025 | Agrees |
| 3 | Marine Parade, south-east side, Ward Street to Snapper Rocks Road, Coolangatta (26355175-26355184.5) | 3 hours, 9am to 5pm, Saturday, Sunday and public holidays | "1/4P ←" beside "3P 9-5" over three lines of small print, the length "SAT, SUN & PUBLIC HOLS" takes | Jul 2025 | Agrees (the days' small print not legible) |
| 4 | Griffith Street, north side, Coolangatta (287473436-1915116454.2) | 1 hour, 9am to 5pm, every day | "1P ANGLE 9-5 →" beside "LOADING ZONE ALL VEHICLES 20 MINS MAX 9-5 ←" | Jul 2025 | Agrees |
| 5 | Chalk Street, north side, Coolangatta (11292949631-287473512.8) | Loading zone Mon to Sun 9am to 5pm, 20 min | "LOADING ZONE COMMERCIAL VEH 20 MINUTE 9-5 MON-SUN" | Jul 2025 | Agrees |
| 6 | Goodwin Terrace, north side, Burleigh Heads (175457968-7308352623.1) | 3 hours, metered, every day 7am to 7pm, no price | "3P METER 7-7", EasyPark ↔ | Aug 2025 | Agrees |
| 7 | Elizabeth Avenue, north side, Broadbeach (9671173671-3196417635.1) | 3 hours free, every day 9am to 7pm | "3P 9-7 ↔" | Jun 2025 | Agrees (the City's Broadbeach table says 2 hours: the sign, the bays and the map say 3) |
| 8 | Young Street, south-east side, Davison Lane to Scarborough Street, Southport (3825929681-1886501747.1) | 4 hours, $4.20 to $6.40, Mon to Sat 9am to 5pm; free for 1 hour Sunday 9am to 5pm | "4P ... ←" over "1P ... ←" (their small print washed out); in 2020 "1P METER 9-5 MON-SAT" | Jan 2025 | Agrees (its small print washed out) |
| 9 | Scarborough Street, south-west side, Nind Street to Figtree Lane, Southport (6804594848-6644647404.1) | Loading zone any time, 20 min | "TAXI ZONE ←" beside "LOADING ZONE ALL VEHICLES 20 MIN MAX →" | Jan 2025 | Agrees |
| 10 | Hedges Avenue, east side, Mermaid Beach (573249963-9358036776) | First build: 3 hours, 9am to 5pm, Mon to Fri (bays typed 3 HOUR TIMED, "P PARALLEL PARKING - CENTRAL TRAFFIC AREA - 9AM-5PM MON-FRI") | "P PARALLEL PARKING NO LIMIT ↔" over a no stopping plate; the City's sign points there say "P NO LIMIT" | Jul 2025 | Disagrees, the map stricter than the sign. Fixed: a "P" sign typed with a Traffic Area's limit is left out (21 bays) |

Not counted: Seventh Avenue in Palm Beach (sign backs only, then a user photosphere), Surfers Paradise Boulevard (a bus stop and a sign
too far to read), Queensland Avenue in Broadbeach (a disability sign edge on, no other in reach), Hanlan Street (no sign in reach).
Evidence: `curb-next-cities/shots/gold-coast-sv-01-esplanade-paid.jpg` to `gold-coast-sv-10-hedges-no-limit.jpg`; the page's sheets:
`gold-coast-time-limited-elizabeth-avenue.png`, `gold-coast-paid-the-esplanade.png`, `gold-coast-weekend-limit-marine-parade.png`.

## Event notices from QLDTraffic (17 December 2026)

Brisbane's, the same function and line ([brisbane.md](brisbane.md#event-notices-from-qldtraffic-17-december-2026)):
`/api/qld-events?city=gold-coast` with `QLDTRAFFIC_API_KEY`, one amber line on a street's card while a special event, a closure or a
notice that mentions parking within 40 m of it is on or starts within 3 days in Queensland time, its details in the event's own words with
TMR's credit, and the credit on the about page's sources with the licence linked. The fixture's street festival on Surfers Paradise
Boulevard reads "Special event · Sat 19 Dec, 4pm to 11:30pm · parking restrictions" (`qld-event-gold-coast-line.png`,
`qld-event-gold-coast-details.png`); Southport's 2018 roadworks notice on North Street falls on no street of the map.

## What the map can and cannot say

- It can say: the City's metered bays with their area's fee and longest stay, its time limits (the weekend ones and the Traffic Areas'
  among them), its loading zones, Main Beach's limit on the Gold Coast 500's days, Queensland's public holidays and the Gold Coast Show as
  s 318(3) and the City's pages read.
- It cannot say (yet): clearways, no stopping signs and yellow lines (no data), unrestricted kerbs (free, not drawn), off-street car
  parks, school, market and event day signs, passenger and taxi zones, permit zones, timed no stopping, stadium event days (only
  QLDTraffic's notices, on a street's card: above), Anzac Day's free meters, temporary signs.

## Open questions

For the owner:
1. **Unrestricted bays** (1,981 placed): free, not drawn, as Perth's. Draw them as free sides (green, "Free parking")?
2. **Anzac Day**: meters are kept paid on it (the City says not, in Surfers Paradise, Broadbeach, Bundall and Southport); the paid line
   says so. A per-holiday exception would need a new holiday rule.
3. **Main Beach on event days**: all day on 22 to 24 October 2027, the City's and the organiser's pages giving no hours (2026's
   resident page, by search summary only, said 9am to 5pm). Type the hours when the organiser's 2027 resident page is out.

For the City (not written to): which licence applies (CC BY 4.0 on the admin view, CC BY 3.0 on the hub); whether "P PARALLEL PARKING -
CENTRAL TRAFFIC AREA - 9AM-5PM MON-FRI" (Hedges Avenue) is a 3 hour bay or no limit; the Mermaid Beach to Burleigh Heads Traffic Area still
in the layer after its postponement; a clearway and no stopping layer.

## Launch (16 December 2026, UTC)

`gold-coast` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s
order (configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node
scripts/cities/og-city.mjs gold-coast` (the share card: a cerulean 3P / MON - FRI / 9 AM - 5 PM sign, "Free for 3 hours", "from City of
Gold Coast open data") and `npm run build:llms`, with: its pin and card on Oceania's map on /cities (the card's tags Surfers Paradise,
Southport, Broadbeach, Burleigh Heads and Coolangatta, and its note, the City's parking bays), /gold-coast/about and 22 street pages, the
sitemaps, a first visit on the Gold Coast opening it and one in Brisbane still opening Brisbane (their boxes don't meet), Request a city
knowing the Gold Coast by Australia or Queensland and never answering for Chicago's or Long Island's Gold Coast (api/_live-cities.js),
app events from it counting, and the README's and /about's 67 cities.

## Build

`node scripts/cities/gold-coast.mjs` (`--refresh` to fetch again; the City's layers and the OSM tiles cached in `private/cache/gold-coast/`,
gitignored), `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/gold-coast.pmtiles`, 3.7 MB, cut with `pmtiles extract` from
planet 20261215 over basemap-city.mjs's region, z0 to 13), `node scripts/cities/city-page.mjs gold-coast`, `node scripts/check-city.mjs
gold-coast <site>`. Tests: `scripts/cities/gold-coast.test.mjs` (the text, loading zones, the rules and holidays, the Traffic Areas and the
Gold Coast 500, the fees, the clock, the data), `lib/notify-core-au.test.mjs` (a loading zone's pushes).
