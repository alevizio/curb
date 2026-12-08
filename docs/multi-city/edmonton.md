# Edmonton, Alberta

Built 2026-12-08 by [city-build.md](city-build.md), on Calgary's declared snow route model ([calgary.md](calgary.md)). Build:
`node scripts/cities/edmonton.mjs [--refresh]` (inputs cached in `private/cache/edmonton/`, about 90 MB), tests: `npx vitest run
scripts/cities/edmonton.test.mjs`. Output: `data/edmonton/segments.json` (4.7 MB, 0.57 MB gzipped), `city.json`, `report.json`, and
`winter.json` (the switch, written once as `waiting`, then only by `scripts/cities/winter.mjs`). Public since 2026-12-08 (`scripts/cities/public.mjs`; owner: "All four now"). Every number below is in `report.json`.

## Short version

- One rule on the map: the **Major Roadways (Phase 1) parking ban**. When the City declares one (at least 8 hours ahead), no
  parking at any hour on arterial roads, collector roads, bus routes and roads in business improvement areas, both sides, until the
  City ends it (three to five days). $250 and/or a tow. Signed with white "Seasonal No Parking" signs.
- **14,820 blocks, 29,640 block sides, about 2,311 km**, on the City's Road Network. 13,501 of them are the City's priority 1 and 2
  snow clearing routes; 829 more are arterials and collectors those routes miss, 86 bus route blocks and 404 roads in business
  improvement areas (the safe reading of the City's own list; see the gaps).
- The **Residential (Phase 2) ban** is not on the map: it covers every residential and industrial road, and its schedule by area
  comes from an unofficial City JSON. Flagged for the City.
- The ban follows CURB's switch (`data/edmonton/winter.json`), which follows the City by itself since 2026-12-08 (The switch,
  below). The City announces each ban in a news release, and its
  **Media Releases open data** (r9z6-7mh8) carries every release since 2013 with its headline ("Citywide Phase 1 parking ban
  (major roads and bus routes) takes effect December 17 at 7 p.m."). A watch can read that and the status line on the ban page.
- Cross checks: the snow clearing map's own centreline table agrees on 13,443 of 13,780 priority 1 and 2 segments; the bus routes
  run along a mapped block for 100% of their length on City streets; 99.7% to 100% of each winter's "SEASONAL PARKING BAN"
  tickets are dated inside a ban the City announced (tickets have no place, so they can't check streets).
- The spring street sweep (the same $250 ban, 7 AM to 7 PM on weekdays) is not built: no 2027 dates yet.

## How the rule works

Sources: the City's page (https://www.edmonton.ca/transportation/on_your_streets/seasonal-parking-ban), the Snow and Ice Control
Procedure C409L (https://www.edmonton.ca/sites/default/files/public-files/documents/procedure-c409l.pdf), the service levels mailer
and the "Welcome to Winter in Edmonton" mailout, and the City's news releases (Media Releases open data).

- The page: "Parking bans are initiated when heavy snowfall occurs over short periods of time. At least 8 hours' notice is provided
  before enforcement of a parking ban. When a citywide parking ban is activated, the ban applies to all designated roadways until
  lifted."
- Phase 1: "Arterial roads, Collector roads, Roads in Business Improvement Area, Bus routes (including bus routes through
  residential neighbourhoods). The parking ban is citywide for 24 hours a day until notification of completion. Watch for white
  'seasonal no parking' signs to indicate parking locations affected by this parking ban."
- Procedure C409L, 2.8.2: "During Major Roadways (Phase 1) parking ban, no parking is permitted on arterial roadways, roadways within
  business districts and roadways marked with seasonal no parking signage (collector roadways)." 2.8.4: a minimum notice of 8 hours
  before a ban, and 8 more before Phase 2.
- The December 16, 2025 release: "parking is prohibited on arterial roads, collector roads, bus routes and roads within business
  improvement [areas] at all hours until the clearing is complete", "we anticipate the parking ban to be in effect for
  three-to-five days", "parking is allowed on roads once their snow removal has been completed as long as parking is allowed there
  normally".
- Phase 2 (not mapped): "for all residential and industrial areas", "citywide for 24 hours a day until notification of
  completion", enforced "in areas scheduled for snow clearing operations". During Phase 2, "Parking may occur on any road that has
  been cleared as part of the Major Roadways (Phase 1) parking ban".
- Fine: "Vehicles left on roadways during a parking ban may be subject to a $250 fine" (the page); "may be ticketed $250 or towed"
  (the mailout); "$250 and/or towed" (the releases). city.json: fine `$250`, tow `sometimes`. Accessible parking spaces with a
  placard are exempt (not mapped).
- No holiday exception (a ban runs every day it lasts): flag 1. Holidays listed for the time core: Alberta's general holidays, as
  Calgary's.

Time: Mountain, with daylight saving (America/Edmonton).

## The data

| Need | Dataset | Notes |
|---|---|---|
| Phase 1 routes | **Snow and Ice Clearing Route Status** (data.edmonton.ca 8pdx-hfxi, hourly, Parks and Roads Services) | 2,240 route segments: `priority` (1: 148 rows, 384 km; 2: 1,649, 1,666 km; 3: 220; 4: 222 residential areas), `route_id`, `road_on`, `road_from`, `road_to`, `route_stat`, `seg_stat`, line. A scrape of the snow clearing map's layer |
| Street lines | **Road Network** (9j8t-zm52, daily) | 39,720 road segments (alleys and rail left out of the query): `centerlineid` (the block id `c`), `street_name_full_abbrev` ("Jasper Ave NW"), `functional_class_code`, `road_segment_type_description`, `responsible_party_description`, left and right address ranges, line |
| Odd side check | **Parcel Addresses** (ut27-nrpn) | 299,601 parcel points: house number, street, point. Only those fields are read; no names of people |
| Neighbourhood | **City of Edmonton - Neighbourhoods** (65fr-66s6) | 407 polygons; a block's `h` |
| Checks | ETS GTFS **Route Shapes** (7f8n-igfx) and **Routes** (d577-xky7), **Business Improvement Areas** (5yn6-xfv3), **Media Releases** (r9z6-7mh8, headlines and dates only), **Parking Tickets Issued** (xb8m-zs67, counts by day) | report.json only |
| Check | The snow clearing map's centreline table (gis.edmonton.ca `SNIC/Public_SNIC_Map_SNICRouting_View/FeatureServer/2`, V_SNIC_ROUTES) | 48,075 rows: `centerlineid`, `priority`, `route_id`. No licence on the service; read for the check only |

License: every dataset says "See Terms of Use", which is the Open Government Licence - City of Edmonton (version 1.0, July 2022,
https://data.edmonton.ca/stories/s/City-of-Edmonton-Open-Data-Terms-of-Use/msh8-if28/): "a worldwide, royalty-free, perpetual,
non-exclusive licence to use the Information, including for commercial purposes", with attribution. city.json carries its
attribution statement as the credit line: "Contains information licensed under the Open Government Licence - City of Edmonton."
(with a hyphen, since CURB's copy has no en dashes).

No layer of the roads that carry the white Seasonal No Parking signs is published: checked the portal (parking ban, seasonal,
signs) and the City's GIS portal (gis.edmonton.ca). The closest are two 2023 web maps (SNIC_Parking_Ban, SNIC_Route_Priority)
whose "Parking Ban Phase 1 Routes" layers are the 2020 snow clearing routes filtered by priority (1 and 2 in one, 1 to 3 in the
other, under the priorities of that time): the definition used here, by the current priorities.

### How it was placed

- **Priority 1 and 2 routes on the Road Network**: a segment is on a route when half its length or more lies within 8 m of a
  priority 1 or 2 line running the same way (within 25 degrees), sampled every 5 m; where another road lies more than a metre
  closer, that stretch is the other road's (Calgary's method). The route lines are drawn from the same centreline: 100% of priority
  1 and 99.9% of priority 2 length lies along a placed segment. Priority 1 is "Essential Roads" (main freeways, bus routes, the
  downtown business district, hills), priority 2 "Arterial and Collector Roads" (arterials, business districts, collectors, Transit
  Park and Ride access roads). Priority 3 (industrial hubs, rural roads) and 4 (residential) are Phase 2's, as the service levels
  mailer says ("Phase 1: Major roads including core business areas and bus routes", "Phase 2: Residential and industrial areas").
- **What the City names that the priorities miss** (the safe reading, each counted): 886 more segments whose Road Network class is
  arterial or collector; 86 on a bus route (the ETS bus shapes placed the same way, within 12 m); 413 more whose middle lies in one
  of the 13 Business Improvement Areas.
- **Left out**: roads that are not the City's (the Province's 282 segments, mostly Anthony Henday Drive and Highway 216; Strathcona County, St.
  Albert, Beaumont, private), 575 ramps, turn cutoffs and collector-distributor lanes, and 98 transit centre loops ("Northgate TC
  NW") and parking lot roads, which have no curb parking.
- **Blocks**: segments of the same street are joined where only alleys meet them (alleys are not in the query), by their end
  points: the City's from and to intersection ids name the wrong end on about a sixth of its segments. 15,165 segments make 14,820
  blocks. `c` is the first segment's `centerlineid`, `s` its name, `l` the cross streets at each end (the highest class first;
  empty on 325 blocks, mostly short pieces where a road splits into two carriageways, whose ends meet only the same street), `h` the neighbourhood of the block's
  middle, `g` the line (6 decimals, points within 0.5 m of a straight line dropped).
- **Sides**: both sides (the ban closes both), named by compass. `n` and `o` from the Road Network's left and right address ranges
  (8,818 blocks with numbers, the odd side on 6,923); 99.3% of 40,221 parcel address points beside those blocks are on the side the
  ranges say.
- **Rules**: `[-1, 0, 24, 0, 0, 15, "ban1"|"ban2"]` on each side: all day on the dates of the season's two lists (October 15, 2026 to
  April 15, 2027: 92 and 91 dates, under the 96 a saved alert keeps), flags 1 (holidays too), 2 (towable), 4 (the switch) and 8
  (both sides). The earliest ban the releases and tickets show was November 8 (2022), the latest early March (2018, 2022).

## Cross checks

- **The snow clearing map's own table** (V_SNIC_ROUTES): it names each route segment's centrelines. Its priorities run one lower than
  the open data's (its 0 is the public priority 1, its 1 and 2 the public 2: checked route by route). Of 13,780 segments placed on a
  priority 1 or 2 line, the table puts 13,443 there; 337 (10.8 km) it doesn't (290 not in the table, mostly short pieces at
  intersections). One table segment (0.2 km) was not placed. Of the additions, the table has the arterials and collectors at
  priority 3 (272), 4 (286) or nowhere (327), the bus route blocks mostly at 4, the BIA roads at 4: the City's operations put them
  in Phase 2, its words in Phase 1 (see the gaps).
