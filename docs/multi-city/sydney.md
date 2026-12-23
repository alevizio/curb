# Sydney

Built 15 December 2026 (`scripts/cities/sydney.mjs` → `data/sydney/`), **public since 15 December 2026** (`scripts/cities/public.mjs`; owner: data + licence + gates = publish), following [city-build.md](city-build.md) and Brisbane's
Australian English ([brisbane.md](brisbane.md)). CURB's second city in Australia and its first with southern hemisphere daylight saving
(Australia/Sydney: the first Sunday of October to the first Sunday of April). It covers parts of Sydney, and says so: Waverley (Bondi,
Bronte, Bondi Junction), the Chatswood CBD and the New Year's Eve clearways outside the CBD. Every number below is in
`data/sydney/report.json`. No people's names.

## Short version

- **2,032 kerb sides on 1,119 blocks** (1,440 blocks and pieces):
  - **Waverley, 1,701 sides** (Waverley Council's kerb data, about 2021): 472 time limited ("2P 8am-10pm permit holders excepted area
    8"), 137 metered (their longest stay, no price), 1,126 unrestricted, the no stopping kerbs and one clearway.
  - **Chatswood CBD, 108 sides** (Willoughby Council's sign survey, May 2026): time limits, meters, no stopping, Pacific Highway's
    clearways and **8 street sweeping sides** ("No Parking 4:30a - 6:30a W, Street Sweeping", the only sweeping bans found in Sydney).
  - **New Year's Eve, 213 sides; Australia Day, 10**: special event clearways typed from Transport for NSW's pages (159 and 2 until
    the fix of 23 December 2026, below).
- **Left out: the main roads' clearways.** Transport for NSW's NSW Clearways file (CC BY 4.0, 15,522 lines) is "current as of 2018".
  Street View read 8 of its clearway sides and 2 disagreed: Cleveland Street's north side is signed 6am to 7pm every day, Epping Road's
  north side 6am to 7pm on weekdays and 9am to 6pm on weekends and public holidays, where the file has the peaks only. Waverley's own
  signs show Old South Head Road extended the same way. Owner pick 2026-12-15 ("A"): Sydney without the file, and without the 2016 CBD
  loading zones, until Transport for NSW refreshes it. The page, its title, its about page and its /cities card say so.
  Transport for NSW answered 2026-12-18: the clearway, transit lane and bus lane data became three datasets in 2026 and are being
  aligned to the road network and checked against a field audit of every sign and marking; updated layers on the Open Data Hub by mid
  2027, and the old file should not be used in any system. Its corridors team could not speak to the event clearway layers (their
  licence is still unknown, so CURB keeps typing events from the pages) or to Waverley's kerbs (Waverley Council's to answer).
  Asked who could, its Open Data Program answered 2026-12-20 that it can't help with either and pointed to Waverley Council.
- **Street View**: 10 Waverley and Chatswood sides read, 9 agree; the tenth (Pacific Highway, a clearway the survey inferred) led to the
  fix below.
- **Every side says where its rules come from and how old they are** ("From Waverley Council's kerb data, about 2021: the sign on the
  street wins."), city.json `srcAfterpass` by each side's sources (segments.json `d[3]`).

## Sources

All read 15 December 2026.

| Need | Source | Licence | Notes |
|---|---|---|---|
| Waverley's kerbs | [Waverley Council Data](https://opendata.transport.nsw.gov.au/data/dataset/waverley-council-data), on street car parking v2 | CC BY 4.0 (TfNSW Open Data Hub) | 9,996 kerb lines (MGA zone 56) with street, cross streets, side and the sign's text; 2,373 with a rule. Documentation dated May 2021 |
| Chatswood's signs | [Willoughby Street Parking Signs](https://opendata.transport.nsw.gov.au/data/dataset/willoughby-street-parking-signs) | CC BY 4.0 (TfNSW Open Data Hub) | 1,178 poles, up to four faces each with category, arrow and description; CSV of 12 May 2026 |
| New Year's Eve clearways | [transportnsw.info's New Year's Eve 2026 page](https://transportnsw.info/events/2026/12/sydney-new-years-eve-2026) and the Live Traffic NSW entries it links | Transport for NSW pages, typed by hand | Never the event ArcGIS layers (no licence stated) |
| Australia Day clearways | [Live Traffic NSW, "Australia Day in Sydney"](https://www.livetraffic.com/incident-details/294699) | the same | |
| Streets, suburbs | OpenStreetMap (Overpass): roads in four tiles over the inner city, the eastern suburbs and the lower north shore; `place=suburb` nodes | ODbL (segments.json marked) | |
| Holidays | [nsw.gov.au public holidays](https://www.nsw.gov.au/about-nsw/public-holidays) | NSW Government page | 2026 and 2027 typed from the page; the Bank Holiday "is not a declared public holiday": left out |
| Fines | [Revenue NSW penalty notice data 2026-27](https://www.revenue.nsw.gov.au/help-centre/resources-library/statistics) | | r 176(1) clearway and r 167 no stopping $339, r 168(1) no parking, r 205 overstay and r 207(2) unpaid meter $144, r 179(1) loading zone $241 |
| Towing | [NSW Government: if your car gets towed](https://www.nsw.gov.au/driving-boating-and-transport/demerits-penalties-and-offences/offences/if-your-car-gets-towed/what-to-do) | | "moved to a nearby parking space"; "The tow-away charge is $251. This does not change with distance." |
| Holiday rule | [North Sydney Council](https://www.northsydney.nsw.gov.au/parking-meters/parking-meters-public-holidays) | | restrictions apply on public holidays when a sign names no days or says "and public holidays" |

Not used: the City of Sydney's meters (its layer is "All rights reserved ... may not be copied, harvested"), its rate zones (CC BY
4.0, still 2025-26 prices), the ArcGIS "Bus Route Map - Clearways" copy of the clearways (forbids third-party use).

## How it was built

- **Waverley**: each kerb line's 5 m pieces on the nearest block of its street within 25 m, on the side it lies (the Council's own
  side word agrees on 27,210 pieces of 27,642). The sign's text read as rules (`waverleyRule`): a time limit (flag 512, the time limit
  kind: "Free for 2 hours / Until 2pm", the card "2 hours max · Mon to Sun, 8am to 10pm · Permit holders excepted: Area 8"), a meter
  (flag 128, its longest stay; Waverley's 2021 fees are not shown), no stopping at any time, unrestricted, its one clearway. Left out,
  with a reason each in the report: bus, loading, truck, taxi and mail zones, reserved kerbs (car share, motorbikes, mobility, police),
  timed no stopping or no parking, school days, seasons, a kerb paid at some hours and only time limited at others.
- **Chatswood**: each pole on the nearest block within 22 m, on the side it stands; each face's rule runs the way its arrow points
  (`signRuns`: between two of its signs in a row whose arrows face each other, a start, repeaters and an end; to a corner within 30 m).
  A sign faces the road, so on a block's left side its left arrow points back along the block: the sweeping zones' start and end signs on
  Victoria Avenue point into their zones that way, as Street View shows. A clearway the survey marks "Inferred" takes the hours its
  street's read clearway signs give (Pacific Highway's "6:00a - 7:00p M-F; 9:00a - 6:00p Sa-Su inc. Public Holidays"): Street View at
  754 Pacific Highway shows that sign where the survey inferred 3 to 7pm. Sweeping zones are drawn from 10 m (they run 20 to 50 m between
  their signs); every other rule from 25 m.
- **Event clearways** (`EVENTS`): only where the page names a street and its stretch: Falcon Street and Military Road from the Pacific
  Highway to Spit Road, both sides, 3pm 31 December to 3am 1 January; Victoria Road's western side from The Crescent to Westbourne Street,
  2pm to 2am; Caledonian Road both sides, 8am to 2am; The Strand's western side between Oaks Avenue and Dee Why Parade and Brook Street's
  eastern side between Dolphin and Alfreda streets, 12pm to 10:30pm; Olympic Drive between Broughton Street and Alfred Street South on
  Australia Day, 9:30am to 1pm. Each entry keeps its page's sentence, checked against the page. A stretch is its street's blocks along
  it from one junction to the other (`alongStreet`), however the street bends: each carriageway of a divided road from its own junction
  node, never a ramp (a `_link` road has no kerb), and Falcon Street and Military Road as one route, as the page names them. A window is a
  rule on listed dates that runs whatever the day (flag 1 | 2 | 32: a car is towed, residents and permit holders too); one across
  midnight is one window. On a divided road only each carriageway's kerb takes it. Left out: "sections of" streets (North Sydney, Mosman, Manly, Coogee, Hunters Hill,
  Dover Heights, Potts Point, Darling Point) and the CBD's and Pyrmont's "most roads", whose stretches are on the PDF maps only.
- **A side's rule**: on each piece of a block a side takes its strictest rule covering half of it (no stopping, a clearway, a sweep, a
  meter, a time limit, unrestricted); a Chatswood kerb metered 8:30am to 3pm and a clearway from 3pm shows the clearway.
- **Holidays**: a sign that names days doesn't apply on a public holiday unless it says so; one naming none applies every day (flag 1).
  Hours that name public holidays ("9:00a - 6:00p Sa-Su inc. Public Holidays") run on them, on a weekday one as rules on the dates in
  segments.json `dates.ph`.
- **Suburbs**: the nearest OSM suburb within 3 km of a kerb; the welcome card shows the 24 with most kerb.

## Australian English

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`), with Sydney's own words: "Clearway" for its no parking windows, which are all clearways
(the event ones, Chatswood's and Waverley's signed ones; flag 2 | 32), through city.json `words_au.phrases` and `words_au.ban` (the
pushes: "Clearway from 3pm tomorrow", "Military Road (Northeast side): clearway 3pm to 3am, tow away."). Its sweeping bans are sweeps
("Sweeping now", "Street cleaning at 4:30am"), and none of Sydney's own sentences says "no parking", so no phrase makes one a clearway
(sydney.test.mjs). Shared edits, each only on a page whose city.json asks for it (other pages byte for byte as before, but for the
script versions): a side's sources and their lines (lib/city.js `row.src`, city-page.mjs `srcAfterpass`), a sweeping side's own fine and
line (`kindFines.sweep`, `sweepAfterpass`), a city's own title and /cities card tags and note (public.mjs `words.title`, city-pages.mjs
`covers`, `cardNote`); check-city.mjs reads a paid side with no price and an en-AU city whose clearways start at 6am.

## Street View

Read on 15 December 2026 in Claude in Chrome, looking up each kerb from upstream of its traffic (Australian signs face the road and
oncoming traffic).

| # | Side | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Rawson Avenue, east side, Queens Park | 2P 8am to 6pm Mon to Sat, Areas 21 and 22 | "2P 8AM-6PM MON-SAT" with its permit plate | Sep 2024 | Agrees |
| 2 | Bronte Road, south-west side, Bondi Junction | Metered ½P 8am to 12pm, 2P 12pm to 6pm | "½P 8-12, 2P 12-6" at a meter | Sep 2024 | Agrees |
| 3 | Edmund Street, east side, Queens Park | 2P 8am to 10pm Mon to Fri, 8am to 6pm Sat, Area 25 | "2P 8AM-10PM MON-FRI, 8AM-6PM SAT, PERMIT HOLDERS EXCEPTED AREA 25" | Apr 2023 | Agrees |
| 4 | Grafton Street, south side, Bondi Junction | Metered ½P 8am to 12pm, 2P 12pm to 6pm, Area 22 | "½P 8-12, 2P 12-6" and a meter | Sep 2026 | Agrees |
| 5 | Ruthven Street, east side, Queens Park | 2P 8am to 6pm Mon to Sat, Area 22 | "2P 8-6" (its days too small) | Sep 2024 | Agrees |
| 6 | Hastings Parade, north side, North Bondi | 2P 8am to 10pm, Area 8 | "2P 8AM-10PM PERMIT HOLDERS EXCEPTED AREA 8" | Jul 2024 | Agrees |
| 7 | Victoria Avenue, north side, Chatswood | Street sweeping Wed 4:30 to 6:30am | No parking "4:30-6:30" with two lines below (too blurry) | Jul 2021 | Agrees |
| 8 | McIntosh Street, north side, Chatswood | Metered 1 hour, 8:30am to 6pm Mon to Fri, to 4:30pm Sat | "1P 8½-6, 8½-4½" | Jul 2024 | Agrees |
| 9 | Olga Street, east side, Chatswood | 2P 8:30am to 6pm Mon to Fri, Area 21 | "2P 8½-6" (the rest too small) | Jul 2024 | Agrees |
| 10 | Pacific Highway, north-west side, Chatswood | Clearway (the survey: "3:00p - 7:00p M-F, Inferred") | "CLEARWAY 6AM-7PM MON-FRI, 9AM-6PM SAT-SUN & PUBLIC HOLS" | Aug 2024 | Disagreed: fixed (inferred clearways take the street's read signs) |

Transport for NSW's 2018 clearways, before they were left out: King Street, Oxford Street, Botany Road, Parramatta Road, Military Road
and Dobroyd Parade ("AT ALL TIMES") agree; Cleveland Street and Epping Road disagree (above). Their public holiday flag said King Street's
and Oxford Street's run on public holidays where their signs say Mon to Fri only. Not readable: South Dowling Street, New South Head
Road, Canterbury Road and Stoney Creek Road (yellow extended clearway plates too small), Liverpool Road, Victoria Road, Old South Head
Road (photospheres), Francis Street and Glasgow Avenue (signs facing away). Evidence: `curb-next-cities/shots/sydney-sv-*.png`.

## What the map can and cannot say

- It can say: Waverley's time limits, meters, no stopping and unrestricted kerbs (about 2021), the Chatswood CBD's (May 2026) with its
  sweeping bans and Pacific Highway's clearways, the New Year's Eve and Australia Day clearways the pages place, NSW's public holidays.
- It cannot say (yet): the main roads' clearways (until Transport for NSW refreshes its 2018 file), bus, transit and loading zones, the
  CBD's and other "sections of" event clearways, the City of Sydney's meters, school zones, temporary signs, prices.

## Open questions

For the owner:
1. **The main roads' clearways**: wait for Transport for NSW's refresh, or ask it (opendataprogram@transport.nsw.gov.au, not written to).
2. **The CBD's New Year's Eve clearways** ("most roads in the city and Pyrmont from 6am NYE until 4am NYD") are only on the PDF map;
   typing them from it would cover the busiest kerbs.
3. **Waverley's age**: its data is about five years old; 9 of 9 sides read in Street View agree, the line says how old it is.

For the councils (not written to): Willoughby's survey infers 30 clearway faces' hours; Waverley's 2021 meter fees.

## 23 December 2026: Military Road through Neutral Bay

Building the New Year's Eve post, the map showed no clearway on Military Road from May Gibbs Place, Neutral Bay, to Cabramatta Road,
Cremorne: about 500 m of the busiest stretch, both carriageways. The build kept an event street's blocks only within a straight band
between its two junctions (223 m wide for Military Road), and Military Road bends 345 m south of the line from Falcon Street to Spit
Road there. Now a stretch follows its street's own blocks (`alongStreet`). That needs each carriageway's start, and Falcon Street
becomes Military Road at two places, one per carriageway, 300 m apart (west of the Warringah Freeway eastbound, at Neutral Bay Junction
westbound), so the two streets are one route, as the page names them; ramps named for them are left out. Every event street was read
again on the map after the rebuild: Falcon Street and Military Road run unbroken from the Pacific Highway to Spit Road (107 sides to
159); The Strand gained its last 25 m or so, where it turns west to Dee Why Parade, and Brook Street its last 15 m before Alfreda
Street; Olympic Drive (Australia Day) all of its curve under the bridge (2 sides to 10). Victoria Road and Caledonian Road are
unchanged. Tests: `alongStreet` in sydney.test.mjs (a street bending far off the line, a divided
stretch, a block past each junction, a spur of the same name).

## Launch (15 December 2026)

`sydney` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
sydney` (the share card: a CLEARWAY / NEW YEAR'S EVE / 3 PM - 3 AM sign, "from Waverley and Willoughby open data") and `npm run
build:llms`, with: its pin and card on Oceania's map on /cities (the card's tags Waverley, Chatswood and New Year's Eve, and its note on
the main road clearways), /sydney/about and 22 street pages, a first visit in Sydney opening it (one in Melbourne shown Oceania's maps),
Request a city knowing Sydney by Australia or New South Wales and never answering for Sydney, Nova Scotia (api/_live-cities.js), and the
README's and /about's 65 cities.

## Build

`node scripts/cities/sydney.mjs` (`--refresh` to fetch again; the Hub's files and the OSM tiles cached in `private/cache/sydney/`,
gitignored), `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/sydney.pmtiles`, 5.7 MB, cut with `pmtiles extract` from
planet 20261215 over basemap-city.mjs's region, z0 to 13), `node scripts/cities/city-page.mjs sydney`, `node scripts/check-city.mjs sydney
<site>`. Tests: `scripts/cities/sydney.test.mjs` (the parsers, the event windows, NSW's holidays, the clock across both daylight saving
changes, the data's sources).
