# Grand Rapids, Michigan

Built 2026-11-30 by [city-build.md](city-build.md), on the model of Madison's winter rule ([madison.md](madison.md)). Build:
`node scripts/cities/grand-rapids.mjs [--refresh]` (inputs cached in `private/cache/grand-rapids/`), tests:
`npx vitest run scripts/cities/grand-rapids.test.mjs`. Output: `data/grand-rapids/segments.json` (0.35 MB, 0.05 MB
gzipped), `city.json`, `report.json`, and `winter.json` (the switch, written once: on). A preview: not in
`scripts/cities/public.mjs`.

## Short version

- One rule gets Grand Rapids drivers tickets on neighborhood streets in winter: **odd/even seasonal parking** (City Code
  Sec. 10.70). From November 1 to April 1, on blocks signed for it, 1 AM to 6 PM: on odd dates park on the side with odd
  house numbers, on even dates the even side. From 6 PM to 1 AM either side. $20, snow or not.
- Each signed curb is in the City's Parking Restrictions layer with the dates its sign closes it ("No Parking Odd Dates",
  "No Parking Even Dates"). 2,524 of 2,526 odd/even curb lines are placed on **2,669 block sides of 1,392 blocks**
  (1,277 blocks with both sides, 115 with one).
- **Always on in its season**: the ordinance runs every day from November 1 to April 1 and the City tickets "whether snow
  is present or not". `winter.json` says on from 2026-11-01; nobody needs to flip it. The City announces nothing per day:
  a news release and local news before November 1 each year, and the signs.
- Cross check: 1,370 of the 1,392 blocks (98%) lie along an odd/even street of the City's other seasonal parking layer.
  The City publishes no parking tickets.
- Unsure: 27 block sides (16 blocks, 8 of them on Sycamore St SE) where the sign's dates and the house numbers disagree
  show both dates (closed 1 AM to 6 PM every day); one side parking streets are not on the map.

## How the rule works

City Code Sec. 10.70, Seasonal Parking (Ord. 2001-43 and 2002-47; library.municode.com, read in a browser: Municode blocks
scripts), and the City's pages (Mobile GR, "Odd/Even and One-Side Seasonal Parking"; Public Works, "Odd-Even and One-Side
Seasonal Parking Restrictions"; the Winter Preparedness Guide):

- Season: "From 12:01 a.m. on November 1 of each year until 11:59 p.m. on April 1 of the following year".
- "On each even numbered day, starting at 1:00 a.m. and until 6:00 p.m. on the same even numbered day, parking is
  prohibited on the odd numbered side of the street", and the reverse on odd days. From 6 PM to 1 AM both sides are open
  ("Before you go to bed, think ahead!").
- It applies only to blocks "posted with signs making this section applicable". Each curb's sign reads "No Parking Odd
  Dates" or "No Parking Even Dates".
- The window falls inside one calendar date, so a date names its own window: the first is 1 AM to 6 PM on Sunday November
  1, 2026, the last 1 AM to 6 PM on Thursday April 1, 2027 (152 dates: 78 odd, 74 even; December 31 and January 1 are both
  odd).
- Weather: "a $20 parking ticket that may be given whether snow is present or not" (Street Maintenance). So the rule is on
  every day of the season, not on a declaration. Last winter news reports counted more than 2,762 odd/even tickets by late
  January 2026.
- Fine: $20, Sec. 10.70 "Seasonal Parking" in the City's schedule of fines (updated 2024-05-08); $40 after 10 days, $60
  after 90. Tow: Sec. 10.64 lets any vehicle parked against the chapter be ticketed "and removed to the vehicle pound";
  the City's odd/even pages mention only the ticket, so `tow` is "sometimes" and the rule carries the towable flag.
- Holidays: none in the section. The City's holiday list (Mobile GR, Street Parking: 12 days paid parking is not enforced)
  is in city.json for the page; the rule runs on holidays (flag 1).
- Time: Eastern (America/Detroit), with daylight saving.

