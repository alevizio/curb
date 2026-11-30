# Malden, MA

Researched and built 2026-11-30 as a preview (`scripts/cities/malden.mjs`, spec in [city-build.md](city-build.md)).
Built: `data/malden/segments.json` has 1,821 blocks, 3,642 block sides and 5,031 rules (509 KB).

## Short version

- Neighborhood streets: the odd side on the 1st (or 2nd) of the street's weekday each month, the even side on the 3rd
  (or 4th), 7:30 AM to noon. Commercial streets: 5 to 7:30 AM, Monday to Friday or one day a week per side. May 1
  through November 1. $25 ticket; the City's page says the daily commercial sweeps can also tow.
- The schedule is Schedule A of the City's Traffic Regulations ("with updates through 09/01/2026"), a spreadsheet the
  City publishes: 595 rows of street, stretch, side, weeks and hours. The research note's 2022 map layer is used only
  as a check.
- One fix: Schedule A puts both sides of the 2nd and 4th Friday route on the 2nd Friday (36 streets); the City's page,
  its 2022 map and its reminder tool all have the even side on the 4th Friday, and the map follows them.
- Checks: the City's page agrees with Schedule A on all 516 streets matched, the 2022 map on 476 of 477, and the
  reminder tool on the even side at 8 addresses and the odd side at 2 of 8 (one date each differs, below).

## How the rule works

- Traffic Regulations 5.1(p): no parking "upon any street or part thereof during the days and times listed in Schedule
  A ... to allow for the cleaning of streets". Fine schedule: "Street Cleaning (Impeding) B20 $25.00".
- Schedule A rows: "ODD SIDE- 1st Monday of Month; EVEN SIDE- 3rd Monday of Month", "7:30 A.M.- NOON"; "BOTH SIDES -
  Monday-Friday - Every week of Month", "5:00-7:30 A.M."; "ODD SIDE - Tuesday - Every Week of the Month".
- The City's [sweeping page](https://www.cityofmalden.org/262/Street-Sweeping): "Malden's street sweeping program runs
  from May 1st through November 1st", the same lists by group ("Odd side of streets listed swept on 1st Monday of month
  / Even side ... 3rd Monday / Sweeping occurs between 7:30 a.m. and Noon"), and under the daily commercial list: "All
  violators subject to fines and/or towing".
