# Calgary, Alberta

Built 2026-11-30 by [city-build.md](city-build.md), on Toronto's declared snow route model ([toronto.md](toronto.md)). Build:
`node scripts/cities/calgary.mjs [--refresh]` (inputs cached in `private/cache/calgary/`, about 75 MB), tests: `npx vitest run
scripts/cities/calgary.test.mjs`. Output: `data/calgary/segments.json` (7.1 MB, 0.73 MB gzipped: over the 6 MB guide, nothing
dropped), `city.json`, `report.json`, and `winter.json` (the switch, written once as `waiting`, then only by
`scripts/cities/winter.mjs`). A preview: not in `scripts/cities/public.mjs`. Every number below is in `report.json`.

## Short version

- One rule: the **snow route parking ban**. When the City declares one, no parking on a designated snow route, both sides, for up
  to 72 hours or until the City lifts it. Ticket and/or tow. Signed (blue signs with a white snowflake).
  - **72 hour routes**: 14,002 lines, 2,129 km. Closed at all hours during a ban.
  - **Night routes** (Downtown and Business Improvement Areas, the ParkPlus zones on snow routes): 321 lines, 49 km. Closed only
    9 PM to 6 AM during a ban, and drawn so (since 2026-12-01: see the page).
- **18,945 blocks, 37,890 block sides** (473 blocks night only), placed on the City's Street Centreline. 97.3% of the 72 hour
  routes' length and 99.6% of the night routes' lies along a block on the map; most of the rest is the ring road.
- The ban follows CURB's switch (`data/calgary/winter.json`), flipped by hand, as Toronto's. The City says whether a ban is on
  in a status card on calgary.ca/snow that a server can read (two fixed fragments: "not declared" and "declared"), and in its
  newsroom RSS. `winter-watch.yml` reads both every 30 minutes, October to May, and emails the owner when a ban is declared or
  lifted (see the watch below).
- Cross check: the open data is the City's own snow route map, line for line (14,321 of 14,323 lines, the same type, a uniform
  1.25 m shift). Calgary publishes no parking tickets, so there is no ticket check.
- The spring street sweep (SweepRoutes, 155,471 segments) is not built: its 2027 schedule appears about April.

## How the rule works

Sources: the City's page (https://www.calgary.ca/roads/conditions/snow-route-parking-bans.html, calgary.ca/snow), its FAQ on the
same page, Calgary Parking's fines page (https://www.calgaryparking.com/parking-enforcement/bylaws-fines.html), and the City's
news releases of 2013 to 2019.

- "When a snow route parking ban is declared, parking is temporarily restricted on designated snow routes for up to 72 hours."
  "Parking bans are in effect for up to 72 hours or until The City declares they have been lifted."
- Declared on "snow accumulation, road temperature, weather forecast and road conditions". "The City gives advance notice of an
  upcoming parking ban, typically one to two days prior to the ban going into effect." "Parking bans typically begin 18 hours
  after a snowfall has ended." Past bans started at a set hour: 10 AM (February 10, 2018; October 3, 2018), noon (February 18,
  2019), 6 PM (February 6, 2017).
- "Snow routes include major roadways, collector roads and most bus routes, and are marked by blue signs with a white
  snowflake." "Snow route signs may only be posted at entry points to the route."
- Downtown and Business Improvement Areas: "Parking is permitted daily from 6 a.m. to 9 p.m. in any ParkPlus zone located on a
  snow route during a parking ban. Parking is not permitted in these same ParkPlus zones overnight, from 9 p.m. to 6 a.m." The
  same page also says paid parking there "is only allowed during the day, from 6 a.m. to 9 p.m., Monday to Saturday" (see the
  questions).
- On-street accessible parking zones on snow routes are exempt at all times (not mapped: no data).
- Fine (Calgary Parking, "Parking during street sweeping or snow bans", Calgary Traffic Bylaw 26M96 section 37): snow route
  $80 within 10 days, $90 within 10 to 30 days, $120 after 30 days. The City's page: "up to and including a $120 parking ticket
  and tow". city.json: fine `$120`, tow `sometimes`.
