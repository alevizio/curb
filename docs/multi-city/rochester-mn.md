# Rochester, Minnesota

Built 2026-12-14 by [city-build.md](city-build.md), on the model of Grand Rapids's odd/even rule ([grand-rapids.md](grand-rapids.md))
and Madison's winter view ([madison.md](madison.md)). Build: `node scripts/cities/rochester-mn.mjs [--refresh]` (inputs cached in
`private/cache/rochester-mn/`), tests: `npx vitest run scripts/cities/rochester-mn.test.mjs`. Output: `data/rochester-mn/segments.json`
(1.6 MB, 0.3 MB gzipped), `city.json`, `report.json`, and `winter.json` (the switch, written once: on). **Public since 2026-12-14**
(`scripts/cities/public.mjs`; the owner: "as soon as we can build a city we build it and publish it"): see "Published" at the end.
The id is `rochester-mn` (Rochester, New York is another city).

## Short version

- One rule: **seasonal (alternate side) parking**, City Code Sec. 11-6-49. From November 1 to April 1, every day from 2 AM to
  3 PM, on any street in the city: on odd dates park on the side with odd house numbers, on even dates the even side. From 3 PM
  to 2 AM either side. Snow or not, holidays too. Not on streets with parking on one side only, streets with more restrictive
  posted rules, or metered spaces.
- **5,298 blocks, 10,351 block sides** on the map, every one closed 2 AM to 3 PM on the dates of its list (152 dates: 78 odd,
  74 even). The streets and house number ranges are the Census Bureau's (TIGER/Line 2026, not copyrighted); OpenStreetMap
  houses settled 24 blocks. The County's E-911 centerlines (no license stated) were a check only: where both have numbers they
  put the odd side where TIGER does on 4,660 blocks and across the street on 34; the 33 no houses settle are left out.
- **The winter view, always on in its season** (as Grand Rapids): the plate names the side for the date, the side closed is red
  and the open one green. `winter.json` is on from 2026-11-01; flip it to `paused` when the City ends enforcement early (it did
  on March 5, 2024 and March 11, 2025).
- **Was not ready on the day it was built**: from 6 AM to 3 PM the shared winter view worded the next closing one night late
  ("Park until 2 AM tomorrow night" when it is 2 AM tonight), Grand Rapids's public page too. Fixed in main the same day
  (lib/winter-ui.js, "a window that runs into the day words its next closing as tonight's"), before it went public. Still
  unverified: whether April 1 is in the season (the City's site banner says March 31) and the fine (the fee schedule has no
  seasonal parking line).

## How the rule works

City Code Sec. 11-6-49, Seasonal parking restrictions: created by Ordinance No. 4388 (second reading 2019-09-16, the City
Council's agenda file), paragraph (a) amended in 2021 (Council 2021-08-02, the amendment's text in the agenda file). Municode
blocks scripts, so the text below is from the Council's files; the City's Winter Parking page links the code section.

- (a) as amended: "No person shall park or leave standing any vehicle on any street in the city on any day between the hours of
  2:00 a.m. and 3:00 p.m. beginning November 1 and ending April 1, except as hereinafter provided: (1) On even-numbered calendar
  dates, vehicles may be parked on the near side of the street adjacent to properties which have been assigned even numbers;
  and (2) On odd-numbered calendar dates, vehicles may be parked on the near side of the street adjacent to properties which
  have been assigned odd numbers." (2019: October 1 to May 1, and a ban in cul-de-sac bulbs, which the 2021 text drops.)
- (b), from Ord. 4388 (the 2021 amendment changed only (a)): "This division does not apply to any street where parking is
  limited to one side, any street which has more restrictive parking requirements, nor to any metered parking spaces."
- (d): "In the event a snow emergency is declared per section 11-8-3, then these seasonal parking restrictions remain in effect
  for the duration of the snow emergency. Vehicles in violation of the seasonal parking restrictions during a snow emergency
  may be removed and towed without regard to the waiting period, pursuant to section 11-8-5".
