# San Mateo

Checked 2026-10-18 (`scripts/cities/san-mateo.mjs` → `data/san-mateo/report.json`), following
[city-build.md](city-build.md). The City's data cannot tell which streets get tickets today, or on which days and hours.
**Since 2026-12-13 there is a local preview** (not public, never pushed or deployed): the posted streets of the City's
2019 sign layer, with those signs' hours, built to be checked on Street View while the City answers. See
[Local preview (December 2026)](#local-preview-december-2026). Every number below is in the report.

## How the rule works

From the City's [Residential Street Cleaning](https://www.cityofsanmateo.org/2148/Residential-Street-Cleaning) page:

- **Most streets are not posted.** "Most neighborhood routes do not have signage restricting parking during street
  cleaning ... We ask residents to voluntarily move their cars." Residential roads are swept about twice a month, most
  routes early in the morning.
- **Some streets are posted and ticketed.** "Some high traffic streets are posted with a 'No Parking' sign that states
  the time and day of the week the street vacuum comes through. The Police Department will issue citations for
  violations of the posted restrictions." **$41**. No tow is mentioned.
- **Holidays:** "We street clean every day of the year except for City Holidays." The City's Holiday Closures calendar
  lists only the next few (Veterans Day, Thanksgiving and the day after, Christmas 2026, New Year's Day 2027); no 2026 or
  2027 list was found.
- **2018 changes** ([Street Sweeping Program Improvements](https://www.cityofsanmateo.org/3688/Street-Sweeping-Program-Improvements)):
  routes were reset by how much trash each street collects (low, moderate, high), and "parking restriction signs are
  expanded in red/high generation areas". The page shows only the trash map; the new signage map it mentions is not on it.
- Downtown is swept three times a week, daily from November to January
  ([Business Area Street Cleaning](https://www.cityofsanmateo.org/2147/Business-Area-Street-Cleaning)); El Camino Real
  "16 times between March and September and 10 times between October and February".
- The City's "What is my sweeping day?" link goes to a private site (Xtreet); its own MyStreet tool link returns 404.

## The data

All in the City of San Mateo's ArcGIS organization, public, no license stated:

| Layer | What it is | Edited |
|---|---|---|
| [StreeSweep_Times](https://services2.arcgis.com/g26Y0m7OCdjU0ObA/arcgis/rest/services/StreeSweep_Times/FeatureServer/2) | Today's schedule: 25,700 parcels, each with its route ("10a", "10b": on most blocks the two sides have different routes, on different days), day, weeks and sweep time. **No field says posted or not.** Only street, route and schedule are read, with the parcel's centroid | 2026-09-23 |
| [SignedNoParking_10_2019](https://services2.arcgis.com/g26Y0m7OCdjU0ObA/arcgis/rest/services/SignedNoParking_10_2019/FeatureServer/0) | The street sweeping "No Parking" signs: 406 line pieces on 95 streets, drawn along the curb (5 to 12 m off the centerline), with route, day, weeks and hours ("10B, THU, 2/4, 8-10 AM"; downtown "MWF, WEEKLY, 4-6 AM") | 2019-10-10 |
| [Streets_8_9_23](https://services2.arcgis.com/g26Y0m7OCdjU0ObA/arcgis/rest/services/Streets_8_9_23/FeatureServer/0) | Street centerline, 2,889 segments with address ranges and cross streets | 2023-08-09 |
| SweeperRoutes_10_10_2019 | 8,396 sweeper route lines (winter and summer schedules). Not used | October 2019 |

No San Mateo County dataset was used. The City publishes no parking citations.

## What was checked

The 2019 sign layer is the only data that says which streets are posted. Each signed piece was put on the centerline
segment and side it runs along (753 signed sides; 2 pieces on Vannessa Dr found no segment), and compared with today's
schedule for the parcels on that side (23,708 of 25,700 parcels placed on a segment and side):

| Signed sides | Count |
|---|---|
| Same days, weeks and hours as today's schedule | **50** |
| Same days and weeks, other hours | 268 |
| Other days or weeks | 205 |
| No parcel on that side to compare (commercial frontage, downtown) | 228 |
| Two signs that disagree on one side | 2 |

Where the two can be compared, they disagree on 90% of the signed sides. Examples: Woodside Wy, signed Tuesday 1st and
3rd 8-10 AM, today 9-11 AM; N Kingston St, signed 7-9 AM, today 5-7 AM; downtown, signed 4-6 AM, today 3-5 AM; 1st Ave
between Claremont and Delaware, signed Wednesday, today Thursday. They agree on parts of S Claremont St, N Ellsworth Ave,
S Delaware St and S Eldorado St.

## Why there was no map (October 2026)

- A map from the 2019 signs would put a wrong day or wrong hours wherever the City has changed routes and signs since
  2019, and the comparison suggests that is most of them.
- A map from today's schedule would mark every street no parking for two hours twice a month, when the City says most
  streets are not posted and get no tickets.
- A map of only the 50 sides where both agree would leave most posted streets off, and they would look unswept.

## Local preview (December 2026)

Built 2026-12-13 on the local branch `feat/san-mateo-preview` (never pushed, never deployed, not in
`scripts/cities/public.mjs`). An email asking the City which streets are posted today, and with what hours, went out the
same day; no answer yet, and no second email. The preview does not settle the question above: it puts the 2019 signs on a
map so they can be checked on Street View, side by side with today's schedule.

**What it shows.** The 753 sides the 2019 layer lists as posted, on 407 blocks (Streets_8_9_23 segments, `c` = their
`FACILITYID`), 1,079 rules, each with the 2019 sign's day, weeks and hours: 1st and 3rd = weeks 5, 2nd and 4th = 10,
downtown's and Hillsdale's "MWF WEEKLY" = Monday, Wednesday and Friday every week. Unposted streets are left off.

- Placement is the October `signSides`, unchanged. Two sides are reached by two readings (Ivy St, 19th Ave: 4 points of
  route 15A at one end against 40 and 61 of 15B); each keeps the reading with the most points (`mainSign`). 19 sides are
  reached by only 3 or 4 points (15 to 20 m of sign) and are kept as `signSides` counts them; some may be the end of a
  sign on the next block (`report.placement.shortSides`). Vannessa Dr's two pieces find no segment, as in October.
- `city.json`: $41 (the City's residential page), no tow (none mentioned), `holidayRule: "all"` ("We street clean every
  day of the year except for City Holidays"). Holidays from the City's Holiday Closures calendar
  ([Calendar.aspx?CID=35](https://www.cityofsanmateo.org/Calendar.aspx?CID=35), read month by month on 2026-12-13): every
  City holiday of 2026 but New Year's Day (MLK Day, Presidents' Day, Memorial Day, Juneteenth, Independence Day observed
  on Friday July 3, Labor Day, Veterans Day, Thanksgiving and the day after, Christmas), and of 2027 only New Year's Day.
  **Unverified**, added by 2026's list and its observed day rule: New Year's Day 2026, and the rest of 2027 (Juneteenth
  on Fri Jun 18, Independence Day on Mon Jul 5, Christmas on Fri Dec 24, New Year's Day 2028 on Fri Dec 31 included).
- `words`: the posted streets "as of the City's 2019 sign survey" (`words.source`, which the page says where others say
  "<City> open data"), and the posted sign wins (`rule`, `afterpass`, `dataNotes`).

**Every signed side against today's schedule** (`report.classes`; today's record for each side, with its parcel count, is
in `report.sides`):

| Class | Sides | Downtown (route DT) |
|---|---|---|
| Same as today | **50** | 0 |
| Same days, other hours | **270** | 65 |
| Other days or weeks | **205** | 12 |
| No parcel to compare | **228** | 42 |

Of the 525 sides that can be compared, 475 disagree (90%). The two sides with two readings, counted apart in October,
are now both "same days, other hours" (268 → 270). Of the 205 "other days or weeks", 146 keep the weekday and differ only
in weeks: North Central's SPT and SPW signs say 1st and 3rd, today's schedule every week. 59 have another weekday. Only
15 of the 205 would match the schedule of the other side of the street, so the sides are not swapped. The
most common hour pairs, sign against today: 4-6 AM against 3-5 AM (85, downtown), 7-9 AM against 5-7 AM (70), 7-9 AM against
9-11 AM (39), 7-9 AM against 8-10 AM (25), 8-10 AM against 5-7 AM (23).

### Street View check list

The question: **do today's signs read like the 2019 layer, or like today's schedule?** 15 sides (`report.checkList`,
picked by `pickChecks`): 2 downtown (2019: 4-6 AM, today 3-5 AM), then each class elsewhere, each the side farthest from
those already picked, one per street. The compared ones have at least 3 parcels, most on one record. The point is on
the 2019 sign line, along the curb; `report.checkList.sides[].streetView` opens the nearest panorama facing that curb.
Every check also notes any "except holidays" line.

| # | Look first | Class | Street, block | Side | Lat, lng | 2019 sign | Today | Read |
|---|---|---|---|---|---|---|---|---|
| 1 | yes | downtown | E 3rd Ave, 0 block (El Camino Real - San Mateo Dr) | Northwest | 37.563833, -122.32499 | DT MWF weekly 4-6 AM | DT M/W/F weekly 3-5 AM (6 of 6 parcels) | 4-6 AM or 3-5 AM? |
| 2 | yes | downtown | N B St, 100 block (Alley - Tilton Ave) | Northeast | 37.569122, -122.325987 | DT MWF weekly 4-6 AM | DT M/W/F weekly 3-5 AM (8 of 8) | 4-6 AM or 3-5 AM? |
| 3 | yes | same days, other hours | S Norfolk St, 400 block (Beacon Ave - Shoreview Ave) | Northeast | 37.57212, -122.310051 | 17B Fri 1st/3rd 7-9 AM | 7b Fri 1st/3rd 8-10 AM (67 of 67) | 7-9 or 8-10? |
| 4 | yes | same days, other hours | W 25th Ave, 100 block (Flores St - Hacienda St) | South | 37.543464, -122.308039 | STORE MWF weekly 4-6 AM | STORE M/W/F weekly 3-5 AM (8 of 8) | 4-6 AM or 3-5 AM? (Hillsdale) |
| 5 | yes | other days or weeks | Pacific Blvd, 3400 block (Hillsdale Eb - Otay Ave) | Northeast | 37.53626, -122.295462 | 23A Wed 1st/3rd 6-8 AM | 1b Mon 1st/3rd 5-7 AM (4 of 4) | Wednesday 6-8 or Monday 5-7? |
| 6 | yes | other days or weeks | La Selva St, 3200 block (Casa de Campo - Los Prados) | Northeast | 37.539765, -122.282803 | 18B Wed 2nd/4th 7-9 AM | 9b Thu 1st/3rd 8-10 AM (49 of 49) | Wednesday 2nd/4th 7-9 or Thursday 1st/3rd 8-10? |
| 7 | yes | no parcel to compare | N Humboldt St, 700 block (College - Peninsula) | Southwest | 37.58137, -122.329208 | 9B Thu 1st/3rd 8-10 AM | none (other side: 9a Wed 1st/3rd 5-7 AM) | Is the sign there, Thursday 8-10? |
| 8 | yes | no parcel to compare | S El Camino Real, 4300 block (43rd Ave - North Rd) | Northeast | 37.52954, -122.287572 | ECR4 Thu 2nd/4th 4-6 AM | none (other side: ECR Sat bi-weekly 3-7 AM) | Is the sign there, Thursday 4-6 AM? |
| 9 | | same as today | S Claremont St, 1000 block (10th Ave - Birch Ave) | Southwest | 37.560785, -122.314531 | 9B Thu 1st/3rd 7-9 AM | same (5 of 6) | Control: is the sign there? |
| 10 | | same as today | N Ellsworth Ave, 300 block (Santa Inez Ave - Poplar Ave) | Southwest | 37.572275, -122.330605 | 10A Tue 1st/3rd 7-9 AM | same (8 of 8) | Control: is the sign there? |
| 11 | | same as today | S Eldorado St, 400 block (4th - 5th) | Northeast | 37.566684, -122.318132 | 9B Thu 1st/3rd 7-9 AM | same (5 of 5) | Control: is the sign there? |
| 12 | | same days, other hours | Wolfe Dr, 1600 block (Vannessa Dr - Betty Ln) | Southwest | 37.557549, -122.304359 | 15A Fri 1st/3rd 7-9 AM | 5a Fri 1st/3rd 9-11 AM (7 of 7) | 7-9 or 9-11? |
| 13 | | same days, other hours | E Hillsdale Ct, 500 block (Hillsdale Ct - end) | Southeast | 37.542827, -122.288183 | 23A Wed 1st/3rd 6-8 AM | 1a Wed 1st/3rd 5-7 AM (5 of 5) | 6-8 or 5-7? |
| 14 | | other days or weeks | N Grant St, 100 block (Tilton - Monte Diablo) | Southwest | 37.573487, -122.322272 | SPW Wed 1st/3rd 12-2 PM | SPW Wed every week 12-2 PM (11 of 11) | 1st and 3rd Wednesday, or every Wednesday? |
| 15 | | other days or weeks | S Amphlett Blvd, 1100 block (Sunnybrae Blvd - Folkstone Ave) | Southwest | 37.563234, -122.306249 | 9B Thu 1st/3rd 6-8 AM | 5b Fri 2nd/4th 6-8 AM (7 of 7) | Thursday 1st/3rd or Friday 2nd/4th? |

**The imagery date.** Street View shows when each panorama was taken. A sign that reads like today's schedule settles
its side whatever the date: the sign had been changed by then. A sign that reads like 2019 counts only on recent imagery
(2023 or later), since it could have been replaced after. A panorama from before October 2019 says nothing about today.
So look first at rows 1 to 8 (downtown, arterials and collectors, which Google drives most often, so their imagery is
the newest), and note the date of each. Rows 9 to 11 are controls: they only show the 2019 layer marks real signs.

### What the map would show under each answer

- **The signs read like 2019:** the preview as built, 753 sides. Before it goes public it still needs the City's word
  that no posted street was added or removed since 2019 (the 2018 plan proposed more signs), a look at the 19 short
  sides, and 2027's holidays.
- **The signs read like today's schedule:** the same signed sides, rebuilt with today's record where parcels give one:
  50 unchanged, 270 take today's hours, 205 take today's day or weeks (146 of them every week instead of 1st and 3rd),
  and the 228 with no parcel (mostly downtown and commercial frontage, 30 on El Camino Real) have nothing to take and
  would stay off until the City says. It would also mean the City re-signed streets after 2019, so the 2019 layer could
  no longer be trusted as the list of posted streets either: the map would wait for the City's list. This is also the
  preview's worst case. On 183 sides today's window starts earlier than the map's (downtown 3 AM against 4 AM, 5 AM
  against 7 AM), so a car moved at the map's time could already be ticketed. On 205 sides the ticketed day gets no alert.
- **Mixed** (downtown like today, residential like 2019, or by route): neither layer can be used alone. Wait for the
  City, or build by area from what Street View shows (the owner's call).

### Unverified

1. That the 2019 layer still lists the posted streets, and every sign's day and hours (the point of the check list).
2. "Sign survey" is the preview's word for SignedNoParking_10_2019; the layer does not say whether it came from a field
   survey or from the route plans.
3. The 12 holidays not on the City's calendar (above), and whether the signs say "except holidays" at all.
4. The fine ($41, the residential page) and no tow (not mentioned anywhere).
5. Downtown's signs say Monday, Wednesday and Friday; the business area page says downtown is swept daily from November
   to January. The map follows the signs.
6. Block ids are the Streets_8_9_23 `FACILITYID` (one id, ST-O2839, repeats in the layer; not on a signed block, it
   would take `/<FID>`). A newer centerline layer could renumber them.

### What the page needs

No shared change is needed for the local preview. `scripts/cities/configs.mjs` already picks up any `data/<id>/` with
`city.json` and `segments.json` and marks a city outside `PUBLIC` as `preview: true`. To look at it locally, the owner runs
`node scripts/cities/configs.mjs`, `node scripts/cities/basemap-city.mjs san-mateo`, `node scripts/cities/city-page.mjs
san-mateo` (these write shared, generated files: `lib/city-configs.js`, `san-mateo.html`, its manifest, the vercel.json
rewrite and `basemap/cities/san-mateo.pmtiles`, so they are not run on this branch). `data/` is not committed. The
"In progress" note in `public.mjs` ("Which streets have posted sweeping signs isn't known yet.") stays true.

## What to ask the City

**Asked** by email on 2026-12-13 (the questions below); no answer yet. Don't send another.

To StreetSweeping@cityofsanmateo.org (Public Works, 650-522-7300):

1. Which streets are posted with street sweeping "No Parking" signs today? Is the SignedNoParking_10_2019 layer still
   current, or is there a newer layer or list of signed streets?
2. On posted streets, do the signs show the hours in StreeSweep_Times (SWEEP_TIME), or other hours? (Downtown signs in
   the 2019 layer say 4-6 AM; today's schedule says 3-5 AM.)
3. Did the 2018 "proposed new signage" on high trash generation streets go up, and where?
4. Which City holidays stop street sweeping and its ticketing, for 2026 and 2027?
5. Is the fine still $41, and does the City ever tow for street sweeping?
6. Could a "posted" field be added to StreeSweep_Times? With it the map can be built the way San Diego's is.

## If the City answers

With a current list of signed streets (or the 2019 layer confirmed) and the hours on the signs, the build is short: the
preview already puts each signed side on its block with its sign's rule, $41, no tow, `holidayRule: all` with the City's
holiday list. A new list or new hours replace the 2019 layer's in `signRules`' input; the classes and the check list in
the report then show what changed.