- Holidays: the Traffic Regulations (1.1 G) list eleven, for resident parking and meters. The reminder tool drops the
  sweeps on Memorial Day and Columbus Day 2026, so the map uses that list (holidayRule `all`).

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| Schedule | [Traffic Regulations, all schedules](https://www.cityofmalden.org/DocumentCenter/View/12034/Traffic-Regulations-All-Schedules) (xlsx), tab "A- Street Sweeping" | 595 rows. Linked from the Parking Department's [Rules and Regulations](https://www.cityofmalden.org/1148/Rules-and-Regulations). No license stated; a public regulation |
| Regulations | [Traffic Regulations](https://www.cityofmalden.org/DocumentCenter/View/9411/TRAFFIC-REGULATIONS) (PDF) | 5.1(p), the fine schedule, holidays (1.1 G), tow zones (Schedule B has none for sweeping) |
| Lists by group | The City's sweeping page | Same streets and groups as Schedule A; used to check |
| Map | [Street Sweeping](https://services2.arcgis.com/MtnqIKHuMcAgIo2K/arcgis/rest/services/Street_Sweeping/FeatureServer/33) (ArcGIS, City of Malden) | 765 whole-street lines with `CleanOn`, edited July 2022. Used to check |
| Reminders | ReCollect (sign-up on the sweeping page) | Per address and side: "Neighborhood Odd Side Sweeping ... 7:30 am and 12:00 noon" |
| Street lines, points | MassGIS Roads (2,410 segments), Master Address Points (30,836) | Credit MassGIS |
| Town boundary | MassGIS Census 2020 towns | Only to find where a street meets the Medford line |
| Tickets | Not published | |

## What the build does

1. Reads Schedule A from the workbook (a small zip and XML reader in the script), the sweeping page, the 2022 map, and
   MassGIS (cached in `private/cache/malden/`). Fails if the tab's header, the row count or the season sentence change.
2. Each row: the whole street, or its stretch walked on MassGIS Roads between the cross streets ("FELLSWAY TO
   HIGHLAND"). "MEDFORD LINE" and "MELROSE LINE" walk to where the street leaves town (the same street's segments in
   the next town, else an end within 90 m of the town boundary); "DEAD END", "END" and "CUL-DE-SAC" to the nearest dead
   end; "GOVERNMENT CENTER" is 215 Pleasant St; "#142" the corner nearest that house. A stretch replaces the whole
   street's rules on its blocks.
3. The odd side of each block from the address points (1,637), range parity (272) or the next block (212); points and
   ranges agree on 1,491 and disagree on 54 (the points win). Blocks still unknown get both sides' sweeps on both sides.
4. Rules `[dow, "7:30", 12, week, 1008, 0]` (neighborhood), `[dow, 5, "7:30", 31, 1008, 2]` (daily commercial, towable),
   `[dow, 5, "7:30", 31, 1008, 0]` (weekly commercial). November 1 is added as a listed date where it is that rule's
   weekday and week (Monday, November 1, 2027).
5. Wyllis Ave, on the page but not in Schedule A, takes its page group.

## Checks

- **The City's page**: 516 streets matched by name and stretch, all with the same sides and weeks. 16 page entries
  have no Schedule A row of the same name and stretch (another spelling or stretch, like "Medford Street (Commercial to
  Main)", or "Exit" streets).
- **The 2022 map**: 476 of 477 streets agree (after the Friday fix). Charles St: the map has a 2nd and 4th Wednesday
  stretch where Schedule A has Tuesday.
- **The reminder tool** at 8 addresses (Alpine St, Albion St, Acorn St, Bartlett St, Barnes Ave, Appleton St, Como St,
  Lake St): every address point lies on its block's odd or even side as its number says; the even side dates agree at
  all 8; the odd side at 2. The 6 others differ by one date each: on three 2nd Monday streets the tool sweeps Labor Day,
  September 7, instead of September 14, and on three streets it lacks one August or September date (August 7, September
  1). Como St and Lake St confirm the even side on the 4th Friday.

## Left out and gaps

- 11 rows: streets MassGIS lacks (Education Way, Eric St, Fenwick St, Mark Dr, Murray St, Truman Dr), "Maplewood Square
  Intersection" (no extent), and stretches that don't place: Cross St from Eastern Ave to Main St (two rows; the street
  is broken in MassGIS), Faulkner St from Eastern to Lyme, Washington St from Exchange St to Florence St.
- Holden St's high school side ("ODD SIDE (High School Side)") is the odd side.
- Holidays: unsure for Labor Day and whether the list applies to sweeping at all.
- Hours are Schedule A's; the commercial weekly sweeps' tow is not stated.

## Questions for the City

1. The 2nd and 4th Friday route: Schedule A says the even side is swept the 2nd Friday; the page, the map and the
   reminder tool say the 4th. Which is posted?
2. Is there sweeping on the Traffic Regulations' holidays, Labor Day included? On Juneteenth?
3. Is November 1 a sweeping day?
4. Which sweeps can tow: only the daily commercial ones?
5. Where do these run: Cross St (Eastern Ave to Main St), Faulkner St (Eastern to Lyme), Washington St (Exchange St to
   Florence St), Maplewood Square, and the newer streets MassGIS lacks?
6. Charles St: Tuesday or Wednesday on its 2nd and 4th week stretch?
7. Could Schedule A be published as open data with a license, and parking tickets (date, time, place)?

Contact: Parking Department, 781-397-7196; Public Works, 781-397-7160.

## Files

`scripts/cities/malden.mjs` (build; imports the MassGIS street code from `revere.mjs`), `scripts/cities/malden.test.mjs`,
`data/malden/segments.json`, `city.json`, `report.json`. Downloads in `private/cache/malden/`.