- **Bus routes**: of the ETS bus shapes' length on City streets (6,310 km, counted once per pattern), 98.9% runs along a priority 1
  or 2 block and 100% along a block on the map. The streets buses use off the priority routes: 65 Ave NW, Belgravia Rd NW, 95 Ave,
  17 St NB, 83 St, 68 Ave, Windermere Rd, 115 and 116 St NW, and a few more.
- **Business Improvement Areas**: Downtown 255 of 314 segments are priority routes, Kingsway 187 of 307, Old Strathcona 76 of 102;
  the rest are added (report.json `businessImprovementAreas`).
- **Tickets** ("SEASONAL PARKING BAN", Traffic Bylaw s. 36; date only, no place): the City's ban releases since 2018 give 22 ban
  windows (Phase 1 and Phase 2). Of each winter's tickets, 99.7% to 100% are dated inside one (2025-26: 5,437 tickets, 1,239 in
  Phase 1 and 4,197 in Phase 2). April to June tickets are the spring sweep's (8,561 in 2026). This says the releases are a
  complete record of the bans, not which streets: tickets carry no place.

## The page

Calgary's declared view: Phase 1 roads dashed while no ban is declared, red on both sides while one is, the plate above the map, one
push when the switch turns on. The ban's own words come from city.json `winter.name` ("Phase 1 Parking Ban"), `ends` and `while`.

