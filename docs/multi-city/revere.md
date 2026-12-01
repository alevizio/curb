# Revere, MA

Researched and built 2026-11-30 as a preview (`scripts/cities/revere.mjs`, spec in [city-build.md](city-build.md)).
Built: `data/revere/segments.json` has 1,416 blocks, 2,832 block sides and 2,969 rules (357 KB).

## Short version

- Most streets are swept on two days a month, "1st and 2nd Monday" or "3rd and 4th Wednesday": the even side on the
  first of the two days, the odd side on the second (the ordinance). Main streets are swept every week, some early in
  the morning (Broadway 5 to 6:30 AM, Shirley Ave and Revere St 5 to 8 AM). April 1 to December 31.
- Every listed street is a tow zone, and the ticket is $50.
- No City source gives the hours of most streets. Every posted sign read in Street View says 8 AM to 2 PM: Agawam St, then
  9 more streets on 2026-12-01 (16 blocks spread across the city; see "More evidence of the hours" below). So those streets
  show 8 AM to 2 PM, the window the ordinance gives Nahant Ave. Fairly sure now; a person on the street is still the open
  check.
- The days come from the City's street sweeping map (Revere GIS), placed on MassGIS street centerlines; the sides and
  the main streets' hours from the ordinance. The map and the ordinance agree on 428 of 434 streets, and the City's
  reminder tool gives the same dates at all 5 addresses checked.
- No holiday stops sweeping in any City source, and the reminder tool lists sweeps on Monday holidays, so the map
  shows them.

## How the rule works

- Ordinance 10.32.240: "It is unlawful to park or stand a vehicle upon any street in the city, designated in schedule
  XXI", and cars "shall be removed or towed away".
- Schedule XXI (10.99.210, "Tow-Away Zones: Street Sweeping", T.C.R. 2019-04): "Unless otherwise noted, even side of
  street is done during first assigned week. Odd side of street is done during second assigned week." Then one row per
  street (470 rows): side, stretch, and the schedule ("1st and 2nd Mon.", "Every Thur. with towing", or Broadway's even
  side every Monday and Wednesday, 5:00 to 6:30 a.m.). The Parking Clerk's page shows the same table, row for row (one
  spelling differs).
- Schedule I (10.99.010), group D: "Parking to obstruct street sweeping or catch basin cleaning", $50.
- Season: "Street sweeping in effect from April 1st to December 31st" (Parking Clerk); the 2026 street sweeping page:
  "Street Sweeping has been extended until the end of December."
