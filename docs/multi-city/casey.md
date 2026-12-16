# Casey

Built 16 December 2026 (UTC) (`scripts/cities/casey.mjs` → `data/casey/`), following [city-build.md](city-build.md), Brisbane's way of
placing a council's kerb lines on their street in 5 m pieces ([brisbane.md](brisbane.md)), Perth's time limit kind and loading zones
([perth.md](perth.md)) and Melbourne's holidays and clock ([melbourne.md](melbourne.md)). CURB's seventh city in Australia, its second in
Victoria (Australia/Melbourne: AEDT, UTC+11, from the first Sunday of October to the first Sunday of April; AEST, UTC+10, the rest of the
year). **Public since 16 December 2026 (UTC)** (`scripts/cities/public.mjs`; owner: data + licence + gates + Street View = publish). It covers the City of Casey, all of it (Narre Warren, Berwick, Cranbourne, Hampton Park, Endeavour Hills, Clyde North and the
rest, 29 suburbs with a kerb drawn), wherever the City's own data places a parking sign, and says so. Every number below is in
`data/casey/report.json`. No people's names.

## Short version

- **3,464 kerb sides on 2,058 blocks** (2,799 blocks and pieces; 1,070 blocks cut where a rule begins or ends), from the City's
  Parking Restriction Zones (4,361 lines):
  - **No stopping at any time**, 2,622 sides: no stopping signs and yellow edge lines (2,469) and bus zones (153; a car can't stop in a
    bus zone, Road Rule 183), drawn in the no stopping ink, "No stopping at any time", "$125 to $209".
  - **School zones**, 456 sides: no stopping on school days, mostly 8 to 9:15am and 3 to 4pm, rules on the list of school days (the
    Victorian government school terms less public holidays: below), "No stopping / Until 9:15am", alerts on school days only.
  - **No stopping in set hours**, 111 sides: weekday peaks ("7-9 AM, 3-6 PM MON-FRI" on Power Road), market and shop hours, a few bus
    and mail zones in theirs.
  - **Time limits**, 272 sides (25 on school days): the time limit kind, "Free for 2 hours / Until 2pm", 1/4P to 4P and the 2, 5 and
    10 minute kiss and go bays.
  - **Loading zones**, 3 sides, at all times (Perth's words, 30 minutes, the road rule's default).
