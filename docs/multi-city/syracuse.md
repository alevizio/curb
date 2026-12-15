# Syracuse, New York

Built 2026-12-14 by [city-build.md](city-build.md), on the model of Rochester's streets ([rochester-mn.md](rochester-mn.md)), and
shown with **the daily view** (the owner's pick of 14-Dec-2026, option B below): Duluth's weekly mode ([duluth.md](duluth.md))
with a closing of one day. Build: `node scripts/cities/syracuse.mjs [--refresh]` (inputs cached in `private/cache/syracuse/`),
tests: `npx vitest run scripts/cities/syracuse.test.mjs`. Output: `data/syracuse/segments.json` (0.4 MB, 68 KB gzipped),
`city.json`, `report.json`, `winter.json` (on). **Public on 14-Dec-2026** (scripts/cities/public.mjs, the owner's standing rule
"as soon as we can build a city we build it and publish it"): curb.guide/syracuse, /syracuse/about, /syracuse/n.

## Short version

- One rule: **odd/even parking on signed streets**, City Code Sec. 15-318(a)(2). A side closes for 24 hours at a time and the
  sides switch at 6 PM: from 6 PM on an odd date to 6 PM the next day, park on the side with odd house numbers; from 6 PM on an
  even date, the even side. On the 31st and the 1st, both odd, the even side stays closed 48 hours. All year, holidays too,
  unless the sign gives dates; some say "NOVEMBER 1ST TO APRIL 1ST". $40 ($75 November to March); a tow is possible.
- **Which blocks**: the City keeps no list or map of the signed streets. The blocks are where its police wrote odd/even tickets
  that stood (Open Data Syracuse, 72,396 odd/even tickets from January 2023 to December 14, 2026; the City said yes to this use
  with credit). **1,737 blocks, 3,469 block sides**: tickets on 2 or more days since 2023 and one since December 2024. 20 of
  them show the rule November 1 to April 1 only (95% or more of 10 or more tickets in those months).
- **How sure**: the rule, very. Sec. 15-318(a)(2), the City's Parking Rules page and all 11 signs read in Street View say 6 PM;
  of the 3,784 tickets typed with a house number, 93.4% are on the side the rule closes at that hour (a midnight switch fits
  44%). Which blocks: the threshold leaves out signed blocks the police rarely ticket (Oswego St's 700 block is signed, with one
  ticket that stood in four years) and cannot see signs taken down since a block's last tickets.
- **The page**: the daily view. The plate "SYRACUSE · ODD/EVEN PARKING" / "Today until 6 PM: park on the odd side" / "From
  6 PM: the even side"; the open side green "Park until 6 PM", the closed one red "No parking until 6 PM". One push at 5 PM the
  day a watched side closes: "Switch to the even side by 6 PM". The posted sign wins, said on the sheet, the street pages,
  /syracuse/about, the Share text ("as posted") and on a seasonal side.

## How the rule works

City Code Sec. 15-318, "All night parking prohibited" (library.municode.com, read in a browser: Municode blocks scripts). Its
first sentence bans parking 12 AM to 7 AM in the central traffic district. Then (a): the section shall not be construed

- (1) "To prevent parking of vehicles between the hours of 12:00 midnight of any day and 7:00 a.m. following on streets of the
  city outside the central traffic district on the even-numbered side of a street on nights of even-numbered calendar days; and
  on the odd-numbered side of a street on nights of odd-numbered calendar days ..."; or
- (2) "To prevent parking of vehicles for twenty-four (24) hour periods outside the central traffic district on odd or even days
  of the month starting at 6:00 p.m. respectively when suitable signs are erected so indicating. Those streets and parts of
  streets as may be periodically designated by regulations of the commissioner and filed with the city clerk are hereby
  declared to be streets where parking for twenty-four (24) hour periods is permitted. When any street or part of a street is
  so designated, the commissioner of transportation shall erect proper signs indicating that such parking is allowed."

The tickets are written under (a)(2): their code is "ODD/EVEN PARKING ... CO15-318 (A)2".

The City's Parking Rules page (syr.gov/Departments/PVB/Parking-Rules): "from 6 p.m. on an odd day to 6 p.m. on an even day" cars
may park on the odd addressed side; "At 6 p.m., vehicle owners must switch ... to the even side". Example: "on June 16, cars
should begin the day parked on the odd side". "Fool's days": an odd day followed by another odd day (January 1, February 1,
April 1, June 1, August 1, September 1, November 1; March 1 in leap years). Violators "may be ticketed or towed".