- The sign on Agawam St (north side, Street View, June 2025): "No Parking, Tow Zone. Street cleaning, 4th Wednesday of
  each month, 8 AM - 2 PM, Apr 1st - Dec 31st." Agawam St is "3rd and 4th Wed.", and the north side is the odd side:
  the ordinance's rule, on the street.

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| Schedule by line | [Street Cleaning](https://gis.revere.org/arcgis/rest/services/Street_Sweeping/MapServer/1) (Revere GIS, Street_Sweeping map) | 1,836 lines (MassDOT roads of 2013) with `sweepday`, `sweepfreq` ("1st & 2nd", "3rd & 4th", "2nd & 4th", "Every") and a note naming sides and hours on main streets. 414 lines have no schedule (DCR and state roads, gravel, too narrow, unknown). Edited up to May 2024. No license stated; a public map service |
| Ordinance | [Schedule XXI](https://ecode360.com/45388062), [10.32.240](https://ecode360.com/45387824), [fines](https://ecode360.com/45388021) | ecode360 refuses scripts; read in a browser. The same table is on the [Parking Clerk's page](https://www.revere.org/departments/parking-clerk), which the build reads |
| Reminders | ReCollect (the app on [revere.org/street-sweeping](https://www.revere.org/street-sweeping)) | Per address: the street's sweep days, with no side ("Your neighborhood is scheduled for sweeping") except on Broadway |
| Schedule PDFs | DPW "Street Sweeping Schedule", 2019 and October 2024 | Street lists like the ordinance's; no hours. Used to settle Park Ave |
| Street lines and ranges | [MassGIS Roads](https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/MassGIS_Roads_Hosted_Feature_Layer/FeatureServer) | 2,487 segments in Revere. "May be used by anyone for their purposes", credit MassGIS |
| Address points | [MassGIS Master Address Points](https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/MassGIS_Master_Address_Points/FeatureServer) | 30,049 points (12,314 places) |
| Tickets | Not published | |

## What the build does

1. Reads the map's lines (no editor fields), the Parking Clerk's table, MassGIS Roads and address points (cached in
   `private/cache/revere/`). Fails if the table or the season sentence changes.
2. Each MassGIS block takes the map line of the same street under most of it (points every 8 m within 20 m); 1,847
   blocks match a line, 442 of them a line with no schedule. A block no line of its own name covers takes the map
   line under 70% of it (8 blocks: the map's 2013 names, Walnut Street Ext for Walnut St and the like), never on a
   route, ramp, parkway or rotary. Two streets the map lacks (Maple St, Michael Della Russo Way) take their ordinance
   row.
3. Week pairs: the even side on the first week, the odd side on the second. Park Ave, "Both" in the ordinance, has
   both sides on both days. Weekly streets: the side each day's note names (Broadway, Shirley Ave, Bennington St,
   State Rd, Winthrop Ave, Adams St, Constitution Ave, Cooledge St, Raymond Rd), else both sides.
4. Hours from the ordinance where it gives them (399 rules), else 8 AM to 2 PM (2,570 rules, `UNPOSTED_HOURS`).
5. The odd side of each block from the address points (1,267 blocks), MassGIS's range parity (242) or the next block
   (256); points and ranges agree on 1,118 blocks and disagree on 16 (the points win). The 49 blocks still unknown
   get both sides' sweeps on both sides.
6. Rules: `[dow, 8, 14, week, 4088, 2]`, weekly `[dow, from, to, 31, 4088, 2]`; Hichborn St from the Parkway to Lee
   Burbank Hwy is "(no tow)", flag 0.

## Checks

- **Map against ordinance**: of 434 streets with one schedule, 428 have the same days and weeks. Differ: Centennial
  Ave (ordinance 3rd and 4th Thursday, map 1st and 2nd Tuesday), Venditto Rd (Friday or Monday), Park Ave (every
  Tuesday or 2nd and 4th; the 2024 DPW schedule says "both sides 2nd & 4th Tuesday", as the map), and Charger St,
  Dehon St, Lantern Rd, which the map splits between two days. The map wins (newer).
- **Reminder tool** at 5 addresses (Bradstreet Ave, Agawam St, Allston St, Arnold St, Broadway), April to December
  2026: the same dates at all 5 (`--spot-check` asks it again).
- **Signs** on Agawam St (above) and 9 more streets in Street View (2026-12-01, below): hours on all 10, side, day and week
  on 9 as the map shows them.

## Left out and gaps

- **Hours** of most streets come from posted signs, not a City source (8 AM to 2 PM on every sign read, 10 streets).
- Lines the map gives no schedule: 293 blank (mostly state roads and ramps), 49 DCR, 26 "Unknown Schedule", 24 state
  roads, 11 gravel, 6 too narrow, 4 "Malden Line - Malden sweeps", 1 private.
- Streets in neither source (Fuller St, Lawrence St, Monroe St, Robert St, Stewart St and others in
  `report.json`): not on the map.
- About 50 short map lines get no block (pieces at corners, or a different name on MassGIS); listed in the report.
- Revere St: the map's note and the DPW schedule of October 2024 say 6 to 8 AM, the ordinance 5 to 8 AM; the map uses 5, the earlier start.
- The ordinance's Winthrop Ave rows don't place cleanly; the map's lines (Monday and Friday 7 to 8 AM by side from
  Donnley Sq to Crescent Ave, 3rd and 4th Tuesday from Crescent Ave on) are used.
- 2027 has no holidays because none are named; if the City stops sweeping on holidays, they need adding.

## More evidence of the hours (2026-12-01)

**City sources, none with hours for most streets.** revere.org/street-sweeping (season, the reminder app, the GIS map), the
Public Works page ("street sweeping occurs from April 1st to December 31st", "pay attention to signage"), the Parking Clerk's
page (the Schedule XXI table, hours on Broadway, Shirley Ave, Revere St, Bennington St, State Rd, Winthrop Ave and Nahant
Ave only), the 311 answer on street sweeping (season and app only), the City's news posts (season and towing), and the
reminder tool (ReCollect: "Your neighborhood is scheduled for sweeping.", a day with no time). The DPW "Street Sweeping
Schedule" updated 2024-10-23 (linked from the Public Works page, 10 pages): a street list like the ordinance's, with hours on
four main streets only, Revere St both sides every Thursday 6 to 8 AM (the ordinance: 5 to 8), Shirley Ave 5 to 8 AM, State
Rd and Winthrop Ave (Donnley Sq to Crescent Ave) 7 to 8 AM; Nahant Ave "Every Thursday with towing", no hours. No news story
or photo with hours turned up.

**Posted signs, Google Street View.** 16 blocks with a monthly rule and no City hours, spread across the city by farthest
point (`~/Documents/curb-revere-streetview/`: blocks.json, results.json, results.md, crops/; read by hand, not part of the
build; `STREET_VIEW` in revere.mjs, `signCheck.streetView` in report.json):

| Verdict | Blocks |
|---|---|
| A sign read, 8 AM to 2 PM | 9: Haskell Ave, Winthrop Ave, Bosson St, Taft St, Dana St, Cataldo Dr, Vera St, Amelia Pl, Washburn Ave |
| Other hours | 0 |
| A sweeping sign, unreadable | 3: Chamberlain Ave, Waitt Park, McCoba St |
| No sign seen | 4: Morris St (new subdivision), Marshall St (frontage road), Prospect Ave, Everett St (commercial) |

- Every sign read says "8 AM - 2 PM" (7) or "8:00AM - 2:00PM" (3, older layout), imagery September 2019 to September 2026.
  With Agawam St, 10 streets.
- Day, week and side agree with the map on 8 of the 9 (4th Monday on Haskell Ave's even side, 3rd Wednesday on Bosson St,
  2nd Thursday on Taft St, 1st Tuesday on Dana St, 4th Friday on Cataldo Dr, 1st Wednesday on Vera St, 1st Friday on Amelia
  Pl, 3rd Tuesday on Washburn Ave). The ordinal is a little blurred on Taft St, Cataldo Dr and Amelia Pl.
- Winthrop Ave from Crescent Ave to Pearl Ave, a one way lane beside the boulevard: its west side is posted "4th TUESDAY",
  where the map has 3rd and 4th Tuesday on both sides (the east side is a barrier, no curb). Not changed: one sign.
- Haskell Ave's and Bosson St's other side are posted "No parking this side": CURB shows a sweep there, which never tells
  anyone to park.
- The newer signs read "Apr 1st - Dec 31st" (Vera St's 2019 sign said "April 1 to Nov 30"), the season CURB uses. Two carry
  a resident permit plate, "Sticker required, Residential parking only, 12 AM - 6 AM, Holidays excluded": the holiday line is
  the permit's (the Parking Clerk: permits are needed 12 AM to 6 AM "except holidays"), not the sweep's.

How sure: the hours are the same on every readable sign, old and new layouts, in all parts of the city, so 8 AM to 2 PM on
the streets with no City hours is now well supported. Still unknown: whether any street is posted otherwise, and holidays.

**Could Revere be public?** On the hours, yes: the hours were the reason it stayed a preview, and they now rest on 10 posted
signs. What would still be open: holidays (no source names any; the map shows sweeps on them, the safe reading), the
Winthrop Ave lane and the "No parking this side" curbs above, Revere St's start (5 or 6 AM: the map keeps 5), and no license
on the City's map. The call is the owner's.

## Questions for the City

1. What hours do the street sweeping signs post on the streets the ordinance gives no hours? Is it 8 AM to 2 PM
   everywhere, as on Agawam St?
2. Is the even side always swept the first of the two days, as Schedule XXI says? The reminder tool lists both days
   for the whole street.
3. Is there sweeping on City holidays? The reminder tool lists sweeps on Patriots' Day, Memorial Day, Labor Day and
   Indigenous Peoples' Day.
4. Park Ave: every Tuesday or the 2nd and 4th? Centennial Ave, Venditto Rd: which day? Revere St: 5 or 6 AM?
5. Could the Street Cleaning map carry the side and the hours, and be published as open data with a license?
6. Could parking tickets (date, time, place) be published? They would show where the signs differ from the schedule.

Contact: Department of Public Works, 781-286-8149; the Office of the Parking Clerk.

## Files

`scripts/cities/revere.mjs` (build, and the MassGIS street code Malden and Everett share), `scripts/cities/revere.test.mjs`,
`data/revere/segments.json`, `city.json`, `report.json`. Downloads in `private/cache/revere/` (map, the Parking Clerk's
page, MassGIS roads and points, the reminder tool's answers; the 2019 and 2024 schedule PDFs, not used by the build).
