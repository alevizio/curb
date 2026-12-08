# Ottawa, Ontario

Built 2026-12-08 by [city-build.md](city-build.md), on Calgary's declared model ([calgary.md](calgary.md)). Build:
`node scripts/cities/ottawa.mjs [--refresh]` (inputs cached in `private/cache/ottawa/`, about 17 MB), tests: `npx vitest run
scripts/cities/ottawa.test.mjs`. Output: `data/ottawa/segments.json` (6.8 MB, 1.1 MB gzipped), `city.json`, `report.json`, and
`winter.json` (the City's calls by night, written once as no nights, then only by `scripts/cities/winter.mjs` by hand; the
15 minute refresh keeps its own in the store). Public since 2026-12-08 (`scripts/cities/public.mjs`; owner: "All four now"). Every number below is in `report.json`.

## Short version

- One rule: the **Winter Weather Parking Ban**. Between November 15 and April 1 the City declares one when 7 cm or more of snow is
  forecast, or for freezing rain; then no parking on any City street, both sides: an **overnight ban 7 PM to 7 AM** or a **daytime
  ban 10 AM to 7 PM**, until the City lifts it. $125 ($105 within 15 days), and the car may be towed. Residential parking permit
  holders are exempt in their permit area.
- The rule covers every street, so the map is **every City street**: 25,820 Road Centrelines segments (about 6,054 km), drawn as
  **14,534 blocks, 29,068 sides**. To keep the file the size of the other cities', a block here is a run of up to 500 m of one
  street across its cross streets (see the data).
- **Per night, by window** (shared code of 2026-12-08, city.json `winter.nightly`): each side carries both windows as rules with
  their own hours, and a window applies only on the date the City declares it for (data/ottawa/winter.json `nights`, the City's
  posts read every 15 minutes). An overnight ban shows only 7 PM to 7 AM, a daytime ban only 10 AM to 7 PM, each with its own
  alert.
