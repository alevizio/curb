# Darwin

Built 16 December 2026 (UTC) (`scripts/cities/darwin.mjs` → `data/darwin/`), following [city-build.md](city-build.md), Perth's and the Gold
Coast's way of placing a City's bays on their kerb ([perth.md](perth.md), [gold-coast.md](gold-coast.md)) and their loading zones. CURB's sixth
city in Australia, its first in the Northern Territory (Australia/Darwin: ACST, UTC+9:30 all year, no daylight saving). **Public since 16
December 2026 (UTC)** (`scripts/cities/public.mjs`; owner, "Fix and recheck": data + licence + gates + Street View = publish). The first
Street View pass read 7 sides and 2 disagreed; the owner had both causes left out (the paid bays along the CBD's schools, the stretches
whose sign plate names another zone), and the second pass read the map's drawn sides again: 12 of 12 agree. It covers the City of Darwin's
CBD bays and says so. Every number below is in `data/darwin/report.json`. No people's names.

## Short version

- **345 kerb sides on 110 blocks** (271 blocks and pieces; 89 blocks cut where a zone begins or ends), from the City's CBD bays:
  - **Zone A**, 136 sides (4.0 km): $3.30 an hour Monday to Friday 8am to 5pm and $2.00 on Saturdays 8am to 2pm, 2 hours at most (the shared
    paid card: "$3.30 an hour · 2 hours max", "Zone A"; on a Saturday "$2.00 … Zone A · Saturday rate").
  - **Zone B**, 91 sides (2.7 km): $2.40 an hour, 3 hours at most, Monday to Friday 8am to 5pm.
  - **Zone C**, 85 sides (2.7 km): $2.00 an hour, $10.00 a day, Monday to Friday 8am to 5pm, no longest stay (its signs read "P" with no
    hours limit); the Esplanade's Zone C bays in the one PayStay polygon priced as Zone B show their hours without a price.
  - **1/4P**, 15 sides: free for 15 minutes at all times, public holidays too (the time limit kind, "Free for 15 min").
  - **Loading zones**, 18 sides: at all times (the data gives no hours: the stricter reading), 15 minutes for goods vehicles, Perth's words.
- **Holidays**: the City's own word, twice: "Public holidays are FREE all day" (City Parking Location Map) and every paid window "excludes
  public holidays" (Fees and Charges 2026/27). The paid zones stop on the NT's public holidays; a sign naming its days stops on them too
  (Australian Road Rules r 318(3), NT Traffic Regulations Schedule 3); 1/4P and the loading zones (no days) hold.
- **Left out, blank on the map**: motorcycle (159), bus (32), taxi (23), disability (29), permit and "other" bays; the 30 and 15 minute
  bays of Harry Chan Avenue (6: no hours); 16 Zone B bays in the two PayStay zones paid from 3:30pm only (Cavenagh and Lindsay Streets:
  another rule holds before, not in the data); 6 bays in an off-street car park's zone; centre parking. A blank kerb is not free.
