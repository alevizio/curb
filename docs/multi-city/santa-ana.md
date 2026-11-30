# Santa Ana

Built 2026-11-30 as a preview. Data build: `scripts/cities/santa-ana.mjs` → `data/santa-ana/` (format in
[city-build.md](city-build.md)); tests: `scripts/cities/santa-ana.test.mjs`.

## How the rule works

- **Weekly, posted, ticketed citywide.** "Residential City streets are swept every week and are posted with the day and
  time of the sweeping schedule. It is illegal to park on the street during the scheduled sweeping times and vehicles
  parked on the street when the sweeper passes will receive a parking citation"
  ([santa-ana.gov/street-sweeping](https://santa-ana.gov/street-sweeping/)).
- **One weekday, a morning or an afternoon route.** Each street segment has a weekday (Monday to Friday) and a route,
  AM or PM. Both sides are swept the same day, except 126 placements where the City names one side ("WEST SIDE ONLY",
  E Santa Clara Ave's south side Monday morning and north side Monday afternoon).
- **The hours** are not in the data. The City's street sweeping map (the page's "Find out when my street sweeping
  day/time is" link) shows them in its popup: **AM "8:00 AM - 12:00 PM", PM "11:30 AM - 3:30 PM"**. A second, hidden
  layer of the same map says "12:00 PM - 4:00 PM" for PM. A posted sign on W 3rd St just west of N Baker St (a Tuesday
  PM segment; Street View, May 2025) reads "NO PARKING THIS BLOCK 11:30 A.M. - 3..." with the end hidden behind a pole.
  So the build uses 8 AM to noon and, since 2026-11-30 (going public), 11:30 AM to 4 PM for PM, the wider of the two readings (`WINDOWS`), and the first question for the City is to confirm
  them.
- **Holidays**: "There is no street sweeping on the following dates due to City observed holiday": 12 dates in 2026
  (New Year's Day, MLK Day, Presidents' Day, Cesar Chavez Day on March 31, Memorial Day, Independence Day on Friday July
  3, Labor Day, Veterans' Day, Thanksgiving and the Friday after, Christmas Eve, Christmas Day), "not rescheduled for
  sweeping the following day" ([holiday street sweeping schedule](https://santa-ana.gov/holiday-street-sweeping-schedule/)).
  2027 is not posted yet; it is derived from the City holiday rule in the
  [Public Works FAQ](https://santa-ana.gov/public-works-frequently-asked-questions/) ("the last working day before
  Christmas day ... Holidays which fall on a Sunday will be observed on the following Monday and holidays which fall on a
  Saturday will be observed on the Friday preceding"). No Juneteenth. `holidayRule: "all"`.
- **Rain**: the City cancels when "steady continuous rain occurs and runoff fills the gutters" and announces it on
  santa-ana.gov, its social media and the mySantaAna app (it canceled Monday Nov 30 and Tuesday Dec 1, 2026). Not in the
  data; the words point to it.
- **Fine: not found on the City's pages** (`fine: null`; third party pages say $53 to $70). Tickets are paid through
  the City's citation processing center. **Tow**: the City speaks only of citations; `tow: "no"`.
- Contact: Public Works Agency helpline, (714) 647-3380; santa-ana.gov "Report an issue".

## The data

| Source | What it gives | Notes |
|---|---|---|
| [PWA_SweepTrash layer 0](https://gis.santa-ana.org/server/rest/services/Public/PWA_SweepTrash/FeatureServer/0) ResidentialStreetSweeping | 5,954 street centerline segments: `DOW_LS` (M, T, W, H, F), `TOD_LS` (A, P), `SS_LS` (N, S, E, W on 126), `COM_LS` and `TEXT_NOTE` (43 notes: frontage roads, arterials, "WEST SIDE ONLY") | The layer of the City's [street sweeping map](https://gis.santa-ana.org/portal/apps/webappviewer/index.html?id=927a41e6acf34387a3d4c7a13f0b08fa). No street names, no hours, no edit date. Segments split streets anywhere: a quarter are under 38 m |
| [PWA_ROWCenterlines](https://gis.santa-ana.org/server/rest/services/Public/PWA_ROWCenterlines/FeatureServer/0) | 10,406 centerlines (8,401 named streets) with address ranges and class | The blocks, their names, numbers and cross streets. ODC PDDL on the City's open data hub |
| [Neighborhoods](https://gis.santa-ana.org/server/rest/services/Public/Neighborhoods/FeatureServer/0) | 65 neighborhood association areas | `h` (4,021 blocks) and the welcome card (37 with 40 or more blocks). ODC PDDL |
| [PWA_SweepTrash layer 2](https://gis.santa-ana.org/server/rest/services/Public/PWA_SweepTrash/FeatureServer/2) | 11 polygons, one per route plus "Address Outside of Residental Sweeping Area" | What the City's map searches an address in: the cross-check |

License: the sweeping layer has no license of its own; it is in the Public folder of the City's GIS server, and the
City's [open data hub](https://gis-santa-ana.opendata.arcgis.com/) publishes the Santa Ana Street Sweeping Map made
from the same routes, the centerlines and the neighborhoods under ODC PDDL. No layer says internal or do not share.
The City publishes no address points apart from the assessor parcels, which carry owner names: never requested, so the
odd side comes from the centerline ranges alone.

## How it was placed

- **Blocks are the City's ROW centerlines**, keyed by `OBJECTID` (the layer has no other id). The sweeping segments are
  centerlines too, but cut anywhere (W Ballast Ave and W Highland St in pieces of a few meters), so each segment is laid
  on the named centerline it runs along: sampled every 5 m, a sample goes to the nearest named centerline within 8 m
  running the same way (`matchCurbs`, shared with Santa Monica). 520.8 of 528.4 km are placed; 99 segments (4.8 km) are
  not: no named centerline runs within 8 m of them (examples in `report.json`).
- **What a block keeps.** A segment covering at least 15% of the block and 15 m (60% of a block under 25 m): 880 corner
  pieces (11.9 km) reaching into the next block are dropped. Both sides get the segment's rule, or the one side the City
  names (`sideFacing`, the compass side of the centerline). One block keeps two rules (S Flower St, Thursday morning
  and afternoon, both shown).
- **Side notes that disagree.** 4 segments have `SS_LS` W and a note naming the east side ("ARTERIAL - EAST SIDE
  FRIDAY" on 3 pieces, "EAST SIDE OF ENGLISH - FIRST SIX HOUSES ONLY"): shown on both sides, the safe reading. The east
  side Friday sweep of the first three has no route, so it is not shown.
- Cross streets: walking along the centerlines to the next named street (`limits`); 544 blocks (dead ends and cul de
  sacs) have one. The odd side: the centerline's ranges, on 4,422 blocks.

Result (`data/santa-ana/report.json`): **4,447 blocks, 8,789 sides, 8,791 rules** (105 blocks swept on one side
only). `segments.json` is 1.2 MB.

## Cross-check: the City's own map

The City's map finds an address's schedule in polygons, one per route. Each block's middle is tested: **4,391 of 4,447
blocks (98.7%) lie in a polygon of one of their routes**. 31 lie in another route's polygon (for example N Newhope St
and W Washington Ave, where two routes meet), 4 in the "outside the sweeping area" polygon, 21 in none. No
citations are published, so there is no ticket check.

## Unverified

1. **The hours** (above): the visible popup and one sign agree on 11:30 AM to 3:30 PM for PM; the hidden layer says
   noon to 4 PM. The AM window rests on the City's map alone.
2. **The fine**, and whether sweeping tows.
3. **2027 holidays** are derived; in particular December 23, 2027 as "the last working day before Christmas" when
   Christmas is on a Saturday (kept Friday December 24).
4. The 4 segments whose side notes disagree, and the east side Friday sweep on the arterial near E Santa Clara Ave.
5. The frontage road and arterial segments in this residential layer (35 carry such a note): posted like the
   residential streets?
6. Block ids are the centerline layer's `OBJECTID`; if the City reloads that layer, ids could change (saved alerts are
   keyed on them).

## Questions for the City

1. What hours do the AM and PM signs post: 8 AM to noon and 11:30 AM to 3:30 PM, as the map's popup says, or noon to
   4 PM for PM, as the other layer says? Could the layer carry the hours?
2. What is the street sweeping fine, and can a car be towed?
3. The 2027 holiday list, when it is ready.
4. Segments 3216, 3256, 3266 ("ARTERIAL - EAST SIDE FRIDAY") and 5046 ("EAST SIDE OF ENGLISH - FIRST SIX HOUSES ONLY"):
   which side, which day and route?
5. Would the City publish parking citations (date, time, location, violation)?

Contact: Public Works Agency, (714) 647-3380.

## What the page needs

- Nothing new: weekly windows with minutes ("11:30", "15:30") are in the rule format already. Rain cancellations are
  the City's day by day call: `words.dataNotes` points to santa-ana.gov and the mySantaAna app.