- The City announces every ban on its own **Bluesky account** (@en.ottawa.ca), with the date and hours ("A winter weather parking
  ban will be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning"), readable through Bluesky's public API.
  ottawa.ca answers a server with a browser check, so its status line is not a usable feed.
- No tickets are published. Last winter's bans, from the City's posts: December 10 overnight, January 11 daytime, January 15
  overnight, January 26 daytime.

## How the rule works

Sources: the City's page (https://ottawa.ca/winterparking), the Traffic and Parking By-law 2017-301 (office consolidation,
https://documents.ottawa.ca/sites/default/files/1.%20Traffic%20and%20Parking%20By-law%202017-%20301%20-%20Consolidation%20%28EN%29.pdf)
and the City's parking infractions and fines
(https://ottawa.ca/en/parking-roads-and-travel/parking/regulations-and-restrictions/parking-infractions-and-associated-fines).
ottawa.ca shows a browser check ("Pardon Our Interruption") to a plain server request; the ban page was read through a fetch tool
and the fines page in a browser, on 2026-12-08.

- The page: bans run between November 15 and April 1; the City may declare one for inclement weather including freezing rain, or
  when Environment Canada forecasts an accumulation of 7 cm or more (or a range that includes 7 cm). "overnight parking bans will
  be from 7 pm to 7 am", "daytime parking bans will be from 10 am to 7 pm". The City aims to make the call by 9 AM for an overnight
  ban and by 3:30 PM for a daytime ban, except for significant weather events, and the ban stays until the City announces it has
  been lifted. Vehicles without a residential parking permit "may be ticketed and towed". "If you have a residential parking permit,
  your vehicle is exempt from winter weather parking bans." Status today: "No winter weather parking restrictions in effect".
- The by-law, s. 16(6): no parking on a highway "(a) at any time between 1:00 a.m. and 7:00 a.m. from November 15 to April 1,
  inclusive; and, (b) at any time and on any date prescribed by the General Manager". (7): neither comes into effect without the
  7 cm forecast or the General Manager's opinion on the weather. (9): not a vehicle displaying a valid residential parking permit,
  parked within its permit area, on a part of the highway designated for permit parking. The 1 to 7 AM window of (a) is the older
  rule (the 18-Oct research note's hours); the bans the City declares now are (b)'s windows.
- Fine (the City's list): "Park vehicle on highway during time period prescribed by the General Manager $105 $125" (early payment
  within 15 days, set fine), and "Park between 1 am and 7 am from November 15 to April 1 $105 $125". city.json: fine `$125`, tow
  `sometimes`.
- No holiday exception (flag 1). Holidays listed for the time core: the by-law's own list ("holiday": New Year's Day, Family Day,
  Good Friday, Easter Monday, Victoria Day, Canada Day, the Civic Holiday, Labour Day, Thanksgiving, Remembrance Day, Christmas,
  Boxing Day, and the next day when one falls on a Sunday, except Remembrance Day), 2026 and 2027.

Time: Eastern, with daylight saving (America/Toronto).

## The data

| Need | Dataset | Notes |
|---|---|---|
| Streets | **Road Centrelines** (maps.ottawa.ca `Road_Detail/MapServer/3`, open.ottawa.ca, modified 2026-08-12) | 29,495 segments: `RD_SEGMENT_ID` (the block id `c`), `FULL_ROADNAME_EN`, `SUBTYPE_TEXT` (Local, Collector, Major Collector, Arterial, Provincial Highway, Federally Owned Road, Transit, City Freeway), `SUBCLASS`, `OWNERSHIP`, `CURRENT_STATUS`, left and right address ranges, `FROM_RD_NAME`, `TO_RD_NAME`, `OT_ROAD_NAME_ID`, line |
| Odd side check | **Municipal Address Points** (`Address_Information/MapServer/0`) | 404,968 points; one in five Main addresses read (59,105): house number, the street's id, point. No names of people |
| Neighbourhood | **Ottawa Neighbourhood Study (ONS) Neighbourhood Boundaries Gen 3** | 116 polygons; a block's `h` ("CARSON GROVE - CARSON MEADOWS" written "Carson Grove/Carson Meadows") |
| Last winter's bans | The City's posts on Bluesky (@en.ottawa.ca), public API | report.json only |

License: all three datasets name the City's Open Data Licence Version 2.0 (https://open.ottawa.ca/pages/open-data-licence), based on
the Open Government Licence - Canada 2.0: "a worldwide, royalty-free, perpetual, non-exclusive licence to use the Information
including for commercial purposes", with attribution. city.json carries its attribution statement as the credit line: "Contains
information licensed under the Open Government Licence - City of Ottawa." (with a hyphen, since CURB's copy has no en dashes).

**Residential permit parking** (exempt from the ban) is on the City's Parking map service: Residential Permit Parking Roads (layer
14, 1,240 lines with `AREA_NUMBER`, `AREA_NAME`) and Zones (layer 3, 58 areas). Neither is on the open data portal and the service
states no licence, so neither is read: the exemption is in words only (`words.rule`, `dataNotes`). Showing "Area 11 permit holders
exempt" per street would need the City's yes and a per block field the page reads (none in the format today).

### How it was mapped

- **Which segments**: public (City owned) local, collector, major collector and arterial roads, operational or open to traffic, with
  a name: 25,820 segments (local 16,541, collector 4,678, arterial 3,674, major collector 927). Left out (3,675): provincial
  highways and their ramps (Highways 417, 416, 7, 17), federal NCC roads (Kichi Zibi Mikan, Queen Elizabeth Driveway, Island Park
  Drive, most of Colonel By Drive), the Transitway and bus-only roads (including one Transitway piece classed a local road), City
  freeways and ramps, roundabouts, channelized turn lanes, private roads (1,967: the by-law governs City highways), and roads not
  yet open.
- **Rural roads are in**: the ban is citywide, and the by-law's "highway" has no urban limit. Many of them carry no curb parking
  in practice.
- **Blocks**: segments of the same street are joined where nothing else meets them (25,619 blocks between cross streets), then on
  across cross streets into runs of up to 500 m (`mergeRuns()`): 14,534 blocks, 1.78 segments each, median 328 m. A run stops where
  the street splits or ends. Why: every side carries four rules (two windows on two date lists), and at one block per segment the
  file was 11 MB, twice Toronto's; at 500 m it is 6.8 MB. The rule is the same on every street, so the run only changes what a
  block is for the sheet and an alert: "Bank St, Somerset St W - Gladstone Ave" may cover four city blocks. `c` is the run's first
  segment id (stable while the centreline and the run length are), `s` the street (the City's spelling, "Somerset St W" without its
  final period), `l` the cross streets at the run's two ends (empty on 260, one name on 4,133: dead ends and crescents that meet
  the same street at both ends), `h` the neighbourhood of the run's middle, `g` the line (6 decimals, points within 1 m of a
  straight line dropped: 146,644 points to 84,247).