What the shared code still says wrong for Edmonton (lib/winter-ui.js, lib/notify-core.js): its declared branch calls every declared
street a "snow route" ("No parking on snow routes", "Snow routes" on the plate, "Snow route: no parking until the City ends it",
the legend's "Snow route, not declared", "Snow route alert set", the push "... is a snow route"), and a few lines still say
"snowstorm" ("This map follows snowstorm declarations", "Snowstorm declared: no parking here", "when the City declares a
snowstorm"). Edmonton's are "Phase 1 roads". Proposal: city.json `winter.routes` ("Phase 1 roads"; Ottawa "City streets") and
`winter.route` ("a Phase 1 road"), read wherever those strings are, Calgary's and Toronto's defaulting to "snow routes"; and the
three "snowstorm" lines from `winter.name`. Until then the page is right on the map and the hours, wrong in those words.

Phase 2: when the City moves to Phase 2, Phase 1 roads may be parked on again once cleared. Set the switch to `paused` with the
City's words: `node scripts/cities/winter.mjs edmonton paused --reason "Phase 2: residential roads are closing by area. Phase 1 roads
are open again where cleared."` (the plate says "Paused" and the reason; no pushes).

## How a ban is declared, and how CURB can follow it

**Where the City says it** (checked 2026-12-08):

1. **Media Releases**, open data, JSON: https://data.edmonton.ca/resource/r9z6-7mh8.json ("refreshed at approximately 13:15 and
   17:15 each weekday"). Fields `date_issued`, `type_of_release` (News Release, PSA, Media Advisory), `headline`, `release_url` and
   the body. Every ban since 2018 has a release, for example:
   ```
   2025-12-16  News Release  Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m.
   2025-12-21  PSA           Phase 1 parking ban ending December 22 at 7 a.m.
   2025-12-27  News Release  Phase 1 parking ban declared starting December 28 at 7 a.m.
   2026-01-07  News Release  Parking Ban Phase 2 (residential roadways) begins January 12 at 7 a.m.
   2026-01-23  PSA           Residential Roadways Parking Ban ends January 23 at 7 p.m.
   2026-02-17  News Release  Citywide Phase 1 Parking Ban takes effect February 18 at 7 a.m.
   ```
   `banRelease(headline, date_issued)` in `edmonton.mjs` reads one: `{ phase: 1|2, kind: 'start'|'end', date, time }`, or null
   (the spring sweep's and operational updates are skipped). The bodies name City staff: the build keeps only dates and headlines.
2. **The status line on the ban page** (HTML, server readable): today `<div class="flex-alert flex-alert-secondary"
   role="alert"><p>There is no parking ban in effect at this time.</p></div>`. `statusLine(html)` reads it: `{ text, phase }`, phase
   0 when it says no ban, 1 or 2 when it names a phase in effect, null when it says something else. What it says during a ban has
   not been seen: the watch should email the text the first time it changes.
3. Snow and Ice Clearing Route Status (8pdx-hfxi, hourly): `route_stat` and `seg_stat` go from NA to Scheduled, In Progress and
   Completed per route segment during a declared snow event. Not the ban itself, but the per road completion that ends it there.
4. Service Notifications (my.edmonton.ca, needs a login), social media. The old notification system (Facility/Service Notification
   History, u7r4-acwa, type Road Maintenance) carried ban notices until March 2022 and none since.

**The switch** (owner, 2026-12-08: "Flip it automatically"; the email only watch it replaced ran that afternoon):
scripts/cities/winter-switch.mjs `edmonton` (`edmontonDecide`), in winter-switch.yml with Winnipeg's, every 30 minutes, November to
April, in Edmonton's season. It reads the status line and the latest 25 releases (those from the last 7 days count). The page wins:
Phase 1 on it turns the switch on (from today, or the day the newest Phase 1 release says it took effect), no ban turns it off. A
Phase 1 release announcing a start today or ahead turns it on from that day before the page says so (the City announces a day
ahead; the map then shows the whole day, from midnight, though the ban starts at 7 PM: early, never late). A Phase 1 end release
whose day has come turns it off while the page shows Phase 2 or can't be read. Phase 2 alone changes nothing and is emailed once.
An unreadable page decides nothing and fails the run after three reads in a row. When the switch changes it writes winter.json,
commits, pushes to main (never forced) and emails the owner what it did, in the City's words. To hold it by hand, disable the
workflow first. No ban has been seen since it went live, so its first one is worth a look. The plan it grew from:

- Every 30 minutes, October 15 to April 15: fetch
  `https://data.edmonton.ca/resource/r9z6-7mh8.json?$select=date_issued,type_of_release,headline&$where=date_issued>='<3 days ago>' AND upper(headline) like '%PARKING BAN%'&$order=date_issued DESC`
  and email each new headline that `banRelease()` reads: Phase 1 start, with `node scripts/cities/winter.mjs edmonton on --from
  <date> --reason "Edmonton declared a Phase 1 parking ban from <date> at <time>."`; Phase 2 start, with the `paused` command above;
  an end of either, with `waiting`.
- Also read the ban page's status line (`statusLine()`) and email when its text changes: the dataset refreshes twice a weekday, and
  the City has declared a ban on a Saturday (December 27, 2025). An unreadable line fails the run after three reads in a row.
- After one winter of matching emails, an automatic switch from the releases (as Winnipeg's from its bans data) is reasonable:
  start and end dates and times are in the headline.

## Phase 2 (not built)

The ban page's address tool reads the residential schedule from https://www.edmonton.ca/open-data/9130?queryParams=$select=* (CORS
open, not on the portal, no licence stated). Today: 224 rows, one per maintenance area, with `route_id` ("1ce Area 100"),
`linear_km`, `district`, `maintenance_area`, `priority` (4), `waste_collection_days`, `set_maint_area_status` (all "NA"),
`completed_count`, `total_event_km_completed`, `elapsed_hours`, `target_level_achieved`. During a Phase 2 ban the page's script also
reads `date_scheduled`, `date_rescheduled`, `date_finished` and `last_updated`, and joins an address to its area through the City's
address service ("ROAD MAINTENANCE AREA", `ROAD_MAINT_AREA_NO`). With the areas' polygons (Roadway Maintenance Area, jrer-a4m4, 244
polygons, last updated 2021) it could map each residential street's scheduled day, the way Winnipeg's zones would (see
winnipeg.md, gap 1). Not built until the City says the JSON may be reused.

## Spring street sweeping (not built)

The same $250 ban: "A parking ban is in effect from 7am to 7pm Monday through Friday for the week crews are active in each
neighbourhood", with temporary white signs 24 hours ahead (https://www.edmonton.ca/transportation/on_your_streets/street-cleaning).
The schedule layer (gis.edmonton.ca `Hosted/Sweep_Routes_view/FeatureServer/0`, 858 segments) holds 2026 dates only (scheduled
starts April 20 to May 31, 2026), and the Residential Street Cleaning Schedule dataset (5557-j2mr) was last updated 2025-07-01.
Schedules are "released one week at a time". When 2027's appear (about April), the arterial weeks could be dated rules on these
blocks.

## Rebuild

Before October 15 each year: the dates are listed for one season (city.json `winter.from` to `winter.to`;
scripts/cities/winter.test.mjs fails in time). Set `BAN` in `edmonton.mjs`, run the build, then configs.mjs, basemap-city.mjs
edmonton, city-page.mjs edmonton, og-city.mjs edmonton and check-city.mjs edmonton. Until configs.mjs and city-page.mjs run,
`scripts/cities/launch.test.mjs` fails its two checks for edmonton.

## Gaps

1. **Which roads are signed.** The City publishes no list of the roads with Seasonal No Parking signs. The map is the priority 1 and
   2 routes plus, as the safe reading, every other arterial and collector, bus route and BIA road (1,319 blocks the City's own
   priorities put in Phase 2 or nowhere). Some of those may have no sign.
2. **Per road completion.** "Parking is allowed on roads once their snow removal has been completed": during a ban, a road whose
   segment is Completed on the snow clearing map is open again. The switch is citywide, so the map keeps it red until the ban ends.
   8pdx-hfxi's `seg_stat` could drive it per block one day (a per block status file beside winter.json).
3. **Phase 2** is not mapped (above), and the switch can't show both phases: `paused` stands in for it.
4. **The words** (the page section): "snow route" and "snowstorm" in the declared branch.
5. **By date.** The switch is by day: a ban from 7 PM shows from midnight (Calgary's gap 4).
6. **Accessible parking spaces** with a placard are exempt; not mapped.
7. **Tickets have no place**, so the check proves the bans' dates, not the streets.

## Questions for the City (Parks and Roads Services; Open Data: opendata@edmonton.ca; 311)

1. Which roads carry the white "Seasonal No Parking" signs? Could they be published as data (a layer, or a flag on the Road Network)?
   Are they exactly the priority 1 and 2 snow clearing routes?
2. Do arterials and collectors at priority 3 or 4, bus routes off the priority routes (for example 65 Ave NW, Belgravia Rd NW) and
   roads inside business improvement areas fall under a Phase 1 ban without a sign?
3. During a Phase 1 ban, may people park on a road once its segment shows Completed on the snow clearing map?
4. May CURB reuse the residential schedule JSON (edmonton.ca/open-data/9130) under the Open Government Licence? Could it be published
   on the portal, with current maintenance area polygons?
5. What does the status line on the seasonal parking ban page say during a Phase 1 and a Phase 2 ban? Could the ban's status be
   published as data (each ban's phase, start and end), as Winnipeg does?
6. Is the Media Releases dataset refreshed on weekends?
7. May the snow clearing map's centreline table (V_SNIC_ROUTES) be reused, or published on the portal?
8. Will the spring sweep schedule for 2027 be published (Sweep_Routes, 5557-j2mr), and may it be reused?
9. Could seasonal parking ban tickets carry a location (block or ward)?
