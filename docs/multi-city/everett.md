# Everett, MA

Researched and built 2026-11-30 as a preview (`scripts/cities/everett.mjs`, spec in [city-build.md](city-build.md)).
Built: `data/everett/segments.json` has 1,007 blocks, 2,014 block sides and 4,394 rules (287 KB).

## Short version

- The odd side of a street is swept on the 1st and 3rd of its weekday each month, the even side on the 2nd and 4th, 8
  AM to noon. Seven main streets have no parking 4 to 7 AM for sweeping. April 1 through November 30. $25, and the car
  is towed.
- The schedule is the City's public Google Sheet (299 streets in five weekday columns), read through its CSV export (no
  sign-in needed). The hours, the main streets and the fine come from the ordinance, 18-131(n).
- The ordinance gives the main streets no days, so they show every day, both sides. This is the main thing to confirm.
- Everett publishes no tickets, no map and has no reminder tool, so nothing checks the days yet.

## How the rule works

- The City's [Street Sweeping page](https://cityofeverett.com/resident-services/parking/street-sweeping/): "STREET
  SWEEPING SEASON: APRIL 1ST THROUGH NOVEMBER 30TH"; "vehicles that do not comply with this ordinance will be subject to
  ticketing and towing"; it links the sheet as "Street Sweeping Schedule".
- The sheet's first line: "odd side of the street: 1st and 3rd week of the month / even side of the street: 2nd and
  4th week of the month"; then columns "MONDAY STREET CLEANING" to "FRIDAY STREET CLEANING".
- [Ordinance 18-131(n)](https://ecode360.com/39554819): "(1) Parking shall be prohibited from April 1 through November
  30, between the hours of 4:00 A.M. and 7:00 A.M. for the purpose of cleaning the roadway on the following main
  streets": Broadway, Main St, Elm St, Ferry St, Chelsea St (entire), School St (Norwood St to Corey St), Norwood St
  (Liberty St to Broadway). "(2) On other streets throughout the City, parking shall be prohibited from 8:00 A.M. to
  12:00 P.M. on the side of the street scheduled and posted". "(3) Vehicles found in violation pay twenty-five dollars
  ($25.00) and will be towed at the expense of the owner."
- The City's 2026 notice (March 12): the season began Wednesday, April 1; "check posted street signs".

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| Schedule | [Street Sweeping Schedule](https://docs.google.com/spreadsheets/d/1pzWMCQe76RaSlMu3ibVlERNN7N2wgY7zNmSdO6rR2ss/edit?gid=0) (Google Sheet) | 299 entries (298 different), 29 with a stretch ("CHESTNUT ST (FERRY ST TO FOSTER)"). Public; no license stated |
| Ordinance | Revised General Ordinances 18-131(n) on ecode360 | Hours, main streets, fine, tow. ecode360 refuses scripts, so the build carries its words |
| Street lines, points | MassGIS Roads (1,450 segments), Master Address Points (21,481) | Credit MassGIS |
| Map, tickets, reminders | None | A Tufts student curb inventory (2026) marks street cleaning signs without days |

## What the build does

1. Reads the sheet's CSV export, the sweeping page and MassGIS (cached in `private/cache/everett/`). Fails if the sheet
   comes back as a sign-in page, its rule line or day columns change, or the season sentence changes.
2. Each entry: the whole street, or its stretch walked between the cross streets ("RT 16" is MassGIS's Route 16, the
   cemetery is the street's end). A stretch replaces the whole street's rules on its blocks.
3. The odd side of each block from the address points (971), range parity (131) or the next block (156); points and
   ranges agree on 883 and disagree on 31 (the points win). Blocks still unknown get both weeks on both sides.
4. Rules `[dow, 8, 12, 5, 2040, 2]` odd side and `[dow, 8, 12, 10, 2040, 2]` even side; the main streets
   `[0..6, 4, 7, 31, 2040, 2]` on both sides of 195 blocks, on top of any sheet rule (Main St from Spalding St to West
   St and Elm St from Ferry St to Reed Ave have both).

## Left out and gaps

- **Main streets every day**: the ordinance names no days; the signs may. School St from Norwood St to Corey St is not
  placed (the two streets don't meet in MassGIS).
- **"Week of the month"** is read as the 1st and 3rd (2nd and 4th) time the weekday falls in the month.
- Hoyt St from Silver Rd to the dead end is not placed (Silver Rd doesn't meet Hoyt St in MassGIS).
- Holidays: none known; sweeps show on holidays.
- Names the sheet spells otherwise are mapped by hand (Bellview Ave to Belle View Ave, Spaulding St to Spalding St,
  Kennilworth St, Nielson St to Neilson Ave, and others in the script's `ALIAS`).

## Questions for the City

1. The main streets' 4 to 7 AM sweeping: every day, or the days posted on the signs? And School St: where does
   "Norwood Street to Corey Street" run?
2. Do the sheet's "1st and 3rd week" mean the 1st and 3rd Monday (or Tuesday...) of the month?
3. Is there sweeping on City holidays?
4. Is $25 still the street cleaning fine?
5. Where is Hoyt St's stretch "Silver Rd to dead end"?
6. Could the schedule be published as open data with a license, and parking tickets (date, time, place)?

Contact: Constituent Services, 617-394-2270 (311).

## Files

`scripts/cities/everett.mjs` (build; imports the MassGIS street code from `revere.mjs`), `scripts/cities/everett.test.mjs`,
`data/everett/segments.json`, `city.json`, `report.json`. Downloads in `private/cache/everett/`.