- **Sides**: both, by compass. `n` and `o` from the centreline's left and right address ranges (13,025 blocks with numbers, the odd
  side on 11,860); 98.4% of 50,279 sampled address points of the same street (the City's road name id) beside those blocks are on
  the side the ranges say.
- **Rules**: four on each side, `[-1, 19, 7, 0, 0, 15, "w1"|"w2"]` (overnight: 7 PM on each listed date to 7 AM the next morning)
  and `[-1, 10, 19, 0, 0, 15, "w1"|"w2"]` (daytime), on the season's two lists (November 15, 2026 to April 1, 2027: 69 and 69
  dates, under the 96 a saved alert keeps), flags 1 (holidays too), 2 (towable), 4 (the switch) and 8 (both sides). city.json
  `winter: { from, to, start: 0, end: 24, declared: true, name: 'Winter Weather Parking Ban', ends, while, span: '7 PM to 7 AM
  overnight, or 10 AM to 7 PM in the day, as the City declares', nightly }`: each rule keeps its own hours, and applies only on the
  dates the City declares its window for (per night, below).

## Cross check

Ottawa publishes no parking tickets (its open data has speed camera violations only, checked 2026-12-08), so there is no ticket
check. What can be checked:

- **Last winter's bans**, from the City's English Bluesky posts (`bansFromPosts()`, report.json `lastWinter`): December 10, 2025
  overnight (posted 9:00 AM that day), January 11, 2026 daytime (posted the day before, 3:35 PM), January 15 overnight (8:52 AM),
  January 26 daytime (9:50 AM); "lifted" posts at 7:00 AM December 11, 7:05 PM January 11, 7:05 AM January 16 and 7:05 PM January
  26. Each matches the City's stated call times (by 9 AM for overnight, by 3:30 PM the day before or that morning for daytime) and
  the windows on the page.
- **The streets**: by construction every City street; the address points agree with the centreline's sides (98.4%).

## Per night, by window (2026-12-08)

The shared code follows the City night by night (CLAUDE.md, the winter paragraph; city.json `winter.nightly`: `default: 'off'`,
`windows: { overnight: [19, 7], daytime: [10, 19] }`, and the plate's sentences `call` and `none`, from the City's page):

- **data/ottawa/winter.json** lists the City's calls as `nights`, each named by the date its window starts on: an overnight ban by
  its evening ("tonight, January 15": `2027-01-15`, 7 PM January 15 to 7 AM January 16), a daytime ban by its day.
  `{ "nights": { "2027-01-15": { "state": "on", "windows": ["overnight"], "words": "A winter weather parking ban will be in effect
  tonight, January 15, between 7 pm until 7 am tomorrow morning.", "at": "2027-01-15T13:52:06Z" } } }`. A date with no entry has
  no ban. A ban whose window no post names applies to both (the safe reading).
- **lib/city.js `nightApplies`**: a rule applies on a date only when its hours are a window that date names. So the map, the sheet,
  the hover card, the calendar and the alerts show the declared window only: amber before it, red during it, dashed with no ban.
