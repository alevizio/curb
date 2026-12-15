# Buffalo, New York

Built 2026-12-14 by [city-build.md](city-build.md), on the model of Chicago's winter overnight ban (a no parking rule, flag 32, on
a page with no winter view). Build: `node scripts/cities/buffalo.mjs [--refresh]` (inputs cached in `private/cache/buffalo/`),
tests: `npx vitest run scripts/cities/buffalo.test.mjs`. Output: `data/buffalo/segments.json` (0.5 MB, 70 KB gzipped),
`city.json`, `report.json`. **Prepared to go public** in the last commit of branch build/buffalo (`scripts/cities/public.mjs`,
the generators of [launch-when-approved.md](launch-when-approved.md)); the owner reviews and pushes.

## Short version

- One rule: **no parking on bus routes from 1:30 to 7 AM, every night from November 15 to April 1, holidays included** (City
  Ordinance Chapter 479, Section 15.45). Both sides of the street, unless the City names one side. No signs: the City says it
  isn't required to post them, and none showed in Street View.
- **1,935 blocks, 3,719 block sides**: 1,784 blocks banned on both sides, 151 on the one side the City names (108 even, 43 odd).
  From the City's NFTA Route Winter Parking Restrictions layer (2,824 features, 2,037 distinct lines) plus the streets on the
  City's 2026-27 bus route list that the layer lacks (Busti Ave, Columbus Pkwy, Massachusetts Ave, Chicago St, Scott St,
  Niagara Square: 21 TIGER blocks).
- The view: Chicago's winter ban, not Milwaukee's. Every side carries one no parking rule (flags 33: holidays too, no parking;
  no tow flag) on the season's mornings, so the sheet, the hover card, the facts and the push all say "no parking 1:30 to 7 AM"
  and the map colors each side by its next night. Milwaukee's view would have put "Park on the even side" on a plate over the
  whole city: it is built for alternate side parking, which Buffalo's data doesn't have (step two, below).
- Check: of the 16,206 bus route summonses since November 2022 that land on a mapped block, **16,195 are on a side the map
  bans** (7 on a side it leaves open, 4 unknown). Of all 18,454, 18,322 were written from 1:30 to 6:59 AM and 18,432 between
  November 15 and April 1.
- Fine: **$50, $95 after 30 days** (City Code § 307-11, "Parking prohibited on bus routes during certain hours"; the 2026
  summonses are $50). Tow: the City couldn't confirm, so the page says nothing about towing.
- Alternate parking (step two, branch build/buffalo-alt): **847 blocks** read from the City's 2026 tickets, each side closed
  6 PM Monday to 6 PM Thursday or 6 PM Thursday to 6 PM Monday, on the map in the half-week view the owner picked, with a push at
  5 PM the Monday or Thursday a watched side closes. 14 signs read in Street View agree with it. The bus route ban is unchanged.

## How the rule works

