# Duluth, Minnesota

Built 2026-12-14 by [city-build.md](city-build.md), on the model of Rochester's streets ([rochester-mn.md](rochester-mn.md)). Build:
`node scripts/cities/duluth.mjs [--refresh]` (inputs cached in `private/cache/duluth/`), tests: `npx vitest run scripts/cities/duluth.test.mjs`.
Output: `data/duluth/segments.json` (0.9 MB, 0.15 MB gzipped), `city.json`, `report.json`, and `winter.json` (the switch, written
once: on). **Public since 2026-12-14** (`scripts/cities/public.mjs`; the owner: "as soon as we can build a city we build it and
publish it"), with the weekly view the owner picked that day: see "Published" at the end. What follows to "## Size" is the
research as written the day of the build, when the page counted a closed side a day at a time.

## Short version

- One rule, all year, 24 hours a day: **alternate side parking by the City's weekly calendar**, City Code Sec. 33-97.8. Each week,
  Monday to Sunday, is ODD or EVEN on the City's calendar: park on the side with odd house numbers in ODD weeks, even in EVEN
  weeks. Sunday 4 to 8 PM is the changeover, both sides legal; from 8 PM Sunday the other side closes for the week. Not on
  blocks signed otherwise. No holiday exception. $36 ticket; the City says a car can be towed.
- The week is named by **a published calendar**, not by date parity: the City types it on its page a year at a time. Its rows
  (November 2026 to October 2027) are typed into the build, with the source, and a test fails from October 1, 2027.
- **2,985 blocks, 5,953 block sides**: the streets the City's own street map marks for alternate side parking (Y), drawn from
  the Census Bureau's TIGER/Line 2026 streets and house number ranges (not copyrighted, credited). The City's address points,
  a check only, agree with the odd side on 1,946 blocks and put it across the street on 3, which are left out.
- **The page**: no shared view shows a side closed for a week. The winter view names its side by the date's parity, so it
  would name the closed side three or four days of every week. Duluth's rules are therefore no parking rules on listed dates
  (flag 32), a day at a time: the colors and the open side's "Park until Sun 8PM" are right at every hour; the closed side
  reads "No parking until 12AM" each day, with a red line under it saying it stays closed all week; alerts repeat each night a
  side stays closed.
- **Not ready to publish**: it needs the weekly mode of the winter view proposed below (shared code). Also unverified: the
  calendar's May 31, 2027 row, the blank streets in the City's map, and towing.

## How the rule works

The City Code is on Municode, which blocks scripts. The City quotes the section in its own summary of ordinances (Selected
City Ordinances on Parking, Parks, Pets & Noise, 2026, duluthmn.gov/media/ky1fw122/selected-city-ordinances-2026.pdf):

- Sec. 33-97.8, Alternate side parking: "Except where signs direct otherwise, all vehicles parked on streets in Duluth must
  observe the alternate side parking program to enable street cleaning, plowing, and other maintenance. All vehicles must be
  parked on the side of the street designated for parking for the week with house numbers that are either odd or even, see
  http://www.duluthmn.gov/ for the designation of "odd" or "even" side parking for the week. The following week vehicles must
  be parked on the opposite side of the street. Every Sunday between the hours 4:00 p.m. and 8:00 p.m. shall be a changeover
  period and the provisions of this Section shall not be in force during such time".
- Sec. 33-85: "No vehicle shall be left standing or parked more than 24 consecutive hours on any street or highway within the
  city." (Not on the map.)

The City's pages, read 2026-12-14:

- Alternate Side Parking (duluthmn.gov/parking/alternate-side-parking): "Follow the calendar below on days listed as ODD parking,
  motorists should park on the ODD numbered side of streets. On calendar days listed as EVEN parking, motorists should park on
  the EVEN numbered side of streets. Parking is permitted on both sides of the street only during the change-over period on
  Sunday evening from 4:00 p.m. to 8:00 p.m. This schedule is superseded by on-street signage. (Example: No parking on one
  side.)" Then the calendar, month by month: "November 2026: 1st: ODD Parking, 2nd-8th: EVEN Parking, ..." through October 2027.
- On-Street Parking: "Alternate side parking is in effect 24/7 year-round by default unless a particular block has
  parking-related signage stipulating otherwise."
- Fines: "$36 Violations: Alternate side (calendar parking) infraction".
- Winter Parking Rules (2024, since removed; the Internet Archive's copy): "Those who don't follow parking rules risk receiving a
  parking ticket and getting their vehicle towed to the impound lot." So `tow` is "sometimes".
- Snow Emergencies: declared by 4 PM on any day but Sunday, effective 8 PM; "Move your vehicle to the plowed side of the street
  between 4 and 8 PM on day of snow emergency", then "move your vehicle back to the scheduled side of the street by 8 PM" when it
  ends. Announced through Northland Alert, the media and the City's site; no feed. Not on the map.

What that means for the data:

- **Weeks**: Monday to Sunday (every week of the 2025-26 calendar, and of 2026-27 but one row below, runs Monday to Sunday,
  and they alternate; 2025-26's last week runs on into 2026-27's November 1). A side closes at 8 PM on the Sunday before its
  week and opens at 4 PM on the Sunday that ends it: Sunday 8 PM to the next Sunday 4 PM, 164 hours.
- **May 31, 2027**: the row "24th-31st: ODD Parking" runs Monday to Monday (Memorial Day), then "June 1st-6th: EVEN". The code
  changes sides only on Sundays, and the 2026 calendar's Memorial Day week ran Monday to Sunday, so the build reads May 31 with
  its week (EVEN: the odd side closes at 8 PM Sunday May 30) and reports the row (`report.json` calendar.disagreements; question 1).
  The page also has slips like "21th" and a second "September 2026" for October.
- **Holidays**: none. The code names none, and the calendar's weeks run through every holiday. Every rule carries flag 1.
- **Time**: Central, with daylight saving. Clocks spring forward on Sunday March 14, 2027, a changeover day; its 4 PM and 8 PM
  are CDT (checked in the tests).

## The data

| Need | Dataset | Notes |
|---|---|---|
| The weeks | **The City's Alternate Side Parking calendar** (its page) | Typed into `CALENDAR` in the build, as the page prints the rows: 365 days, 53 weeks (27 ODD, 26 EVEN, the first one only its Sunday November 1) |
| Streets and house number ranges | **TIGER/Line Shapefiles 2026**, St. Louis County (27137): EDGES and ADDRFEAT (U.S. Census Bureau) | 62,761 edges, 23,220 address ranges. A block is one TIGER edge; its TLID is `c`. "Not copyrighted ... acknowledgement must be given to the U.S. Census Bureau": city.json carries a credit line |
| City limits | **TIGER/Line 2026 places**, Minnesota: Duluth city (GEOID 2717000) | 2 rings |
| Which streets | **One_Way_Street_Map** (City of Duluth GIS Office, `GeneralUse/One_Way_Street_Map/MapServer/0`) | 5,403 segments with an `AlternateSideParking` field: Y 3,222, N 352, blank 1,829. No license stated: only the Y / N choice is kept, nothing from the layer is published |
| Metered curbs | **Pay By Plate Zone** (City of Duluth, `Parking/ParkingPayByPlateService`) | 6 zones: downtown, Canal Park and two districts nearby. No license stated; used only to leave out curbs |
| Permit areas | **Parking Permit Areas** (City of Duluth) | UMD, Denfeld, Duluth East High School, Hartley Bldg, and "Other", one area drawn over the whole city (not counted). Counted only |
| Odd and even sides | **OpenStreetMap** address points (Overpass API, 2026-12-14) | 10,105 points with a street and number; ODbL, credited. Only the side decision is kept, never an address |
| Check of the odd side | **AddressPointsDuluth** (City of Duluth GIS Office) | 35,842 points; house number and street only were requested. No license stated: a check only, nothing published |
| Not used | St. Louis County's centerlines (its open data service now asks for a sign-in, and no license is stated); the City's Neighborhoods layer (CC BY-NC-ND) | `h` is left out |
| Tickets | Not published | |

### How it was placed

- **Which streets**: every TIGER road edge with a side in the city (a point 8 m out from the middle, inside the city limits; 18
  sides on the city line are outside), named, 12 m or longer, not a freeway, ramp, walkway, alley or trail: 6,102 blocks. Each
  block's points, every 5 m, go to the nearest City street within 15 m running parallel; the block takes the value half or more
  of them share. TIGER sits 1.3 m from the City's lines at the median, 3.8 m at the 90th percentile, and the streets' names
  agree on 3,016 of the 3,216 Y blocks (the others are mostly spellings: Westgate Blvd and W Gate Blvd, Grandview and Grand Vw;
  report.json streets.match.otherNames).
  - **Y, 3,216 blocks**: the rule. **N, 382** (signed otherwise: parts of Skyline Pkwy, Vermilion Rd, N 26th Ave E): left out.
  - **Blank, 2,053**: left out. Mostly collectors, arterials, county and state roads (Grand Ave, Superior St, London Rd, Woodland
    Ave, Mesaba Ave, Haines Rd, E 2nd, 3rd and 4th St, W 3rd St, Minnesota Ave on Park Point), private streets, and 156 local
    segments in the City's map. The code covers every street not signed otherwise, so the blank streets may be in the program
    too (question 2).
  - **Unmatched or mixed, 451**: US Hwy 53, US Hwy 2, State Hwy 23 and 61, Mission Creek Pkwy and short pieces.
- **Odd side** (`o`): Rochester's rule. TIGER's ranges on each side (one side numbered: the other parity across), OpenStreetMap
  houses of the block's own street within 60 m beside it (two or more agreeing 85% settle a block TIGER has no numbers for,
  three or more overrule TIGER). Every published block's odd side is TIGER's (2,284; 699 with the houses agreeing) except 2 the
  houses decided; `report.json` parity.sources lists every block by its source.
- **The City's check**: its address points, placed the same way, agree with the decided side on 1,946 blocks and put it across
  the street on 3 (Edward St, two blocks of W 11th St): left out. 1,033 published blocks have no City address beside them.
- **Left out for the odd side**: 222 blocks with no house numbers in TIGER and no houses (216 with no City addresses either:
  blocks along parks, ravines and industrial land), 4 with both parities on a side, 1 where TIGER and the houses disagree.
- **Metered**: 3 sides in pay by plate zones (the City's map already leaves the metered streets blank). **Medians**: 4 sides
  (W Superior St, Cottonwood Ave). **Permit areas**: 263 published sides lie inside (UMD 92, Duluth East High School 121, Denfeld
  50) and show the rule (question 3).
- **Cross streets** (`l`): the other street at each end most nearly at a right angle, from TIGER's end nodes. **Neighborhoods**:
  none (see the table).

## The rule on the page

**The views considered** (no shared code change):

1. **The winter view** (lib/winter-ui.js, "tonight's side", Milwaukee all year with the switch always on, Rochester, Madison).
   Its lists can hold Duluth's weeks and its colors would be right, but its plate and its pushes name the side to park on by
   the date's parity (lib/city.js `winterPark`, lib/notify-core.js `winterNightOf`): on Tuesday December 15, 2026 the plate
   would say "Park on the odd side" while the odd side is closed all that week. That is three or four days of every week. Its
   words are per night ("Move by 12 AM tonight", the 9 PM push), and its window is one per date: none fits a closure from Sunday
   8 PM to Sunday 4 PM. Not honest for Duluth.
2. **The declared and per night views** (Toronto, Ottawa): both sides, on the City's call. Not this rule.
3. **No parking rules on listed dates** (flag 32: Toronto's North York ban, Chicago's winter ban): the page's own verdict, right
   about every hour it closes a side. A rule's window is a day at most, so a closed week is three rules. **Picked**: the
   closest honest one.

**How**: each side has three rules, flags 35 (1 holidays too, 2 towable, 32 no parking), on six lists stored once in
segments.json `dates`: `[-1, 20, 24, 0, 0, 35, "evenWeekEve"]` (the Sunday before, from 8 PM), `[-1, 0, 24, 0, 0, 35, "evenWeek"]`
(Monday to Saturday), `[-1, 0, 16, 0, 0, 35, "evenWeekEnd"]` (its Sunday, until 4 PM) on the odd side, which closes in EVEN
weeks; `oddWeek*` on the even side. city.json has no `winter`; `words.what` "alternate side parking", `words.source` "the City's
parking calendar", `words.afterpass`, `words.alerts` and `og` (the share card's sign, "ALTERNATE SIDE / SWITCH SIDES SUNDAY /
4 P.M. to 8 P.M.").

**Checked on the local page** (E 5th St, N 16th to N 17th Ave E, with a fake clock):

- Monday December 14, 12:40 PM (EVEN week): the uphill odd side red, "No parking · Until 12AM", facts "No parking Mon 12 to
  12AM · Ends in 11 hr 19 min · Fine $36", and the red line "A closed side stays closed all week, Sunday 8 PM to the next
  Sunday 4 PM: this map counts it a day at a time. ..."; the even side green, "Park until Sun 8PM", "in 6 days". Right, but
  for the closed side's time.
- Tuesday 9:30 PM: the same, "Until 12AM", "Ends in 2 hr 29 min". The words count to midnight.
- Sunday December 20, 5 PM (changeover): the side closing at 8 PM red, "Park until Sun 8PM", "in 3 hr"; the other green, "Park
  until Sun 8PM", "in 7 days". Right.

Right at every hour: which side is closed, when the open side closes, the closed side opening at 4 PM on its last Sunday, both
sides legal from 4 to 8 PM. Not right: the closed side's "Until 12AM" and "Ends in" each day, the schedule line and the other
side's fact showing one day's window ("Mon night"), a watched side's alerts (its Sunday 8 PM alerts, then a 9 PM push before
each of the 7 days it stays closed: `words.alerts` says so), and the citywide view zoomed out, where every block is red (one line
a block, and one side is always closed).

**The change I'd propose** (shared code, the owner's files): a weekly mode of the winter view, as declared and per night are
modes of it.

