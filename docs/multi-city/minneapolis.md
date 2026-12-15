# Minneapolis, Minnesota

Built 2026-12-15 by [city-build.md](city-build.md), on the declared view Toronto and Edmonton use ([toronto.md](toronto.md),
[edmonton.md](edmonton.md)), with a new part of it: a declared sequence of days, the "Day counter" the owner picked on 15 Dec.
Build: `node scripts/cities/minneapolis.mjs [--refresh]` (inputs cached in `private/cache/minneapolis/`, about 80 MB), tests:
`npx vitest run scripts/cities/minneapolis.test.mjs`. Output: `data/minneapolis/segments.json` (3.7 MB, 0.45 MB gzipped),
`city.json`, `report.json`, and `winter.json` (the switch, written once as `waiting`, then only by the switch below or
`scripts/cities/winter.mjs`). Public since 2026-12-15 (`scripts/cities/public.mjs`). Every number below is in `report.json`.

## Short version

- One rule on the map: the **snow emergency**. Once the City declares one, Day 1 from 9 PM to 8 AM no parking on either side
  of snow emergency routes; Day 2, 8 AM to 8 PM the next day, no parking on the even side of the other streets and on either
  side of parkways; Day 3, 8 AM to 8 PM the day after, no parking on the odd side. Each lasts "or until the street is fully
  plowed". Ticketed and towed ($222 tow, $18 a day storage).
- **12,214 blocks, 23,969 sides**: 8,520 sides close on Day 1, 8,131 on Day 2, 7,294 on Day 3, and 24 on Days 2 and 3. Each
  side's day is the City's own: its Snow_Emergency_Routes layer gives every curb polygon a DAY1, DAY2 and DAY3, placed here on
  the City's street centerline.
- The page is the **Day counter**: "MINNEAPOLIS · SNOW EMERGENCY · DAY 2" / "No parking on the even side of non-route streets,
  8 AM to 8 PM" / "Day 3 tomorrow: the odd side", with each kind of side's state in its color. With no emergency the plate
  says "No snow emergency" and every side says which day it would close.
- Pushes: one when the City declares, and one the evening before your side's day, around 8 PM: "Snow emergency: move off the
  even side by 8 AM".
- **The switch is automatic**, like Edmonton's: every 30 minutes, November to April, `winter-switch.yml` reads the notice
  the City puts at the top of every page of minneapolismn.gov (a JSON file the site loads) and turns Minneapolis on from Day 1
  or back to waiting. Why and how below.
- Cross checks: 98.6% of 80,123 address points on a Day 2 or Day 3 side have the parity the day says; 3,798 of the 3,907
  blocks with a Day 1 side are the Public Works centerline's snow emergency routes; 95.5% to 99.6% of the tags (tickets) of the
  four 2025 emergencies land on a block with a side closed that day; 8 blocks read in Street View agree.

## How the rule works

Sources: the City's snow emergency parking rules page (https://www.minneapolismn.gov/getting-around/snow/snow-emergencies/snow-parking-rules/),
the City's snow emergency FAQ, its news releases (March 14, 2026: "City declares Snow Emergency starting Sunday"), the Impound
Lot's fees page and City Code 478.1000.

- Day 1, "Parking rules begin at 9 p.m.": no parking "On either side of snow emergency routes". The March 2026 release: "Do not
  park on EITHER side of a Snow Emergency route until 8 a.m., or the street is fully plowed."
- Day 2, from 8 AM: no parking "On the even side of streets that are not snow emergency routes" and "On either side of
  parkways", until 8 PM "or that side of the street is fully plowed".
- Day 3, from 8 AM: no parking on the odd side of streets that are not snow emergency routes, until 8 PM. "No parkways plowed."
- Between Day 2 and Day 3 (8 PM to 8 AM) both sides of a non-route street are open; the City says "move your vehicle from the
  odd side to the even side" then. The map shows the odd side amber with its Day 3 window.
- Two short parkways are plowed on Day 1 (46th St E from Cedar to Longfellow, Main St SE from Hennepin to Third Ave SE): the
  layer gives them DAY1 0, so they close on Day 1 like routes (the parkways map agrees, below).
