# West Hollywood

Built 2026-11-30 as a preview. Data build: `scripts/cities/west-hollywood.mjs` → `data/west-hollywood/` (format in
[city-build.md](city-build.md)); tests: `scripts/cities/west-hollywood.test.mjs`.

## Before it goes public: the terms of use

No layer on gis.weho.org states a license, and data.weho.org (74 datasets) has no street sweeping or centerline data.
The City website's [Privacy Policy & Terms](https://www.weho.org/city-government/communications/digital-media/privacy-policy-terms)
grant "a limited, non-exclusive, revocable license to view and print Content from this Website for informational and
non-commercial purposes", and say any other "copying, distribution, retransmission or modification of the Content of
this Website ... without the express prior written permission of the City is strictly prohibited". Whether that covers
the GIS server (gis.weho.org, a subdomain) is not said. No layer says internal or do not share, so the preview is built,
but **ask the City for written permission to reuse the street sweeping layers before the map goes public.**

## How the rule works

- **Posted, weekly, two hours.** "All residential streets within the City are swept once a week while commercial
  thoroughfares are swept Monday through Friday. It is necessary to apply parking restrictions in conjunction with street
  sweeping"; "the City of West Hollywood restricts parking for only two hours" (Public Works, Facilities and Field
  Services). Each side of a residential street has its own weekday and a one or two hour window between 8 AM and 2 PM.