What the City said by email (Open Data Syracuse, Data Program Manager, 14-Dec-2026): there is no list or map of the streets
signed for odd/even parking; "The street signs tell you when the times switch and the dates the rule applies, if applicable."
Using the parking violations data with attribution is okay (credit: Open Data Syracuse). Fines: the code's schedule of
violations.

What that means for the data:

- **The side**: a 24 hour period starts at 6 PM every day and is named by that evening's date. From 6 PM on an odd date the
  even side is closed until 6 PM the next day; from 6 PM on an even date, the odd side. December 31 and January 1 are both odd:
  the even side is closed from 6 PM December 31 to 6 PM January 2 (the same at the end of January, March, May, July, August and
  October).
- **Season**: none in the code. The City writes two codes, "APR-OCT" and "NOV-MAR", each in its own months, half the tickets
  each: all year. Some signs add dates (E Division St: "NOVEMBER 1ST TO APRIL 1ST"); see "The season by block".
- **Holidays**: none in the section (the City's holiday list is for meters). Every rule carries flag 1; city.json lists none.
- **Fine**: City Code Ch. 15, Schedule V (parking ticket fine schedule, rates effective October 1, 2020): "Odd/Even Parking
  (April-October)" $25, "(November-March)" $60; the tickets carry the same amounts. The City's notices give $40 and $75 ("fines
  will increase from $40 to $75 from November through March", release of 2025-10-31; CNY Central, 2026-10-25, says $45 to $75),
  which is the schedule plus New York State's surcharge (the City's amnesty notice: "the original fine (plus NYS surcharge)").
  city.json says "$40 to $75" (question 2).
- **Tow**: "may be ticketed or towed by the Syracuse Police Department" (the Parking Rules page): `tow` "sometimes", flag 2.
- **Downtown is different**: Sec. 15-318's first sentence bans parking 12 AM to 7 AM in the central traffic district, and from
  November 1 to April 1 some downtown blocks allow overnight parking on one side, alternating, 10 PM to 6 AM, under their own
  signs (the City's releases of 2023-11-21 and 2025-10-31: Erie Blvd E, E Water St and S Warren St 100 to 200, S Warren St 300
  to 400, Montgomery St 300, Madison St 100 to 200, E Jefferson St 100 to 200, W Jefferson St 100). Not on the map.
- **Time**: Eastern, with daylight saving. The clocks change at 2 AM, inside a closure; the windows are wall times either way.

## Street View checks (14-Dec-2026, Google Street View in Chrome)

Signs read on 10 ticketed blocks (crops in ~/Documents/curb-next-cities/shots/syracuse/streetview/). Every odd/even sign read
says the same thing, with the switch at 6 PM: "PARKING PERMITTED FROM 6PM ODD DAYS TO 6PM EVEN DAYS" on the side with odd house
numbers and "... FROM 6PM EVEN DAYS TO 6PM ODD DAYS" on the even side, usually on the pole that says "NO STOPPING HERE TO
CORNER", where the block begins. One adds dates.