The traffic ordinances (Chapter 479 of the City's ordinances) are not online: ecode360's Chapter 479, Article I says "The traffic
regulations, as amended from time to time, are on file in the office of the City Clerk and City Engineer." The text below is from
the City's own pages and documents, read 2026-12-14.

**The City's Winter Parking - Bus Route List** (PDF on the Parking Enforcement Division's page, "Nov 15 - April 1st Bus Route
Restrictions": https://www.buffalony.gov/DocumentCenter/View/8062, "Effective 11/15/26 - 4/1/27", "Bus Route List Subject to
Change"): "Pursuant to City Ordinance Chapter 479, Section 15.45, it is unlawful for any person to park any vehicle on any portion
of any street on which passenger buses are legally operated, or permit any vehicle under their control to remain parked thereon for
a longer time than necessary to load or unload passengers or property during Any Period From 1:30AM Until 7:00AM On Any Day Between
November 15th and April 1st". And: "If a side of the street is referenced in parentheses, the side of the street referenced is
the prohibited side. If no side is referenced then the restriction applies to both sides of the street." It lists 73 street
ranges, 11 with one side named, and two more kinds:

- "Bus Routes With A Full Time Parking Restrictions On One Side ... parking is prohibited at all times on one side of the street.
  On the opposite side, parking is allowed at all times": East Amherst Street, Parkridge Avenue to Bailey Avenue, and West Delevan
  Avenue, Niagara Street to Herkimer Street (odd side). No night rule on either side: left out of the map.
- "On the streets listed below, parking is allowed on one side of the street unless it is prohibited by alternate parking
  regulations": Jersey Street, Lakeview Avenue and Fourth Street around Porter Avenue. The alternate parking rule: left out.

**The City's other words.** The GIS service's description: "The Winter Parking Restrictions are in effect from November 15th to
April 1st. During this time frame, you cannot park on a bus route between 1:30AM - 7:00AM. Please note that the bus route
restrictions are a City-wide Ordinance, and we are not required to post signage advising of the restriction." The Parking FAQ:
"between November 15th and April 1st, parking is restricted between the hours of 1:30 a.m. and 7 a.m. on all bus routes" and "You
have to park legally every day of the year, no exceptions for holidays." Open Data Buffalo's open data team, answering CURB on
2026-12-14: the ban applies every day from November 15 to April 1, holidays included (Chapter 479, Section 15.45); whether a car is
towed, fined or both, they can't confirm. The summonses' own code: "BUS RT. NO PARKING 1:30 TO 7:00 AM 11/15-4/1".

What that means for the data:

- **Hours**: 1:30 to 7 AM. Of 18,454 bus route summonses since November 2022, 18,322 were written from 1:30 to 6:59 AM.
- **First and last nights**: the windows are mornings, November 15 to April 1, both included. The summonses settle the ends:
  tickets were written on the morning of November 15 in 2009, 2010, 2011, 2012 and 2014 (303 in 2010, 283 in 2012), and on the
  morning of April 1 in 2010 (10) and 2026 (1). So the first window is 1:30 AM Sunday November 15, 2026 (the night of the 14th)
  and the last 1:30 AM Thursday April 1, 2027. The data lists every morning of this season (138) and the next (139: 2028 has a
  February 29), since the ordinance stands every year; rebuild when the City publishes its 2027-28 list.
- **Holidays**: none stop it (flag 1; city.json lists no holidays).
- **Sides**: both, unless the City names one, the prohibited side, by house numbers.
- **Fine**: City Code § 307-11 A (amended 4-15-2025, effective 7-1-2025): "Parking prohibited on bus routes during certain hours
  $50.00"; B: $95 after 30 days. All but one of 2026's 2,500 bus route summonses are $50.
- **Tow**: not stated anywhere the City publishes for this rule; the City couldn't confirm. `tow` is empty in city.json and no
  rule carries flag 2, so no line, card or push mentions a tow.
- **Enforcement in practice**: the City announces the start and has moved it, and has ended the season early, in news releases
  and BuffAlert texts (local news: a delay to December 1 in 2025, an early end on March 19, 2025, suspensions in mild weather
  other years). The summonses agree: the first morning with tickets was December 1 in 2025, December 2 in 2024, November 22 in
  2023, and November 24 in 2026 (only that morning and the next so far, through December 10). The map follows the
  ordinance's dates, the cautious reading: an alert too many, never a ticket (gap 1).
- **Time**: Eastern, with daylight saving. March 14, 2027 skips 2 AM, not 1:30: that night's window is unchanged.

## The data

| Need | Source | Notes |
|---|---|---|
| Bus route segments and sides | **NFTA Route Winter Parking Restrictions**, City of Buffalo GIS: https://gis.buffalony.gov/server/rest/services/Parking/NFTA_Route_Winter_Parking_Restrictions/FeatureServer/4 (in the City's "Winter Weather Resources" web map, ArcGIS Online item 709aff53eaf540e6aa0978ff4c80c2f4, BuffaloNYGIS, updated 2026-11-10) | 2,824 polylines: `Streetname`, `ParkingNotes` (Both Sides 2,641; Even Side Only 133; Odd Side Only 39; Odd Side Only, Full Time 8; Winter Alternate Restriction 3). No house numbers, no edit dates (every `last_edited_date` is empty), no license: the item carries a disclaimer only. **Not listed on Open Data Buffalo** (its catalog, searched 2026-12-14 for winter parking, NFTA, bus route and parking restrictions, has nothing). The open data team's answer ("All data found on the Open Data Buffalo website are free for public use", to an email naming this layer) is taken as the City's yes. Credit: Open Data Buffalo |
| The City's 2026-27 list | Winter Parking - Bus Route List (PDF above) | Typed into the build (`LIST`): a check of the layer, and the streets it lacks |
| House numbers, odd sides, neighborhoods, the check | **Parking Summonses**, Open Data Buffalo (yvvn-sykd): https://data.buffalony.gov/d/yvvn-sykd | Public Domain U.S. Government, updated daily (3.1 million summonses since 2007). The build asks for addresses grouped by street, house number and neighborhood (97,561 addresses ticketed since 2023, each where the City placed it, about 15 to 40 m off the centerline: a parcel) and the bus route summonses' date, time, street, number and place. No plate is in this dataset; nothing from a single summons is published |
| Cross streets, city limits, odd sides where the addresses don't say | **TIGER/Line 2026**, U.S. Census Bureau: Erie County (36029) EDGES and ADDRFEAT, New York places (Buffalo, 3611000) | Not copyrighted; credit the Census Bureau (in city.json `credit`) |
| Fine | City Code § 307-11 (ecode360) | |

### How it was placed

- **One block per distinct line**: 791 features repeat another's line exactly (bus routes sharing a street; always with the same
  note), so 2,037 distinct lines; the lowest OBJECTID names each (`c`). Four features in two pieces: joined end to end, or split
  into blocks of their own ("<OBJECTID>-2"). Left out: 105 pieces shorter than 12 m (inside intersections) and 4 lines that run
  along a longer one of the layer (the same curb twice).