- **The plate**: "Tonight · Thu Jan 15", "OVERNIGHT ban", "No parking 7 PM to 7 AM" (a second declared window after it: "Then:
  daytime ban tomorrow"); with none, "Not in effect" and the City's own status line, "No winter weather parking restrictions in
  effect.", then when it calls a ban.
- **The push**: one per declared window for each watched street, on the first sender run after the call (by 9 AM for an overnight
  ban, by 3:30 PM for a daytime one), quoting the City's post: "Move your car by 7 PM tonight" / "A winter weather parking ban will
  be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning. Bank St: no parking 7 PM to 7 AM." Two windows
  called at once get two pushes, in order.
- **By hand**: `node scripts/cities/winter.mjs ottawa night 2027-01-15 on --window overnight` (or `lifted`, or `clear` to hand
  the date back to the City's posts), then commit and push; a night set by hand wins over the posts.

## How a ban is declared, and how CURB can follow it

**Where the City says it** (checked 2026-12-08):

1. **Bluesky, @en.ottawa.ca** (and @fr.ottawa.ca in French), JSON through Bluesky's public API, no key:
   `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=en.ottawa.ca&limit=30&filter=posts_no_replies`. Each item's
   `post.record.text` and `createdAt`. A ban:
   ```
   2026-01-15T13:52Z  A winter weather parking ban will be in effect tonight, January 15, between 7 pm until 7 am tomorrow morning. ...
   2026-01-10T20:35Z  We are expecting 10 - 15 cm of snow tonight in #OttCity. A winter weather parking ban will be in effect starting tomorrow, January 11 from 10 am until 7 pm. ...
   2026-01-16T12:05Z  The winter weather parking ban is now lifted. ...
   ```
   `banPost(text, localDate)` in `ottawa.mjs` reads one: `{ kind: 'declared', window: 'overnight'|'daytime', date }`, `{ kind:
   'lifted' }`, `{ kind: 'mentions' }` ("a winter weather parking ban is not in effect but ..."), or null. Reminders repeat a ban
   (`bansFromPosts()` keeps it once). The same posts go to X and Facebook.
2. **ottawa.ca/winterparking**: "No winter weather parking restrictions in effect". The site answers a server's request with 403 or
   a browser check (Imperva), so a scheduled job can't read it; not worth working around.
3. Email (ottawa.ca/esubscriptions, "Winter Parking Alerts"), the City of Ottawa app, 3-1-1. No RSS or data feed was found.

**The refresh (built 2026-12-08)**: api/winter-refresh.js, Vercel Cron every 15 minutes, November to April, reads the feed above
once a run (user agent "CURB night parking refresh (+https://curb.guide)"), runs each of the City's own posts through `banPost()`
(lib/winter-sources.js; reposts of other accounts are left out) and keeps the declared windows in the store (curb:winter): a
declared post turns its date and window on, with the post's sentence and time; a "lifted" post calls off a window that had not
started yet (one under way ends at its own hours); a date stays once known, since the feed keeps only the latest posts. A feed
that can't be read keeps the last good nights and counts a failure in a row (curb:cron `winter`, in
/api/send-notifications?status=1).

## Rebuild

Before November 15 each year: the dates are listed for one season (city.json `winter.from` to `winter.to`;
scripts/cities/winter.test.mjs fails in time). Set `BAN` in `ottawa.mjs`, run the build, then configs.mjs, basemap-city.mjs ottawa,
city-page.mjs ottawa, og-city.mjs ottawa and check-city.mjs ottawa. Until configs.mjs and city-page.mjs run,
`scripts/cities/launch.test.mjs` fails its two checks for ottawa.

## Gaps

1. **Which window**: solved by the per night model (above). A post whose words the reader doesn't know (a new phrasing) adds
   nothing: set the night by hand until `banPost()` learns it.
2. **Runs, not blocks**: a block is up to 500 m of a street, to fit the file. An alert on one covers the run.
3. **Permit holders** are exempt in their area; the map can't show where (the layer is not open data).
4. **Rural roads** are all drawn, though many have no curb parking in practice.
5. **Extended bans**: a ban "in effect until 7 pm" the next day is read as that day's daytime window; a longer one needs a night
   set by hand for each window.
6. **Stittsville's seasonal one side restrictions** (signed, December 1 to March 31, on about 13 streets, per the 30-Nov research
   note; the City's page needs a browser and was not reread) are separate from the ban and not mapped.
7. **No tickets**, so nothing checks that the windows are what officers enforce.

## Questions for the City (Public Works, Parking Services; open data through open.ottawa.ca; 3-1-1)

1. May CURB reuse the Residential Permit Parking Roads and Zones layers (Parking MapServer layers 14 and 3) under the Open Data
   Licence, and could they be published on the portal?
2. Could the winter weather parking ban's status be published as data (each ban's date, window, start and end, and when it was
   lifted), or as a feed that a server can read? ottawa.ca shows a browser check to servers.
3. Does the ban apply on rural roads, and on every public road in Road Centrelines? Are any City streets excepted?
4. Is the 1 AM to 7 AM rule of s. 16(6)(a) still declared on its own, or only the overnight (7 PM to 7 AM) and daytime windows?
5. When a ban is extended ("in effect until 7 pm"), is it posted as a new ban or an update?
6. Could parking ticket data (date, time, location, infraction) be published?