**One side parking** (the same section's "Same Side" streets, posted "No Parking Seasonal"): parking is prohibited at all
times on the posted side from November 1 to April 1. 74 curb lines. Not on the map yet: a rule of every hour of a season
has no form the page reads well (a listed date from 0 to 24 says "until 12 AM" each day). See "Gaps".

**Street sweeping**: Public Works sweeps the whole city on 41 routes, around the clock for about four weeks in the fall and
again in spring, relying on the odd/even rule to clear a curb. There is no posted sweeping schedule and no sweeping
ticket, so there is nothing else to build.

**Snow routes** (Sec. 10.40): no parking 3 to 6 AM, November 1 to April 1, on streets signed as snow routes ($30). No
layer holds them (the curb layer has none, and the street layers' snow route field is a county road commission flag).
Not built.

## The data

| Need | Dataset | Notes |
|---|---|---|
| Signed curbs | **Parking Restrictions**, `maps.grcity.us/.../ArcGIS_Online/MobileGR_Data_Inventory/FeatureServer/6` (Mobile GR and Parking Services; the layer of the City's web map "Odd and Even Season Parking Restrictions", item 38ef3f0c4c604e5f94b9720ad519f794, which the City's odd/even request form links to; also served as `MobileGR_OpenData/MapServer/1`) | 19,980 curb lines, each drawn along its curb about 9.5 m off the centerline (8.1 to 11.0 m, 10th to 90th percentile). 2,526 odd/even: 1,193 close on odd dates, 1,333 on even dates. Last edit 2026-08-03. Fields read: `RESTRICT_` (the sign), `ADD_RESTR` (hours and season as text), `DIRECTION` (North, East, South, West; empty on 176 placements), `STREET`. The layer's `Creator` and `Editor` fields name staff and are never requested; neither are the sign ids |
| Street lines | **General Street View**, `ArcGIS_Online/Engineering_Map_View/MapServer/29` (City Engineering) | 10,859 segments with `ASSETID` (the block id `c`, unique; `FACILITYID` repeats on 493 split segments), names, left and right address ranges, owner, functional class. No cross streets: they come from the street graph (the other streets at each end, walking on along the same street where its line is split) |
| Neighborhoods | **Neighborhoods**, `ArcGIS_Online/Planning_Atlas/MapServer/6` | 37 areas, name only; every block gets one |
| Cross check | **Seasonal Parking Restrictions**, `ArcGIS_Online/SeasonalParkingRestrictions/FeatureServer/0` | 392 street lines, OE (odd/even, 367) or OS (one side, 25) |
| Address check | **Parcels**, `ArcGIS_Online/UE_Basemap/MapServer/24` | The property address number and street and the outline only (owner and taxpayer fields never requested), in two sample areas and along the 39 blocks below |
| Tickets | Not published | |

**License**: no license is stated on any of these layers or their ArcGIS Online items. The City publishes the curb layer
on its public map server under a service named MobileGR_OpenData (tagged "Open Data"), and its public web map and request
form point residents to it. Elsewhere the City's GIS items carry "City of Grand Rapids GIS access and use constraints":
the data is provided "as is", approximate, not for site decisions; nothing there restricts reuse. City Commission Policy
600-14 (2002) has third parties sign a REGIS license for GIS data, but that policy is about delivering GIS data and
output on request, and its document is no longer on the City's site. city.json records "No license stated". Ask before
this city goes public (question 1).

### How it was placed

- **Curbs to blocks**: each curb line is sampled every 4 m (ends trimmed 2 m); each sample goes to the nearest centerline
  within 20 m that runs parallel to it (within about 30 degrees) and has the curb's street name, by its full name or its
  name without type and quadrant ("Fisk Road Southeast" on Fisk St SE). A curb whose name is on no centerline (a typo:
  "Melburne", "Prospect Avenye", "Evelyn Street Northeas") or that runs along no centerline of its name ("Oak Park Drive"
  along Curwood Ave SE, "Kenwood Street" along Oakwood Ave NE) takes the nearest street of any name, and counts on a side
  only where no curb of that street's own name does (33 lines; listed in report.json). A curb goes on every centerline it
  runs along for 8 m or a third of its length, on the side most of its samples are on. 2,221 lines land on one
  centerline, 303 on two to five. Not placed: 2 (Swensberg Ave NE and Eastern Pl NE, along no centerline within 20 m).
- **The sign wins**: a side's rule is the dates its sign closes it. No side had samples split between sides. The City's
  side word agrees with the side the line is drawn on for 2,697 placements, 90 degrees off for 17 (bends), opposite for 1
  (a "Webster Street" curb drawn along Crosby St NW), empty for 176.
- **Text**: every odd/even row's text says 1 AM to 6 PM, November 1 to April 1, in ten spellings; 20 rows have none and
  follow the ordinance. Extra words seen: "Double" (21), "Left" (4), "Right" (1), "No Parking Sunday" (1); none changes
  the rule. The one "No Parking Sunday" row is not modeled.
- **Odd and even sides** (`o`, for the address search): the signs agree with the centerline's address ranges on 1,352
  blocks. On the 39 that disagree, the property addresses of the parcels along each decide: on 23 the houses agree with the
  signs (the ranges are swapped: `o` follows the signs), on 5 the houses agree with the ranges (the sign data has the
  other parity), on 11 no houses tell. Overall the ranges match the houses for 94% of 6,838 sample parcels (96% of the
  2,431 on odd/even blocks).
- **Unsure sides show both dates**: on the 16 blocks where the houses, or with none to tell the ranges, put the other
  parity on a side than its sign, which dates close it is unsure. Those 27 sides carry both lists (closed 1 AM to 6 PM
  every day of the season), the safe reading, and are listed in report.json `parity.bothDatesShown`: Sycamore St SE
  from Division Ave S to Lafayette Ave SE (8 blocks, both sides: the sign data puts "No Parking Odd Dates" on the north
  side, where the houses are odd), North Ave NE from More St NE to Bradford St NE (both sides read "Odd Dates" in the data),
  Newark Ave SE from Griggs St SE to Johnston St SE, John Ball Park Dr NW (2), Laurel St SW (2), Quigley Blvd SW and Oak
  Park Dr SE.
- **One side only**: 115 blocks have a signed odd/even curb on one side only. Their other side, in a sample, is either
  "No Parking" at all times or has no restriction in the layer. It gets no rule here. 6 of the 115 are short overlaps
  (under 30% of the block) of a curb drawn past its corner.

## The rule on the page

The Madison model (lib/winter-ui.js, design A, "tonight's side"), with these settings:

- city.json `winter: { from: '2026-11-01', to: '2027-04-01', start: 1, end: 18 }`, no `night` (a date names its own
  window, like Madison's morning date), `words.what: 'odd/even parking'` (the title reads "Grand Rapids Odd/Even Parking
  Map"), `words.alerts` (one alert around 9 PM the evening before a day the side closes at 1 AM).
- Rules: `[-1, 1, 18, 0, 0, 7, "odd" | "even"]` on the file's two date lists (`dates.odd`, `dates.even`), flags 1
  (holidays too), 2 (towable), 4 (side-switching, under the switch).
- `winter.json`: `{ "state": "on", "from": "2026-11-01" }`. The rule never waits for the City, so the switch only needs
  turning to `waiting` after April 1 if the page should stop saying "on" (it says the season is over by itself) and back
  to on for 2027-28 once the next season's dates are built.
- Checked in the tests through lib/city.js: at 10 AM on December 1 the side to park on is odd and the window is open; at
  6:30 PM it is the even side's day from 1 AM; Lyon St NE's north curb next closes 1 AM to 6 PM on December 2.
- For the owner (shared files, not changed here): the winter UI's words are about nights ("Tonight", "No night parking
  on either side", "park on either side at night", "turned on alternate side parking" in the start push). Here the window
  is 1 AM to 6 PM, so "Move by 1 AM tonight" and the 9 PM push read right, but a few lines say "night" for a closing that
  lasts the day. The 2027-28 dates need a rebuild before November 1, 2027.

## Gaps

1. 27 sides on 16 blocks where the sign data and the house numbers disagree (shown with both dates).
2. One side parking ("No Parking Seasonal", 74 curb lines, and the 25 one side streets of the City's street layer): no
   parking at all hours of the season on the posted side. Not on the map.
3. 115 blocks with a signed curb on one side only.
4. The license is not stated.
5. No ticket data for a cross check; news counts only.
6. 2 curb lines along no centerline; the City's street layer lists 2 odd/even streets with no signed curb in the curb
   layer (Garfield Ave NW, Okeefe Pl SW) and 22 placed blocks lie along neither of its kinds (report.json).
7. Snow routes (Sec. 10.40, 3 to 6 AM) have no data.

## Questions for the City (Mobile GR: mobilegr@grcity.us, 311 or 616.456.3000)

1. May the Parking Restrictions layer (MobileGR_Data_Inventory/FeatureServer/6) be reused in a free public map and app,
   with credit to the City? Is there a license or credit line you prefer?
2. Sycamore St SE between Division Ave S and Lafayette Ave SE: the layer puts "No Parking Odd Dates" on the north curb,
   where the house numbers are odd. Which dates are posted there? The same for North Ave NE between More St NE and
   Bradford St NE (both curbs read "Odd Dates"), Newark Ave SE between Griggs St SE and Johnston St SE, John Ball Park Dr
   NW, Laurel St SW, Quigley Blvd SW and Oak Park Dr SE (report.json `parity.bothDatesShown`).
3. On blocks where only one curb is in the layer as odd/even (115), is the other side no parking at all times, or
   missing from the layer?
4. Could the one side ("Same Side") streets be published with the side, as the odd/even curbs are? And the snow routes
   (Sec. 10.40)?
5. Could parking citations (date, time, block, violation) be published, so a map can say when tickets land?
6. What do "Double", "Left" and "Right" in `ADD_RESTR` mean?
7. Is there a reminder or notification for odd/even parking, or a feed of the season's start?