- No holiday exception (a ban runs every day it lasts): flag 1. Holidays listed for the time core: Alberta's nine general
  holidays (https://www.alberta.ca/alberta-general-holidays), 2026 and 2027.
- Bans the newsroom reports: January 2013, December 2013, February 2017, February 2018 (two), October 2018, February 2019.
  None found since; the archived copies of calgary.ca/snow from January, February and April 2026 say "not declared".

Time: Mountain, with daylight saving (America/Edmonton).

## The data

| Need | Dataset | Notes |
|---|---|---|
| Snow routes | **Snow Route Parking Bans** (data.calgary.ca a84c-t6j3, Mobility, rows last updated 2024-01-19) | 15,129 rows, two fields: `parking_ban_type` ("Snow Route Parking Bans - 72 hr" 14,487, "- Night" 642) and the line. No street names, no ids. 811 rows repeat a line (every night line twice): 14,323 lines once each |
| Street lines | **Street Centreline** (4dx8-rtm5, updated 2026-11-02) | 120,614 segments: `segment_id` (the block id `c`), name, type, quadrant, `ctp_class`, ownership. "Broken at the intersection of two or more streets or alleyways" |
| House numbers | **Parcel Address** (9zvu-p8uz, updated 2026-11-26) | 420,916 address points (house number, street, point). Only those fields are read; no names of people |
| Community | **Community District Boundaries** (surr-xmvs) | 313 polygons; a block's `h` |
| Check | The City's snow route map (maps.calgary.ca/SnowRouteParkingBans) | Two ArcGIS layers, Snow_Route_72_Hour (PERMANENT, 14,487) and Snow_Route_Night (TEMPORARY, 321), last edited 2026-11-27, also read by the address look-up on calgary.ca/snow |

License: all four datasets are under the Open Government Licence - City of Calgary (https://data.calgary.ca/stories/s/u45n-7awa/):
"a worldwide, royalty-free, perpetual, non-exclusive license to use the Information, including for commercial purposes", with
attribution. The map layers say "Subject to The City of Calgary Open Data Terms of Use". city.json carries the City's own
attribution statement as the credit line: "Contains information licensed under the Open Government Licence - City of Calgary."
(written with a hyphen, as the licence page's heading does, since CURB's copy has no en dashes).

### How it was placed

- **Routes on the centreline**: a centreline segment is on a snow route when half its length or more lies within 10 m of a route
  line running the same way (within 25 degrees), sampled every 5 m. Where two streets run side by side (a service road beside an
  arterial, two roads at an interchange) the route belongs to the closer one; the two carriageways of a divided road share a name
  and both keep it. A segment's type is the one it lies along most. Lanes and pedestrian bridges are left out (17,042 segments),
  and 25 unnamed segments (private roads) on routes.
- **Blocks**: the centreline breaks a street at every lane, so segments of the same street and type are joined where only lanes
  meet them: 23,183 segments become 18,945 blocks between cross streets. `c` is the first segment's id along the block (stable
  while the centreline is); `s` the street as people write it ("16 Ave NW", "Macleod Trail SE"); `l` the cross streets at each
  end (empty on 996 blocks, mostly arterial and freeway pieces whose ends meet only ramps, unnamed roads or the other carriageway); `h` the community of the block's middle; `g` the
  line (6 decimals, points within 0.25 m of a straight line dropped).
- **Sides**: both sides of every block (the ban closes both), named by compass. `n` (house numbers) on 7,607 blocks and `o` (the
  odd side) on 7,569, from address points of the block's street within 50 m: where both sides have addresses, 2,702 blocks split
  cleanly odd and even and 32 are mixed. A ban closes both sides, so `o` only helps the address search.
- **Rules**: `[-1, 0, 24, 0, 0, 15, "snow1"|"snow2"|"snow3"]` on each side: all day on the dates of the season's three lists
  (October 1, 2026 to May 31, 2027: 81 dates each, under the 96 a saved alert keeps), flags 1 (holidays too), 2 (towable), 4 (the
  switch) and 8 (both sides). The City has called bans in October, so the season starts October 1 (Toronto's starts November 1).
- **Night routes**: `[-1, 21, 6, 0, 0, 15, "snow1"|"snow2"|"snow3"]` on the 473 night only blocks (`NIGHT` and `snowRules(lists,
  'night')` in `calgary.mjs`; their ids in `report.json` `snowRoutes.nightOnlyBlocks`): 9 PM on each listed date to 6 AM the next
  morning, the same three lists.

## Cross check: the City's own map

- The open data is the map the City shows: of 14,323 lines, 14,321 match a line of the map's two layers point for point within 3 m
  (median and largest shift 1.25 m, the same everywhere: likely a datum difference), every one the same type; 2 open data lines
  downtown are not in the map, 6 map lines not in the open data. So the 2024 dataset is the current map.
- Placing it: 97.3% of the 72 hour routes' length and 99.6% of the night routes' lies along a block. The rest (54 km in stretches
  over 30 m) is mostly the ring road, Stoney Trail and Tsuut'ina Trail (36 km near a Skeletal Road, 12 km near an arterial, most of it
  beside the ring road, 4 km with no street within 60 m): lines drawn before the road was rebuilt, on freeways where no one parks.
- Tickets: Calgary publishes no parking tickets. Spot checks: 17 Ave SW through the Beltline, Mission and Lower Mount Royal,
  Kensington Rd NW, 4 St SW, 33 Ave SW, 9 Ave SE and Bowness Rd NW come out night only (the business areas); Elbow Dr SW,
  Crowchild Trail NW, Edmonton Trail NE and Memorial Dr NW are 72 hour routes; no "Bay" (a cul-de-sac) is a snow route.

## The page

Toronto's declared view: snow routes dashed while no ban is declared, red on both sides while one is, the plate above the map, one
push when the switch turns on. The ban's own words come from city.json `winter.name`, `ends`, `while`, and the plate's hours from
`winter.span` ("all day, or 9 PM to 6 AM downtown and in business areas").

Night routes (2026-12-01): a declared rule whose hours differ from the city's window (`winter.start`/`end`, here 0 to 24) keeps its
own (lib/winter-ui.js `ownHours`). While a ban is on, its sides are colored by their next night like a sweep (amber in the day, red
from 3 hours before 9 PM until 6 AM), the sheet keeps the page's verdict ("Park until Tue 9PM", "No parking until 6 AM" during the
night) with "no parking on either side 9 PM to 6 AM until the City ends the parking ban", the hover card and the side cards say the
hours, the calendar adds that night, and the citywide line takes the same color. Before a ban the sides wait dashed and say "9 PM
to 6 AM while a snow route parking ban is on"; alerts arm the next night at 9 PM, which the server reads as the ban night
(lib/notify-core.js `winterNightOf` matches the rule's own start), and the one push when the ban is declared says "no parking 9 PM
to 6 AM until the City ends it". Toronto's and Winnipeg's rules carry their city's window, so their pages and pushes are unchanged.
Checked by `scripts/check-city.mjs calgary` (amber 6 hours before the night, red an hour into it, dashed while waiting),
lib/city.test.mjs and lib/notify-core.test.mjs.

## How a ban is declared, and how CURB can follow it

**Where the City says it** (checked 2026-11-30):

1. **The status card on calgary.ca/snow** (https://www.calgary.ca/roads/conditions/snow-route-parking-bans.html), HTML. The page
   embeds one of two AEM experience fragments under `/content/experience-fragments/www/snow/snow-route-parking-ban-alert/`; both
   can be fetched on their own today:
   - `no-snow-ban.html`: title "Parking is allowed on Snow Routes", "Current status: Parking ban not declared". Served today and
     in every archived copy of the page since January 2026.
   - `snow-ban-in-effect.html`: title "Parking is not allowed on Snow Routes", "Current status: Parking ban declared". Not served
     on the page today; it is the City's ready made declared state.
   Sample, as served today:
   ```
   <div class="background-image ..." style=" background-image: url('/content/experience-fragments/www/snow/snow-route-parking-ban-alert/no-snow-ban/_jcr_content/root/maincontentpar/card_set_copy/cards/card_item_copy_copy_/image.img.85.640.jpg');">
   ...
   <h3 class="card-title">Parking is allowed on Snow Routes</h3>
   <span class="card-context-title">Current status: Parking ban not declared</span>
   ```
   `statusCard(html)` in `scripts/cities/calgary.mjs` reads it: `{ fragment, title, status, declared }`, `declared` true, false,
   or null when the card is missing or says something else. The build records today's card in `report.json` (`status`).
2. **The newsroom**, RSS 2.0: https://newsroom.calgary.ca/tagfeed/en/tags/transportation,city__news (items: `title`, `link`,
   `pubDate`, e.g. "Mon, 30 Nov 2026 10:48:26 -0600"). A ban has always had a release ("City announces snow route parking ban to
   begin Saturday", "Snow route parking ban to be lifted at 6 a.m. on Friday, October 5"). `banNews(title)` in `calgary.mjs`
   sorts a title into declared, lifted, mentions, or not about a ban.
3. Email and text alerts (https://roadsnotifications.calgary.ca/), X (@yyctransport), 311, a site banner. No JSON and no open
   data feed.

**The watch** (built 2026-11-30, email only, like Toronto's):

- `scripts/cities/winter-watch.mjs calgary` reads the status card (`statusCard()`) and the newsroom RSS (`rssItems()`, sorted by
  `banNews()`) and emails the owner (`calgaryEmail()`): the card when it changes (declared, or not declared after declared:
  lifted), remembered by its reading (`memory.card` in `.winter-watch/seen-calgary.json`, so each change goes once; the first
  reading of a quiet card says nothing), and each recent ban release once (the `seen` list, three days back). The email quotes
  the City's words and link and gives the command: `node scripts/cities/winter.mjs calgary on --reason "Calgary declared a snow
  route parking ban."` (or "Calgary winter on"; `waiting` when lifted). An unreadable card (the page down or redesigned) fails
  the run after three reads in a row, then every six hours; the feed is still read.
- `.github/workflows/winter-watch.yml`: schedule `'22,52 * * 10,11,12,1,2,3,4,5 *'` (every 30 minutes, October to May), step
  "Read Calgary's status", and `calgary` in the dispatch options (test email, dry run). Dry run against saved pages:
  `node scripts/cities/winter-watch.mjs calgary --dry-run --listing <page or card fragment> [--feed <rss>] [--today YYYY-MM-DD]`.
- Email only this winter. The card is a clean two state signal from the City's own page and could drive the switch by itself
  (on when it shows `snow-ban-in-effect`, waiting when it returns to `no-snow-ban`), but it has never been seen declared in
  production, it is not known whether it changes at the announcement (one to two days ahead) or when the ban starts, and a page
  redesign would break it silently. The watch's emails will show which (the card and the release each email when they
  appear). After one observed ban, an automatic switch from the card, with the 72 hour limit as a backstop, is reasonable.

Switching by hand, as Toronto: `node scripts/cities/winter.mjs calgary on --reason "Calgary declared a snow route parking ban."
[--from YYYY-MM-DD]`, commit, push; `node scripts/cities/winter.mjs calgary waiting` when it is lifted.

## Rebuild

Before October each year: the dates are listed for one season (city.json `winter.from` to `winter.to`; scripts/cities/winter.test.mjs
fails in time). Set `SNOW` in `calgary.mjs`, run the build, then configs.mjs, basemap-city.mjs calgary, city-page.mjs calgary,
og-city.mjs calgary and check-city.mjs calgary. Until configs.mjs and city-page.mjs run, `scripts/cities/launch.test.mjs` fails
its two preview checks for calgary (no `lib/city-configs.js` entry, no `calgary.html`).

## Gaps

1. **Night routes, all day on the map.** Fixed 2026-12-01 (see the page above): the 473 night only blocks carry
   `[-1, 21, 6, 0, 0, 15, list]` and the declared view reads a rule's own hours. A ban declared for a date starts the night routes
   at 9 PM that date (the night before it is not counted).
2. **Toronto's words.** lib/winter-ui.js's declared branch and lib/notify-core.js say "Major Snowstorm Condition" and
   "snowstorm declaration" (the plate kicker, `notDeclared`, `declaredSheet`, `declaredTip`, `declaredAp`, `armedToast`, the
   default push reason in `declaredCtx`). Calgary's is a "snow route parking ban", lifted rather than ended. Proposal: city.json
   `winter.name` ("snow route parking ban"; Toronto "Major Snowstorm Condition") read in those places; until then a Calgary page
   would say "Major Snowstorm Condition".
3. **The 72 hour limit.** A ban ends when the City lifts it or after 72 hours. The switch stays on until set to `waiting`. Proposal:
   `winter.maxHours: 72` in city.json, read by lib/city.js `winterOn` (off three days after `from`), or `--until` on winter.mjs.
4. **By date.** As in Toronto, the switch is by day: a ban from 10 AM Saturday shows from midnight.
5. **Saturday or Sunday.** The page says the downtown and business area exemption is "daily", and elsewhere "Monday to Saturday".
   The map shows the night window only (gap 1), so this changes nothing yet.
6. **Accessible parking zones** on snow routes are exempt; no data, not mapped.
7. **The ring road.** About 36 km of route lines on Stoney Trail and Tsuut'ina Trail don't follow today's centreline (rebuilt
   since); no parking there.
8. **Signs.** "Snow route signs may only be posted at entry points to the route": the map follows the City's lines, not signs.
9. **Size.** 7.1 MB (0.73 MB gzipped): 18,945 blocks with three date lists a side.

## Spring street sweeping (not built)

`https://gis.calgary.ca/arcgis/rest/services/pub_CalgaryDotCa/SweepRoutes/MapServer/0` ("Scheduled Sweep Routes for the Roads
Spring clean-up program", behind maps.calgary.ca/StreetSweeping): 155,471 segments with `FULL_NAME`, `PRIORITY`, `PARK_BAN_YN` (Y
14,325, N 140,661, blank 485), `ROUTE`, `SCHEDULED_DT`, `DEPOT`, `DAY_NIGHT` (DAYS 119,873, NIGHTS 35,598), `DURATION`,
`COMPLETED_DT`. The 2026 dates ran April 20 to July 16; the layer was last edited 2026-07-07 and holds no 2027 dates. Not on the
open data portal and no licence on the service (an empty copyright; the October research note read "as is" terms): ask before
using it. Fines are the same as the snow route ($80 to $120), with temporary signs. When the 2027 schedule appears (about April),
it could be a second, dated rule on the same blocks (rules on listed dates, `PARK_BAN_YN` = Y as the ticketed part, to confirm with
the City).

## Questions for the City (Mobility, Roads; Open Calgary: opendata@calgary.ca; Calgary Parking for enforcement)

1. When a ban is announced one to two days ahead, does the status card on calgary.ca/snow change to "Parking ban declared" at the
   announcement or when the ban takes effect? Could the card (or a small JSON beside it) carry the start and end times?
2. Could the ban's status be published as open data, a dataset or feed with each ban's start, end and type, as Winnipeg does?
3. The Snow Route Parking Bans dataset was last updated 2024-01-19 and matches the map layers edited 2026-11-27, line for line.
   Is it current, and will both be updated together?
4. Downtown and Business Improvement Areas: is the night rule (no parking 9 PM to 6 AM) the same every day of a ban, Sundays
   included? Does it cover all curb on those routes or only the ParkPlus zones?
5. Does a ban end on its own after 72 hours, or always with an announcement?
6. Are the ring road lines (Stoney Trail, Tsuut'ina Trail) meant to be snow routes, and could they be redrawn on today's roads?
7. Could snow route and street sweeping tickets be published (date, time, location), for a check like Toronto's?
8. May the SweepRoutes layer (spring sweeping schedule) be used under the Open Government Licence, and could it go on the portal?