| # | Block | Where the sign is | Imagery | The sign | House numbers there |
|---|---|---|---|---|---|
| 1 | Lancaster Ave, 800 block (815), Euclid Ave to Stratford St | east curb, north end | Oct 2025 | PARKING PERMITTED FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 2 | Livingston Ave, 700 block (701), Clarendon St to Euclid Ave | west curb, north end | Jul 2025 | ... FROM 6PM EVEN DAYS TO 6PM ODD DAYS | even: agrees |
| 3 | Tompkins St, 400 block (433), Emerson Ave to Burnet Park Dr | south curb, west end | Oct 2025 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 4 | Josephine St, 100 block (104), at Butternut St | southwest corner | Oct 2025 | ... FROM 6PM EVEN DAYS TO 6PM ODD DAYS | odd: does NOT agree (below) |
| 5 | S Collingwood Ave, 100 block (101), James St to Northcliffe Rd | west curb, north end | Sep 2025 | ... FROM 6PM EVEN DAYS TO 6PM ODD DAYS (under NO STOPPING ANY TIME) | even: agrees |
| 6 | S Collingwood Ave, 100 block (181) | east curb, south end | Sep 2025 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 7 | Fordham Rd, 100 block (198), Teall Ave to Dorchester Ave | south curb, west end | Aug 2023 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 8 | Stolp Ave, 400 block (431), Hubbell Ave to Roberts Ave | south curb, west end | Jul 2025 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 9 | Whittier Ave, 200 to 300 block (399), S Lowell Ave to Burnet Park Dr | south curb, west end | Oct 2025 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS | odd: agrees |
| 10 | E Division St, 600 block (651), Lodi St to Park St | northwest curb, north end | Oct 2025 | ... FROM 6PM ODD DAYS TO 6PM EVEN DAYS, and a plate: NOVEMBER 1ST TO APRIL 1ST | odd: agrees |
| 11 | Oswego St, 700 block (701) | west curb, north end | Oct 2025 | ... FROM 6PM EVEN DAYS TO 6PM ODD DAYS (blurry) | even: agrees |

- 10 of 11 signs sit on the side the house numbers give, and the data agrees with each (scripts/cities/syracuse.test.mjs holds
  them). E Division St's 600 block is one of the 20 blocks marked November to April from its tickets (92 of its 94 that stood).
- Josephine St: the sign stands at the corner with Butternut St, so it may be Butternut's; the 10 Josephine St tickets with a
  house number all fit the house numbers (the odd side closed when the rule closes it). The data keeps the house numbers;
  ask the City (question 4).
- Oswego St's 700 block is signed but has one ticket that stood in four years (one more was dismissed): below the threshold,
  not on the map.
- Looked at, no odd/even sign seen in the views checked (signs are few, mostly at block corners; the views are 2021 to 2025):
  Walnut Pl 200 (pay to park signs along the park), Walnut Ave 600 (construction), Ackerman Ave 800, Sumner Ave 800, Redfield Pl
  100, Comstock Ave 100, Westcott St 300 to 400, John St 100, Willis Ave 600, Dorchester Ave 200 (west curb: NO STOPPING ANY
  TIME and NO STOPPING HERE TO CORNER), Nelson St 100, Bishop Ave 100 (2021, low resolution), Hope Ave 200 (a sign seen edge
  on). On every block where cars show, they are parked on one side, or on both on the busiest student blocks (Walnut Ave,
  Comstock Ave, Ackerman Ave), the ones with the most tickets.

## The data

| Need | Dataset | Notes |
|---|---|---|
| Which blocks are signed | **Parking Violations 2023 to Present** (Open Data Syracuse, item ed3bd67233154117ad894ce4f2430f5c, `Parking_Violations_2023_Present/FeatureServer/0`, updated daily) | 72,396 odd/even tickets, 2023-01-01 to 2026-12-14 (fetched 2026-12-15 01:16 UTC). Fields read: date, location, violation, status, amount, LAT/LONG. Never the ticket number. Terms of use (data.syr.gov/pages/termsofuse): reuse with the City named as the source and the dates, and every work product must say "The City of Syracuse makes no representation, warranty or guarantee relating to the data or analyses derived from these data." The City's written yes (2026-12-14) covers this use, credited "Open Data Syracuse": city.json `credit` carries both |
| Streets and house number ranges | **TIGER/Line Shapefiles 2026**, Onondaga County (36067): EDGES and ADDRFEAT | 34,679 edges, 22,150 address ranges. A block is one TIGER edge; its TLID is `c`. Not copyrighted, credited |
| City limits | **TIGER/Line 2026 places**, New York: Syracuse city (GEOID 3673000) | 1 ring |
| Odd and even sides, where TIGER has none or disagrees | **OpenStreetMap** address points (Overpass API, 2026-12-14) | 76,357 points; 41,212 beside a block. ODbL, credited; only the side decision is kept |
| Not used yet | The City's Neighborhoods layer (the same terms) | `h` is left out: /syracuse/n lists the streets |