- "A Snow Emergency is always declared by 6 p.m." (the FAQ). The City announces it with "a banner ... at the top of every page
  on the City's website", the 612-348-SNOW hotline, 311, alerts by text, email or phone, and its Snow Emergency app.
- Fine: the City tows ("A standard tow charge is $222", the March 2026 release; the Impound Lot adds $18 a day for storage).
  The ticket's amount isn't published by the City ("Snow emergency parking citations are also issued by the authority of
  Hennepin County"), so city.json has no `fine`: the sheet's line under the facts says the tow and its price
  (`words.afterpass`), and /minneapolis/about the note (`fineNote`).
- Holidays: none stop it (a snow emergency runs the days it lasts). Signs: "Streets that are snow emergency routes have red
  snow emergency route signs and blue street name signs"; "Streets that are not snow emergency routes have green or brown
  street name signs."

Time: Central, with daylight saving (America/Chicago). Season: November 1 to April 30 (the switch runs then; the rules list
every date of it, in two lists, s1 to Jan 30 and s2 from Jan 31, to keep the alert's dates under 96).

## The data

| Need | Layer (ArcGIS, the City's organization) | Notes |
|---|---|---|
| Each curb's day | Snow_Emergency_Routes (item 9a1e00d0a52d4e8db2a0b85ad3495fd6) | 21,644 curb side polygons, DAY1/DAY2/DAY3 = 1 where parking is allowed that day, 0 where not; Public Works, refreshed weekly (edited 2026-12-11). Its WINTERRULES field is the winter parking restriction, another rule: not read. |
| Streets, names, cross streets, address ranges | MPLS_Centerline (e68d01d782c04d88876bbd51e1c40702) | 13,842 segments; GBSID is the block id. |
| Neighborhoods | Minneapolis_Neighborhoods (ea0561bb00a94ba8b286a736464ee326) | 87. |
| Odd and even sides (check) | EAS_Addresses (da0d8e48df10478bb2160977f988a113) | house number and street only. |
| Snow emergency routes (check) | PW_Street_Centerline (ec28f7083c9346bf8a9fe44f8546c055) | its SNOW_EMERGENCY_ROUTE flag. |
| Parkways (check) | the parkways map (680d8e0b790f4be689a7bb605be1d497) | Day One and Day Two layers; no license stated, read for the check only. |
| Tags (check) | Snow_Emergency_{Jefferson,Glenwood,Bridge}_Tags_2025, Snow_Emergency_Omega_Tags, Snow_Emergency_Howard_Tags_2024 | only `Day` and the point were requested. |

License: each layer's Access and Use Constraints, "To the extent possible under law, City of Minneapolis has waived all
copyright and related or neighboring rights to Open Data" (CC0 1.0), recorded in city.json `sources` and in the build
script. The credit line (not required) names the layers.

One thing for the owner: the Glenwood tags layer's schema has personal fields beside each tag (names, plates, birth dates).
Counted on 15 December without reading a value: Name and First_Name are blank on all 5,138 tags and Birth_Date holds one value
for all of them, but Plate is filled (5,029 distinct plates), beside each tag's place and time. The build never requests them
(outFields are `Day` and the geometry only). The City may want to know the plates are public.

## Placing the days on sides

Every centerline segment is sampled every 4 m, 12% in from each end, at 3, 5 and 7.5 m to its left and right; a side takes the
days of the polygons its samples fall in, when at least 40% of them land in one and 70% of those agree on the days
(`placeSides`). A side's rule is `[-1, from, to, 0, 0, 7, "s1" | "s2", 0, 0, day]`: flags 7 (holidays don't stop it, towable, a
switch rule), plus 8 when both sides close that day (routes, parkways); `day` (rule[9], after 0 for the paid rate and the season's
days other cities keep at rule[7] and rule[8]) is the day of the emergency.

- 643 segments are not streets (interstates, HOV lanes, ramps, greenway links, private drives, the transitway, the freeway
  stretches of Highways 62 and 77) and are left out by their centerline class and name.
- 445 sides are left out: too few samples in a polygon, or polygons that disagree. 688 polygons sit on no sampled side
  (alleys, plazas, segment ends). 459 blocks have one side only.
- Cross streets: the centerline's own, filled from the street network where it has none (50 blocks still have one end only).
- The odd side against the centerline's address ranges: 6,830 blocks agree, 132 disagree, 76 unknown (examples in
  report.json). The address points below are the stronger check.

## Checks

- **Address points** (148,623 active points; 119,344 beside a block of their own street, away from its ends): 99.5% sit on the
  side the centerline's ranges give their parity; of the 80,123 on a side that closes on Day 2 only or Day 3 only, 98.6% are
  even on a Day 2 side or odd on a Day 3 side.
- **Snow emergency routes**: 3,907 blocks have a Day 1 side. Public Works flags 3,798 of them as routes, 85 not, 24 have no
  flag; of the 4,102 flagged route segments, 3,798 are on the map.
- **Parkways map**: Day One, 3 segments, all mapped and closed on Day 1 on both sides; Day Two, 457 segments, 392 mapped, 385
  closed on Day 2, 351 on both sides.
- **Tags (tickets) by day**, each tag's point against the nearest block within 30 m (on the block: a side of it closed that
  day; on the side: for points 3 m or more off the centerline, the side it's on):

  | Emergency | Tags | Day 1 on the block / side | Day 2 | Day 3 |
  |---|---|---|---|---|
  | Jefferson, Dec 28, 2025 | 5,350 | 96.6% / 97.2% | 95.5% / 79.7% | 98.4% / 70.9% |
  | Glenwood, Dec 10, 2025 | 5,138 | 99.0% / 99.5% | 99.3% / 89.9% | 98.5% / 73.9% |
  | Bridge, Nov 30, 2025 | 5,456 | 97.0% / 96.8% | 98.4% / 88.7% | 97.1% / 87.1% |
  | Omega, Feb 8, 2025 | 5,475 | 96.7% / 96.5% | 99.6% / 88.8% | 99.4% / 81.2% |
  | Howard, 2024 | 3,000 | 78.0% / 83.0% | 98.8% / 94.2% | 97.5% / 72.9% |

  The block numbers are the check; the side numbers are lower because a tag's point is a geocoded address, not where the car
  stood (Day 1 closes both sides, so its side number stays high). Howard's Day 1 is lower because three streets were enforced
  as routes in 2024 and are not now: 79 of its 80 misses are on Pillsbury Ave (Franklin to 25th St W), Pleasant Ave (Franklin
  to 26th St W) and 2nd Ave S (Franklin to 22nd St E), which the layer now gives Day 2 and Day 3, and whose street name signs
  are green today (Street View, below).

### Street View (snow emergency route signs)

Read from the street name blades, the City's own marker (blue on routes, green or brown elsewhere). Pictures in
`~/Documents/curb-next-cities/shots/minneapolis/` (not in the repo).

| # | Where | Captured | Seen | The map | |
|---|---|---|---|---|---|
| 1 | W 26th St at Lyndale Ave S | Jul 2026 | blue "W 26th St" blade on the signal arm | 26th St W, Garfield Ave to Lyndale Ave S: route, Day 1 both sides | agrees |
| 2 | Lyndale Ave S at W 26th St (2555) | Jul 2026 | blue "S Lyndale Av" blade | Lyndale Ave S, 26th to 27th St W: route | agrees |
| 3 | Pillsbury Ave at W 24th St | Jun 2026 | green "Pillsbury Av", blue "W 24th St" | Pillsbury Ave, 22nd to 24th St W: Day 2 west, Day 3 east; 24th St W, Pillsbury to Pleasant: route | both agree |
| 4 | 2nd Ave S at E 22nd St | Jun 2026 | green "S 2nd Av" and "E 22nd St" | 2nd Ave S, 22nd St E to Franklin: not a route; 22nd St E, Stevens to 2nd Ave S: not a route | both agree |
| 5 | Lyndale Ave S at W 25th St | Jul 2026 | green "W 25th St", blue "S Lyndale Av" | 25th St W, Garfield to Lyndale: not a route; Lyndale Ave S, 25th to 26th St W: route | both agree |

8 blocks, 8 agree. Tried and unreadable (no blade in view, or imagery from 2019): Garfield Ave at W 26th St, Fillmore St NE at
18th Ave NE, Dupont Ave S at W 40th St, Grand Ave S at W 32nd St, East Minnehaha Pkwy at Portland Ave, Oliver Ave N at Golden
Valley Rd; Chicago Ave at E 38th St has no Street View. No red "SNOW EMERGENCY ROUTE" sign itself was legible in these views.
Street View can't check Day 2 against Day 3 (no sign says it); the address points do.

## The page: the Day counter

city.json `winter` = `{ from, to, start: 21, end: 8, declared: true, sequence, alert: 20, name: 'Snow emergency', ends, while,
event, route, routes, normal, none }` (the declared view's words, "snow emergency route", "a snow emergency is declared", and the
plate's with no emergency). `sequence` lists the days, each `{ from, to, what, hi, side, short, off }`: its hours and
its words (scripts/cities/minneapolis.mjs `SEQUENCE`). Day k runs on the date winter.json `from` + k - 1 (Day 1's date). The
shared code (lib/city.js `seqAt`, `seqDays`; lib/winter-ui.js, its sequence branch; lib/notify-core.js `seqPlan`) reads only
those, so another city with declared days is a city.json, not code. Words, Tue Dec 15 declared at 3:12 PM:

- No emergency: plate "Normal parking rules" / "No snow emergency" / "When the City declares one: snow emergency routes close
  on Day 1 from 9 PM, the even side of other streets and the parkways on Day 2, the odd side on Day 3. Tap a curb for its day."
  Every side dashed; its sheet "Closes on Day 2", facts Now "No snow emergency", Closes "Day 2, 8 AM to 8 PM", Other side
  "Day 3". Alerts can be turned on: they wait for a declaration.
- Declared, 3 PM: "Minneapolis · Snow emergency · Day 1 at 9 PM" / "No parking on snow emergency routes, 9 PM to 8 AM" /
  "Move off snow emergency routes by 9 PM"; key: Snow route "Day 1: tonight 9 PM to 8 AM" (amber), Even side "Day 2: tomorrow
  8 AM to 8 PM" (amber), Odd side "Day 3: Thu 8 AM to 8 PM" (green).
- Day 1, 10 PM: "Day 1" / routes / "Day 2 tomorrow: the even side"; a route's sheet "No parking until 8 AM".
- Day 2, 10 AM (the owner's words): "Day 2" / "No parking on the even side of non-route streets, 8 AM to 8 PM" / "Day 3
  tomorrow: the odd side"; key Even side "No parking until 8 PM" (red), Odd side "Day 3: tomorrow 8 AM to 8 PM" (amber), Snow
  route "Open again since 8 AM" (green).
- 9 PM Day 2: "Day 3 tomorrow at 8 AM" / the odd side / "Move off the odd side by 8 AM". Day 3: "Normal parking rules from 8 PM".
  After 8 PM Day 3, with the switch still on: the no emergency plate.
- A side open again says "Open again" and "OK to park". The line under the facts says "or until the street is fully plowed".

Screenshots: `~/Documents/curb-next-cities/shots/minneapolis-1-no-emergency.png`, `-2-day1-night.png`, `-3-day2.png`.
`scripts/check-city.mjs minneapolis` checks waiting, declared, Day 1 night, Day 2 (the exact words), Day 3 and over, on a fake
clock with winter.json answered by the request.

## The push

lib/notify-core.js `seqPlan` (key `winter`, no "I moved my car"), for a watched side:

- When the City declares: one push from the switch's `at` while the side's day hasn't ended, "Snow emergency: move off the even
  side by 8 AM tomorrow" / "Minneapolis declared a snow emergency. Garfield Ave, even side: no parking on Day 2, Wed Dec 16, 8 AM
  to 8 PM." A route: "move off Lyndale Ave S by 9 PM tonight" / "No parking on either side of Lyndale Ave S on Day 1, ...".
- The evening before the side's day, from 8 PM (the same evening for Day 1, which starts at 9 PM): "Snow emergency: move off the
  even side by 8 AM" / "Garfield Ave, even side: no parking tomorrow, 8 AM to 8 PM (Day 2)." Left out when the declaration's
  push came less than 2 hours before.
- De-duped in `notified.winter` (the declaration's Day 1, then each day's window, the last 6 within 7 days). None while waiting
  or paused. Screenshot: `~/Documents/curb-next-cities/shots/minneapolis-4-push.png`. Tests: lib/notify-core.test.mjs
  (`DECLARED` lists Minneapolis).

## The switch

Automatic, like Edmonton's (the owner's pick there, 2026-12-08; for Minneapolis the call was automatic if a reliable machine
readable source exists, else an email watch like Toronto's). `.github/workflows/winter-switch.yml` runs `scripts/cities/winter-switch.mjs minneapolis` every 30
minutes; in season it reads the City's site-wide notices
(https://www.minneapolismn.gov/media/minneapolismngov/site-assets/javascript/site-wide-notices/emergency-en.json, the file every
page loads for its banner), and when `minneapolisDecide()` differs from `data/minneapolis/winter.json` it writes it, commits,
pushes to main (never forced) and emails the owner. A hand flip (`node scripts/cities/winter.mjs minneapolis on --from <Day 1>`)
is undone on its next run: disable the workflow to hold it.

Why automatic: the file is the City's own, machine readable, open to any reader, and the City says the banner is how it
announces. Outside an emergency it holds one entry, "A snow emergency is not currently in effect. Normal parking rules apply."
During one the City schedules an entry per stage with publish and expire dates (December 23, 2020, in the Wayback Machine:
"The City has declared a Snow Emergency. Day 1 rules begin at 9 p.m. tonight.", then Day 1 in effect, Day 2, "Day 2 ended at
8 p.m.", Day 3). `snowNotices()` reads the entries with id `snow-emergency`; `emergencyAt()` turns them into on from Day 1 (the
date the "Day 1 ... in effect" entry is published; else the date a Day 1 "begin" entry expires; else the day the declaration
names, "tonight", "tomorrow", "Sunday"; else Day 2's or Day 3's entry counted back) or none. On: `{ state: 'on', from: <Day 1>,
reason: 'Minneapolis declared a snow emergency.' }`; none, once the last entry expires or the City says none is in effect:
waiting. Fixtures: `scripts/cities/fixtures/winter/minneapolis-notices-2020-12-23.json` (the 2020 emergency) and
`-2026-12-14.json` (none); tests in scripts/cities/winter-switch.test.mjs.

When it can't tell: the file down, changed shape, or a stage whose Day 1 it can't date. The switch stays as it is, and the run
fails after 1.5 hours of that (3 runs), then every 6 hours, so GitHub flags it. A Day 1 outside the season is emailed, not
switched. Not handled: two emergencies in the file at once (one declared before the last one's entries expire), where it reads
the first Day 1 it finds; and GitHub's lag. GitHub runs scheduled workflows late, sometimes by hours, and a declaration by 6 PM
leaves 3 hours before Day 1; the page and the pushes follow once the commit deploys. If that lag matters in practice, the
per night cities' Vercel refresh (api/winter-refresh.js, every 15 minutes) is the path, or a hand flip.

## Gaps

- "Or until the street is fully plowed": the map can't know when a street is plowed; the sheet says so. The City's plow
  tracker isn't read.
- The ticket's amount (Hennepin County) isn't published by the City.
- 445 sides and 688 polygons don't place (above); 50 blocks have one cross street.
- Day 1's date comes from the City's wording. A declaration that names no day and has no Day 1 entry yet waits for one.
- Two emergencies in the City's file at once, and GitHub's late runs (The switch, above).
- Snow_Emergency_Routes changes weekly: rebuild before each season and after the City changes routes.
- Questions for the City: is emergency-en.json meant to be read (and will its wording stay)? Is the Glenwood tags layer meant
  to show plates? What is the snow emergency ticket's amount?