- Sec. 11-8-5 (same ordinance): a vehicle "in violation of the seasonal parking restrictions of Section 11-6-49, may be moved
  ... or may be removed by city employees or agents and towed". So `tow` is "sometimes" and the rule carries the towable flag.

The City's pages say the same in plain words:

- Winter Parking (rochestermn.gov/streets-parking-transit/parking/winter-parking, read 2026-12-14; the same text is the 311
  knowledge base article 396, updated 2026-10-15): "Alternate side parking requirements are in place city-wide from November 1
  to April 1 from 2am to 3pm. Park your vehicle on the side of the street with EVEN house numbers when the calendar date is
  EVEN. Park your vehicle on the side of the street with ODD house numbers when the calendar date is ODD. Cars parked within
  the round part of a cul-de-sac must follow alternate side parking requirements. While cars can be parked on both sides of the
  street in the evening hours, drivers should park their vehicles overnight for the requirements that are in place following
  day from 2 a.m. to 3 p.m. Alternate side parking requirements do not apply to streets where parking is only allowed on one
  side. Posted parking signs must be followed regardless of the calendar date. This does not apply to metered spaces".
- The City's release of 2026-03-13 ("Reminders in Advance of Anticipated Snow Event"): "Seasonal parking requirements are in
  effect from 2 a.m. to 3 p.m. every day. Park vehicles on the side of the street with ODD house numbers when the calendar date
  is ODD. (After 3 p.m. on Saturday, March 14, park on the ODD side to be in compliance for Sunday, March 15.)" So the date
  that counts is the date of the window itself, and from 3 PM people park for the next date.
- KTTC, 2026-10-30 ("Rochester seasonal parking requirements begin Nov. 1"): "in effect across the city everyday from 2 a.m. to
  3 p.m., and will run through April 1". The ordinance has no weather condition: snow or not.

What that means for the data:

- **The side**: on an odd date the even side is closed 2 AM to 3 PM; on an even date the odd side. Three times a season two odd
  dates come in a row (December 31 and January 1, January 31 and February 1, March 31 and April 1): the even side closes both
  days.
- **Season**: November 1 to April 1, both included ("ending April 1"; KTTC: "through April 1"). The City's site banner says
  "Seasonal parking requirements are in effect from November 1 to March 31", and one KROC report (2024) wrote "through March 31";
  another KROC report and KTTC say through April 1. The data keeps April 1 (the cautious reading: an alert too many, never a
  ticket). Ask (question 1).