- **Australian English** as Brisbane's, with the City's no parking hours worded **"No stopping"** (city.json `words_au`: every no parking
  window here is a no stopping sign's, a school zone's or a bus zone's), on the page and in the pushes.
- **Left out, blank on the map**: car park lines (901), No Parking signs (99: the map's word for this city's no parking hours is "No
  stopping", which they aren't), accessible bays (30 on the street, single spaces: the page's permit side reads "Permit holders only",
  not a disability permit) and permit zones (2, single spaces), "When Flags Displayed" (57), bin day bans (3), signs held on market or
  football days or "Except As Signed" (9), unrestricted "P" and "Parking" (28: no rule), lines with no days or no times (100), with times
  the data writes unreadably (16: a lone "m" for am or pm, a date, "All Other Times", a proposed yellow line) or a school day window outside
  the school day ("2:30 - 3:30 Am"), loading zones on weekdays "At All Times" (2: their hours likely missing), truck zones (2), lines
  with no type (23). On the street, pieces whose sideroad names the other side than where they lie (1,377 of 60,731 5 m pieces, 152
  lines), lines on streets OpenStreetMap doesn't have yet (new estates: Nature Circuit, Retreat Avenue), a time limit where no stopping
  hours lie too (3 pieces: the page can't show both on one kerb), and anything under 12 m. A blank kerb is not free.
- **Holidays**: Victoria's, as Melbourne's config (Business Victoria; the weekend holiday and its additional day both). Road Safety Road
  Rules 2017 r 318: a sign naming days stops on public holidays; a sign the data gives as "All Days" may name every day or none, so it is
  kept in force on them (flag 1, the stricter reading: owner, 2026-12-16). School zones follow the school calendar, which leaves the
  public holidays out.
- **Street View: 11 sides read, 11 agree** (2 in part), none disagree (table below).

## Sources

All read 16 December 2026 (UTC).

| Need | Source | Licence | Notes |
|---|---|---|---|
| Rules | [City of Casey Parking Restriction Zones](https://data.casey.vic.gov.au/explore/dataset/city-of-casey-parking-zones/information/) | "CC BY 3" on the City's own portal (its information page, no link to a licence text; data.vic.gov.au's relist the same, "other-open"), City of Casey | 4,361 lines, modified and processed 7 December 2026: street, restrtype, daysop1/timesop1, daysop2/timesop2 (free text), sideroad, carpark, exceptions, length. The build checks the licence on every run |
| School days | [School term dates and holidays in Victoria](https://www.vic.gov.au/school-term-dates-and-holidays-victoria) | Victorian Government page (Department of Education, updated 2 October 2026) | 2026: 27 Jan to 2 Apr, 20 Apr to 26 Jun, 13 Jul to 18 Sep, 5 Oct to 18 Dec; 2027: 27 Jan to 25 Mar, 12 Apr to 25 Jun, 12 Jul to 17 Sep, 4 Oct to 17 Dec. Term 1's first day is the teachers' (students start the next): kept, the stricter reading |
| School zones | [Safe School Parking](https://www.casey.vic.gov.au/safe-school-parking) | City page | "The following parking restrictions in school zones do not apply on the weekends or during school holidays" |
| Fines | [Road Safety (General) Regulations 2019](https://www.legislation.vic.gov.au/in-force/statutory-rules/road-safety-general-regulations-2019) sch 6 (version 026, in force 1 November 2026); Merri-bek City Council's [refund note](https://www.merri-bek.vic.gov.au/my-council/news-and-publications/news/parking-fines-refund-scheme2/) | Law; council page | No stopping sign (r 167, code 0793) and loading zone (r 179, 0720): 1 penalty unit; yellow edge line (r 169, 0758), bus zone (r 183, 0727), mail zone (r 186, 0724): 0.6; time limit (r 205, 0701): 0.2, up to 0.5 by council resolution. At $209.10 a unit from 1 July 2026 (rounded down as the City of Melbourne rounds): $209, $125, $41 to $104. The City publishes no amounts and no resolution was found: the time limit's is a range |
| Holiday rule | [Road Safety Road Rules 2017](https://www.legislation.vic.gov.au/in-force/statutory-rules/road-safety-road-rules-2017) r 318 | Law | As Melbourne's |
| Holidays | Business Victoria, [2026](https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2026) and [2027](https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2027) | Victorian Government pages | `HOLIDAYS` imported from `melbourne.mjs`; 2027's Grand Final Friday left out until the AFL sets it |
| Streets, suburbs | OpenStreetMap (Overpass): roads and named service roads over the City, in four tiles; suburbs (admin level 9) | ODbL (segments.json marked) | |

Contact for the data: the portal's [help and suggest form](https://data.casey.vic.gov.au/pages/how-to-guides/) (not written to).

## How it was built

- **A line's restriction** (`restrictionOf`): its type (No Stopping, Bus Zone and Mail Zone a car can't stop in; Loading Zone; 1/4P to 4P,
  P2, P5 and P10 Minute time limits), its days (`daysOf`: "All Days", "School Days", "Mon - Fri", "Thur", "Sat - Sun") and its times
  (`timesOf`: "8:00am - 9:15am", "8-9:30am", "9am To 5pm", "12 Noon - 10 Pm", "6:00pm - Midnight", two windows in one field, the obvious
  typos "3:00ppm" and "8:ooam"; an hour without am or pm takes its end's). A second window in daysop2/timesop2 (a second days field with no
  times of its own passes only when it names the same days).
- **Rules** (`rulesOf`): no stopping at any time seven all-day rules, flag 1 | 32 | 64; no stopping hours flag 32; a loading zone's 32 |
  1024 with its 30 minutes; a time limit's 512 with its stay (a "Zone 13 Permit Area" exception on the card: "Zone 13 permit holders
  excepted"); flag 1 where the data says "All Days"; school days `[-1, from, to, 0, 0, flags, 'school']` on segments.json's `dates.school`
  (`schoolDays`: the terms' weekdays less Victoria's public holidays, from the first of the build's month).
- **Placing** (Brisbane's way): each line in 5 m pieces, each on the nearest block of its street within 25 m running along it (another
  street's within 8 m: a corner's no stopping wraps round it), on the side where it lies (1.5 m or more from the centreline) or, nearer,
  the side its sideroad names; a piece on its own street whose sideroad names the other side is left out. The City's street names meet
  OSM's (`nameKey`: "St Margarets Pl", "Coberley Wy").
- **A side's rule** (Perth's way): a rule drawn where it runs 12 m or more, joined across 10 m gaps, to the block's end within 10 m, all of
  it at 80%; on each piece of a block a side takes no stopping at any time, else blank where a left out line lies, else its no stopping
  and loading hours together, or its time limits together; a time limit where no stopping or loading hours lie too is left blank, and two
  time limits with different stays over the same hours (1 piece).

## Australian English and the page

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`), with the City's word for its no parking hours: `words_au.ban` "No stopping" and the phrases
"No parking" → "No stopping" (Brisbane's way with "Clearway"), so a school zone reads "No stopping / Until 9:15am", its facts "No stopping
Wed 8am to 9:15am", its line city.json `words.afterpass`; a no stopping side at all times "No stopping at any time", "$125 to $209",
`noStopAfterpass`; a time limited side the time limit kind with `discAfterpass`; a loading zone Perth's words with `loadingAfterpass`.
Pushes: "Kelburn Road (East side): no stopping 8am to 9:15am. Move your car before then." (lib/notify-core-au.test.mjs), never towed.
Two shared changes, every other page byte for byte as before: `city-page.mjs` gives a kind's own line (disc, no stopping, loading) to a
city with no paid sides (they read only where `paidAfterpass` was set), and `check-city.mjs`'s en-AU block reads a city with no meters
on its other sides and takes the city's own no parking word (`words_au.ban`) where it said "Clearway".

## Street View

Read on 16 December 2026 (UTC) in Claude in Chrome. 11 sides read, 11 agree (2 in part: a plate's hours or arrows too small). Screenshots
not kept.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Aspen Lane, south side, Doveton (1847705389-3091552434.2, .1) | Loading zone, any time; no stopping at any time beside it | "LOADING ZONE" (no hours on the plate) beside a no stopping plate on one post | Nov 2025 | Agrees in part (arrows unreadable) |
| 2 | Power Road, east side, Doveton (2196627458-1847692146.1) | No stopping Mon to Fri 7 to 9am, 3 to 6pm | No stopping "7-9 AM, 3-6 PM MON-FRI →" under "40 AHEAD SCHOOL TIMES" | Oct 2025 | Agrees |
| 3 | Victoria Road, west side, Narre Warren (370293574-407576480.3) | No stopping on school days 8 to 9:15am, 3 to 4pm | No stopping "8-9:15 AM, 3-4 PM, SCHOOL DAYS ←" | Dec 2025 | Agrees |
| 4 | Rozzy Parade, north side, Narre Warren (407559688-407559941) | The same | No stopping "8-9:15 AM, 3-4 PM, SCHOOL DAYS ↔" | Dec 2025 | Agrees |
| 5 | Gloucester Avenue, west side, Berwick (9699265597-4492198768.3) | 1P Mon to Sat 9am to 6pm | "1P 9-6 MON-SAT →" | Jun 2025 | Agrees |
| 6 | Gloucester Avenue, west side, Berwick (9699265597-4492198768.4) | 1/4P Mon to Sat 9am to 6pm | "1/4P 9-6 MON-SAT ←" on the same post | Jun 2025 | Agrees |
| 7 | Victoria Road, east side, Narre Warren (370293574-407576480.3) | No stopping on school days 8 to 9:15am, 3 to 4pm | No stopping "8-9:15 AM, 3-4 PM, SCHOOL DAYS ←" | Dec 2025 | Agrees |
| 8 | Victoria Road, west side, Narre Warren (370293574-407576480.1) | No stopping at any time (a bus zone) | A bus stop: shelter seat, tactile pavers, the yellow bus zone marking on the kerb | Dec 2025 | Agrees |
| 9 | Coberley Way, west side, Cranbourne North (3704365815-3002330265, 3002330265-3704365816) | No stopping at any time | A continuous yellow edge line along the west kerb | Mar 2025 | Agrees |
| 10 | Paramount Boulevard, north side, Cranbourne West (3062669665-8071798455) | No stopping at any time | A no stopping plate on the north kerb (its arrows too small) | Aug 2025 | Agrees in part |
| 11 | Duff Street, south side, Cranbourne (364014747-3480256231.3) | 2P Mon to Fri 9am to 5pm | "No stopping ← · 2P 9-5 →" at the stretch's east end | Dec 2025 | Agrees |

Not counted, the imagery couldn't tell: Sherwood Road, Narre Warren South (imagery 2010), Camms Road (2018), Moya Close (no imagery),
Ernst Wanke Road and Kurrajong Road (no sign in reach), Linsell Boulevard (the far carriageway), Gloucester Avenue's east side (no plate in
view), Power Road's west side school zone (no plate in reach).

## What the map can and cannot say

- It can say: the City's no stopping zones and yellow lines, its school zones on the government school terms' days, its bus zones (no
  stopping for a car), its time limits and their hours, its few loading zones, Victoria's public holidays, Melbourne's clock.
- It cannot say (yet): No Parking signs (their pick up and drop off zones among them), accessible bays and permit zones, car parks,
  "When Flags Displayed" and bin day bans, event days, a private school's own term dates (the sign wins), clearways on the state's
  roads (no open data), signs the City hasn't put in its data, streets OpenStreetMap doesn't have yet.

## Open questions

For the owner:
1. **No Parking** (99 lines, 77 of them school pick up and drop off zones): left out, as the page words this city's no parking hours "No
   stopping". A per-rule word ("No parking" beside "No stopping" on one page) would bring them back: a change to the page's words.
2. **"All Days"** kept in force on public holidays (flag 1): the data doesn't say whether the sign names its days. The stricter reading.
3. **Sideroad against geometry**: 1,377 pieces (152 lines) where the City's sideroad names the other side than where the line lies, left out.

For the City (not written to): the licence's version (CC BY 3.0 Australia or unported); which signs name every day and which none;
the 83 lines with no times and the 16 with unreadable ones; the time limit fine (0.2 to 0.5 penalty units).

## Launch (16 December 2026, UTC)

`casey` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
casey` (the share card: a NO STOPPING / SCHOOL DAYS / 8 - 9:15 AM sign, "Park until 8am", "from City of Casey open data") and `npm run
build:llms`, with: its pin and card on Oceania's map on /cities (the card's tags Narre Warren, Berwick, Cranbourne, Hampton Park, Endeavour
Hills and Clyde North, and its note, the whole City), /casey/about and its street pages, the sitemaps, a first visit in Casey opening it
(one in Melbourne still opens Melbourne: the two maps' boxes don't meet), Request a city knowing Casey by Australia or Victoria, never by
its name alone (Casey, Illinois; the Canberra suburb), app events from it counting, and the README's and /about's 70 cities.

## Build

`node scripts/cities/casey.mjs` (`--refresh` to fetch again; the City's GeoJSON export, its metadata (the licence is checked on every run),
the four OSM road tiles and the suburbs cached in `private/cache/casey/`, gitignored), `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/casey.pmtiles`, 5.2 MB, cut with `pmtiles extract` from planet 20261215 over basemap-city.mjs's region, z0 to 13), `node
scripts/cities/city-page.mjs casey`, `node scripts/check-city.mjs casey <site>`. Tests: `scripts/cities/casey.test.mjs` (the days and
times, the restrictions and what is left out, the rules, school days and holidays, the placing keys, Melbourne's clock, a school zone across
the summer holidays, Melbourne Cup Day, the data), `lib/notify-core-au.test.mjs` (a school zone's pushes).
