# Santa Barbara

Built 2026-11-30 as a preview. Data build: `scripts/cities/santa-barbara.mjs` → `data/santa-barbara/` (format in
[city-build.md](city-build.md)); tests: `scripts/cities/santa-barbara.test.mjs`.

## How the rule works

- **Posted signs, each curb its own schedule.** "Find street sweeping days and times for every street in Santa Barbara",
  says the City's page ([santabarbaraca.gov/StreetSweeping](https://santabarbaraca.gov/StreetSweeping)); the schedule is
  posted on signs and parking enforcement runs "in signed sweeping areas". The City's 2026 routes give each curb a line and
  the sign's words ("Thursdays 9am to 12pm", "2nd & 4th Fridays 8am to 12pm").
- **Residential by day, commercial by night.** "Residential neighborhoods are swept during the daytime and the commercial
  and arterial routes and downtown business areas are swept overnight." Residential streets are swept every week (two or
  three hour windows, Monday to Thursday) or twice a month (1st & 3rd or 2nd & 4th weekday, 8 AM to noon on most). The
  commercial routes run 1 to 4 AM: one night a week, or Monday, Wednesday and Friday. Residential sweeping is the
  Sustainability & Resilience Department's Creeks Division, commercial sweeping the Public Works Streets Division.
- **Holidays**: "Street sweeping (and parking enforcement in sweeping zones) is canceled" on 12 holidays in 2026 (New
  Year's Day, MLK Day, Presidents' Day, Cesar Chavez Day on March 31, Memorial Day, Juneteenth, Independence Day kept on
  Friday July 3, Labor Day, Veterans Day, Thanksgiving and the day after, Christmas) and on January 1, 2027. "There will
  be no shift in schedule or make-up days." `holidayRule: "all"`. The rest of 2027 is derived (below).
- **Rain**: sweeping and its parking enforcement are also canceled in steady rain, announced on the page and the Street
  Sweeping Hotline, (805) 897-1903 ("Please do not assume that any rain results in automatic cancelation"). On
  2026-11-30 the page canceled Monday Nov 30 and Tuesday Dec 1 for rain. The map does not know about these: the words
  point to the page and the hotline.
- **Fine: not found.** The FY 2027 Schedule of Penalties, Fees, and Service Charges (Resolution 2026-059, effective
  2026-07-01, "Parking Violation Penalties and Related Fees") has no street sweeping line. Its candidates are SBMC
  10.12.150(b) "Failure to obey posted sign" ($60) and 10.44.020 "Prohibited parking" ($65); a violation it does not list
  is $55. Third party pages quote $55 to $70. `fine: null` until the City says which. **Tow**: the City's pages speak only
  of citations; `tow: "no"`.
- Contacts: residential sweeping Creeks@SantaBarbaraCA.gov, commercial sweeping Streets@SantaBarbaraCA.gov, hotline
  (805) 897-1903.

## The data

