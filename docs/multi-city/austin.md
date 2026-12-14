# Austin

Built 14 December 2026 (`scripts/cities/austin.mjs` → `data/austin/`), following [city-build.md](city-build.md) and the
paid curb pattern of [mendoza.md](mendoza.md) and [buenos-aires.md](buenos-aires.md) (city.json `kinds`), and public the
same day (`scripts/cities/public.mjs`; the owner: "as soon as we can build a city we build it and publish it", and the
City's Parking Zones are Public Domain). Every number below is in `data/austin/report.json`. Anything marked "unverified"
could not be confirmed that day. No people's names.

## Short version

- **The City publishes its curbs as rules, block side by block side, with hours.** Parking Zones (data.austintexas.gov
  2342-grqa, public domain, edited 14 December 2026) is 5,602 curb lines: pay stations, app paid curbs, no parking,
  residents' permit hours, loading and valet zones, accessible spaces, bus stops, unrestricted curbs. No join to signs,
  no guessing the hours.
- **It covers central Austin only**: downtown, the University and West Campus, East Austin, South Congress and Bouldin,
  Rainey, and the residential permit areas around them, with a few zones further out. The map draws nothing elsewhere
  and never calls a blank street free.
- **Four kinds of side**: paid in its hours (blue), no parking at set hours (red and amber by the clock, with alerts),
  no parking at any time (gray), free (green). 1,868 sides on 1,232 blocks.
- **What CURB can't draw yet is left out, never drawn as free**: time limits, a curb paid at some hours and no parking
  at others (165 sides, 118 of them the "Hybrid" permit areas: app paid by day, permit only at night), sides the data
  covers for less than half their curb (667).
- **Residents' permit hours read as no parking.** For a car without the area's permit that is what they are ("All
  vehicles parked in RPP-designated areas must display a valid permit"); a car with the permit may stay. The page has no
  permit words yet: see "Shared changes proposed".

## How parking works

Sources: the City's Paid Parking page, Ordinance 20250213-026 (City Code chapters 12-3 and 12-5, effective 24 February
2025), the Municipal Court's fine schedule (Active Statute Fee, 12/07/2026), the Residential Permit Parking page and its
rules (effective 16 July 2025), and the parking regulations and tickets page. All read 14 December 2026; the City's pages
show no dates.

1. **Paid parking.** Pay stations and the Park ATX app ("Use the Park ATX app to start, extend, or manage your parking
   session"; some curbs are "mobile-pay only"). Downtown, "I-35 to Lamar Boulevard, and Lady Bird Lake to 10th Street":
   Monday and Tuesday 8 a.m. to 6 p.m., Wednesday through Friday 8 a.m. to midnight, Saturday 11 a.m. to midnight, no
   Sunday hours. South Congress (Park ATX app only): Monday through Saturday 8 a.m. to midnight, Sunday 1 p.m. to
   midnight; other areas have their own hours, and the data carries each curb's. Q2 Stadium's curbs are paid only "on
   Q2 Stadium event days", 8 a.m. to midnight (left out: no dates in the data). The hourly rate rises through the
   session, and the 10th hour is the "maximum time in a single parking session"; the data gives curbs 3, 5 or 10 hour
   limits. Accessible placards and plates park at meters without paying.
2. **Holidays.** "City parking meters are not enforced on: New Year's Day, Independence Day, Labor Day, Thanksgiving Day,
   Christmas Day." City Code § 12-3-9 names the days: January 1, July 4, the first Monday in September, the last Thursday
   in November, December 25. No day moves when one falls on a weekend (2026: July 4 is a Saturday; 2027: a Sunday). They
   exempt only the meter sections: "Residential parking signs are just like any regulated sign and can be enforced at
   any time." So holidays stop the paid rules (flag 128, `holidayRule: 'all'`) and nothing else (no parking rules carry
   flag 1). 2026 and 2027 are in city.json.
3. **Residents' permits (RPP).** Color areas (Orange around the University: permits expire July 31; the others December
   31). "All vehicles parked in RPP-designated areas must display a valid permit"; only commercial vehicles may stay up
   to 30 minutes without one; guests use visitor hangtags or day passes. Violators face "citation and/ or towing at
   the owner's expense." A "Hybrid" area is "a designated parking area within a RPP zone that integrates a pay-to-park
   component".