- city.json `winter: { from: '2026-11-01', to: '2027-10-31', week: { day: 0, from: 16, to: 20 } }` (the changeover: Sunday 4 to
  8 PM). Rules flagged 4 (and 1, 2) on two lists, the dates of ODD weeks and of EVEN weeks, the odd side naming `even`; the
  build's `rulesFor` returns one rule a side and the lists are the calendar's dates as typed. The switch (winter.json) always on.
- lib/city.js: with `W.week`, `winterPark(iso)` reads the lists (the side whose list doesn't hold the date), and `winterNight`
  is the week in force, from Sunday 8 PM to Sunday 8 PM, `inWindow` outside Sunday 4 to 8 PM.
- lib/winter-ui.js: a weekly branch: the plate "This week · Mon Dec 14 to Sun Dec 20 · Park on the even side · From Sun 8 PM:
  odd side"; the sheet "No parking · Until Sun 4 PM" and "Park until · Sun 8 PM", and from 4 to 8 PM Sunday "Either side · until
  8 PM" on the side that closes then; cards per side; the citywide view's quiet lines.
- lib/notify-core.js: one push per switch for a watched side that closes, Sunday at 3 PM ("Move to the even side by 8 PM"), none
  while the week lasts.
- scripts/check-city.mjs: a Tuesday at 10 AM and a Sunday at 5 PM.

A smaller change would fix most of the words without a plate: the page's verdict and the alert server treating a side's
back-to-back windows as one ("No parking until Sun 4PM", one alert), in index.html `sideNext` / `armFor` and the sender's re-arm.

**The daytime issue in lib/winter-ui.js** (the fix in progress): Duluth does not hit it, since it has no winter rule and the file
never loads on its page. In the winter view its windows would run all day, so every day from 6 AM would meet the same
miscount; the weekly mode above words its own times.

## Size

`segments.json` is 0.9 MB (0.15 MB gzipped) for 2,985 blocks: every rule names one of two lists stored once, the switches (`odd`
26 Sundays, `even` 26). It was 1.3 MB with the six day-at-a-time lists. The basemap, `basemap/cities/duluth.pmtiles`, is 2.4 MB
(Protomaps build 20261213, z0 to 13, cut by hand to -92.31, 46.64, -91.91, 46.89).

## Gaps

1. The page's words and alerts for a week-long closure (above; shared code): the weekly mode, built and published 2026-12-14.
2. The 2,053 blocks the City's map leaves blank are not on the map, though the code covers every street not signed otherwise.
   Where a whole view has none, the page says "No alternate side parking rule here".
3. 222 blocks with no house numbers in TIGER and no houses; 3 the City's addresses contradict; 4 mixed.
4. May 31, 2027 (above).
5. Snow emergencies: the opposite side from 8 PM on the day one is declared, until it ends. No feed.
6. Blocks signed since the City's map was edited, and streets with parking on one side: on the signs only.
7. Permit areas show the rule; unverified that it applies there.
8. The calendar ends at 4 PM on October 31, 2027; the City posts a year at a time.
9. Towing: the 2024 winter page's general warning; the current pages name no tow for this rule.
10. The 24-hour limit (Sec. 33-85) is not on the map. No ticket data for a cross check.

## Questions for the City (Parking Services)

1. May 31, 2027: the calendar's row "24th-31st: ODD Parking" runs Monday to Monday. Is the switch on Sunday May 30 at 8 PM, as
   the code reads, or on Memorial Day?
2. The street map's AlternateSideParking field: what does a blank mean (Grand Ave, Superior St, London Rd, E 4th St, W 3rd St)?
   Are those streets in the program unless signed?
3. Does alternate side parking apply in the residential permit areas (UMD, Denfeld, Duluth East High School)?
4. Is a car parked on the wrong side towed, and when?
5. Could the calendar and snow emergencies be published in a form a map can read? When is each year's calendar posted?
6. Could the street map (or its AlternateSideParking field) be published under an open license, for a free public map with
   credit?
7. Could parking citations (date, time, block, violation) be published, for "when tickets usually land"?

## Published (14 December 2026)

- **The weekly view** (owner pick "Weekly view", 14 Dec): the weekly mode of the winter view, proposed above, built in shared code
  (lib/city.js `weekAt` and `weekSide`, lib/winter-ui.js's weekly branch, lib/notify-core.js `weeklyPlan`; CLAUDE.md has the
  mode). city.json `winter.weekly` = { from: 16, to: 20, alert: 15, odd, even }: the changeover, the alert's hour and the switches,
  the Sundays an ODD or EVEN week begins on, from `CALENDAR`. Each side has one rule, `[-1, 20, 24, 0, 0, 7, "even"]` on the odd
  side (flags 1 holidays too, 2 towable, 4 side-switching), naming the weeks it is closed; its window is each closing's first
  evening, where its alert and calendar arm. `winter.json` is on from November 1, 2026 and stays on.
- **The data** is the 14 Dec build, rebuilt from its cached inputs: the same 2,985 blocks and 5,953 sides, the rules on two lists
  instead of six, and the license notes. OpenStreetMap's houses decide 2 published blocks' odd side and confirm 699 more, so
  the parity data derives in part from an ODbL database, as in Rochester: city.json credits "© OpenStreetMap contributors"
  (`credit` and the OpenStreetMap entry of `sources`), and segments.json `_meta.license` and report.json `parity.license` offer
  that parity data under the ODbL 1.0. TIGER/Line is not copyrighted; the Census Bureau's credit is in the same line.
- **The page**, read on a fake clock (E 5th St, N 16th to N 17th Ave E: the northwest curb has the odd numbers):
  - Wed Dec 16, 10 AM (the EVEN week of Dec 14 to 20): the plate "Duluth · Alternate side / This week: park on the even side /
    Switch Sun Dec 20, 4 to 8 PM"; the odd side red, "No parking until Sun 4 PM", the facts "This week Even side · Switch in 4
    days · Fine $36 · Other side Open", the schedule line "no parking Sun Dec 13, 8 PM to Sun Dec 20, 4 PM"; the even side green,
    "Park until Sun 8 PM". The legend's green reads "Park here this week".
  - Sun Dec 20, 3:59 PM: "No parking until 4 PM today" and "Park until 8 PM tonight". From 4 PM to 7:59 PM, the changeover: the
    plate "Duluth · Changeover / Either side until 8 PM / From 8 PM: park on the odd side"; the even side amber, "Move by 8 PM
    tonight"; the odd side green, "Park until next Sun 8 PM". From 8 PM: "This week: park on the odd side / Switch Sun Dec 27",
    the even side red, "No parking until next Sun 4 PM". Monday reads like any weekday.
  - Sun Mar 14, 2027, the day the clocks spring forward: the changeover's 4 and 8 PM are CDT (that closing lasts 163 hours).
  - The calendar's end: the last week ends at 4 PM Sun Oct 31, 2027; its changeover says "Duluth hasn't posted the next week",
    and from 8 PM the plate says "No weeks listed" and the sides wait, dashed. The build test fails from October 1, 2027: type
    the City's next calendar into `CALENDAR` before then.
  - The citywide view draws quiet lines (one side of every block is always closed: the plate names it). The hover card, the car
    pill, the alerts panel, the calendar and the Share texts say the same.
- **Alerts** (lib/notify-core.js `weeklyPlan`): one push a week for a watched side, on the Sunday it closes, from 3 PM until five
  minutes before the 8 PM switch: "Switch to the odd side by 8 PM tonight" / "E 5th St, even side: no parking from 8 PM tonight to
  Sun Dec 27, 4 PM.", at every level and voice. None on the other days, none the weeks the side stays closed or opens, none while
  the switch is off. Held by tests (every 15 minutes over three weeks, the Sundays the clocks change), and Duluth is the one city in
  `WEEKLY`, the reviewed list in lib/notify-core.test.mjs. English only (the page is).
- **The May 31, 2027 row** ("24th-31st: ODD", Monday to Monday) is still read by the code's Sunday switch: the EVEN week begins at
  8 PM Sun May 30, so Memorial Day is EVEN. Question 1 above stays open.
- **Street pages** (/duluth/n, every street in five parts, no neighborhoods): each side reads "No parking in EVEN weeks (Sunday 8 PM
  to the next Sunday 4 PM)", and the page says how the City's calendar names the weeks. /duluth/about words the rule for a week.
- **The page check**: `node scripts/check-city.mjs duluth <site>` passes, with its weekly checks (a Wednesday and the Sunday
  changeover).
- Committed with the public map: `data/duluth/`, `basemap/cities/duluth.pmtiles` and its line in `basemap/cities/index.json`, the
  generated pages and files (`duluth.html`, `duluth/about.html`, `duluth/n/`, `manifest-duluth.json`, `og-duluth.png`,
  `lib/city-configs.js`, `vercel.json`, the sitemaps, `llms.txt`), and /about and the README by hand (44 cities, Duluth under
  Minnesota).
- Still open, for a later email to the City: questions 1 to 7 above (May 31, the blank streets, permit areas, towing, a feed for
  the calendar and snow emergencies, the street map's license, citations).