| Source | What it gives | Notes |
|---|---|---|
| [Street Sweeping Routes 2026](https://services3.arcgis.com/hMpg7vsYb74pEKjX/arcgis/rest/services/StreetSweepingRoutes2026_WFL1/FeatureServer/2) (item b663a3ff05454b52a66b62d8325425d7) | 3,471 lines: `Route_Type` (Residential, Commercial) and `Schedule` (40 strings) | The layer of the City's [street sweeping map](https://santabarbaraca.gov/streetsweepingmap). Edited 2026-11-24; its description lists the November 2026 changes (San Roque, Ontare, Miradero, Junipero and Pueblo, the Cottage Hospital area). Credit: "Sustainability & Resilience and Transportation Department, City of Santa Barbara". No license text. A same content copy is Street_Sweeping_2026/FeatureServer/8 |
| [SBC Centerlines](https://services.arcgis.com/KkJhFbLnXVqahKz2/arcgis/rest/services/SBC_Centerlines_20210908/FeatureServer/0) (Santa Barbara County) | Street centerlines with names, address ranges, class and the NG9-1-1 road id `RCL_NGUID` | 2021 edition, data edited 2025-08-20. Read inside the routes' box: 4,157 lines, 3,960 of class Street or Highway. The County's disclaimer: reference use, no warranty |
| [Address Points](https://services.arcgis.com/KkJhFbLnXVqahKz2/arcgis/rest/services/Address_Points/FeatureServer/0) (Santa Barbara County) | House number and street only, City = SANTA BARBARA: 43,531 points | Only the odd side check reads them |
| [Neighborhoods](https://services3.arcgis.com/hMpg7vsYb74pEKjX/arcgis/rest/services/Neighborhoods_Clean_Community_Version/FeatureServer/0) (City) | 32 neighborhoods | `h` and the welcome card (26 with 15 or more blocks) |
| [Street Sweeping Areas](https://services3.arcgis.com/hMpg7vsYb74pEKjX/arcgis/rest/services/Street_Sweeping_Areas_2023/FeatureServer/0) (City) | 27 area polygons with a schedule ("2nd & 4th Tuesdays", "Wednesdays & Thursdays") | Drawn on the City's map with the routes; edited 2026-11-10. The cross-check |

License: none of the layers states one. All are public layers the City and County publish for their own public maps,
with no "internal" or "do not share" text; the routes layer's credit line is shown (`credit` in city.json). The City's
[website policy](https://santabarbaraca.gov/government/priorities-policies/website-policies) reserves reuse of "web
content from a City server" to written permission, but it covers santabarbaraca.gov, its subdomains and sbcity.com,
not the City's ArcGIS Online layers. Worth a line to the City before the map goes public. The layers' editor account
fields (`Creator`, `Editor`) are never requested.

No parking citations are published, so there is no ticket cross-check.

## How it was placed

- **Schedules.** `parseSchedule` reads every string with hours: weekdays (singular or plural, or "Mondays/Wednesdays/Fridays"),
  the weeks of the month ("1st & 3rd" = weeks mask 5, "2nd & 4th" = 10, "1st" = 1, none = every week), and the window
  with AM or PM and minutes ("6:30am to 7:30am"). Left out: 41 "Not Swept" lines (5.9 km) and 18 lines that cannot be
  read: 13 commercial "Wednesdays 2x A Month" (3.3 km in the Upper State area, no hours and no weeks) and 5 residential
  "2nd & 4th Mondays" or "2nd & 4th Tuesdays" with no hours (2.8 km).
- **Curb to block side.** The lines run 3 to 9 m off the centerline, one per curb: under 1% of their length lies within
  2.5 m of it. Each line is sampled every 5 m; a sample goes to the nearest County centerline of class Street or Highway
  within 30 m running the same way (within about 37 degrees), on the side where it lies (`matchCurbs`, shared with
  Santa Monica and Glendale). 494.7 of 499.1 km are placed; 21 lines (2.5 km) are mostly unplaced, along streets the 2021
  County centerline lacks or where the line strays from it.
- **What a side keeps.** A schedule carried by at least 15% of the block and 15 m of curb (60% of a block under 25 m).
  71 sides with only stray corner curb (0.5 km) keep nothing. 53 sides keep two schedules (an area boundary down the
  street, or a curb whose schedule changes partway): shown both.
- **Blocks** are the County centerlines, keyed by the number of `RCL_NGUID` ("05852@sbsheriff.org" → "05852"), which
  the NG9-1-1 data keeps from edition to edition. 87 pieces under 20 m with a cross street at both ends are left out.
- **The odd side**: the County address points of the block's street where 4 or more decide with 80% agreement, else the
  centerline's ranges. They agree on 1,533 blocks; the points correct the ranges on 12 (De La Vina St 1000 block, E
  Yanonali St 200 block, Reef Ct ...) and settle 6 more; 570 rely on the ranges alone, 51 have neither.

Result (`data/santa-barbara/report.json`): **2,172 blocks, 4,165 sides, 4,654 rules**. 1,993 blocks have both sides:
756 with different rules on each side (mostly the weekly streets, for example W Victoria St, Wednesday on the southeast
curb and Thursday on the northwest one), 1,237 the same (mostly the twice a month neighborhoods). 589 sides have only
the commercial 1 to 4 AM rules. `segments.json` is 678 KB.

## Cross-check: the City's own map

The City's street sweeping map draws the routes over sweeping areas, each with its own schedule. Of the 3,200 sides
with daytime rules inside an area, **3,008 (94%) agree with it** (the weekday is one of the area's and the weeks of the
month match). Among the 192 that do not are area boundary streets (Oceano Ave and Barranca Ave on the Mesa carry both
the 1st & 3rd and the 2nd & 4th Friday) and the November 2026 route changes the areas do not show yet (W Junipero St and
W Pueblo St moved to Wednesday and Thursday 1 to 4 PM, the 1st Wednesday and 1st Thursday route around Cottage
Hospital, Miradero's 8 to 9 AM). 376 daytime sides lie outside every area. Details in `report.json` `areaCheck`.

## Unverified

1. **The fine** (above): no street sweeping line in the City's penalty schedule.
2. **The commercial night routes.** The map shows them and the page says the commercial and arterial routes are swept
   overnight, but not that they are posted. They are shown (589 sides only at night), the safe reading: a driver who
   moves for a sweep that is not enforced loses less than one who is ticketed.
3. **2027 holidays after January 1** are derived from the 2026 list and its rule (a Saturday holiday kept the Friday
   before; a Sunday one assumed kept the Monday after): Juneteenth on Fri Jun 18, Independence Day on Mon Jul 5,
   Christmas on Fri Dec 24 and New Year's Day 2028 on Fri Dec 31. `holidaysNote` in city.json says so. Check the page
   when the City posts 2027.
4. The 18 unreadable lines: which weeks and hours "Wednesdays 2x A Month" means, and the hours of the 5 hillside lines.
5. Rain cancellations are not in the data; the page and the hotline announce them day by day.
6. The County centerline is the 2021 edition; a few newer or private streets carrying routes are missing (21 lines).

## Questions for the City

1. May CURB reuse the Street Sweeping Routes 2026 layer in a free public app, with the credit line?
2. Which code section and amount does a street sweeping ticket carry (the FY 2027 schedule has no street sweeping line)?
   Can a car be towed?
3. Are the commercial 1 to 4 AM routes posted and ticketed like the residential ones?
4. "Wednesdays 2x A Month" (commercial, Upper State): which Wednesdays, and what hours? The 5 residential lines with "2nd
   & 4th Mondays" or "Tuesdays" and no hours: what hours are posted?
5. The 2027 holiday list, when it is ready.
6. Could the routes layer carry the street name and a stable segment id, and the sweeping areas be updated with the
   November 2026 changes?
7. Would the City publish parking citations (date, time, location, violation)?

Contacts: Creeks@SantaBarbaraCA.gov (residential sweeping), Streets@SantaBarbaraCA.gov (commercial sweeping), Street
Sweeping Hotline (805) 897-1903.

## What the page needs

- Nothing new: weekly, twice a month and 1st-week rules, minutes ("6:30") and 1 to 4 AM night windows are all in the
  rule format already. The rain cancellations are the City's day by day call: `words.dataNotes` points to the page and
  the hotline.
- `credit` and `creditUrl` in city.json carry the routes layer's credit line.