- **Left out after Street View** (owner pick 2026-12-16, "Fix and recheck"): the paid bays of Lindsay and Smith Streets within 25 m of a
  school's grounds (OpenStreetMap amenity=school: St Mary's; 35 bays: a Kiss & Go no parking and a school crossing the data doesn't
  carry), and four stretches whose sign plate names another zone than their bays (49 bays: 39 Zone C bays on the Esplanade under a Zone B
  plate, Woods Street's 6 Zone B bays signed Zone C, two pairs of Zone B bays on the Esplanade under Zone C plates). The plates are the
  City's sign-plate assets (August 2026, no licence read): read only to leave bays out, nothing from them is published.
- **No yellow lines, no stopping zones or clearways**: the City publishes none. Its sweeping layers give a frequency only (monthly,
  bi-monthly), no days or bans: left out (not a parking rule).

## Sources

All read 16 December 2026 (UTC).

| Need | Source | Licence | Notes |
|---|---|---|---|
| Bays | [CBD Parking Spaces](https://www.arcgis.com/home/item.html?id=6f807097842e4ffa9fdd6639b7acaf31) ([layer](https://services6.arcgis.com/tVfesLETUHNU9Vna/arcgis/rest/services/CBD_Parking/FeatureServer/0)) | CC BY 4.0, City of Darwin | 2,037 closed outlines (polylines), one per bay, last edited 27 October 2025: Zone ("Zone A", "ZONE LOADING", "ZONE FREE SHORT TERM PARKING", …), Street. The layer the City's own parking map draws. "Layers may have features which have been removed, moved or updated" (CBD construction) |
| Zone hours | [PayStay Zones](https://www.arcgis.com/home/item.html?id=c0470bce519a4f718f79e304f937f430) ([layer](https://services6.arcgis.com/tVfesLETUHNU9Vna/arcgis/rest/services/PayStayZones_Darwin/FeatureServer/0)) | CC BY 4.0, City of Darwin | 96 polygons, edited 20 August 2026. TimeStart and TimeEnd mix whole hours ("8", "17") and HHMM ("1530", "1700", "630"): `psHour` reads both. Used only to leave out the two Zone B polygons paid "1530" to "17" and to mark the Zone C polygon priced as Zone B (80001800). Its prices ($2.50, $1.80, $1.30) are older than the City's: not used |
| Prices, hours, stays | [On-Street Parking Fees](https://www.darwin.nt.gov.au/resident-services/parking/on-street-parking-fees); [Fees and Charges 2026/27](https://www.darwin.nt.gov.au/sites/default/files/2026-09/Car%20Parking%202026-27%20Fees%20and%20Charges.pdf), "Metered on-street car parking within Darwin city centre" | City pages | Zone A $3.30 Mon-Fri 8-5 "(excludes public holidays)", $2.00 Sat 8-2 "2-hour limit", "Sundays and public holidays Free"; Zone B $2.40, Zone C $2.00, both 8-5 Mon-Fri "(excludes weekends and public holidays)"; "Maximum daily charge 10.00"; the fees page: A 2 hours, B 3 hours, C "All day (8.00am - 5.00pm)" (the Fees and Charges' disability table says "4P" for Zone C: the signs read "P") |
| Holidays (parking) | [City Parking Location Map](https://www.darwin.nt.gov.au/resident-services/parking/parking-zones/city-parking-location-map) | City page | "Public holidays are FREE all day"; "Parking is payable in Zone A on Saturdays from 8am to 2pm, Zone B & C are free" |
| 1/4P, loading zones, yellow lines | [Parking Zones](https://www.darwin.nt.gov.au/resident-services/parking/parking-zones), the on-street fees page | City pages | Loading zones "have 15 minute time limits", "for goods vehicles only"; 1/4P "free for 15 minutes, time restrictions apply at all times"; a yellow line $50 |
| Fines | [Traffic Regulations 1999](https://legislation.nt.gov.au/api/sitecore/Act/PDF?id=12230) (NT, as in force at 28 May 2026), reg 49 | Law | "Unless otherwise specified": a disability bay $135, "stopping where prohibited" $50, "other parking infringements" $40. A loading zone (r 179, a stopping rule) read as $50 |
| Holiday rule | [Australian Road Rules](https://legislation.nt.gov.au/api/sitecore/Act/PDF?id=12346) (Traffic Regulations Schedule 3), r 318(3); reg 81A (goods vehicles in loading zones) | Law | "If information on a traffic control device … indicates that it applies on a particular day of the week, the device does not have effect on a day that is a public holiday for the place unless information on the device states otherwise" |
| Holidays | [NT public and regional holidays](https://nt.gov.au/nt-public-holidays) | NT Government page | 2026 and 2027 typed by hand (read in Chrome: the site answers scripts with 403), the additional days among them; Picnic Day 3 August 2026, 2 August 2027. Left out: Christmas Eve's and New Year's Eve's 7pm-to-midnight part days (after every paid window) and the Darwin Show Day (a regional holiday, 24 July 2026, 23 July 2027, that no City page names: rules kept, the stricter reading) |
| Streets, localities | OpenStreetMap (Overpass) | ODbL (segments.json marked) | Every side is in Darwin City (admin level 9) |

Not used: the CBD Parking Spaces Polygon layer (2,041, September 2026: no licence on its item), the City's meter and sign-plate assets
("CBD Car Parking 2026", 178 points, August 2026: no licence read; used only to aim Street View), the sweeping layers. Contact for the data:
assets@darwin.nt.gov.au (not written to).

## How it was built

- **Bays**: each outline (a closed line) on the nearest block within 30 m that most of it lies along, favouring a block of its own street
  (the City's Street) and one its long side runs along (another street's only within 12 m), on the side most of its outline lies; centre
  parking (within 2 m of the centreline) left out. 2,007 of 2,029 placed.
- **A bay's use** (`bayOf`): its Zone; a Zone A, B or C bay inside a PayStay polygon whose hours aren't 8 to 17 is left out.
- **Rules** (`rulesOf`): paid windows flag 128 (their entry in `paid`: rate, longest stay, zone line), stopped by public holidays; 1/4P
  seven all-day rules, flag 512 | 1 (15 minutes); loading zones seven all-day rules, flag 32 | 1024 | 1 (15 minutes).
- **A side's rule** (Perth's way): a zone drawn where its bays run 12 m or more, joined across 10 m gaps, to the block's end within 10 m,
  all of it at 80%; on each piece of a block a side takes its strictest use covering half of it: a bay a car can't use (blank), a loading
  zone, Zone A, B, C, 1/4P. Zones A, B and C are uses of their own, so a side half A and half B is cut in two.

## Australian English

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`), with no city phrases (no clearways, so no `words_au`): "Metered parking", "8am", "public
holiday", the time limit kind's "Free for 15 min". Loading zones at all times read "Loading zone, any time" (the never kind, grey), its $50
and line. Pushes: none (paid and 1/4P sides take no alerts; loading zones at all times are the never kind): lib/notify-core.test.mjs BANS
lists Darwin, lib/notify-core-au.test.mjs reads its city (Australian, no tow, "8am" and "8:30am" on its clock). check-city's en-AU price
check takes a price with no longest stay (Zone C's "$2.00 an hour" runs straight into the card's hours).

## Street View

Read on 16 December 2026 (UTC) in Claude in Chrome (imagery August and September 2026). Darwin's kerbs carry few signs: a zone sign with
a green PayStay plate ("Zone Number 80001602") on a pole at a stretch's end, often with a "P Pay here" touch and go plate below; most are
aimed with the City's sign-plate assets. First pass (rows 1 to 7): 7 read, 5 agree (2 in part), **2 disagree**, both now left out with
their causes (above). Second pass (rows 8 to 15) after the fix. **The sides the map draws: 12 read, 12 agree** (5 of them in part: a zone
letter or hours too small, or Nov 2023 imagery); row 4's side is no longer drawn (in the Esplanade's left out stretch).

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Litchfield Street, northeast side, by Cavenagh Street (835320690-3431166084.9) | Zone A: $3.30 Mon to Fri 8am to 5pm, $2.00 Sat 8am to 2pm, 2 hours | PayStay "Zone Number 80001602" over "ZONE A, 2P 8-5, 2P 8-2" ← | Aug 2026 | Agrees |
| 2 | Mitchell Street, northeast side, Herbert Street (6410672080-7953083289) | Zone A, as above | "ZONE A 2P …, 2P …" ← beside "LOADING ZONE … 15 MINUTES …" → | Aug 2026 | Agrees (the loading zone sign points away from the side) |
| 3 | McLachlan Street, southeast side, Mitchell Street to Smith Street (8003182423-835320688.2) | Zone B: $2.40, Mon to Fri 8am to 5pm, 3 hours | PayStay plate over "3P 8-5", a "P Pay here" plate below | Aug 2026 | Agrees |
| 4 | Esplanade, southwest side, at Peel Street (6410672075-29591646.3) | Zone C: $2.00, Mon to Fri 8am to 5pm, no longest stay | PayStay plate over "P" with no hours number | Sep 2026 | Agrees in part (its zone letter and hours too small) |
| 5 | Shepherd Street, southeast side, Cavenagh Street to Woods Street (3728541902-29591804.2) | Loading zone, any time, 15 min | "LOADING ZONE", its lower lines faded white; LOADING painted on the bays | Aug 2026 | Agrees in part (its hours, if any, unreadable) |
| 6 | Lindsay Street, northwest side, Smith Street to Cavenagh Street (6410673313-29634789.3, .4) | Zone B, Mon to Fri 8am to 5pm, 3 hours | "KISS & GO ZONE / NO PARKING / 8:00-9:30am and 2:35-3:05pm" on the school's fence; a school crossing on Smith Street | Aug 2026 | **Disagrees**: no parking at school drop-off and pick-up, not in the data (the map the looser). Fixed: left out |
| 7 | Woods Street, southwest side, Lindsay Street to Shepherd Street (29591803-29591804.1) | Zone B: $2.40, 3 hours | A PayStay plate over "ZONE C, P, 8-5" ↔ (the City's plate asset there: Zone C) | Aug 2026 | **Disagrees**: signed Zone C, all day; the bays (October 2025) say Zone B (the map the stricter). Fixed: left out |
| 8 | Manton Street, northwest side (29591329-29591289.2) | Zone B: $2.40, Mon to Fri 8am to 5pm, 3 hours | PayStay plate over "PAY DISPLAY ZONE B, 3P, TICKET, 8:00-5:00 MON-FRI" ↔ | Aug 2026 | Agrees |
| 9 | Woods Street, northeast side, Manton Street (29591329-12666418171.2) | Zone C: $2.00, Mon to Fri 8am to 5pm, no longest stay | PayStay plate over "P" and its hours, no hours number | Nov 2023 | Agrees in part (its zone letter too small) |
| 10 | Shadforth Lane, southwest side, Nuttall Place to Peel Street (446187591-29591757.2) | Zone A, as row 1 | PayStay plate over "PAY DISPLAY TICKETS ZONE A, 2P 8:00-5:00 MON-FRI, 2P 8:00-2:00 SAT" → | Aug 2026 | Agrees |
| 11 | Woods Street, northeast side, Knuckey Street (545774408-29591504.2) | Zone B, as row 8 | "PAY DISPLAY ZONE B, 3P, TICKET, 8:00-5:00 MON-FRI" beside "LOADING ZONE … 15 MINUTES …" pointing away | Aug 2026 | Agrees |
| 12 | Gardiner Street, northwest side (29591290-29591375.2) | Zone B, as row 8 | PayStay plate over "PAY DISPLAY ZONE B, 3P, TICKET, 8:00-5:00 MON-FRI" | Aug 2026 | Agrees |
| 13 | Mitchell Street, northeast side, Knuckey Street (446187592-6410672080.1) | Zone A, as row 1 | "2P …, 2P …", its zone line too small | 2025 or 2026 | Agrees in part |
| 14 | Esplanade, south side, Herbert Street to Smith Street (29591643-29635838.2) | Zone C, as row 9 | PayStay plate over "P", no hours number | 2024 | Agrees in part |
| 15 | Harry Chan Avenue, northeast side (5215071483-3085427703.1) | Zone A, as row 1 | PayStay plate over "ZONE A, 2P …, 2P …" | Aug 2026 | Agrees |

Not counted, the imagery couldn't tell: Cavenagh Street's angle bays (Knuckey Street to Litchfield Street: no sign in reach), Knuckey Street's
southeast side (a sign edge on behind a tree), Searcy, Peel, Edmunds (a 2018 user pano), Bennett and Woods Streets (no sign in reach), the
pay meters themselves ("Pay by Phone", no zone legible). Elsewhere the City's sign-plate assets and the bays' zones agree at 120 of 124 plates
beside bays; the 4 that don't are Woods Street's (row 7) and three on the Esplanade.

## What the map can and cannot say

- It can say: the CBD's Zone A, B and C bays with their hours, prices and longest stays, Zone A's Saturday mornings, the free 1/4P bays, the
  loading zones, the NT's public holidays as the City reads them (free), Darwin's clock.
- It cannot say (yet): school zones and Kiss & Go zones (no data), yellow lines and no stopping zones (no data), a zone changed since
  October 2025, the loading zones' hours (none in the data), off-street car parks, Cullen Bay and the Waterfront, temporary signs and events.

## Open questions

For the owner (answered 16 December 2026, "Fix and recheck"): school kerbs left out; the sign-plate assets used only to leave out the
four stretches whose plate names another zone; loading zones kept at all times. Still open: Zone C's longest stay (the Fees and Charges'
"4P" against the signs' "P": none kept), the Darwin Show Day (kept paid).

For the City (not written to): whether the bays layer is current (Woods Street, the Esplanade); school zone and Kiss & Go hours; loading
zone hours; whether the Darwin Show Day is free; the sign-plate assets' licence.

## Launch (16 December 2026, UTC)

`darwin` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
darwin` (the share card: a 2P / MON - FRI / 8 AM - 5 PM sign, "$3.30 an hour to 5pm", "from City of Darwin open data") and `npm run
build:llms`, with: its pin and card on Oceania's map on /cities (the card's tag Darwin CBD and its note, the City's CBD bays), /darwin/about
and 1 street page, the sitemaps, a first visit in Darwin opening it, Request a city knowing Darwin by Australia or the Northern Territory and
never answering for Darwin, Minnesota or California (api/_live-cities.js), app events from it counting, and the README's and /about's 69
cities.

## Build

`node scripts/cities/darwin.mjs` (`--refresh` to fetch again; the City's layers, their metadata (the licence is checked on every run) and the
OSM roads and localities cached in `private/cache/darwin/`, gitignored), `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/darwin.pmtiles`, 1.3 MB, cut with `pmtiles extract` from planet 20261215 over basemap-city.mjs's region, z0 to 13), `node
scripts/cities/city-page.mjs darwin`, `node scripts/check-city.mjs darwin <site>`. Tests: `scripts/cities/darwin.test.mjs` (a bay's zone,
PayStay's time fields, the zones' rules and prices, 1/4P and loading zones, the NT's holidays, Darwin's clock, the data),
`lib/notify-core-au.test.mjs` (Darwin's city).