### The tickets

- The layer's location is "typically rounded to the 100 block number level": 93% of the odd/even tickets name a hundred ("200
  WALNUT PL"), 6% a house number. LAT/LONG are "approximate ... (not actual)" geocodes and missing on a quarter of them.
- Time: the issued date is Syracuse wall time stored as if it were UTC (the meter tickets "MON-SAT 9AM-6PM" fall 9 AM to 5 PM read
  that way, 4 AM to 1 PM read as UTC). The build reads its UTC fields as local time.
- Left out: 3,353 thrown out (Adjudication Dismissed 1,783, Void Approved 1,546, Appeal Approved 20, Void Pending 4); 574 with no
  usable location ("UNK", no number); 574 whose street is not a city street or is ambiguous ("ONONDAGA ST": E or W; "MCBRIDE ST":
  N or S); 846 whose number no block's TIGER ranges hold and with no point near the street (N Alvord St 400, W Marcellus St 700).
- Placed: 67,049 (66,904 by the street's TIGER ranges, 145 by the approximate point). A ticket naming a hundred counts on every
  block of its street whose ranges overlap that hundred. Two spellings fixed by hand, after checking the tickets' points:
  "GRIFFITH ST" is Griffiths St, "DOUGALL AVE" is Dougal Ave.
- Per year (all odd/even tickets): 21,021 in 2023, 16,015 in 2024, 18,612 in 2025, 16,748 in 2026 (to December 14).
- Hours (tickets that stood): most at 9 to 11 AM (10 AM: 12,524) and 6 to 8 AM; fewer 3 to 6 PM (485 at 5 PM); rising again after
  the 6 PM switch (2,396 at 7 PM). By the minute: 55 tickets 5:50 to 5:59 PM, 240 at 6:30 to 6:39 PM.
- Months (stood): January 8,972, February 8,594, March 5,262, April 5,336, May 3,974, June 2,942, July 3,366, August 5,773,
  September 7,181, October 6,334, November 5,803, December 5,506. Weekdays: Monday 12,799 to Friday 11,156; Saturday 4,320,
  Sunday 4,265 (fewer patrols, the same rule).
- **The rule, checked**: of the 3,784 tickets typed with a house number that stood and were placed, 3,536 (93.4%) are on the side
  the rule closes at that hour. Over all 3,872 that stood (placed or not), a period starting at 5 PM fits 93.1%, 6 PM 93.3%,
  7 PM 91.7%, 3 PM 90.5%, noon 85.6%, 9 PM 76.3%, midnight 44.2% (no better than chance). The signs settle 6 PM.

### Which blocks count as signed

A block counts when its tickets that stood fall on **2 or more different days since January 2023, one of them since December
2024**. Why: one ticket in four years can be a typo or a wrong code (and a block shown with the wrong rule is worse than a block
left out); a block with no ticket in two years may have lost its signs (Salt Springs Rd's 1400 block had 59 tickets through 2023
and none since, E Genesee St's 1500 block 22, Tully St's 300 block 28). Street View found signs on blocks with 2 ticket days and
on one with a single ticket (Oswego St 700, left out).

| Tickets on (since 2023) | Blocks | With one since Dec 2024 |
|---|---|---|
| 1 day or more | 2,398 | 1,963 |
| **2 days or more** | 1,922 | **1,749** |
| 3 days or more | 1,673 | 1,579 |
| 4 days or more | 1,516 | 1,462 |
| 5 days or more | 1,419 | 1,380 |
| 8 days or more | 1,170 | 1,146 |
| 10 days or more | 1,012 | 1,005 |

Of the 1,749, 12 are left out as downtown's overnight program: the 7 the City's releases name (Erie Blvd E 200, E Water St 200,
Madison St 100 and 200, Montgomery St 300, E Jefferson St 200, W Jefferson St 100) and 5 whose tickets look like it (5 or more,
80% between 10 PM and 6 AM, 90% November to March: three Burnet Ave blocks between the 600 and the 900 block, Bellaire Pl 100,
Blaine St 100 to 200). Their rule (the nights, the hours, the side) is not known. **1,737 blocks remain, 3,469 sides** (4 sides outside the city
line, 1 a median).

### The season by block

20 blocks show the rule November 1 to April 1 only: 10 or more tickets that stood, 95% or more of them written November to
March (E Division St 600, signed "NOVEMBER 1ST TO APRIL 1ST", 92 of 94). The others: Dorchester Ave 200 (200 of 208), Nelson St
100 (47 of 47), Bishop Ave 100, Holden St 100, W Kennedy St 300, Graves St 200, E Corning Ave 100, Parkside Ave 100 to 200, Hobart
Ave 100, Sackett St 300, Kirk Ave 100, Burnet Ave 600, E Matson Ave 100, Wiman Ave 100, W Matson Ave 100 to 200, Amherst Ave
100, Forest Ave 100, Marcellus St 500, Furman St 300 (report.json season.list). Every other block shows the rule all year, the
code's default and the cautious reading (an alert too many, never a ticket). A seasonal block's closings are the periods that
touch November 1 to April 1: from 6 PM October 31 (that period runs into November 1) to the one from 6 PM April 1, the cautious
reading again (question 3). Its sheet says "Odd/even here November 1 to April 1; the posted sign wins", and out of season both
sides are green until the fall.

### How it was placed

- **Which streets**: TIGER road edges with a side in the city (a point 8 m out from the middle, inside the city limits), named,
  12 m or longer, of class S1200 (secondary roads: Burnet Ave, Teall Ave) or S1400 (local streets): 5,837 blocks; 2,398 have an
  odd/even ticket. Left out: S1100 (I-81, I-690: 247 edges), ramps (317), service drives, private roads, walkways, 77 unnamed, 271
  pieces of intersections.
- **Odd side** (`o`): Rochester's rule. TIGER's ranges (one side numbered: the other parity across), OpenStreetMap houses of the
  block's own street within 60 m beside it (two or more agreeing 85% settle a block TIGER has no numbers for, three or more
  overrule TIGER). Every published block's odd side is TIGER's: 1,401 with the houses agreeing, 336 with none to check. None
  disagree.