- **Sides** (`sidesFor`): Both Sides bans L and R; Even or Odd Side Only bans the side with those numbers. Full Time (8) and the
  alternate parking streets (3) are left out, as the City's list describes them.
- **Odd side** (`o`): the City's addresses beside the block (two or more, 85% agreeing, three or more overruling TIGER), else
  TIGER's ranges; 10 one-side blocks with neither take it from the next block of their street. Sources: TIGER 827, TIGER and the
  addresses agreeing 975, the addresses alone 30, the addresses over TIGER 2, the next block 10, none 103 (all on both-sides
  blocks, which don't need it). On Elmwood Ave, North St to Summer St, 237 is on the east curb (Street View), as the data says.
- **The City line**: Kenmore Ave is the line with the Town of Tonawanda; the layer bans its even side, Buffalo's. Streets the
  layer marks both sides on the line (Eggert Rd, Seneca St near West Seneca) keep both: the City writes tickets on both. 22 such
  sides fall outside TIGER's city limits by a few meters; 3 blocks wholly outside are left out.
- **The City's list against the layer** (on TIGER: each line's street from one cross street to the other, the shortest way):
  70 of its 78 lines placed; 56 covered 80% or more by the layer, 7 partly (Michigan Ave, Ohio to High St, 37%; Smith St 33%;
  Winspear Ave, Main St to Eggert Rd, 44%; Bailey, Kensington, Louisiana and Huron about 75%), 7 not at all: **Busti Ave,
  Columbus Pkwy and Massachusetts Ave** (the West Side loop by the Peace Bridge), **Chicago St and Scott St** (the Cobblestone
  district) and **Niagara Square**. Those are added from TIGER with the list's side (21 blocks, ids "T<TLID>"). 8 lines didn't
  place (a cross street TIGER names otherwise: Terrace, Niagara Circle, Edward St, South St, Commercial St). Where the list bans
  both sides and the layer one, both are banned: **N Division St, Elm St to Main St** (4 blocks; the layer says even only).
  Washington St keeps the layer's sides: the list's two lines overlap (Goodell to Scott St, both; Carlton St to S Division St,
  odd side). The layer has two streets the list doesn't name: Edward St (one even-side block) and a short "Ferry St".
