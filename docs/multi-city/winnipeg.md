# Winnipeg, Manitoba

Built 2026-11-30 by [city-build.md](city-build.md), on Toronto's declared model ([toronto.md](toronto.md)). Build:
`node scripts/cities/winnipeg.mjs [--refresh] [--at YYYY-MM-DDTHH:MM]` (inputs cached in `private/cache/winnipeg/`, about 70 MB;
`--at` builds as of a Winnipeg time, to see a past ban's shifts), tests: `npx vitest run scripts/cities/winnipeg.test.mjs`.
Output: `data/winnipeg/segments.json` (3.9 MB, 0.55 MB gzipped), `city.json`, `report.json`, and `winter.json` (the switch,
written once as `waiting`). A preview: not in `scripts/cities/public.mjs`. Every number below is in `report.json`.

## Short version

- Three bans, all on the City's own data:
  - **Annual winter route parking ban**: no parking on winter routes from 2 to 7 AM every night, from a start the City announces
    seven days ahead until it lifts it in spring (last winter December 3 to April 2). Both sides. $100 ($75 if paid early), tow.
  - **Extended winter route parking ban**: the same from midnight, on the nights the City says (none since January 2024).
  - **Residential parking ban** (Know Your Zone): every residential street has a snow zone letter; when the City calls a ban
    each zone's streets close for one 12 hour shift, 7 AM to 7 PM or 7 PM to 7 AM, on a published
    schedule. Both sides. $200 ($150 if paid early). The winter route ban is suspended while it lasts. 19 since 2015.
- **12,978 winter route blocks, 25,956 sides**: the City's arterial and collector blocks (its P1 and P2 snow clearing streets).
  **9,102 residential blocks in 23 zones**, on the map only while a residential ban is on or scheduled (none on 2026-11-30;
  `--at 2026-02-25T12:00` writes last February's shifts on 8,799 of them).
- The bans are **dated in data** (Snow Parking Bans, refreshed daily, every ban since 2015 with start and end; Plow Zone
  Schedule, each zone's shift). `switchFromBans()` in `winnipeg.mjs` says what CURB's switch should be at any moment, and
  `.github/workflows/winter-switch.yml` follows it by itself (see the automatic switch below).
- Cross check, the City's tickets: 97.8% to 99.7% of each winter's winter route tickets (2021-22 to 2025-26) land on a mapped
  winter route block; 92% to 97% of residential ban tickets land on a residential block, and 97% to 100% of those (99.8% last
  winter) are dated on their block's zone shift. Last winter: 11,052 winter route and 12,381 residential ban tickets.

## How the rules work

Sources: the City's winter parking bans page (https://legacy.winnipeg.ca/publicworks/snow/winter-parking-bans.stm), its ticket
fines (https://legacy.winnipeg.ca/publicworks/snow/winter-parking-ban-tickets.stm), "Street priorities and definitions"
(https://legacy.winnipeg.ca/publicworks/snow/pdf/Street-Priorities-and-Definitions.pdf) and the City's releases.

- **Annual winter route parking ban.** "It can come into effect at any point from November 1 to the end of April. We will
  announce the ban seven days before it starts. Once the ban is in effect, you may not park on designated winter routes between 2
  a.m. and 7 a.m. Winter routes are marked by one of two signs: WINTER ROUTE or SNOW ROUTE." The 2025 release: "the ban is not
  weather-event dependent", "every day starting December 3", "until further notice", "We will keep the ban on until weather
  conditions no longer require it." Fine $100 ($75 if paid early), "may be towed".
- **Which streets.** "P1 streets are designated winter routes" (major regional roads); "Many P2 streets are designated winter
  routes" (non-regional bus routes and collector streets); P3 are residential streets, where the residential ban applies.
- **Extended winter route parking ban.** "When it is in effect, people can't park on designated winter routes starting at
  midnight (rather than 2 a.m.)." Same fine.
- **Residential parking ban.** "All residential streets are assigned a snow zone letter." "Zones are plowed in 12-hour shifts: Day
  Shift: 7 a.m. to 7 p.m. Night Shift: 7 p.m. to 7 a.m." About five shifts citywide. "We will suspend the winter route parking
  ban during residential snow clearing operations." Fine $200 ($150 if paid early); enforced with plate readers, tickets mailed.
- **Snow emergency parking ban** (declared by the Mayor): "prohibits all parking on winter routes. No tickets are issued under this
  ban; however, vehicles will be towed." Not a type in the bans data; not mapped.
- No holiday exception (flag 1). Holidays listed for the time core: Manitoba's general holidays
  (https://www.gov.mb.ca/labour/standards/doc,gen-holidays-after-april-30-07,factsheet.html), 2026 and 2027.

Time: Central, with daylight saving (America/Winnipeg). The bans' times are local wall clock.

## The data

| Need | Dataset | Notes |
|---|---|---|
| The bans | **Snow Parking Bans** (data.winnipeg.ca mfzv-893p, Public Works, daily, "Gold") | 49 rows since 2015: `description` (ANNUAL SNOW ROUTE 11, EXTENDED SNOW ROUTE 19, RESIDENTIAL (KNOW YOUR ZONE) 19), `ban_start`, `ban_end` (local), `id` |
| Zone shifts | **Plow Zone Schedule** (tix9-r5tc, daily, "Gold") | 418 rows: `snow_ban_id` (a residential ban's `id`), `shift_number`, `shift_start`, `shift_end`, `plow_zone` (A to V) |
| Street blocks | **LRS Block Segments** (sr8r-ehr3) | 24,354 blocks: `block_id` (the block id `c`), `street_name`, `street_class` (Arterial, Collector, Local, ...), line. Its address range fields are empty |
| Priority, zone, house numbers | **Snow Clearing Status and Winter Parking Bans (Address-Level)** (g3p4-h83y, last updated 2026-05-20) | 237,867 addresses: `block_id`, `address_number`, `street_side` (Left/Right), `priority` (P3 or empty), `plow_zone`, from and to streets, point. Only those fields are read; no names of people |
| Neighbourhood | **Neighbourhoods** (8k6x-xxsy) | 237 polygons; a block's `h` |
| Check | **Parking Contravention (Citations)** (bhrt-29rb, monthly) | Since 2010; date only since 2022, with a point for most; read from October 2021 |

License: all under the Open Government Licence - Winnipeg (https://data.winnipeg.ca/stories/s/rwzh-4ijx): "a worldwide,
royalty-free, perpetual, non-exclusive licence to use the Information, including for commercial purposes", with attribution
(the address level dataset's catalog entry also names the Open Government Licence - Canada; both allow this use). city.json
carries the attribution statement as the credit line: "Contains information licensed under the Open Government Licence -
Winnipeg." (with a hyphen, since CURB's copy has no en dashes).

### How it was placed

- **Which blocks are which.** The block segments' classes match the City's snow clearing priorities: in eight sample tiles of the
  City's snow map (mapapi.winnipeg.ca, read for this check only; 1,357 blocks), Arterial was P1 on 334 of 337 blocks, Collector P2
  on 366 of 369, Local P3 on 651 of 654. A block is **residential** when most of its addresses in the address level data are P3
  (9,102 blocks; its zone is their most common letter), else a **winter route** when its class is Arterial or Collector (12,978:
  6,455 arterial, 6,523 collector). Left out: 1,982 Local blocks with no P3 address (no addresses at all, mostly industrial and
  park roads), 102 bridges, overpasses, railway crossings and BRT pieces, 164 blocks of other classes (lanes, park access,
  private, country roads), 26 without a line.
- **Winter route rule**: `[-1, 2, 7, 0, 0, 15, "win1"|"win2"]` on both sides, 2 to 7 AM on every morning from November 1, 2026 to
  April 30, 2027 (two lists of 91 and 90 dates), flags 1 (holidays too), 2 (towable), 4 (the switch) and 8 (both sides).
  city.json `winter: { from, to, start: 2, end: 7, declared: true }`.
- **Dated bans**: for a residential ban that is on or scheduled when the build runs, each residential side gets its zone's shift,
  `[-1, 7, 19, 0, 0, 43, ["2026-02-26"]]` (a night shift `[-1, 19, 7, ...]`, dated by its evening); for an extended ban, each winter
  route side gets `[-1, 0, 7, 0, 0, 43, [mornings]]`. Flags 1, 2, 8 and 32 (a no parking rule, not a sweep), no switch: the dates
  are the City's declaration.
- **Blocks**: `c` the block_id, `s` the block's street name, `l` the address data's from and to streets (else the streets whose
  blocks end within 3 m), `h` the neighbourhood of its middle, `g` the line, `n` and `o` from the address points of the block:
  each placed beside the block, the City's own `street_side` agrees with the side the map draws for 98.4% of them; 8,033 blocks
  with addresses on both sides split cleanly odd and even, 218 are mixed.

## Cross check: the City's tickets

Placed by the ticket's point on the nearest block of its street within 30 m (`report.json` `tickets`, by winter):

| Winter | Winter route tickets placed | On a mapped winter route | Dated in an annual ban | Residential tickets placed | On a residential block | Of those, on its zone's shift date |
|---|---|---|---|---|---|---|
| 2021-22 | 3,346 | 98.5% | 4,251 of 4,252 | 2,655 | 2,533 | 2,459 |
| 2022-23 | 5,679 | 97.8% | 11,548 of 11,548 | 446 | 412 | 412 |
| 2023-24 | 5,262 | 98.6% | 7,795 of 7,818 | 560 | 542 | 541 |
| 2024-25 | 7,016 | 98.3% | 9,272 of 9,272 | 1,978 | 1,872 | 1,872 |
| 2025-26 | 9,242 | 99.7% | 11,051 of 11,052 | 3,297 | 3,146 | 3,139 |

The winter routes are right where tickets are written, and the zone letters and shifts agree with the City's residential
enforcement. What the tickets can't say: whether a collector with no ticket is a signed winter route. Of the 6,523 collector
blocks, 2,040 had an annual winter route ticket since 2021; of 6,455 arterial blocks, 645 (most arterials have no curb parking).

## The page

Toronto's declared view: winter routes dashed while the switch waits, red on both sides while it is on, the plate above the map,
one push when it turns on. With the City's two ban types it says some things wrong; see the gaps.

## How a ban is declared, and how CURB can follow it

**Where the City says it** (checked 2026-11-30):

1. **Snow Parking Bans**, JSON: https://data.winnipeg.ca/resource/mfzv-893p.json (refreshed daily; today at 20:11 UTC). One row
   per ban, local times. The newest, as served today:
   ```
   {"id":"37817514","description":"RESIDENTIAL (KNOW YOUR ZONE)","description_french":"RUES RÉSIDENTIELLES","ban_type_id":"4",
    "ban_start":"2026-02-26T07:00:00.000","ban_end":"2026-02-28T19:00:00.000","residential_ban_id":"37813437"}
   ```
   and last winter's annual ban: `{"id":"37277097","description":"ANNUAL SNOW ROUTE","ban_type_id":"1","ban_start":"2025-12-03T02:00:00.000","ban_end":"2026-04-02T07:00:00.000"}`.
   No 2026-27 ban yet (49 rows).
2. **Plow Zone Schedule**, JSON: https://data.winnipeg.ca/resource/tix9-r5tc.json, one row per zone and shift, e.g.
   `{"snow_ban_id":"37458073","shift_number":"1","shift_start":"2025-12-21T07:00:00.000","shift_end":"2025-12-21T19:00:00.000","plow_zone":"E"}`.
3. The status box on winnipeg.ca/snow (an include: https://legacy.winnipeg.ca/publicworks/snow/parkingBans/parkingBansInclude.asp?lang=EN),
   today `<h3 class="mt-3 no-ban">There are currently no winter parking bans in effect.</h3>` (`statusInclude()` reads it).
4. Media releases, RSS 2.0: https://www.winnipeg.ca/rss/en/media-releases.xml ("Annual Winter Route Parking Ban starts December 3",
   released November 25, 2025; "Residential Parking Ban starts Sunday, December 21 at 7 a.m.", December 18), email
   notifications (communications.winnipeg.ca), the Know Your Zone app, 311.

**The automatic switch** (built 2026-11-30). The bans file is the City's own record, published as data, with exact local start
and end times, refreshed daily, and it agrees with five winters of tickets, so the switch follows it without a person:

- `.github/workflows/winter-switch.yml`, its own workflow with `permissions: contents: write`, every 30 minutes from November to
  April (`'12,42 * * 11,12,1,2,3,4 *'`), runs `node scripts/cities/winter-switch.mjs winnipeg --seen
  .winter-switch/seen-winnipeg.json`: it fetches `mfzv-893p.json` and `decide()` asks `switchFromBans(bans, localNow())`:
  - an annual ban on or announced: `on` from its first morning; while a residential ban is on: `paused` (the City suspends the
    winter route ban); otherwise `waiting`.
  - When that differs from `data/winnipeg/winter.json` (the state, or an `on` from another morning; a reason alone is no
    change), it writes the file with `switchTo()` (as `scripts/cities/winter.mjs` does, the reason from the City's ban),
    commits "chore(winnipeg): winter route ban on from <date>" (paused, off), pushes to main (the deploy, and the alert sender
    reads the file) and emails the owner what it did. Never forced: a push that races another commit is rebased once and
    retried; a rebase conflict (the file changed meanwhile) or a second refusal emails the owner and fails the run.
  - A hand flip is undone on the next run. To hold the switch by hand, disable the workflow first.
- A residential or extended ban (on or ahead) is emailed once, with the rebuild that puts its shifts on the map (see gap 1); it
  never changes the switch or the map by itself. A ban type CURB doesn't know, and an annual ban starting outside city.json's
  season (rebuild first), are emailed once too. What was emailed and failed reads are kept in the Actions cache; a bans file
  that can't be read leaves the switch as it is and fails the run after three reads in a row, then every six hours.
- Dry run (dispatch input `dry_run`, the default): prints what it would write, commit and email. Locally:
  `node scripts/cities/winter-switch.mjs winnipeg --dry-run [--bans <saved file>] [--at YYYY-MM-DDTHH:MM]`. Tests:
  `scripts/cities/winter-switch.test.mjs` (last winter's bans: on from December 3, paused December 21 to 23, off after April 2).
- Unknown until this winter: whether the annual ban's row appears when it is announced (seven days ahead) or when it starts,
  and whether `ban_end` is empty until it is lifted, and how soon after a change the daily refresh carries it. Either way the
  switch is right from the start; with an early row, the page says "From Wed" ahead of it. With a row that appears only when the
  ban starts (2 AM), the switch turns on and its one push goes out at that hour.

## Rebuild

Before November each year: the nights are listed for one season (city.json `winter.from` to `winter.to`; scripts/cities/winter.test.mjs
fails in time). Set `WINTER` in `winnipeg.mjs`, run the build, then configs.mjs, basemap-city.mjs winnipeg, city-page.mjs winnipeg,
og-city.mjs winnipeg and check-city.mjs winnipeg. Also after each residential or extended ban is posted (the shifts), and after
it ends (to take them off). Until configs.mjs and city-page.mjs run, `scripts/cities/launch.test.mjs` fails its two preview checks
for winnipeg.

## Gaps

1. **Zones by plow schedule.** CURB has no rule that follows a zone's place in a schedule the City publishes per ban. What fits
   today: each ban's shifts written as dated rules by a rebuild, so residential streets are on the map only while a ban is on or
   scheduled, and a ban needs a rebuild and a deploy. What CURB would need: segments.json carrying each residential block's zone
   (`z: "E"`) without a rule; a schedule file beside winter.json (`data/winnipeg/zones.json`: the current ban's id and, per letter,
   its shift start and end), written by the job above; lib/city.js turning a block's zone and that file into its no parking
   window (the way `suspended` reads winter.json); lib/winter-ui.js showing "Zone E · not scheduled" dashed, then "Zone E · no
   parking Sun 7 AM to 7 PM"; lib/notify-core.js sending the push the evening before a zone's shift. The zone letters come from
   the address level data, last updated 2026-05-20 (the City's app is the authority; ask how often zones change).
2. **The declared branch says Toronto's words and draws all day.** lib/winter-ui.js and lib/notify-core.js say "Major Snowstorm
   Condition", "snowstorm" and "all day, until the City ends it"; Winnipeg's is a winter route parking ban, 2 to 7 AM nightly, for
   months. The map's `statusFor` reds a declared side whenever the switch is on, whatever the rule's hours; one push when it turns
   on and none after (Madison's branch sends the 9 PM push of each night, which fits a months long nightly ban better, but its
   plate and its start push speak of alternate sides). Proposal: city.json `winter.name` ("winter route parking ban") for the
   words, and `winter.nightly: true` for a declared rule with a night window: red only from the evening before its window, the
   night push each night (notify-core's non declared path with `both`), the plate "No parking on winter routes, 2 to 7 AM".
   The dated rules' words in the declared branch (`banSeason`) say "every night, all year" for a rule on listed dates; they
   should say the date ("Sun Dec 21, 7 AM to 7 PM").
3. **Collectors.** "Many P2 streets are designated winter routes", not all; the City publishes no list. All 6,523 collector blocks
   are drawn as winter routes (the safe reading), 2,040 of them with a ticket since 2021. Some are not signed.
4. **Extended bans** need a rebuild (dated rules) like residential ones; none since January 2024.
5. **Snow emergency ban** (all parking on winter routes, tows only): not a type in the data, not mapped.
6. **Zone X** (303 residential blocks) never appears in a shift schedule: on the map only if it does.
7. **Timing**: `on` takes effect from a morning date, right for a ban that starts at 2 AM. `paused` takes effect when the file
   is pushed, so a residential ban's suspension shows as soon as the job runs and the deploy lands, not at 7 AM sharp.
8. **Tickets are date only** since 2022, so the check can't test hours.

## Questions for the City (Public Works; Open Data: winnipeg.ca/contact-open-data, also asked on 2026-11-27)

1. Could the designated winter routes be published as data (block ids, or a flag in the LRS Block Segments or the address level
   dataset)? Which P2 streets are not winter routes?
2. When the annual ban is announced seven days ahead, does its row appear in Snow Parking Bans then, with `ban_end` empty until it
   is lifted? Is the file updated within the hour of a change, or once a day?
3. Will the address level dataset (current_ban, upcoming_ban, ban_start_date, ban_end_date) be refreshed during this winter's
   bans? It was last updated 2026-05-20.
4. What is snow zone X (303 blocks), which no schedule includes?
5. Do zone letters change between winters?
6. Is a snow emergency ban published anywhere as data?
7. Could winter ban tickets carry their time again (they are date only since 2022)?