- **Early morning commercial routes** (the City's Commercial street sweeping map, updated March 2020): Zone A daily 4 to
  7 AM (Sunset Blvd), Zone B Monday to Friday 4 to 6 AM, Zone C Monday to Friday 4 to 7 AM (Santa Monica Blvd), Zone D
  Tuesday and Thursday 5 to 7 AM, Zone E Monday to Friday 4 to 6 AM, Zone F Monday 5 to 7 AM.
- **Holidays** (Parking Enforcement page, "Holiday Parking Enforcement"): street cleaning is "Not Enforced" on New Year's
  Day, Martin Luther King's Birthday, Presidents' Day, the March 31 holiday, Memorial Day, Juneteenth, Independence Day,
  Labor Day, Indigenous Peoples' Day, Veterans Day, Thanksgiving Day and Christmas Day; it is "Enforced" on Harvey Milk
  Day (May 22). "If a national holiday falls on a Saturday it is observed on Friday; if it falls on a Sunday, it is
  observed on Monday. Changes in restrictions occur on both the holiday and the observed holiday." Both dates are listed
  for 2026 and 2027, worked out from that rule. No make-up day is mentioned. `holidayRule: "all"`.
- **Fine: not found on the City's pages** (`fine: null`). A local news guide says $63 (undated). **Tow**: the City's pages
  speak of fines for sweeping, of tows only for other rules; `tow: "no"`.
- Contacts: West Hollywood Parking Enforcement, (323) 650-6757, office@wehoparkingenforcement.org; Public Works
  (Facilities and Field Services) runs the sweeping.

## The data

| Source | What it gives | Notes |
|---|---|---|
| [DPW/Street_Sweeping](https://gis.weho.org/arcgis/rest/services/DPW/Street_Sweeping/MapServer) layers 1 to 5 | Monday 101, Tuesday 163, Wednesday 74, Thursday 115, Friday 83 lines: `Day`, `Schedule` ("8am-10am", "9:30am-11am", "12pm-2pm"), `Zone` (Monday only) | One line per curb. No edit date. The day and zone sets match the City's Residential street sweeping maps of March 2020, except Thursday Zone F (5 to 7 AM), which has no lines |
| same, layer 0 Early_Morning | 182 lines: "Daily 4am-7am" (A), "Monday-Friday 4am-6am" (B), "Monday-Friday 4am-7am" (C), "Tuesday-Thursday 5am-7am" (D) | The 2008 zones: the March 2020 map adds Zone E (Monday to Friday 4 to 6 AM) and Zone F (Monday 5 to 7 AM), which have no lines |
| [OnlineLookups/MapServer/2](https://gis.weho.org/arcgis/rest/services/OnlineLookups/MapServer/2) Centerlines | 737 centerlines with names, address ranges, type and `FACILITYID` ("SEG000022") | The block lines and ids; 684 of type Highway, Primary, Secondary or Minor |
| [OnlineLookups/MapServer/1](https://gis.weho.org/arcgis/rest/services/OnlineLookups/MapServer/1) SiteAddressPoint | House number and street only: 30,417 points | The odd side check |
| [OnlineLookups/MapServer/3](https://gis.weho.org/arcgis/rest/services/OnlineLookups/MapServer/3) StreetSweeping | 439 polygons with `Day`, `StartTime`, `EndTime`, `Notes` | The City's own lookup: the cross-check. 42 say "UNKNOWN ... VERIFY", 55 are alleys |

The weho.org pages refuse scripts (403); they were read in a browser. The parcel layer on the same server carries owner
names and is never requested.

## How it was placed

- **Schedules.** Every line reads: the weekday and window, "10am-12-pm" (8 Thursday lines) as 10 AM to noon, "Daily"
  as every day, "Monday-Friday" as Monday to Friday, and "Tuesday-Thursday" as **Tuesday and Thursday**: the City's
  maps label Zone D "Tuesday & Thursday" (2008) and "T & TH" (2020), and its lookup polygons "TUESDAY AND THURSDAY".
- **Curb to block side.** The lines run 4 to 15 m off the centerline (0.2% of their length within 3 m). Each is sampled
  every 5 m and goes to the nearest centerline of type Highway, Primary, Secondary or Minor within 30 m running the same
  way, on the side where it lies (`matchCurbs`, shared with Santa Monica). 110.3 of 111.5 km are placed; 5 short lines
  (0.3 km) are not. A side keeps a schedule carried by at least 15% of the block and 15 m of curb; 31 sides with only
  stray corner curb (0.3 km) keep nothing, 15 sides keep two (shown both).
- **Blocks** are the City's centerlines keyed by `FACILITYID`; 56 pieces under 20 m with a cross street at both ends are
  left out. The odd side: address points and ranges agree on 429 blocks, the points correct 4 (Melrose Ave 8600 block,
  Palm Ave 800 block, Westmount Dr 900 block, W West Knoll Dr 8500 block), 139 rely on the ranges.

Result (`data/west-hollywood/report.json`): **577 blocks, 1,021 sides, 2,197 rules** (a daily early morning side
carries seven). 444 blocks have both sides: 314 with different rules on each side. 312 sides have only early morning
rules (the boulevards). `segments.json` is 152 KB.

## Cross-check: the City's own lookup

For every side, a point 6 m to that side of the block's middle is tested against the City's lookup polygons. **975 of
1,021 sides (95%) agree exactly** (every rule's day and hours found there); 1,442 of 1,473 early morning rules and 679
of 712 daytime rules are found. 14 sides have the right day with other hours, 24 disagree, 8 have no polygon. The
disagreements are mostly where two streets meet or run close: the Doheny Rd connector at the west end of Sunset Blvd,
Alta Loma Rd at Sunset Blvd, Lexington Ave and Fountain Ave at N La Brea Ave, and a few Romaine St blocks (examples in
`report.json` `lookupCheck`). No citations are published, so there is no ticket check.

## Unverified

1. **Reuse permission** (top of this page).
2. **The fine** and whether sweeping tows: not on the City's pages.
3. **Currency of the lines.** No edit date; they match the March 2020 maps except the three zones without lines
   (Thursday residential Zone F, early morning Zones E and F), so those blocks show only their other rules.
4. Whether the early morning commercial routes are posted no parking like the residential ones. The City says parking
   restrictions go with sweeping and draws them on its sweeping maps; they are shown (the safe reading).
5. The March 31 holiday is shown as the City names it ("Holiday"); its weekend rule is applied to 2027 by the page's
   own words.

## Questions for the City

1. May CURB reuse the street sweeping, centerline and address layers of gis.weho.org in a free public app, with credit?
2. What is the street sweeping fine, and can a car be towed?
3. Are the DPW/Street_Sweeping lines current? Could Thursday Zone F and early morning Zones E and F be added?
4. Are the early morning routes posted and ticketed?
5. Would the City publish parking citations (date, time, location, violation)?

## What the page needs

- Nothing new: weekly windows with minutes ("9:30") and early morning windows are in the rule format already. A daily
  early morning side carries seven rules, one per weekday.
- No `neighborhoods` in city.json: the City's CityNeighborhoods service publishes no layer.