4. **Loading and short stops** (City Code § 12-5-25, 26, 34). Commercial zones: commercial vehicles only, 7 a.m. to 7 p.m.
   except Sunday unless posted, 30 minutes. Customer service zones: anyone, "not to exceed 15 minutes or the posted
   limit", flashers on. Passenger zones: "an attended motor vehicle ... not to exceed five minutes", flashers on. Valet
   zones: curb spaces "where an attendant may receive or return vehicles". None of them is a place to leave a car.
5. **Fines** (Municipal Court, early payment / standard, $5 court cost included): no payment at a meter $50 / $75;
   extending time beyond the limit $25 / $40; no parking area $35 / $50; resident only zone $35 / $50; loading zone $25 /
   $40; commercial service zone and customer service zone $50 / $75; passenger zone $35 / $50; tow away zone $75 / $100.
   city.json `fine` is the no parking standard, $50.
6. **Towing.** "The Austin Transportation and Public Works Department does not tow vehicles." Austin Police tow on Sixth
   Street between Red River and Brazos, Thursday through Sunday 9 p.m. to 3 a.m. ("Austin Police will tow vehicles from
   this area"); cars in passenger zones (§ 12-5-34) and RPP violators may be towed. city.json `tow`: "sometimes".
7. **Who.** Austin Transportation and Public Works: "Parking Enterprise manages on-street parking", including "parking
   meters, parking and valet enforcement, and specialized zones such as commercial delivery", and "residential parking
   permits". Austin Police tow; tickets go to the Austin Municipal Court.
8. **Time.** America/Chicago, daylight saving time as the rest of the central US.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| The rule of every curb | Parking Zones, [2342-grqa](https://data.austintexas.gov/d/2342-grqa) (ArcGIS `Parking_Inventory_FME_UPDATE_view`, layer 0) | 5,602 lines, edited 14 Dec 2026. Public domain, attribution "City of Austin, Texas - data.austintexas.gov". One line per use of a stretch of curb: `PARKING_TYPE`, `HOURS_OF_OPERATION` (as the sign says it) and the same hours as JSON in `DAY_HOUR_CONCATENATE` (unreadable on 111 lines: 12 cut off at 256 characters, 61 fragments, 21 event days, 17 empty), `TIME_LIMIT`, `PARKING_SPACES`, `SEGMENT_ID`, `BLOCK_NAME` ("COLORADO ST 401 EC": street, block, curb) |
| Street centerlines | Street Centerline, [8hf2-pdmb](https://data.austintexas.gov/d/8hf2-pdmb) (ArcGIS `TRANSPORTATION_street_segment`) | 9-1-1 street segments with `SEGMENT_ID`, names and left and right address ranges, updated daily. No license in its metadata, so the portal's terms make it public domain ("Unless otherwise noted in metadata, datasets ... are in the public domain"; credit to the City and the department asked). Its editor fields are never fetched |
| Parking spaces, pay stations | Layers 1 (30,787 space points) and 2 (865 pay stations) of the same service | Not used: the zones carry the rule |
| Tickets | Not found | No citations with time and place on data.austintexas.gov (searched 14 December 2026): no cross-check |

A stretch whose use changes with the hour ("Flex" in `ZONE_TYPE`: loading by day and paid in the evening, permit by day
and free at night) is several lines sharing one `PARKING_ZONE_ID` and one geometry; every "Hybrid" zone is a residents'
permit line beside an app paid line (143 zones); "Regular" is one use all week. The City defines Flex nowhere (no data
dictionary): this reading is the build's. `RPP_DISTRICT` is a color (Green, Pink, Red, Orange, Teal, Blue, Purple) on
paid curbs as well as permit ones: unverified, maybe the permit area around the curb.

## What each type means here

For an ordinary car: no permit, no placard, no commercial plate. Lines by type in the layer, and what CURB makes of them
(`USE` in the build).

| PARKING_TYPE | Lines | For an ordinary car | On the map |
|---|---|---|---|
| Paystation Zone, Mobile Pay, Parking Meter Zone | 1,539, 309, 1 | Pay in the posted hours | Paid (flag 128), free outside them |
| Unrestricted Parking | 713 | Park, no fee | Free, at its hours |
| No Parking, Bus Stop | 1,475, 25 | No parking | No parking (flag 32) |
| Residential Parking Permit | 674 | Permit only in the posted hours | No parking at those hours |
| Commercial Service Zone, Customer Service Zone, Passenger Loading Zone | 125, 190, 47 | Commercial loading, or a stop of 15 or 5 minutes with flashers on | No parking at those hours |
| Valet Parking Zone, Special Reserved, Reserved, Police Only, Pedicab Zone, Bicycle Parking Zone | 67, 58, 3, 24, 3, 39 | Not for an ordinary car | No parking at those hours |
| Marked ADA Zone | 198 | Placard or plate only | No parking |
| Time Limited Parking | 61 | Park up to the limit (2 hours on most) | A time limit: not drawn |
| Other | 51 | Not said | Not drawn |

Hours no line of a zone covers are free: the general rule, parking allowed where no sign says otherwise (a permit
zone's weekend, a loading zone's night). Except in a zone whose only lines are "Unrestricted Parking" for part of the
week: the data names those free hours and nothing else, so the rest is unknown. Where two lines of a zone cover the same
hour (an "Unrestricted ... 12PM-7AM" beside a permit "7AM-12MID"), the stricter wins.

## How it was built

- **Blocks** are the City's street segments; a block's id `c` is its `SEGMENT_ID`, the id each parking zone names
  (stability unverified: ask). Cross streets come from the segments that meet it (the Santa Monica code), house numbers
  and the odd side from its address ranges.
- **Zones to sides.** Each zone goes on the segment its `SEGMENT_ID` names. Every 2 m of its line is matched to the
  nearest point of the centerline; the zone goes on the side where its line lies when it lies 1.5 m or more off the
  centerline with 80% on one side (4,366 zones), else on the side its curb code names (NC, SC, EC, WC), read against the
  centerline's direction where the zone is (262 zones, most drawn on the centerline itself). Left out: 175 zones 30 m
  or more from their segment (lots along Zilker Park, medians), 10 that name no segment, 3 whose side can't be told and
  18 with no weekly hours ("Event Days").
- **The side codes against the geometry.** Of the 4,366 zones placed by their line, 4,308 (98.7%) lie on the side their
  curb code names. The other 58 go where their line lies: a slip in the code seemed likelier than a line drawn on the
  wrong side of the street, but it is a question for the City (examples in the report). The tests hold two downtown
  zones to their side: COLORADO ST 401 EC east of a northbound centerline (right), W 5TH ST 200 SC south of a westbound
  one (left).
- **A side's rule, hour by hour** (`sideWeek`). A side is drawn when the City's zones cover at least half of its curb
  (the block less 15 m at each end, where the cross street and the corner take the curb). Then each quarter hour of the
  week takes the rule of most of the listed curb: no parking where half or more is no parking, else paid or free as
  most of the curb open to parking is. A short no parking stretch at a corner doesn't color a paid side; a long one
  does. A side with a time limit or "Other" in some hour, or paid at some hours and no parking at others, is left out.
- **Rules.** Paid: one rule a run of paid hours, flagged 128, stopped by the meter holidays. No parking: one rule a run,
  flagged 1|32 (holidays too), a run past midnight as one rule (`[1, 18, 8]`: Monday 6 PM to Tuesday 8 AM). All week no
  parking: seven all-day rules, the never kind. Free: no rules.
- **Hours** are read from `HOURS_OF_OPERATION` as written (349 different strings: "Mon-Tue: 8AM-6PM, Wed-Fri:
  8AM-Midnight, Sat: 11AM-Midnight", "Thurs: 7PM-12MID, Fri: MID-4AM & 7PM-12MID", "Sat-11AM-12MID", "Wed_Fri"), and
  from the JSON field where the text can't be read. The two agree on 5,411 lines and differ on 79 ("Mon-Fri: 7AM-5PM"
  against JSON 8 to 14:30; "Mon-Sun: All Day" against 7 to 19): the text wins, the lines are in the report.

## Result (14 December 2026)

- 2,740 sides placed, 1,868 drawn on 1,232 blocks (636 with both sides): paid 675 (55.8 km of curb), no parking at set
  hours 394 (38.6 km), never 535 (54.7 km), free 264 (27.1 km). 10,229 rules; `segments.json` is 0.42 MB.
- What made each side's rule. Paid: pay stations 605, app paid 70. At set hours: residents' permits 337, no parking 43,
  loading, valet, reserved and bus stops 14. Never: no parking 388, residents' permits at all hours 86, valet 14,
  customer service zones 11, reserved 8, bus stops 7, passenger loading 7, accessible spaces 6, police 6, others 2.
  Free: unrestricted 264.
- Left out: 667 sides the zones cover under half; 165 paid at some hours and no parking at others (118 in the Hybrid
  permit areas, 47 downtown where loading or valet hours share a curb with meters); 27 time limited; 12 "Other"; 1 with
  hours the data leaves out.
- The page check (`scripts/check-city.mjs austin`) passes: the citywide view, street zoom, each kind's sheet, a no
  parking window with its alert, the calendar's time zone, an address search and a shared link.

## Street View check (14 December 2026)

Two sides read in Google Street View, one paid and one with permit hours. No contradiction found, and the data is
unchanged.

- **Colorado St, W 6th St to W 7th St** (block 2018710), east side, drawn as paid Monday and Tuesday 8 AM to 6 PM,
  Wednesday to Friday 8 AM to midnight and Saturday 11 AM to midnight. At 604 Colorado St (March 2024), looking north,
  the east curb has a PAY TO PARK sign with the Park ATX mark and cars parked along it: the side matches. The same post
  carries a red NO PARKING / BUS ONLY sign for late nights (it reads like Thursday to Saturday 8:30 PM to 3 AM),
  probably for part of the curb, which the map doesn't show: a rule on part of a side, like the 667 sides left out.
- **Amy Cir, Brandi Ct to Austin Woods Dr** (block 2010279), east side, drawn as no parking Monday to Friday 8 AM to
  4 PM (permit hours). At 4017 and 4018 Amy Cir (April 2024), no sign in view on that stretch in three views.
  Inconclusive: the zone may be newer than the imagery, or its signs may sit at the block ends.

## What the map can and cannot say

- It can say: this side is paid now, until midnight; free until Monday 8 AM; no parking from 8 AM to 5 PM on weekdays
  (with an alert before it starts); no parking at any time; free all day.
- It cannot say: that a spot is legal (driveways, hydrants, corners and signs the zones don't list); a time limit, so
  2 hour curbs are left out; the paid hours of the Hybrid permit areas; event day meters; anything outside the zones'
  area. A blank street is not free, and the data notes say so.
- A block with one side drawn shows it on the street's centerline (the page's way for a lone side): its sheet names the
  side.

## Unverified

- The meaning of `ZONE_TYPE` (Flex, Hybrid, Regular) and `RPP_DISTRICT`: the City defines neither on the dataset.
- Whether `SEGMENT_ID` and `PARKING_ZONE_ID` stay the same when the layers are edited (saved alerts key on the segment).
- Whether an ordinary car may park in a valet or loading zone outside its posted hours (the build says yes: no line
  covers those hours).
- Which of the two hours fields is right where they differ (79 lines), and the 58 zones whose line and curb code name
  different sides.
- Whether the 667 sides under half covered are curb nobody may park on (corners, driveways, bus stops) or curb the
  inventory hasn't reached. Downtown, Congress Ave's 900 block lists 39 m of a 110 m block.
- Each meter's time limit: 3, 5 or 10 hours in the data, under the City's 10 hour session; no sign was read.
- How often the inventory is checked against the street (the dataset says changes "may not be immediately reflected").

## Questions for the City

1. Is the Parking Zones inventory complete where it reaches, and what is on the curb it doesn't list (corners,
   driveways, bus stops)? A data dictionary for `ZONE_TYPE` and `RPP_DISTRICT` would settle the rest of this list.
2. Do `SEGMENT_ID` and `PARKING_ZONE_ID` stay stable between edits?
3. Where `HOURS_OF_OPERATION` and `DAY_HOUR_CONCATENATE` differ (79 lines, listed in the report), which one is the sign?
   And the 58 zones whose line lies on the side other than its curb code?
4. Outside its posted hours, is a valet, loading or customer service zone open to any car?
5. City Code § 12-3-9 says "the last Thursday in November": in 2028 that is November 30, a week after Thanksgiving. Which
   day are meters free?
6. Parking citations with date, time and block (anonymized), the data "when tickets land" needs.
7. The event day calendar for the Q2 Stadium meters.

## Shared changes proposed

Not made here (shared files change in one place, by the project owner):

- **A mixed side** in lib/city.js and index.html's KIND: paid windows (flag 128) and no parking windows (flag 32) on one
  side, the card saying "Paid until 6 PM" or "No parking until 8 AM" by the hour. It would draw the 165 sides left out,
  the Hybrid permit areas among them.
- **A permit flag** (say 256) for "no parking except with the area's permit": the verdict "Permit only until 5 PM", the
  badge "PERMIT", the push "Permit parking from 8 AM tomorrow". Austin's 423 permit sides read "No parking" today.
- **Time limits** on city pages (San Francisco's curb-limits already words them): "2 hr limit, 7 AM to 7 PM". It would
  draw the 27 time limited sides and could add the meters' limits to the paid card.

Made when Austin went public (14 December):

- **The words for an empty area**: a kinds city says "No data for these streets. Blank doesn't mean free: the posted sign
  wins." (city-page.mjs built "No parking rules rule here"), and "No curb on the map within 80 m" near a blank curb.
- **Its readable pages**: /austin/about keeps every city's frame in Austin's terms (city.json `words.faq`,
  `words.holidays`, `fineNote`: where and when you pay, the meter holidays of City Code § 12-3-9, the fines and who tows,
  permit streets, a blank street isn't free), and /austin/n says "Paid", "Free all day" and "No parking, any time".
- **A window that ends at midnight** reads "7 AM to 12 AM", not "7 to 12 AM", and a whole day "all day" (lib/city.js
  hoursText), on the street pages and in the pushes.

## Build and publish (14 December 2026)

- `node scripts/cities/austin.mjs` (add `--refresh` to fetch again; about 34 MB cached in `private/cache/austin/`,
  gitignored), then the basemap (`basemap/cities/austin.pmtiles`, 8.0 MB, cut by hand with `pmtiles extract` from planet
  build 20261213 over the region `basemap-city.mjs` would use: z12 tiles around every block, z0 to 13), then the
  generators in [launch-when-approved.md](launch-when-approved.md) step 3, `node scripts/cities/og-city.mjs austin` and
  `npm run build:llms`, and `node scripts/check-city.mjs austin <site>`. Tests: `npx vitest run scripts/cities/austin.test.mjs`.
- Committed with the public map: `data/austin/`, the basemap and its line in `basemap/cities/index.json`, and the
  generated pages and files (`austin.html`, `austin/about.html`, `austin/n/`, `manifest-austin.json`, `og-austin.png`,
  `lib/city-configs.js`, `vercel.json`, the sitemaps, `llms.txt`).