- **Medians**: a block with another block of its street within 20 m running the other way has no curb on that side (1).
- **Cross streets** (`l`): the other street at each end most nearly at a right angle, from TIGER's end nodes.
- **Neighborhoods**: none yet (gap 9).

## The rule on the page

**The views the owner saw** (14-Dec): A, no parking rules on listed dates (flag 32), a closure in two parts, 6 PM to midnight
and midnight to 6 PM (built first: which side is closed was right at every hour, but the closed side read "No parking until
12 AM" in the evening, the open side was never green, and a watched side got two pushes a closure); B, a daily mode of the
weekly view (shared code); C, one rule a closure, 6 PM to 5:59 PM. **The owner picked B**, with these words, kept as given:
"SYRACUSE · ODD/EVEN PARKING", "Today until 6 PM: park on the odd side", "From 6 PM: the even side", "Odd side (green) Park until
6 PM", "Even side (red) No parking until 6 PM", and a push at 5 PM on the days a watched side closes, "Switch to the even side by
6 PM".

**How** (CLAUDE.md, beside Duluth's mode): city.json `winter` = { from: 2026-12-01, to: 2027-12-31, start: 18, end: 24, daily:
{ at: 18, alert: 17, season: 'November 1 to April 1' } }. lib/city.js `cycleOf` makes it the weekly mode's daily kind: a switch
on every date, its side the date's parity, no changeover, the next switch the day after; weekAt, weekSide and weekOf serve both
kinds, and `weekRuns` reads the 31st and the 1st as one closing. Each side has one rule, flags 7 (1 holidays too, 2 towable, 4
side-switching): `[-1, 18, 24, 0, 0, 7, "even"]` on the odd side (it closes in the periods that begin on even dates), `"odd"` on
the even side, `"winterEven"` and `"winterOdd"` on the 20 seasonal blocks. The rule's window is each closing's first evening,
where the alert and the calendar arm; the closing's length is the mode's. data/syracuse/winter.json is on (the code applies every
day; `node scripts/cities/winter.mjs syracuse paused` would hold it). The Buffalo pattern (switches Monday and Thursday at 6 PM)
is the next kind, through the same seam.

**What the page says** (lib/winter-ui.js, the weekly branch's `DAILY` words):

| When (Syracuse time) | Plate | Odd side | Even side |
|---|---|---|---|
| Tue Dec 15, 10 AM (odd date: the period from 6 PM Dec 14) | Today until 6 PM: park on the even side / From 6 PM: the odd side | red, No parking until 6 PM | green, Park until 6 PM |
| Wed Dec 16, 10 AM (even date) | Today until 6 PM: park on the odd side / From 6 PM: the even side | green, Park until 6 PM | red, No parking until 6 PM |
| Wed Dec 16, 6:01 PM | Until 6 PM tomorrow: park on the even side / From 6 PM tomorrow: the odd side | red, No parking until Thu 6 PM | green, Park until Thu 6 PM |
| Thu Dec 31, 8 PM | Until Sat 6 PM: park on the odd side / From Sat 6 PM: the even side | green, Park until Sat 6 PM | red, No parking until Sat 6 PM |
| Fri Jan 1, 10 AM | Until 6 PM tomorrow: park on the odd side / From 6 PM tomorrow: the even side | green, Park until Sat 6 PM | red, No parking until Sat 6 PM |

The sheet's big head says tomorrow by its weekday ("Thu 6 PM", one line on a phone, as the core's "Tue 9AM"); the sentences say
"tomorrow". Facts: "Park on" (the side), "Switch" (the countdown to 6 PM), "Fine $40 to $75", "Other side". The cards: "Closed
until 6 PM, then OK until 6 PM tomorrow." The schedule line: "Odd side · no parking Tue Dec 15, 6 PM to Wed Dec 16, 6 PM". The
legend: "Park here now". Never amber: a side is open or closed, and the switch is the plate's. The line under the facts: "Every
day, holidays too, on the streets signed for it: a closed side stays closed from 6 PM to 6 PM the next day. A $40 ticket, $75
from November to March, and a tow is possible. The posted sign wins: its dates (some say November 1 to April 1) and its side."
The calendar event: "🚗 Move car by 6 PM: odd/even (Lancaster Ave)". The Share text: "Lancaster Ave (Euclid Ave to Stratford St),
odd side: no parking from 6 PM on even dates to 6 PM the next day, as posted." Paused: dashed sides, "Syracuse paused odd/even
parking".

**The push** (lib/notify-core.js `weeklyPlan`, read in lib/notify-core.test.mjs): one at 5 PM the day a watched side closes,
until 5 minutes before 6 PM, the same at every level and voice: "Switch to the even side by 6 PM" / "Lancaster Ave, odd side: no
parking from 6 PM today to 6 PM tomorrow."; on the 31st "... to Sat Jan 2, 6 PM."; none on the 1st after it, when the side has
been closed since 6 PM on the 31st (also for a watch saved that day); none while paused; 5 PM on the wall clock the days the
clocks change. Syracuse joins `WEEKLY`, the reviewed list.

**Checked on the local page** (localhost:3096, phone size, a fake clock; Lancaster Ave's 800 block, the east curb has the odd
numbers; ~/Documents/curb-next-cities/shots/): syracuse-daily-1-odd-date.png, syracuse-daily-2-even-date.png,
syracuse-daily-3-6pm-switch.png (5:59 and 6:01 PM, the plate and the colors turn), syracuse-daily-4-push.png (the two pushes as
planned, drawn on a lock screen). scripts/check-city.mjs checks the same four moments on the page.

**Duluth reads as before**: its tests are unchanged; its page at nine moments of its calendar (plate, legend, both sheets,
colors, cards, hover cards, Share texts, car pill, calendar, toast) is byte for byte what main shows; every push and planned push
of six watches over its whole calendar, and its week at every hour (8,954 hours), match main's; check-city duluth passes.

## Size

`segments.json` is 0.4 MB (68 KB gzipped) for 1,737 blocks: every rule names one of four lists stored once (`odd` 202 dates,
`even` 194, `winterOdd` 95, `winterEven` 89).

## Gaps

1. Signed blocks the police rarely ticket are missing (Oswego St 700); blocks whose signs came down since their last tickets
   may show (the recency rule lowers it, can't end it).
2. A block's season comes from its tickets: 20 blocks are marked November to April; others signed with dates but ticketed in
   summer too, or ticketed under 10 times, show the rule all year.
3. Downtown's overnight program and the central traffic district's 12 to 7 AM ban are not on the map, nor 5 blocks whose
   tickets fall only at night in winter (Burnet Ave, Bellaire Pl, Blaine St).
4. A ticket naming a hundred counts on every block of the street that the hundred overlaps: where one hundred spans a short and
   a long block, both show.
5. Josephine St's 100 block: the corner sign reads the other parity from the house numbers and the tickets (question 4).
6. The fine: $40 and $75 from the City's notices; the schedule's $25 and $60 plus the State's surcharge (question 2).
7. A seasonal block's first and last closings follow the cautious reading of its dates (question 3).
8. The dates run to 2027-12-31: rebuild before December 2027 (the test fails a month ahead).
9. No neighborhoods: /syracuse/n lists the streets in three pages (the City's Neighborhoods layer is not used yet).

## Gates (14-Dec-2026, on this branch, the launch commit)

- `npm test`: 137 files, 2,845 tests passed (6 skipped, none Syracuse's: San Diego's, Madison's and Milwaukee's cached
  downloads), on the worktree and again on a clean checkout of the launch commit; the shared commit alone (lib/, city-hoods,
  duluth, launch) on a clean checkout too.
- `npm run validate:data`: all within bounds.
- `node scripts/check-city.mjs syracuse http://localhost:3096`: "syracuse page OK", with the daily checks (an odd and an even
  date at 10 AM, the 6 PM switch, the 31st). `check-city.mjs duluth`: "duluth page OK".
- verify.yml's browser steps against http://localhost:3096: `scripts/monitor/browser.mjs --strict`, `check-sweeping-sheet`,
  `check-alerts-panel`, `check-first-visit`, `check-load-guard` and `check-hill-sheet`: all pass.
- Duluth, before and after the shared change: its page at nine moments and its pushes over the whole calendar are identical
  (above, "The rule on the page").

## Questions for the City (Open Data Syracuse; Parking Violations Bureau; DPW)

1. Is there a list of the streets the commissioner designated under Sec. 15-318(a)(2) (the regulations "filed with the city
   clerk"), with the blocks signed November 1 to April 1?
2. Is an odd/even ticket $40 (April to October) and $75 (November to March) with the State's surcharge, as the City's notices say?
3. On the blocks signed "NOVEMBER 1ST TO APRIL 1ST", does the rule start at midnight November 1, or at 6 PM October 31, and end
   at 6 PM April 1 or 6 PM April 2?
4. Josephine St and Butternut St: the sign at the southwest corner reads "PARKING PERMITTED FROM 6PM EVEN DAYS TO 6PM ODD DAYS";
   which curb is it for?
5. Downtown's overnight blocks: which side may park on which nights, 10 PM to 6 AM? And Burnet Ave (600 and 900 blocks),
   Bellaire Pl and Blaine St, ticketed only at night in winter: is theirs a night rule?
6. Could the odd/even signs (or the designated streets) be published as a layer, so a map needn't infer them from tickets?

## Credit

city.json `credit`: "Blocks from Open Data Syracuse, Parking Violations 2023 to Present (updated daily, read Dec 14, 2026). The
City of Syracuse makes no representation, warranty or guarantee relating to the data or analyses derived from these data.
Streets from the U.S. Census Bureau (TIGER/Line 2026); some odd and even sides © OpenStreetMap contributors", shown in the menu
and the welcome card. segments.json `_meta.license` and report.json `parity.license` say the parity data derived from
OpenStreetMap is under the ODbL, as Rochester's.