- **Holidays**: none. The ordinance says "on any day", the City "every day". Every rule carries flag 1 and city.json lists no
  holidays (the six days meters are free don't apply to this rule).
- **Snow emergencies**: the rule stays in effect; a declared emergency adds snow emergency routes and, downtown, posted no
  parking on marked streets (the City's CBD snow posting map). Not in the data.
- **Fine**: $35. The City's 2026 Fee Schedule (and the 2027 one) lists "Parking Ticket - On-Street Violation $35.00" and no
  seasonal parking line; a local radio report (KROC) said each seasonal parking ticket carries a $35 fine. Unverified that the
  seasonal ticket is the on-street violation (question 2).
- **Enforcement**: by ordinance every day of the season. The City has ended it early when winters were mild: on March 5, 2024
  (then, before a snowstorm, asked people to alternate again March 21 to 27 without active enforcement) and on March 11, 2025,
  per local news of the City's announcements (KROC, the Post Bulletin).
- **Time**: Central, with daylight saving. The first window starts at 2 AM on November 1, 2026, just after clocks fall back;
  on March 14, 2027 clocks skip 2 AM and that day's window starts at 3 AM (lib/sweep-core.js `wallToInstant`).

## The data

| Need | Dataset | Notes |
|---|---|---|
| Streets and house number ranges | **TIGER/Line Shapefiles 2026**, Olmsted County (27109): EDGES and ADDRFEAT (U.S. Census Bureau) | 23,330 edges (19,141 roads), 12,440 address ranges. A block is one TIGER edge; its TLID is `c`. License: "not copyrighted ... free to use in a product or publication, however acknowledgement must be given to the U.S. Census Bureau" (the files' use constraints), so city.json carries a credit line |
| City limits | **TIGER/Line 2026 places**, Minnesota: Rochester city (GEOID 2754880) | 17 rings |
| Odd and even sides, where TIGER has none or disagrees | **OpenStreetMap** address points (Overpass API, 2026-12-14) | 8,138 points with a street and number; ODbL. Only the side decision is kept, never an address. Credited "© OpenStreetMap contributors" in city.json (`credit` and `sources`); the parity data derived from it is offered under the ODbL (`_meta.license` in segments.json, `parity.license` in report.json; owner, 2026-12-14: share-alike sources are fine) |
| Metered and signed downtown curbs | **Downtown Parking Spaces** and **Downtown Parking Restriction Zones** (the City's Downtown Metered Parking map, services1.arcgis.com/zC7pGkrIoR451W0i) | 2,341 spaces (1,609 on a curb), 6 zones ("No Parking 2AM-6AM All Days", "No Parking 6AM-9AM Saturdays"). No license stated (a disclaimer: "reference only"); used only to leave curbs out |
| Check of the odd side | **Olmsted County centerlines** (the County's AGOL open data, Olmsted_Transportation layer 1; E-911 address ranges) | 7,579 segments in Rochester. No license stated: the item carries a disclaimer only. It is also in the State's "Road Centerlines, Compiled from Opt-In Open Data Counties" (MnGeo; Olmsted opted in, no license named). A check only: nothing from it is published |
| Tickets | Not published | |

**Why not the County's centerlines?** They are the official E-911 address ranges and would be the best source, but no license
is stated anywhere (the item's licenseInfo is a disclaimer; the State's opt-in compilation names none). Per the build's rule,
an open source was used instead (TIGER, public domain with credit; OpenStreetMap, ODbL), and the County's data only checks it.

### How it was placed

- **Which streets**: every TIGER road edge with a side in the city (a point 8 m out from the middle of the block, on that side,
  inside the city limits; 185 sides along the city line are outside and get no rule) of class S1400 (local roads and city
  streets) with a name. Left out: US Hwy 52 (S1100, 125 edges), US and state highways and arterials such as 12th St SE and
  Broadway (S1200, 203: TIGER's secondary roads, assumed posted no parking, question 4), 1,355 unnamed driveways and service
  roads, 156 private roads, 131 ramps, 54 Census internal edges, 18 others, and 259 pieces shorter than 12 m (inside
  intersections). 6,844 blocks remain.
- **Odd side** (`o`): TIGER's ranges on each side. Where an edge has numbers on one side only, the other side is the other
  parity (as Madison, Milwaukee and Grand Rapids). Then the houses: OpenStreetMap points of the block's own street, within 60 m
  and beside the block (not past an end), counted odd and even per side; two or more points agreeing 85% decide a block TIGER
  has no numbers for (19 blocks), and three or more overrule TIGER (5 blocks, where TIGER's ranges are swapped; the County agrees
  with the houses on all 4 it can be matched to). TIGER and the houses agree on 786 blocks and disagree on 7 (99.1%). Every
  published block's odd side is TIGER's except the 24 the houses decided, listed in `report.json` parity.decidedByHouses.
- **The County's check**: on the blocks decided by TIGER alone, the County's ranges agree on 3,888 and put the odd side across
  the street on 33. Those 33 are left out (`report.json` parity.withheld): two sources disagree and no houses settle it.
  Blocks with a known odd side, against the County where it has numbers: 4,681 agree, 1 disagrees (TIGER and four houses
  against the County, kept).
- **Left out for the odd side**: 1,396 blocks have no house numbers in TIGER and no houses to settle them; on 439 of them the
  County has numbers (mostly arterials: Broadway, 37th St NW, 55th St NW, Marion Rd SE, Salem Rd SW, frontage roads; and short
  pieces of residential streets, at most three on a street: report.json parity.noNumbersInTigerButTheCountyHasThem). 24 blocks
  have mixed numbers on a side, 2 have two houses against TIGER.
- **Divided streets**: a block with another block of its street within 20 m alongside, running the other way, has the median
  on that side; 180 median sides get no rule (Salem Rd SW, Civic Center Dr NW, S Broadway Ave, 37th St NW, 16th St SW, Bamber
  Valley Rd SW, Circle Dr and others).
- **Downtown**: each of the City's curbside spaces goes on the nearest road edge within 25 m; a side with any (metered, loading,
  accessible, bus) is left out (204 sides), as are sides in the City's downtown zones (43).
- **Cross streets** (`l`): the other street at each end most nearly at a right angle, from TIGER's end nodes, walking on along
  the same street where it is split with no crossing. 1,347 blocks have one (844 of them cul-de-sacs and dead ends), 41 none.
- **Neighborhoods**: none. The County's neighborhood associations layer states no license; `h` is left out.

## The rule on the page

The Madison model as Grand Rapids uses it (lib/winter-ui.js, design A, "tonight's side"), with no shared code change:

- city.json `winter: { from: '2026-11-01', to: '2027-04-01', start: 2, end: 15 }`, no `night` (a date names its own window,
  like Madison's morning date and Grand Rapids's day), `words.what: 'alternate side parking'` (the City's words; the title reads
  "Rochester Alternate Side Parking Map"), `words.source: "the City's parking code"` (not the City's open data), a `credit`
  line for the Census Bureau and OpenStreetMap, and `portal` the City's Winter Parking page.
- Rules: `[-1, 2, 15, 0, 0, 7, "odd" | "even"]` on the file's two date lists, flags 1 (holidays too), 2 (towable), 4
  (side-switching, under the switch). The odd side names `even` (closed on even dates).
- `winter.json`: `{ "state": "on", "from": "2026-11-01" }`. Nobody needs to flip it in season; flip it to `paused` with
  `node scripts/cities/winter.mjs rochester-mn paused --reason "…"` when the City ends enforcement early, and rebuild the
  2027-28 dates before November 1, 2027.
- Alerts: one push around 9 PM the evening before a day the saved side closes ("Move to the even side tonight" / "6th Ave SW,
  odd side: no parking 2 AM to 3 PM."), checked in the page on a fake clock.

What follows, to "## Size", is how the page read on the day of the build; both changes were made in main that day (lib/winter-ui.js
and scripts/cities/city-page.mjs), and the page as published reads as "Published" says at the end.

Checked on the page (a fake clock, 6th Ave SW between 1st St SW and 2nd St SW): at 4 PM and 9 PM on an odd date the plate says
the next date's side and the closed side reads "Move by 2 AM tonight", right. At 3 AM, inside the window, right. **From 6 AM to
3 PM the words are a night late** (the side named and the colors are right):

- The open side's verdict reads "Park until 2 AM tomorrow night" and its line "OK tonight, no parking 2 AM to 3 PM tomorrow
  night": it closes at 2 AM tonight. Someone who parks at 10 AM and trusts it gets a ticket at 2 AM.
- The plate reads "Tonight · Mon Dec 14 into Tue Dec 15 · Park on the odd side · Tomorrow night: even side" on Tuesday morning:
  the even side is tonight's.

Why: lib/winter-ui.js counts nights from `winterNight().iso`, the date of the window in force until it ends (3 PM). For Madison's
1 to 7 AM window that is the night people are in; for a window that runs into the day (Grand Rapids 1 AM to 6 PM, Rochester 2 AM
to 3 PM) it is still "tonight" at 10 AM, so `nightWord(iso, 1)` says "tomorrow night" for the coming night. No city.json setting
changes it (a shorter `end` would call the closed side open until 3 PM, which is worse). The same words show on Grand Rapids's
public page today (checked at 10 AM on December 3, 2026: "PARK UNTIL 1 AM TOMORROW NIGHT" on Lyon St NE's north curb).

**The change I'd propose** (lib/winter-ui.js, owner's file): when the window in force runs into the day and it is 6 AM or later
(CURB's night words already switch at 6 AM, lib/sweep-core.js `sweepWords`), count the nights from the evening:

```js
// the window in force that runs past 6 AM (Grand Rapids, Rochester): after 6 AM, the next window is tonight's
const daytime = (night) => night.inWindow && P.core.parts(new Date()).h >= 6;
const nightWord = (iso, k, night) => { const j = night && daytime(night) ? k - 1 : k;
  return j <= 0 ? 'tonight' : j === 1 ? 'tomorrow night' : `${wd(shift(iso, k - 1))} night`; };
```

passing `night` from `sideText`, `sheet` and `tip`; and in `paint()`, while `daytime(night)`, the kicker "Today · Tue Dec 15,
until 3 PM" and "Tonight: even side" in place of "Tomorrow night". The check: scripts/check-city.mjs at 10 AM on an odd date
expects "2 AM tonight" for the open side (today it checks only 8 PM). Until then, the closest honest choice without a shared
change would be to drop the winter view and give the rules flag 32 (no parking on listed dates, the page's own night words, right
at every hour) at the cost of the plate, the red and green pair and the City's on/pause switch; not done, since the fix is small
and Grand Rapids needs it too.

A smaller one, same files: the sheet's first fact reads "Sweeps Wed 2AM to 3PM" on every winter page (Madison, Milwaukee and
Grand Rapids too). index.html words that fact "No parking" only for a flag 32 rule (`_ban`); a side-switching rule (flag 4) is
no sweep either and should read "No parking" as well.

## Size

`segments.json` is 1.6 MB (0.3 MB gzipped) for 5,298 blocks: every rule names one of two lists stored once (`dates.odd` 78,
`dates.even` 74).

## Gaps

1. The daytime words, above (shared code; also Grand Rapids): fixed in main on 2026-12-14, before publishing.
2. Streets with parking on one side only are exempt, and no data says which they are: they show the rule on both sides. On the
   side posted no parking the map can say "OK to park". The sheet says posted signs come first.
3. 1,396 blocks with no house numbers in TIGER and no houses (439 where the County has numbers); 33 where TIGER and the County
   disagree; 24 with mixed numbers. The County's centerlines, if they may be used, would fill most of them.
4. US and state highways and TIGER's other secondary roads (S1200) are left out as posted no parking, unverified; arterials TIGER
   calls local streets (Civic Center Dr, Circle Dr, 37th St NW, Salem Rd SW) show the rule.
5. April 1 (the banner's March 31), the fine, and early ends of enforcement (followed by hand with the switch).
6. Downtown's metered and signed curbs are left out by the City's own map; anything posted outside downtown is not in data.
7. Snow emergency routes and the downtown snow postings: no schedule, no feed.
8. No ticket data for a cross check.

## Questions for the City (Public Works and Parking, through Rochester 311)

1. Is April 1 a day of the season (Sec. 11-6-49: "ending April 1"; the site banner: "November 1 to March 31")?
2. Is a seasonal parking ticket the fee schedule's "Parking Ticket - On-Street Violation" ($35 in 2026 and 2027)?
3. Which streets allow parking on one side only, so they are exempt? Is there a list or a map layer?
4. Are the US and state highways in the city (Broadway, US 14, US 63, 12th St SE and SW) posted no parking where they have
   houses, or does the seasonal rule apply there?
5. Downtown: do the "No Parking 2AM-6AM All Days" zones and the unmetered curbs in them follow the seasonal rule from 6 AM to
   3 PM, or are they exempt as streets with more restrictive rules?
6. When the City ends enforcement early, where is it announced first, and could it be published in a form a map can read?
7. Could parking citations (date, time, block, violation) be published, for "when tickets usually land"?

## Questions for Olmsted County GIS

1. May the County's road centerlines (AGOL Open Data, Olmsted Transportation; the same data the County opted in to the State's
   open road centerlines) be reused in a free public map and app, with credit? Is there a license or credit line you prefer?
2. The same for the neighborhood associations layer.

## Published (14 December 2026)

- **The data** is the 14 Dec build, rebuilt from its cached inputs: the same 5,298 blocks and 10,351 sides, plus the license notes.
- **License.** OpenStreetMap's houses decide 24 blocks' odd side and confirm 786 more, so the parity data derives in part from an
  ODbL database. city.json credits "© OpenStreetMap contributors" (`credit`, shown in the welcome card and the menu, and the
  OpenStreetMap entry of `sources`), and segments.json `_meta.license` and report.json `parity.license` say that parity data is
  available under the ODbL 1.0. TIGER/Line is not copyrighted; the Census Bureau's credit is in the same line.
- **The page**, with lib/winter-ui.js as fixed in main (6th Ave SW, 1st St SW to 2nd St SW; the east curb has the even numbers),
  read with the real config and block on a fake clock:
  - Tue Dec 15 (odd), 1 AM: "Tonight · Mon Dec 14 into Tue Dec 15 · Park on the odd side · Tomorrow night: even side"; east
    "Move by 2 AM tonight", west "Park until 2 AM tomorrow night".
  - 7 AM and 2:59 PM: "Today · Tue Dec 15 · Park on the odd side · Tonight: even side"; east "No parking until 3 PM", west "Park
    until 2 AM tonight" ("OK now, no parking 2 AM to 3 PM tonight").
  - 3:01 PM and 11 PM: "Tonight · Tue Dec 15 into Wed Dec 16 · Park on the even side · Tomorrow night: odd side"; west "Move by
    2 AM tonight", east "Park until 2 AM tomorrow night". Wed Dec 16 reads the same with the sides swapped.
  - Nov 1 reads like any odd date, from 3 PM Oct 31 ("Tonight · Sat Oct 31 into Sun Nov 1 · Park on the odd side"; before
    that, the plate says the rule starts Saturday night). Mar 31 and Apr 1 are both odd: the even side closes both days ("OK
    again Thu night"), the plate says "Tomorrow night: either side" from 3 PM Mar 31 and "Tonight: either side" on Apr 1, and
    from 3 PM Apr 1 both sides read "Winter rule · Over for this winter".
- **Alerts** (lib/notify-core.js, flag 4): one push around 9 PM before each date the watched side closes, at every level and
  voice: "Move to the odd side tonight" / "6th Ave SW, even side: no parking 2 AM to 3 PM." ("Move to the odd side by 2 AM"
  after midnight), held by a test. On Sun Mar 14, 2027 there is no 2 AM and the window opens at 3 AM: that push read as a sweep
  ("6th Ave SW (West) gets swept at 3 AM"), as did Toronto's North York ban, and a Winnipeg ban declared over that night sent a
  push it shouldn't. Fixed in notify-core (`startsAt`). Rochester has no no parking (flag 32) and no declared rule, so the
  reviewed lists in lib/notify-core.test.mjs (BANS, DECLARED) don't name it.
- **Street pages** (/rochester-mn/n): no neighborhoods (the County's layer states no license), so every street, in eight parts.
  Its numbered streets name their parts by number ("Streets 1 to 7", "25 to 59", "60 to C"; first characters had named them
  "1", "25" and "6 to C"), and every city's street pages say "an alternate side parking rule" ("a alternate" before).
- **The page check**: `node scripts/check-city.mjs rochester-mn <site>` passes (the citywide view draws all 5,298 blocks, street
  zoom, the sheet, the winter plate, an address search, a shared link, the calendar's time zone, an alert's rules).
- Committed with the public map: `data/rochester-mn/`, `basemap/cities/rochester-mn.pmtiles` (3.1 MB, Protomaps build
  20261213, z0 to 13) and its line in `basemap/cities/index.json`, the generated pages and files (`rochester-mn.html`,
  `rochester-mn/about.html`, `rochester-mn/n/`, `manifest-rochester-mn.json`, `og-rochester-mn.png`, `lib/city-configs.js`,
  `vercel.json`, the sitemaps, `llms.txt`), and /about and the README by hand (43 cities, Rochester under Minnesota).
- Still open, for a later email to the City: whether April 1 is in the season (the code: "ending April 1"; the site banner:
  "November 1 to March 31"), and whether the $35 on-street violation is the seasonal parking ticket (questions 1 and 2 above).
  "Request a city" answers a bare "Rochester", with no state, as this map (the rule for every live city's name); "Rochester,
  NY" stays a request.