- **Cross streets** (`l`): at each end the other street at the nearest TIGER node most nearly at a right angle, walking on along
  the street where TIGER splits it: 1,616 blocks have two, 291 one, 28 none.
- **Neighborhoods** (`h`): the summonses' neighborhood for the block's addresses, else the nearest ticketed address within
  150 m: 1,897 of 1,935 blocks, 35 neighborhoods.

## Street View checks (Google Street View, 2026-12-14; screenshots in ~/Documents/curb-next-cities/shots/buffalo-sv*.jpg)

1. **Elmwood Ave, North St to Summer St** (both sides; June 2025): the east curb at 237 Elmwood has "NO STANDING ANY TIME" (a bus
   stop) and "2 HR MAX PARKING, METERED PARKING 8AM-5PM MON-FRI, $1.50/HR"; no sign for the night ban, as the City says. 237 on
   the east side confirms the data's odd side. Agrees.
2. **Kenmore Ave, Capen Blvd to Allenhurst Rd** (Buffalo's even side only; July 2025): houses on both sides, cars at the south
   (Buffalo) curb, no parking sign of any kind. Agrees (the rule is unposted; the north side is the Town of Tonawanda).
3. **Hamburg St, Perry St to Scott St** (even side; June 2025): an underpass under the highway, no curb parking either side. The
   ban there is moot; no contradiction.
4. **N Division St, Ellicott St to Oak St** (the layer even side, the list both; June 2025): a one way street, the north curb
   striped off, the south curb a yellow edge line along grass; no parking lane either side, no sign. Banning both sides changes
   nothing a driver can do here; no contradiction.
5. **Busti Ave, Sheridan Ter to Columbus Pkwy** (added from the list; May 2023, before the 2026-27 list): a divided road, no
   cars at the curbs, no signs. The imagery predates the route; no contradiction, unconfirmed.
6. **E Amherst St, Parkridge Ave to Bailey Ave** (Full Time, left out; June 2025): cars at the south curb, none at the north,
   as "prohibited at all times on one side ... allowed at all times" on the other describes. Agrees with leaving it out.

No sign anywhere shows the 1:30 to 7 AM ban, so Street View can't confirm a street is a bus route by its signs; the bus stop on
Elmwood Ave and the summonses (16,195 on banned sides) do.

## The page and the alert

The generic city page (scripts/cities/city-page.mjs), with no day chips and the welcome key's "no parking soon". Until alternate
parking joined it, city.json `words.what: 'winter parking'` gave the title "Buffalo Winter Parking Map | CURB"; since (owner pick
2026-12-14) `words.what: 'alternate parking'` gives "Buffalo Alternate Parking Map | CURB", and the tagline keeps the bus route ban
in the description: "Buffalo alternate parking, block by block: which side is closed now and until when, and the winter night ban
on bus routes" (scripts/cities/buffalo.mjs ALTERNATE_WORDS, also the welcome card's rule, /buffalo/about and the share card's line).

- **Map**: each banned side colored by its next window, the page's own colors: red from 3 hours before 1:30 AM through 7 AM, amber
  the rest of the day, green out of season. Streets without a bus route are blank.
- **Sheet** (Elmwood Ave, east side, 10 PM Monday December 14; screenshot buffalo-page-3-sheet-elmwood.png): "Park until / Mon night", the facts "No parking Tue 1:30 to 7AM",
  "When tonight", "Fine $50", "Other side Mon night", the line "Mon night 12/14 → Tue 1:30 to 7 AM · no parking · tonight", and
  under the facts "Every night from November 15 to April 1, holidays included. Bus routes have no signs for this rule. Some winters
  the City announces a later start or an early end; this map follows the ordinance's dates." (also the about page's answer to "When
  does it apply?"). From 1:30 AM: "No parking / Until 7 AM".
- **Hover card and the other side's row**: the same night, "no parking", the morning's date and hours ("DEC 15 1:30 TO 7AM").
- **Alert**: one push around 9 PM each night the side closes, at every level and voice: "Move your car tonight" / "Elmwood Ave
  (East): no parking 1:30 to 7 AM."; set after midnight, "Move your car by 1:30 AM". Christmas morning too. An alert carries the
  next 96 mornings and each visit to the map renews them.
- **Share card**: "NO PARKING / EVERY NIGHT / 1:30 A.M. to 7 A.M." and "Move by 1:30 am" (city.json `og`).
- Credit in the menu and the welcome card: "Data from Open Data Buffalo; cross streets from the U.S. Census Bureau (TIGER/Line 2026)".

## Step two: alternate parking

**The rule as found.** On designated, signed streets, one side is closed from 6 PM Monday to 6 PM Thursday and the other from 6 PM
Thursday to 6 PM Monday, all year (the City's Department of Public Works moved the switch from Sunday and Wednesday at 4 PM in 2011:
WBFO, 2011-06-27, "6:00 p.m. Monday through 6:00 p.m. Thursday"). Some narrow West Side streets allow both sides in the warm months
(WBFO, 2017-02-09). In winter some side streets add a 9 AM to 4 PM alternate restriction from November 15, which the City delays
and suspends by announcement (the GIS service: "All posted Parking Restrictions are in effect, including 9AM-4PM Alternate Parking
Restrictions"). Fine: "Parking prohibited on alternate days $50.00" (§ 307-11). The ordinance's own text, the list of streets and
which side closes Monday to Thursday are not published (Open Data Buffalo: no dataset lists them).

**What the summonses show** (2026 through December 10, Public Domain): 61,251 ALTERNATE PARKING summonses, 57,064 with a place
and house number, 51,412 beside a block of their street (TIGER). The peaks are Monday and Thursday 6 to 9 PM (9,062 and 10,204
tickets), as the 6 PM switch predicts, then weekday mornings 9 AM to noon; few on weekends; about 5,000 a month all year. They point
to **2,636 blocks on 913 streets**: 2,077 with 3 tickets or more, 1,752 with 5 or more, 1,274 with 10 or more. Of the 1,752, **941
show the two-period pattern cleanly** (90% of their tickets on one side from Monday 6 PM to Thursday 6 PM and on the other side
from Thursday 6 PM to Monday 6 PM): 690 close the even side Monday to Thursday, 251 the odd side. No citywide convention: by street,
242 close the even side Monday to Thursday, 102 the odd side, 199 mixed. 811 blocks are mixed (the 9 to 4 winter rule, a block
whose sides changed, or wrong side tickets written in the day).

**It fits no existing view exactly**: a window of three days (Monday 6 PM to Thursday 6 PM) is no rule a city's data can hold
(a window crosses midnight once), and Duluth's weekly view switches once a week, on Sundays, for the whole city. So it isn't built.
Options for the owner:

- **A. Infer it from the tickets, like Syracuse.** Map the 941 clean blocks (a side closed "Mon 6 PM to Thu 6 PM" or "Thu 6 PM
  to Mon 6 PM"), labeled as read from the City's tickets, after a Street View sample of their signs agrees. Needs a new view:
  Duluth's weekly mode with two switches a week and the side per block (lib/city.js `weekAt`, lib/winter-ui.js weekly branch),
  the owner's design call. Biggest reach (most of Buffalo's 61,000 tickets a year), most work.
- **B. Ask the City for the list.** The streets with alternate parking, the side closed Monday to Thursday, and the 9 to 4 winter
  streets, from DPW or Parking Enforcement (Open Data Buffalo routes questions). Build when it arrives, on the same new view.
- **C. Show the evidence only.** On a block's sheet, "Alternate parking tickets here: 87 in 2026, mostly Monday and Thursday
  evenings", without claiming the rule; no alerts. Small and honest, but tells a driver less.

**Owner pick, 2026-12-14: A**, the half-week view: "BUFFALO · ALTERNATE PARKING", sides switch Monday and Thursday at 6 PM, and a
push "Switch sides by 6 PM tonight" at 5 PM on Mondays and Thursdays. Built on the cycle code Syracuse added (lib/city.js
`cycleOf`, a third kind, 'half'): see "On the page" below.

### The half-week data

Build: `node scripts/cities/buffalo-alternate.mjs` (it reads the caches `buffalo.mjs` fills), then `node scripts/cities/buffalo.mjs`,
which folds it into `segments.json`; tests: `npx vitest run scripts/cities/buffalo-alternate.test.mjs scripts/cities/buffalo.test.mjs`.
`data/buffalo/alternate.json` holds **847 blocks** (210 KB, 41 KB gzipped); in `segments.json` they are 845 blocks of their own
plus Berkshire Ave's two, whose rules ride on the three bus blocks they run along (741, 9852, 745), so one sheet shows both rules.
The bus route ban's 1,935 blocks and 277 mornings are byte for byte as before (`segments.json` grows to 709 KB, 111 KB gzipped).

- **A block** is a TIGER edge (id "T<TLID>") with its street, cross streets, neighborhood, house numbers and odd side, and for
  each side its compass name and the half-week it is closed: `mon-thu` (6 PM Monday to 6 PM Thursday) or `thu-mon` (6 PM
  Thursday to 6 PM Monday). `halfWeeks` gives both in Buffalo time; `k` the block's 2026 tickets and the share that fits.
- **What puts a block in**: 5 or more 2026 ALTERNATE PARKING summonses beside it (through December 10), 90% of them on one side
  (by house number) from Monday 6 PM to Thursday 6 PM and on the other from Thursday 6 PM to Monday 6 PM; under 90% of them on
  weekdays from 9 AM to 4 PM; and more of its 6 to 10 PM tickets on Monday and Thursday evenings than on Sunday and Wednesday
  ones, at least one.
- **Odd side**: TIGER's address ranges and the City's ticketed addresses agree on 836 blocks; the addresses alone place 10,
  TIGER alone 1.
- **The result**: 624 blocks close the even side Monday to Thursday, 223 the odd side. 2 are also on a bus route, where both
  rules apply.

**Left out, and why** (of the 2,636 blocks with 2026 tickets):

| Blocks | Why |
|---|---|
| 884 | Under 5 tickets: too few to read a pattern. |
| 811 | Mixed: neither pairing of sides and half-weeks fits 90% of their tickets (the 9 to 4 winter rule, signs changed during the year, tickets written on the wrong side, or two rules on one block). |
| 27 | A daytime rule: 90% or more of their tickets written on weekdays from 9 AM to 4 PM. Their signs post day hours, not the half-week (Loepere St: "NO PARKING 9AM-4PM TUE & THU"); when a side's days fall between Monday and Thursday, its tickets pass for a half-week. |
| 20 | They switch on Sunday and Wednesday: more of their 6 to 10 PM tickets on Sunday and Wednesday evenings than on Monday and Thursday ones. Their signs name other days (Choate Ave at 276: "NO PARKING 6PM WED TO 6PM SUN"). |
| 47 | No evening tickets on a switch night: they fit the half-week, but none of their tickets was written on a Monday or Thursday from 6 to 10 PM, when a half-week block's tickets cluster, so nothing shows they switch then. |

The first count (941 clean, above) is these 847 plus the 27, the 20 and the 47.

**Later work** (named, not built):

1. **The Sunday and Wednesday blocks** (20): the same view with the switch on Wednesday and Sunday at 6 PM, per block, after a
   Street View sample of their signs.
2. **The daytime rule**: the 27 blocks with posted day hours, and the 9 AM to 4 PM winter restriction the City starts from
   November 15 by announcement. Each side needs its days and hours, from the tickets or the signs; the winter one also needs the
   City's start, which no data carries.

### Street View checks (Google Street View, 2026-12-14; crops in ~/Documents/curb-next-cities/shots/buffalo-alt-sv*)

- **First round**, on the 941 blocks before the two filters: 5 signs read. 3 agree: Delham Ave, Delaware Ave to Edge Park Ave,
  north side "NO PARKING 6PM MON TO 6PM THU"; Columbus Ave, McKinley Pkwy to Abbott Rd, southeast side, the same; Sterling Ave,
  Linden Ave to Hertel Ave, east side, faded, Thursday to Monday (tentatively). 2 don't: Loepere St (the day rule) and Choate Ave
  at 276 (Wednesday to Sunday). 2 of 5 is more than 1 in 6, so the build stopped and the two filters were added: both blocks are
  now left out, and the other 3 stay in.
- **Second round**, on the 847, none of the first round's blocks: **12 signs read, all 12 agree**.

| Block | Neighborhood | The sign |
|---|---|---|
| Arbour Ln, Hancock Ave to Eden St | South Park | south side: 6 PM Mon to 6 PM Thu |
| Eden St, S Park Ave to McKinley Pkwy | South Park | south side: 6 PM Mon to 6 PM Thu |
| Choate Ave, S Park Ave to Ithaca St | South Park | north side: 6 PM Thu to 6 PM Mon |
| Rand Ave, Delaware Ave to Edge Park Ave | Parkside | north side: 6 PM Mon to 6 PM Thu |
| Knox Ave, Delaware Ave to Edge Park Ave | Parkside | south side: 6 PM Thu to 6 PM Mon |
| Wellington Rd, Linden Ave to Hertel Ave | North Park | east side: 6 PM Thu to 6 PM Mon |
| W Utica St, Rhode Island St to Shields Ave | West Side | north side: 6 PM Mon to 6 PM Thu |
| Massachusetts Ave, West Ave to Plymouth Ave | West Side | southeast side: 6 PM Thu to 6 PM Mon |
| Cleveland Ave, Cleveburn Pl to Elmwood Ave | Elmwood Bidwell | south side: 6 PM Thu to 6 PM Mon |
| Lafayette Ave, Horton Pl to Harvard Pl | Elmwood Bidwell | north side: 6 PM Mon to 6 PM Thu |
| Lisbon Ave, Parkridge Ave to Comstock Ave | University Heights | north side: 6 PM Mon to 6 PM Thu |
| Hagen St, Lang Ave to E Delavan Ave | Schiller Park | west side: 6 PM Mon to 6 PM Thu |

Each sign stands on one side; the data gives the other side the other half-week. Finding 12 took about 40 blocks: most show no
sign mid-block (the signs stand near the corners), and the East Side blocks tried in Lovejoy, Kaisertown and Kenfield showed none,
so the sample leans north and south. `buffalo-alternate.test.mjs` holds the 14 clear readings against the data.

### On the page

The city's page gets the half-week view, the cycle model's third kind (city.json `winter.semiweekly` = { at: 18, alert: 17,
days: [1, 4] }, `winter.from` 2026-12-10 to `winter.to` 2027-12-30; the switch, `data/buffalo/winter.json`, is on). A side closed
from Monday names the list of Mondays (`[-1, 18, 24, 0, 0, 5, "mon"]`), the other the Thursdays (`"thu"`): flag 4 the
side-switching rule, 1 holidays too, no tow flag.

- **Plate**: "BUFFALO · ALTERNATE PARKING" / "Sides switch Mon and Thu at 6 PM" / "Next switch: Thu 6 PM" ("6 PM today" on a switch
  day). No side for the whole city: each block's own.
- **Sides**: the closed side red, "No parking until Thu 6 PM"; the open one green, "Park until Thu 6 PM"; never amber. The sheet's
  facts: the switch's countdown, the $50 fine, the other side. Under them, "Side read from the City's tickets. The sign on your
  block wins." (city.json `words.winterAfterpass`); a bus route side keeps its own line. The legend keeps the page's words ("Clear",
  "Soon", "Now"), which the bus route sides share.
- **Push**: one at 5 PM the Monday or Thursday a watched side closes, "Switch sides by 6 PM tonight" / "Lafayette Ave, north side:
  no parking from 6 PM tonight to Thu Dec 17, 6 PM." A bus route watch keeps its 9 PM push.
- **A side with both rules** (Berkshire Ave, Parkridge Ave to Bailey Ave, north side): the map ranks each rule and keeps the
  stricter color (red while closed for alternate parking, the night ban's amber or red otherwise). The sheet keeps the page's own
  verdict and line, the night ban's, while the side is open and the ban comes first, with "Even side · OK until Thu Dec 17, 6 PM,
  then no parking to Mon Dec 21, 6 PM" under them; once the side closes, or closes first, the alternate verdict, its line, then the
  ban's.
- **Street pages and /buffalo/about**: "No parking from 6 PM Monday to 6 PM Thursday" on a street's sides. The about page, titled
  "Buffalo Alternate Parking Schedule and Rules", answers "How does alternate parking work in Buffalo?" (`words.rule`), "When does
  it apply?" for both rules (`words.when`) and "Is there a winter parking ban on bus routes?" (`words.faq`); its /cities card says
  "Alternate parking" and "Winter rules".
- **Checks**: `scripts/check-city.mjs buffalo` reads a Tuesday at 10 AM, Thursday 5:55 and 6:05 PM, and Berkshire Ave on a
  Tuesday and a Thursday evening; lib/winter-ui.test.mjs and lib/notify-core.test.mjs read the same words and pushes.

## Gaps

1. The City's announced start, delays and early end: not in any data. The map says the ordinance's dates, November 15 to April 1.
   A switch would need a shared change (a no parking rule under the winter switch) or a rebuild when the City announces.
2. The layer is older than the 2026-27 list (its service note mentions "11/15/2022"): 7 list lines it lacks are added from TIGER,
   7 lines it covers only partly are not (Michigan Ave, Smith St, Winspear Ave and the rest: their extents may be the list's
   shorthand, unchecked), 8 lines couldn't be placed to check.
3. One side vs both: N Division St (list both, layer even), Washington St (two overlapping list lines), S Division St (the layer
   names odd and even sides on different blocks; the list, odd).
4. The three "Winter Alternate Restriction" streets and the two Full Time streets are left out; the full time side's no parking at
   all times is a posted rule CURB doesn't map.
5. Segment ids are the layer's OBJECTIDs: stable while the City edits the layer, not documented as permanent. The 21 added blocks
   use TIGER TLIDs.
6. Towing: unknown.
7. An alert carries 96 mornings (about three months); a watch whose map isn't reopened by then goes quiet.
8. Alternate parking is read from the City's tickets, not a City list: a signed block with few tickets is blank, and a block whose
   signs changed can be wrong until the next year's tickets show it. The signs win.
9. The alternate parking lists run to December 30, 2027: rebuild before then (`buffalo.test.mjs` fails a month ahead).

## Questions for the City (Open Data Buffalo, Parking Enforcement)

1. Is the NFTA Route Winter Parking Restrictions layer kept current with the yearly bus route list? Busti Ave, Columbus Pkwy,
   Massachusetts Ave, Chicago St, Scott St and Niagara Square are on the 2026-27 list but not in the layer; Michigan Ave (Ohio to High
   St), Smith St and Winspear Ave are only partly in it. Could the layer be published on Open Data Buffalo?
2. North Division St, Elm to Main St: both sides (the list) or the even side (the layer)? South Division St: which side?
3. Is a car parked on a bus route between 1:30 and 7 AM in season towed, ticketed, or both?
4. Where is the season's start, delay or early end announced first, and could it be published in a form a map can read?
5. Could the alternate parking streets be published: each block, the side closed 6 PM Monday to 6 PM Thursday, and the streets with
   the 9 AM to 4 PM winter restriction?
6. What do the three "Winter Alternate Restriction" streets (Jersey St, Lakeview Ave, Fourth St) mean for the night ban?
