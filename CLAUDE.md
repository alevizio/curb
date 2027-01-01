# CURB — SF street parking, block by block

Context for Claude Code. Read this before editing.

## What it is
A mobile-first web app that shows San Francisco street-parking rules on an
interactive map: where you can park, until when it's swept, whether it's
metered, and whether it's a residential permit (RPP) zone. Lets the user set a
calendar reminder before the next sweep.

## Stack (intentionally minimal)
- Single static file: `index.html`. No build step, no framework, no bundler.
- Vanilla JS + Leaflet 1.9.4 (from cdnjs) for the map.
- Basemap: self-hosted parchment raster tiles (`basemap/parchment/`, `SELF_BASEMAP` in index.html),
  baked from MAP_STYLE by `scripts/build-basemap.sh` and served by Vercel from this repo ($0). See
  `docs/self-host-basemap-plan.md`. Google (forced off 2026-06-29, billing) and CARTO (keyless tiles
  now watermarked "API KEY REQUIRED") are unreachable while SELF_BASEMAP is set. Legacy path:
  official Google Map Tiles API when `GMAPS_KEY` (or `window.GMAPS_KEY`) is set —
  session-token flow in `initBasemap()`, viewport attribution refreshed on moveend. Falls
  back to keyless CARTO Voyager raster tiles when no key / on any failure. Leaflet stays the
  map engine either way. The Google key is a client key (referrer-restrict it) kept OUT of the
  public repo: local dev reads a gitignored `config.js` (from `config.example.js`); on Vercel,
  `api/config.js` emits `window.GMAPS_KEY` from the `GMAPS_KEY` env var and `vercel.json`
  rewrites `/config.js` → `/api/config`.
- Everything is client-side. Data is fetched live from DataSF (Socrata) at runtime.
- Design system: fonts Anton (display) + Hanken Grotesk (body); "transit signage"
  aesthetic; color tokens in :root (--green clear / --amber soon / --red now /
  --meter permit-blue / paper+ink). Keep this language if extending the UI.

## Data sources (all DataSF Socrata, CORS-open: `access-control-allow-origin: *`)
DataSF moved hosts: `data.sfgov.org` now 301s to `data.sf.gov` with no CORS header (and 403s any
query using `$select`), which silently broke every browser fetch. Always use `https://data.sf.gov` (2026-09-27).
1. Street sweeping — `yhqp-riqs`
   https://data.sf.gov/resource/yhqp-riqs.json
   Fields: cnn (segment id), corridor, limits (cross streets), blockside,
   cnnrightleft (L/R vs digitized direction), weekday, fromhour, tohour,
   week1..week5 ("1"/"0" = Nth occurrence of that weekday in the month),
   line (GeoJSON LineString). CURRENT data. weekday can also be 'Holiday' (824 rows, one per curb side on
   ~590 blocks): the side's posted holiday schedule, see the holiday model below.
2. Parking meters — `8vzz-qzz9`
   https://data.sf.gov/resource/8vzz-qzz9.json
   Fields: street_name (UPPERCASE), cap_color, on_offstreet_type, lat/long, etc.
   CURRENT data. Used only for a street-level count (no spatial join — see limits).
3. Parking regulations / RPP — `hi6h-neyh`
   https://data.sf.gov/resource/hi6h-neyh.json
   Fields: regulation, rpparea1 (permit-area letter), hrlimit, days, from_time,
   to_time, exceptions, shape (GeoJSON MultiLineString). STALE: this is SFMTA's
   2017 set, flagged by the city as not comprehensively updated. Treat as a hint.
   NOTE: RPP covers BOTH curbs — rendered as ONE street-wide centerline ribbon UNDER the
   curb lines, with zoom-scaled weight (rppWeight(): 4px@z15 → 26px@z18 ≈ curb-to-curb).
   Do NOT draw offset bands per side: they stack into a blue blanket at low zoom and
   collide with the ±5m curb lines at high zoom (tried 2026-06-09, looked broken).
4. Loading / color-curb zones — `6cqg-dxku` (Meter Operating Schedules)
   Field `applied_color_rule` carries the regulation + days_applied/from_time/to_time/
   time_limit (White=passenger, Yellow=commercial, Red=truck, Green=short-term, Orange=bus).
   `cap_color` is UNRELIABLE (white zones show Grey caps) — match on applied_color_rule.
   No geometry → join to meter coords by `post_id` (8vzz-qzz9 lat/long). Metered zones
   only; paint-only curbs aren't published. Loaded once on toggle, rendered per-viewport.
5. Parking citations — `ab4h-6ztd` (23.8M rows, daily, ~2-5 day lag)
   STR CLEAN (TRC7.2.22) + ST CLEANIN (T37C) = street-cleaning tickets, minute-resolution.
   A 2024 records request (#26-5453) restored GPS lat/long on the citations: ~1.05M of
   ~1.35M street-cleaning tickets now match to a CNN by NEAREST CNN SEGMENT (<=40m), the
   primary pipeline. The old address→CNN join via EAS (3mea-di5p, keyed by
   stripZeros(number)|street_name) is demoted to a pre-2024 fallback for rows without GPS.
   Precomputed offline into `data/enforcement.json` — see
   `scripts/build-enforcement-records.py` and `docs/sweeper-data-research.md`. Powers the
   "🎯 Ticketed ~9:11a" lines.
   Feed gotchas (checked 2026-10-11 against the records file, ticket by ticket): (1) every ticket written
   12:00-12:59 AM shows a WRONG hour, the first digit of the minute (00:24 → 02:24); anything that reads
   hours from the feed must go through `fixHour` (scripts/midnight-hour.mjs, used by build-stats). Reported
   to DataSF 2026-10-11; they replied 2026-10-15 that they are investigating. The bug never leaves a ticket
   at 00:01-00:59, so build-stats treats any day that has one as fixed and leaves its hours alone (logged as
   "feed already right on N days"): the workaround switches itself off as their fix lands. (2) The
   feed's latitude/longitude (added mid-2026) geocode the typed ADDRESS, not the officer's GPS: same ticket,
   different block ~1 in 4 times, so keep the records file for block times. (3) The feed is missing most of
   Nov-Dec 2024. The records file is complete (1,351,709 tickets, Jan 2024 to Jun 2026), but in two tabs:
   'Report 1' stops at Excel's row limit and 'Report 1(1)' holds the other 303k (mostly Aug 2025 to Mar 2026),
   starting in column B with no header row. Read every tab from its first used column (until 2026-10-13
   the build skipped that tab without a word, so the map used 815k matched tickets instead of 1.05M).
   The file lives in the gitignored `private/` folder (`private/TRC7.2.22_1.1.2024_06.24.2026.xlsx`, 90 MB,
   the build's default path; never commit or serve it). On another Mac, download it again from request
   26-5453 on sanfrancisco.nextrequest.com.

### Spatial queries (verified working)
- Segments in viewport: `?$where=intersects(line,'POLYGON((lng lat, ...))')&$limit=2500`
- RPP in viewport:      `?$where=intersects(shape,'POLYGON((...))') AND rpparea1 IS NOT NULL`
- Polygon ring order is `lng lat`, closed (first point repeated).
- Only fetched at map zoom >= 15 (MIN_ZOOM_DATA), debounced on `moveend`.

## Key product decisions / constraints (don't regress these)
- NO live space availability anywhere for SF — SFpark's sensor API was retired in
  2014. The app deliberately only shows *rules*, never "open spots." Don't add fake
  availability.
- The posted physical sign is the source of truth. Every detail sheet says so.
- Curb sides are drawn as two lines offset ~5 m (OFFSET) perpendicular to the
  centerline, signed by cnnrightleft (R=+1, L=-1; fallback alternate). offsetLine()
  uses a local equirectangular projection. Single-side blocks draw one centered line.
  Zoomed out, 5 m would merge both curbs into one line, so `sideOffset()` holds each curb
  at least SIDE_MIN_PX off the centerline (z15 3 px, z16 6, z17 8; owner, 2026-11-01: "so we
  can clearly see both sides"), and a zoomend redraws the curbs and moves the car.
- "Next sweep" math = nextSweep(): iterates up to 70 days, matches weekday +
  Nth-occurrence-of-month flag, skips today's window if already past.
- Holiday model (2026-10-05, from the street-cleaning tickets on 8 minor holidays Oct 2025 to Sep 2026; the
  comment above sweepSuspended in lib/sweep-core.js has the numbers): (1) weekday rows stop on EVERY HOL_DAY
  date, whatever their hours or DataSF's holidays flag (no longer read); (2) a weekday 'Holiday' row is its own
  rule (normDay → HOLIDAY_DOW 7, never a weekday, so DAYLBL never matches it; the day filter counts it through
  `sweepsOnDay`, on the weekday its next sweep falls within the coming week): it sweeps only on
  minor holidays (HOL_DAY and not HOL_NIGHT, `holidayScheduleDay`), at its own hours, even on a side with no
  row that weekday; nextSweep marks those occurrences `holiday: true`; (3) on HOL_NIGHT (New Year's Day,
  Thanksgiving, Christmas) nothing sweeps. It replaced the night-route rule (window inside 12 to 6 AM or
  flagged = swept through minor holidays, `sweepNightRoute`, removed), wrong both ways. The Holiday row joins
  the side's rules everywhere: the sheet (next sweep = earliest across them; "holiday schedule" in the line
  under the head; a `.holsign` "HOLIDAYS 4 TO 6AM" pill, left out when the card says
  "No street sweeping", which it would contradict; the city-holiday card from `holidayNote`: "Holiday
  schedule" for a side whose Holiday row sweeps that date and hasn't ended, "Regular sweeps off" once that
  morning's holiday sweep is over (`scheduleDone`: the finished window is never shown as coming), "No street
  sweeping" otherwise, each number once),
  data/schedules.json + data/overview.json (dow 7), /b/ pages (a HOLIDAYS badge, a sentence, "(holiday
  schedule)" in next sweeps; titles, descriptions and the /n/ lists leave dow 7 out), alert rules (stored as
  'holiday'; the push says "(holiday hours)" and drops the tip), /holidays. Caveats: the Holiday window is close,
  not exact (one block ticketed ~3 AM against a 4 to 6 row); weekend minor holidays were not tested.
- Night wording (owner, 2026-10-05; `sweepDayWords` / `sweepWords` in lib/sweep-core.js): a sweep STARTING
  12 AM to before 6 AM reads by the night before, "Mon night 10/5 → Tue 12 to 2 AM · tonight", counting to that
  night (tonight / tomorrow night / in N days; hours once its midnight has passed). Nights count from the night
  people are in, which until 6 AM is the previous date's: at Mon 12:30 AM a Tue 2 AM sweep (Monday night) is
  "tomorrow night", "tonight" from 6 AM. The alert toast names the night its 9 PM push lands on ("~9 PM tonight",
  "~9 PM that night" after a ", next sweep Wed night 10/7" note, "shortly" once that 9 PM has passed; a 6 AM
  sweep, worded by its own day, keeps "the night before"). Sheet head "Mon night", side
  rows + tooltip + alert toast + /b/ "next sweeps" ("Mon night, Oct 5") all come from it. Sign badges, the share
  text, the report-a-fix prefill and the /b/ schedule sentence keep the sign's own words. Cutoff 6, not the
  push rule's 7: the reason is in the sweep-core comment.
- Off season (owner, 2026-11-30, after Everett's sheet said "PARK UNTIL MON 8AM ... IN 126 days" on Nov 30, its season's
  last day: "say the season"; `offSeason` in lib/sweep-core.js, `seasonFor` in index.html): a side whose next sweep comes
  after a month none of its rules sweep in (their `months`, or listed dates more than 120 days apart), counting from this
  month, and is a week or more away reads "No sweeping until" / "April" / "next Mon 4/5" in the verdict, "IN April" and
  "OTHER SIDE April" in the facts, "· no sweeping until April" on the schedule line, and "No sweeping until April · next
  Mon 4/5" on the other side's row, the hover card and the car pill. Never for a side with a rule that sweeps all year (San
  Francisco, most cities) nor on a winter page (lib/winter-ui.js words those). Alerts, the calendar and the alerts panel
  keep the sweep and its countdown. French in lib/i18n-fr.js ("Pas de nettoyage avant avril", the fact "En avril").
  Owner, 2026-12-01: the break must be two months in a row or more, the months before this one counted (OFF_SEASON_MIN_MONTHS:
  San Diego's curbs swept every other month keep their countdown; Everett, Philadelphia, Chicago, DC and Malden keep the
  season); a no parking rule (flag 32) never makes a season, and a side whose next restriction is one is never off season
  (Chicago's winter ban sides from April). The IN and OTHER SIDE facts take a short month for the long ones ("Sept", "Oct",
  "Nov", "Dec", "Jan", "Feb", "Aug"; March to July whole: index.html SEASON_SHORT, French "sept.", "déc."); the verdict and
  the lines keep the full name.
  A season the City sweeps past its posted dates (owner pick 2026-12-14, "Swap the verdict": Chicago swept all 50 wards through
  Dec 17, 2026, under temporary signs, after its data ended Nov 20): city.json `extended: { until, source }` (written by the city's
  build, carried by configs.mjs, read by lib/city.js `extendedFor`). Through `until`, in the city's time, a side whose sweeping
  reads as over, off season or with no date left (a Chicago side reads "Posted sign" once its last 2026 date has passed), says "Sweeping extended to" /
  "Dec 17" / "watch for posted signs" in the verdict, "TO Dec 17" and "OTHER SIDE Dec 17" in the facts, and "Sweeping extended
  to Dec 17 · watch for posted signs" on the other side's row and the hover card (an off-season side, which has a next sweep, also
  on its schedule line, "· sweeping extended to Dec 17, watch for posted signs", and the car pill); the next day the page's own
  words come back by themselves (no redeploy). A side whose next restriction is a no parking rule keeps its words; alerts are
  unchanged. Drop it from the city's build after.
- Temporary no-parking signs (owner pick 2026-12-01, Option A of the 30-Nov research, `lib/tow.js`, `towHtml` / `loadTow` in index.html): one
  line on SF's sheet under the block name, above the facts, when a permit is active on the block or starts within 3 days (SF time; signs
  go up 72 hours ahead). Amber with a warning sign for a posting with hours ("Temporary no parking · Wed Dec 2, 7 PM to 4 AM · east side",
  from sftu-nd43; "Street closed · ...", an all lanes closure in 8x25-yybr, status Permitted only); dashed and softer for a permit without
  hours ("Construction permit here, Dec 7 to Jan 6 · tow-away signs may be posted": Clariti fxfq-npa9 in phase Tow Sign Photo or Active, or a
  some lanes closure). The line stays in view (a tow costs far more than a ticket); the whole row is the ⓘ button that opens who, when, side,
  length, signs posted or verified, "+N more on this block", the source with its Last-Modified date (Clariti is ODC-BY: "Source: SF Public
  Works via DataSF") and "The posted sign wins. Check it before you leave the car." All live from the page per block, kept 10 minutes, no
  server: Clariti has no CNN, so the join runs the other way (EAS 3mea-di5p grouped by street gives the block's streets and number range,
  then Clariti is asked for those streets). Side only when the data gives it: O odd, V even, B both, E W S; "N" is the form's default
  and means north only when location_1 ends "-- NORTH --". sftu postings longer than 366 days are typos in the year and dropped. No permit,
  a failed feed or another city: no line, never a line that says a block is clear (moving vans, film and SFMTA utility tow zones have had no
  public feed since Aug 2026). Never selects names or phones. The city and Boston generators drop its script and the loadTow call
  (bump lib/tow.js?v= in both edits). An all day posting ("24 HOURS - Sun - Mon", "ANYTIME - …", or `_24hourenforcement` Y)
  reads as every day of the permit's dates, not only the days its notes name (owner, 2026-12-01: a tow costs more than a
  false warning); its details say "Nov 30 to Dec 9 · all day". Checks: lib/tow.test.mjs, scripts/check-tow-sheet.mjs (hermetic).
- Geolocation: navigator.geolocation is attempted but is often BLOCKED inside
  sandboxed preview iframes. Fallbacks: tap-the-map to drop "parked here", or search
  a street. Real GPS works once deployed / opened in a normal browser tab.

## File map
- index.html — the entire app (HTML + CSS + JS in one file).
- og/template.html + og.png — static 1200x630 social card (regenerate with `npm run og`
  after design-token changes; meta tags live in index.html `<head>`, URLs absolute).
- Brand mark = the isometric "curb cube" (gray top #ADB5BD / red side #C1121F / cream C
  #FDF0D5) with a thick rounded BLACK outline (the 2026-06-13 logo refresh). The single
  source is `icons/logo.svg` — a self-contained vector referenced via `<img class="clogo|
  imlogo|cube|oglogo" src="/icons/logo.svg">` in every header, the welcome modal (.wmark),
  the info-menu (.imlogo), 404 and the story pages (NOT inline SVG anymore — keeps the HTML
  light and the mark consistent). CRITICAL: the outline is BAKED as a fat round-joined black
  stroke (stroke-width 34, linejoin/linecap round) on the two face paths (gray + red, whose
  union is the full silhouette) drawn behind the colored fills — it is deliberately NOT a
  runtime feMorphology filter, because Safari clips SVG filters inside `<img>` and shaved the
  outline (Chrome was fine). Don't reintroduce a filter in logo.svg. viewBox is
  `-19 -16 282 306` (the 17px outline needs the margin). --red is unified to the LOGO RED
  #C1121F everywhere. Favicon is the same outlined cube on TRANSPARENT (icons/favicon.svg =
  copy of logo.svg + /favicon.ico); install icons (icons/icon-{192,512,512-maskable}.png,
  apple-touch-icon.png) keep the paper fill (iOS blackens transparency, Android maskable needs
  a fill). og.png/og-tickets.png inline the outlined svg. Regenerate the whole icon set from
  logo.svg via rsvg-convert + PIL (the gen script lives in /tmp during a refresh; outline math
  is in the script, not a Downloads source). The maker headshot is `icons/alejandro.jpg`
  (GitHub avatar, self-hosted) framed in the about-page bio. tickets/about share .wrap
  max-width 1080px.
- scripts/build-enforcement-records.py + data/enforcement.json — precomputed citation
  enforcement times (`npm run build:enforcement`); GPS nearest-CNN-segment from records
  request #26-5453, with the data/enforcement-gps dataset as input.
- scripts/build-sweeps.py + data/sweeps.json — precomputed sweeper-pass times (records
  request #26-5451 + the data/sweeper-gps dataset); a ticket lands a median ~19 min AFTER
  the sweeper passes.
- scripts/build-routes.py + data/routes.json — the REAL DPW sweeper route per block (CNN ->
  route# + name), from DPW's "All Sweeps on All Blocks" schedule (records #26-5451; ~2010
  vintage, so route IDENTITY only — days/hours stay live from DataSF). Colors the Truck Routes
  map layer + adds the block sheet's "<route> sweeper route" line (loadRoutes/routeFor, keyed by
  cnn like ENF/SWP). Local build (needs `pip install xlrd` + the .xls set via CURB_SWEEP_SCHEDULE_XLS;
  NOT in the data-refresh CI, like build:enforcement). The layer's run DIRECTION stays inferred.
- scripts/build-grades.mjs + data/grades.json + lib/hill.js — the hill reminder (owner, 2026-11-06, after the owner's own $48 ticket: "Could we
  have a reminder in the streets needed to park in grades and how to"). SF tickets a car on a grade over 3% with its wheels not curbed
  (TRC7.2.35): 32,659 tickets from Nov 2025 to Nov 2026. b[cnn] = [grade in tenths, 1 rises along the sweeping line / -1 falls / 0 both, way:
  B, F with the line, T against it, '' unknown], blocks at 2.5% or more only (7,550 of 12,242). Grade = the steepest quarter of five USGS 3DEP
  samples (within 0.3 points of the City's figures on 22nd, Webster and Fillmore), unless one quarter stands alone: that's a bridge or tunnel. DataSF
  `oneway` in 3psu-pn9h: F runs with ITS line, T against it (196 of 198 blocks on Oak, Fell, Pine, Bush, Franklin, Gough). cnnrightleft is relative to
  the sweeping line (37,009 of 37,017 rows agree with blockside). Checked against the tickets: 98.9% of those on CURB's blocks land on a flagged block;
  12% land on blocks CURB doesn't show (no sweeping), which get no reminder. The sheet's card (`hillCard`) says one move for that side, with a line for
  anyone facing the other way, and draws it (`hillScene`, owner, 2026-11-07: "a little drawing of the wheels and where they need to face", "maybe animated", then picked "just the wheels" over a car on a little hill): a
  street sign with the two front tires from above, nose up as a driver sees the turn, turning and, facing uphill, rolling back to the curb, on a 5 s loop whose rest is the move itself, so reduced motion still shows it. The curb
  is on the driver's left only on the left side of a one way street (`curbHand`; 208 of 208 sides on Oak, Fell, Pine, Bush, Franklin, Gough). A block with no one facing draws both. The iPhone Parked alert (api/parked-ios.js, a server answer, so no App Store release) gives one move only on a one way
  street, both on a two way one: GPS can't tell the side, and pickParkedSpot saves the side swept soonest, not the car's. Local build (`npm run
  build:grades`), not in the data-refresh CI; samples are cached in private/grade-samples.json. SF only: the city and Boston pages drop its script and load.
  The grade itself is never shown (owner, 2026-11-09: "they don't care much about the percentage of incline, thats more internal, but yes mention
  the 3% rule"): the card says "Steep block" or "Sloped block" and "SF requires this on blocks steeper than 3%". The picture has no UPHILL band, no
  CURB label and a thin curb with no edge line; it sits flush in a white column that carries the curb to the card's bottom (.hic.cr/.cl). The sheet's
  first look has a one-row strip (`hillStrip`, hillAdvice's strip + stripSub) that pulls the sheet up to the full card; the car pill repeats the move.
  Bump lib/hill.js?v= (and the two generators' 'no SF hill words' edit) whenever the page reads a new field from it.
- scripts/build-block-tickets.mjs + data/tickets.json + lib/tickets.js — each block's ticket history (owner, 2026-12-01, Option B of the
  research in curb-research-2026-11-30/tickets-per-block.md): every curb ticket in the last 12 full months (ab4h-6ztd, ~1.24M; Muni fare,
  garages, voided and the Marina Green lot left out), keyed by the TYPED address: the nearest segment of the address's own street within
  40 m (3psu-pn9h), else the one segment whose address range holds the number; corners stay unkeyed (98% keyed). The side is the house
  number's parity on the segment's left/right ranges, the frame of cnnrightleft (`_meta.side_check`: 96.4% against the posted sweeping).
  Hours through fixHour's guard. b[cnn] = [n, top 3 reasons, [left, right, left side's name], hour grid from 52 a year]; u = unswept blocks
  for the /n/ lists. 1.6 MB, ~455 KB gzipped, fetched once with the first sheet. lib/tickets.js words it for the sheet, /b/ and /n/:
  the strip at the top of "When tickets land" ("597 tickets here in the last year, mostly permit time limits ⓘ") opens inline: the top 3
  reasons as bars, "Most tickets: Tuesdays 6 to 8 AM (181)", "Next 3 hours (Tue 8 to 11 AM): ..." (SF time, past midnight, 52+ a year
  only), this side vs the other side and the source line. COUNTS ONLY: never Low/Medium/High, a percent, "risk", "worst" or a color
  scale (no denominator: it can't say anyone's odds); the 🎯 street cleaning time keeps its own number. /b/ pages render "Tickets on
  this block" (api/block.js, sides by name); /n/ pages "Most-ticketed blocks", the top 10 blocks CURB maps with count and leading
  reason, every row linked (owner, 2026-12-01: the unswept ones in `u`, once plain text, are left out; `u` is no longer read). In the
  monthly data-refresh (`npm run build:blocktickets`, ~10 to 15 min, one month's grouped query at a time) and
  validate-data. SF only: the city and Boston generators drop lib/tickets.js, so the file never loads there.
- lib/sf-fixes.js — fixes to the City's sweeping rows where its own street cleaning tickets (and a posted sign, when we
  have one) show a side is wrong (GitHub #66: Shotwell's east side published as Wed 12 to 2 PM, ticketed every Thursday
  about 8 AM). Every reader of the SF schedule runs its rows through `applySweepFixes`: index.html (loadViewport,
  alertSides, carRows; inline, so the city generators' edits still match), api/_park.js, api/og.js, build-schedules.mjs,
  build-overview.mjs. A fix applies only while the City publishes exactly the rows it was written against (`was`), so a
  City change switches it off; `staleSweepFixes` lists those. The city and Boston generators drop its script tag (bump its
  ?v= in both edits). Beyond Shotwell's three (by hand), the entries between `scan:start` and `scan:end` are the high
  confidence sides of `scripts/scan-sf-ticket-days.mjs` (a year of tickets against every side's rows; results in the
  gitignored private/sf-ticket-scan.json, owner's pick 2026-11-18: all of them), written by `scripts/sf-fixes-from-scan.mjs`,
  which reads `was` from DataSF at that moment. A side the City doesn't list (`was` empty, `lr` its cnnrightleft) is built
  from the block's other side; an empty `now` is a side that isn't swept any more (McLaren Park, #99): no rows. After a rerun: the converter, then build:overview, build:schedules, build:hoodpages,
  build:blocksitemap.
- scripts/build-curb-limits.mjs + data/curb-limits.json + lib/curb-timer.js — San Francisco's curb rules for the parking timer (owner pick
  2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md; the timer itself is in the push section below). `npm run build:curblimits`,
  in the MONTHLY data-refresh (the Digital Curb lags the street by 2 to 4 weeks and rates move a few times a year, so weekly would mostly
  commit the same file) and validate-data. Sources, data.sf.gov only, PDDL: wntw-x37e Digital Curb (unmetered time limits: General Parking,
  not paid, under 72 hours; the Residential Permit policies on the same zone are the "except Area S"; every parking zone's length, for a
  rule's share of its side), 8vzz-qzz9 meters (CNN, point, parity digit) and qq7v-hds4 meter policies (current paid hours, rate, limit, TOW
  windows; OP and ALT are paid, PRE and FREE are not; grey and green caps only). Two Digital Curb bugs: `side_of_street` is only E or W, so
  every zone and meter goes on a side BY GEOMETRY against the sweeping line (yhqp-riqs, which cnnrightleft is relative to: right of the way
  it was digitized = R); paid zones say "4 minute" for 240, so meter limits come from qq7v-hds4 only. 1-Dec-2026: 97.2% of zones and 98.1%
  of meters on swept blocks joined, parity agrees 99.8%, 5,258 blocks, 562 KB (86 KB gzipped), loaded on the first SF sheet. Format:
  b[cnn][L|R] = [[rule, share %(, posts, posts on another schedule)]], largest share first; r[rule] = {k:'t', w:[[days mask, from min, to
  min, limit min]], p:'S'} or {k:'m', w:[[mask, from, to, rate cents, limit min]], tw:[[mask, from, to]]}. lib/curb-timer.js words it for
  the page and api/parked-ios.js WITH THE HOURS, limit starts corrected (`fixStarts`, applied in `sideRules`): the Digital Curb cuts its
  templated "no parking 8 to 10 AM" sweeping window ("8 to 10 AM Mon to Thu" on 11,066 zones) out of time limits even on days a block
  isn't swept, so a limit's windows with the same end and limit start at the earliest of their starts. Owner pick 2026-12-01 ("Bring
  back, start at 8 AM") after 12 signs read in Street View (scratchpad signs10/results.md, the memory note curb-multi-city): 8 of 9
  readable timed signs start at 8 AM on every posted day where the data started some days at 10 AM (Guerrero, Castro, Del Monte, Ocean,
  California, San Jose Ave, Beverly, Pennsylvania, Vandewater); Cuvier (4 hr, 9 to 5) and Cherry (9 to 4) differ altogether; none matched
  the data as published. Where wrong, the fix errs early, never late. The strip ("2 hr limit here, 8 AM to 9 PM, except Area S", "on part
  of this side" under 50% counting rules with the same next window, "Meter $4.50/hr to 6 PM, 4 hr max"), its ⓘ (the week, the tow-away
  windows, the other meters, the share, the source, "The posted sign wins."), the first chip's earliest hard stop (`hardStop`: now + the
  limit inside its window, the meter's end or max, a tow-away window, or the side's next sweep; within a day) and the Parked line
  (`limitNow`: "2 hr limit here until 9 PM."). Not in the
  data: holidays, temporary signs, re-parking rules. Unmetered tow-away windows aren't read (the Digital Curb's "No Parking" rows are mostly
  sweeping, which CURB has better). Checks: scripts/build-curb-limits.test.mjs, lib/curb-timer.test.mjs.
- api/block.js + sitemap-blocks.xml (scripts/build-block-sitemap.mjs, `npm run build:blocksitemap`) —
  /b/<cnn> server-rendered block share/landing pages, ~10.5k long-tail SEO pages. NO DataSF call at
  request time: they read `data/schedules.json` (scripts/build-schedules.mjs, `npm run build:schedules`,
  in the monthly data-refresh + validate-data): every swept cnn's rows, cleaned street text, its
  neighborhood (hoodAt), the adjacent block at each end, a title tag for split pairs and a per-block
  modified date. Unknown cnn → noindex 404; any internal failure → 503 + Retry-After + no-store (NEVER a
  302 home: that told Google the pages were gone during the Sep 2026 host move). Titles stay < 60 chars
  and unique (api/_block.test.mjs renders all of them); the "next sweeps" line makes the 200 cacheable
  only until SF midnight, and sw.js never caches /b/ (network only; bump its CACHE name if it ever cached
  something it shouldn't, so activate purges it). The sitemap lists every baked cnn (all ~12k swept blocks) with real <lastmod>s
  (scripts/lastmod.mjs); both sitemaps are in robots.txt (which Allows /api/og for share cards).
- /n/ pages (scripts/build-hood-pages.mjs): list every block street by street (the only inbound links
  to /b/), "Nearby" = hoods sharing a border, and the build DELETES pages it no longer generates
  (vercel.json 301s retired slugs). Which hoods get a page is one rule in lib/hoods.js, shared with the
  /b/ links. The same build rewrites the home page's neighborhood list between the
  `<!-- hoods:start/end -->` markers in index.html (welcome card) — don't hand-edit inside them.
- holidays.html (/holidays) is GENERATED by scripts/build-holidays-page.mjs (`npm run build:holidays`) from the
  holiday tables in lib/sweep-core.js; never hand-edit it. It tells the holiday model above (regular sweeping
  stops; holiday-schedule blocks are swept, except on HOL_NIGHT); HOLIDAY_SCHEDULE_BLOCKS (590) is a constant a
  test holds within 10% of data/schedules.json. After any change to HOL_DAY / HOL_NIGHT / HOL_NAMES,
  rebuild it (scripts/build-holidays-page.test.mjs fails while the committed page differs from a fresh build).
  When SFMTA posts more dates, also move POSTED_THROUGH in the script. The next holiday is picked in the browser.
  Also rebuild san-francisco.html (`npm run build:sf`): it shows the next holidays from the same tables.
- Landing pages (owner, 2026-11-30: "a landing page per city ... same structure for all cities"): each public city's
  /<id>/about (scripts/cities/city-pages.mjs) and San Francisco's /san-francisco (san-francisco.html, GENERATED by
  scripts/build-sf-page.mjs, `npm run build:sf`; build-hood-pages.mjs writes it too, so the monthly data refresh keeps its
  block counts) share one frame and order: the rule and today, the rules as questions (FAQPage), Neighborhoods (the 12 with
  the most blocks as cards, every one A to Z behind "All N neighborhoods": city-hoods.mjs `hoodLinks`, SF's lib/hoods.js
  pagedHoods), Holidays (always present, #holidays), then SF's research, then the sources. SF's other pages keep their
  addresses (/holidays, /n/, /tickets, /b/) and their breadcrumbs start "San Francisco ›". /about stays CURB's page.
  The site.js nav: Cities, About, More and the buttons (Open the map, iOS app, Android beta, left to right) on every page;
  on a city's pages (body data-city, Boston by path, SF by path) the city's name opens its menu: its landing page,
  Neighborhoods (Every street when body data-city-hoods="0"), Holidays, Map (+ Tickets in SF, Map fixes in Boston); the
  phone menu and the footer follow it (scripts/site-nav.test.mjs). The city pages embed site.js and site.css by content
  hash: after editing either, rerun city-pages.mjs, city-hoods.mjs and build:sf.
- IndexNow: key file `71aabb1f18854413823b971dfe671c61.txt` at the root; `npm run indexnow -- --since
  <ref> [--dry-run]` submits URLs whose sitemap entry changed. data-refresh runs it (optional step)
  once the new sitemaps are live.
- docs/ — sweeper-data research + ready-to-send public-records requests.
- docs/multi-city/ — the plan for more cities (Boston, Buenos Aires researched 2026-10-01): README (plan,
  levels, phases), data-contract.md (the one format a city's data is converted into), adding-a-city.md.
  Groundwork already in the code: `lib/sweep-core.js` is `makeTimeCore({ tz, suspended, holidayName })`,
  one instance per city; SF's instance is attached under the same global names as before (sfParts,
  nextSweep, alertAnchors, …), so SF callers are unchanged. A rule may carry `months` (a season).
- boston.html — the Boston map at /boston (a preview until 2026-11-12, public since: indexed, on /cities and in the
  sitemap; /boston/notes, written for the City, stays noindex and unlisted), GENERATED from index.html by scripts/cities/boston-page.mjs (a list of
  checked edits; it fails when an edit no longer matches). Never hand-edit it: change index.html or the edit list, then
  rerun the generator. Data: scripts/cities/boston.mjs (+ boston-curbs.mjs, the Curb Lab sorter; boston-fixes.mjs, the map
  fixes: wrong street names, and blocks left off when the basemap has a pedestrian street or no street under them, all
  recorded in data/boston/fixes.json) → data/boston/; time + data helpers: lib/city-boston.js; alerts: lib/cities.js (a
  spot's city: time core, watch age, block link); pages: scripts/cities/boston-pages.mjs → boston/about.html (/boston/about)
  + boston/fixes.html (/boston/fixes) + boston/notes.html (/boston/notes, the page to share; pictures in boston/img/), GENERATED like boston.html, with Boston's nav from site.js; share card:
  og/template-boston.html → og-boston.png (`npm run og:boston`); check: scripts/check-boston.mjs; basemap:
  `CITY=boston bash scripts/build-basemap.sh` → basemap/boston/. See docs/multi-city/boston.md.
  Parking mode (the Sweeping | Parking switch; ?view=parking opens it, ?at=2026-11-10T14:00 at that Boston time): each curb
  colored by the rule at the chosen time, and a tap says what applies and until when. Data: data/boston/zones.json
  (scripts/cities/boston-zones.mjs, one sign at a time). Rules: lib/boston-parking.js, in the order a street check set; don't
  loosen them without another check (one City record often lists every sign on a block, and many have an unreadable photo).
  Map and sheet: lib/boston-parking-ui.js, handed over at the page's map tap, overview and sheet (the last edits in
  boston-page.mjs). Its lines are its own: the page keeps drawing sweeping into a layer that's off the map.
- The other cities (curb.guide/<id>), every city after Boston, built the same way
  (docs/multi-city/city-build.md, the spec the city builds follow). Which are PUBLIC is one list, scripts/cities/public.mjs
  (26 since 2026-11-19, when Lodi joined without a sign check, the owner's call; Boston is public too since 2026-11-12,
  through BOSTON in the same file and never PUBLIC): a public city's page is
  indexed (a real title and description from city.json words, canonical, its og-<id>.png card, JSON-LD), gets a readable
  page at /<id>/about and a card on /cities (both GENERATED by scripts/cities/city-pages.mjs), and is in sitemap.xml
  (scripts/build-hood-pages.mjs, lastmod = the data's generated date); any other built city stays a preview (noindex,
  "(preview)"). /cities (cities.html): a Natural Earth map of North America (basemap/north-america.svg, self-hosted, built
  by scripts/cities/hub-map.mjs, a picture per continent in its CONTINENTS) with a pin per city, the cities by state or
  province, Europe's map and its cities by country (basemap/europe.svg; written only once a European city is public: owner,
  2026-12-14, "a map per continent"; docs/multi-city/europe.md), Oceania's the same way (basemap/oceania.svg, Australia and New
  Zealand, from Brisbane's launch: docs/multi-city/brisbane.md), "In progress", and "Request a city":
  POST /api/city-request (api/city-request.js: strict checks, a honeypot, one per IP a minute via claimSlot, 60 an hour,
  a capped Upstash list, no IP stored; bearer GET ?since= without emails; a request naming a city that already has a map,
  found by name and state in api/_live-cities.js, is answered with "<City> is already on CURB." and a link to its map,
  nothing stored or filed: owner, 2026-11-10, after a request for Paterson, NJ; the same for a community a live map covers,
  listed by hand in that file's COMMUNITIES (nine on the LA County map; never one that is also a city CURB lacks, like Arcadia):
  "<Community> is on CURB's LA County map.": owner, 2026-11-11, after a request for Florence Graham, CA), which .github/workflows/city-requests.yml files
  every 30 min (GitHub runs it every 3 to 5 hours in practice, so the page's thank-you says "within a few hours") as public
  GitHub issues labeled "city request" (scripts/cities/city-requests.mjs: one issue per city, opening with an @mention of the
  repo's owner, the only way GitHub emails him about a bot's issue since he doesn't watch the repo; "+1" comments, never the
  email, memory in the Actions cache). index.html's CITY_MAPS (SF + the public cities, written between
  its cities:start/end markers by scripts/cities/configs.mjs) drives three things on every map page: a FIRST visit to
  curb.guide (no curbOnboarded / curbCityAsk) asks for location once with the browser's prompt and opens the city whose
  bounds hold the fix (the smallest box when two overlap), stays on SF quietly in SF or on a refusal, and toasts "CURB
  isn't in your area yet" with /cities elsewhere; never for crawlers or automated browsers (IS_BOT, navigator.webdriver),
  the iPhone app (__curbNativeGeoInstalled: its prompt and autoLocate are unchanged), a ?b= or ?bbox= link, or a later
  visit. The locate button outside the page's city but inside another map offers it ("You're outside San Francisco, in
  Oakland." + "Open the Oakland map", `toastLink`). Zoomed out to z9 and below, pins for the other maps (merged into a
  numbered pin when crowded, a tap opens the city), on Natural Earth outlines at the same zooms (basemap/north-america.json, which
  reaches South America since 2026-12-13: owner pick "In progress, with South America", the four Argentine cities as dashed
  "soon" pins; /cities keeps its North America picture and lists them under In progress). Europe's outlines
  (basemap/europe.json) load once a map or a "soon" pin is in Europe (index.html CONTINENTS, the windows of hub-map.mjs
  CONTINENTS), and a first visit or a locate outside every map is shown its own continent's maps (every map while it has
  none, zoom 6 at most: showAllCities). Zoomed out to the pins the Layers button is hidden and its panel closed (chromeAtZoom:
  owner, 2026-12-16, "we shouldnt be able to see layers zoomed out"), and so is the bottom bar (Option B below).
  The whole world reads as one map (owner, 2026-12-16, after the windows showed as rectangles on the bare background):
  basemap/world.json (hub-map.mjs worldGeo, Natural Earth 1:110m, 49 KB gzipped, loaded with the continents) draws every
  country outside the windows (`land`) and inside a window whose continent's file isn't drawn (`windows`: no map there, or
  out from zoom 4, DETAIL_ZOOM, where a wide screen holds up to ten copies of the world). index.html drawOutlines puts all
  the land in one polygon edged in its own color (pieces meeting at a window's edge or the antimeridian leave no seam), the
  coasts and borders as lines that skip those straight cuts (coastRuns), one copy of it all for every copy of the world in
  view, and the sea as the map's own background (`#map.zout`, the basemap hidden under it). Rebuild world.json with
  hub-map.mjs whenever a window changes.
  Checks: scripts/check-first-visit.mjs, first-visit.test.mjs, scripts/cities/launch.test.mjs.
  Data from scripts/cities/<id>.mjs → data/<id>/
  {segments,city,report}.json; lib/city-configs.js GENERATED by scripts/cities/configs.mjs (each city's facts: time
  zone, holidays, map view, fine), read by lib/city.js on the page and by lib/cities.js for alerts; lib/city.js =
  makeCity(config) (the city's time core + data helpers; useCity answers SF's time names in the city's time, like
  lib/city-boston.js); <id>.html GENERATED from index.html by scripts/cities/city-page.mjs (checked edits like
  boston-page.mjs; never hand-edit; it also writes manifest-<id>.json and the page's vercel.json rewrite; a city page has
  no layers yet, so SF's tiles and the Layers button are hidden and only `#carBtn` stays in the right-hand stack: owner,
  2026-11-11, "Layers is empty"; a city whose city.json has `words.source`, Lodi's "the Borough's parking code", says that
  wherever the others say "<City> open data"; a city whose city.json has `towSide`, Hoboken's "Tow away zone during street
  cleaning" (owner pick 2026-12-03, from OPRA 26-3343's six sides), shows SF's amber tow line, with no details, on a side
  whose rules are flagged 2: index.html `signTowHtml`; most cities flag 2 on nearly every rule, so the flag alone never
  shows it); basemap:
  scripts/cities/basemap-city.mjs → basemap/cities/<id>.pmtiles (one vector file per city, z0-13, the parchment style
  drawn live by MapLibre from basemap/cities/style.json; no PNG tiles, thousands of files a city, and never CARTO,
  whose keyless tiles say "API KEY REQUIRED"); share card: scripts/cities/og-city.mjs → og-<id>.png; check:
  scripts/check-city.mjs <id>. Order after a city's data changes: configs.mjs, basemap-city.mjs <id>, city-page.mjs
  <id>, og-city.mjs <id>, then check-city.mjs <id> against `npm run dev`. Rules may carry minutes ("9:30"), cross
  midnight, or list dates instead of a pattern (lib/sweep-core.js `crossMidnight`, `nextListed`).
  A city whose city.json lists `languages: ['fr','en']` and `words_fr` (Montréal) also gets lib/i18n-fr.js: the page,
  built in English, is translated to French as it renders (a dictionary for fixed text, pattern rules for the times,
  dates, countdowns, sides and weeks it builds, the city's own sentences as phrases), and the ⓘ menu's language item
  switches (localStorage `curbLang`, else French unless the browser's first language is English: owner pick 2026-12-13,
  "Same rule, ship now", the Spanish pages' rule; never the IP). Push alerts follow the page (owner pick 2026-12-08, "Build
  French alerts"): every save from a page showing French (`<html lang="fr">`) carries `lang: 'fr'` (api/_spot.js keeps only that
  value; a save from the English page drops it), and lib/notify-core.js words that watch's pushes in French (COPY_FR, vous, times
  as i18n-fr.js writes them, the per night words from city.json words_fr.winter through lib/city-configs.js, the web button "J’ai
  déplacé mon auto"); the iPhone app's own notification buttons stay in English.
  Spanish works the same way through lib/i18n-es.js (city.json `languages` + `words_es`), in two dialects (owner, 2026-12-14: a
  city's language is complete before it goes public): Buenos Aires's (`'es'`: voseo, "auto", "estacionar", "cuadra", "mano") and
  Spain's (`'es-ES'`, Barcelona: tú, vosotros in the plural, "coche", "aparcar", "acera", "tramo", "festivo", "el Ayuntamiento",
  "por la noche"; EXACT_ES, ATTR_ES, PHRASES_ES and the keyed RULES_ES over the same tables, city-page.mjs starting the layer with
  `'es-ES'`), both on the 24 hour clock with dates day first. Pages save `lang: 'es'`; lib/notify-core.js words a Spanish watch in
  Spain's Spanish (COPY_ES_ES, BAN_COPY_ES_ES, "Acera impar") when its city's config carries `dialect: 'es-ES'` (configs.mjs, from
  `languages`). A city in Spain (region "Spain") also takes an address written its way in its search ("Carrer de Mallorca, 401",
  "Mallorca 401") and, when the street as typed finds nothing, the street words left out (lib/city.js looseKey).
  The paid card (owner pick 2026-12-14, "Hours + price"; index.html `paidCard`): a paid rule may name its rate in segments.json's
  top level `paid` table (rule[7], { rate: "€2.50" or [from, to], max: minutes, zone }, read by lib/city.js into row.paid); a side
  whose rules carry one shows "€2.50 to €3.75 an hour · 2 hours max", its hours from its own rules ("Mon to Sat, 9AM to 8PM", this
  season's only) and its zone ("Àrea Blava (visitors)") under the verdict; a side without one keeps its hours as facts (Austin, byte
  for byte). A paid head with no window coming says the side's own days (`paidDays`), never Buenos Aires's "Mon to Sat".
  "Paid, then residents only" (owner pick 2026-12-15, "Build the view"): a side paid in set hours and for permit holders only
  outside them is its paid rules (flag 128, the rate at rule[7]) beside permit rules (flags 1 | 32 | 256), always cut at midnight
  (until 2026-12-31 lib/sweep-core.js nextSweep looked from today and never found a window begun yesterday; it does now, until
  the window ends). Valencia's orange zone is theirs at
  every other hour, on holidays (which stop the paid rules) the paid hours too, as rules on the holidays' dates (segments.json
  `dates`, "hol12345", "hol6"; scripts/cities/valencia.mjs residentsAround); Lisbon's curbs are theirs every night only, as their
  signs read ("EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA DAS 19.00H ÀS 9.00H", no days), free by day on weekends and holidays
  (lisbon.mjs nightRules). lib/city.js gives each rule a row; city-page.mjs's mixed edits (only on a page that has such a side, so
  every other page is byte for byte as before) read the side by the hour (MIX_JS: markMix, mixNow): in a paid window it is a paid
  side, its verdict, card and color, its alerts armed for the residents' hours that begin when the paid ones end (only its permit
  rules go in the watch); in the residents' hours, "Permit holders only until" / "Thu 9AM" (where they end, run on through the next
  ones: "Solo residentes hasta / jue. 9 h", "Só residentes até / qui. 9h"), red, the card under it; in a free hour, "Park until" /
  "Sat 7PM" as any side before its next rule. All read city.json `mixedAfterpass` (after `paidAfterpass` in the paid hours); its
  residents' windows never show one by one (no facts, schedule line or holiday card: a window's own end isn't theirs), the citywide
  view colors it by the hour, and the car pill and the citywide hover card leave it out, as a paid side's. A push says a night as
  one ("de 20 a 9 h", "das 19h às 9h", lib/notify-core.js stretchEnd) and names the day where they run on longer ("solo residentes
  de 15 h al lunes a las 9 h", "3 PM to Mon 9 AM"), and "I moved my car" answers with the stretch after (api/_schedule.js
  sweepAfter); only such a side's residents' rules meet one another (notify-core.test.mjs). Spain's Spanish words for it are
  Valencia's own (city.json words_es.phrases: "Solo residentes hasta", "Residentes"), so Barcelona's and Madrid's pages keep their
  layer; a Spanish city that joins moves them into lib/i18n-es.js. The street pages say "Paid Mon to Fri 9 AM to 8 PM; Sat 9 AM to
  3 PM; permit holders only the rest of the time" and "...; permit holders only every day 7 PM to 9 AM" (city-hoods.mjs). check-city
  reads such a side an hour into a weeknight's paid window and an hour after it, in English and the city's language, and in a free
  hour where it has one. "Paid, then clearway" (owner pick 2026-12-15) is the same view with a no parking rule outside the paid hours
  (city-page.mjs MIX_BAN: a side's paid rules beside no parking ones, flag 32 without 256; MIX_PERMIT is the residents'), so the
  residents' pages stay byte for byte: Brisbane's metered kerbs that are clearways in the peaks, paid around them. Its no parking hours
  read as any no parking side's (the page's own verdict, "Clearway / Until 9am" in Brisbane's words, the window's facts, line, holiday
  card and fine), the card under them, "No parking until" in the other side's row and the hover card, alerts for them only, city.json
  mixedAfterpass (the clearway's line) after paidAfterpass in the paid hours; the street pages "Paid …; Clearway …, tow-away"
  (city-hoods.mjs); check-city reads one inside a peak a paid window follows and an hour after it. "Paid, then time limited" (owner
  pick 2026-12-16) is the same machinery with time limited rules outside the paid hours (flag 512 without 128: MIX_JS `lim`, only on a
  page with such a side, so any city's, the Gold Coast's, gets it): markMix keeps the side's paid rules (mixPaid) and time limited ones
  (mixLim), mixNow adds the time limited window (`ln`, `lon`) and whichever of it and the paid one comes first (`nx`), and mixKind makes
  the side the kind it reads as at the hour, its rows reading that kind's rules (kindRules): paid in its paid hours (the paid card and
  line), the time limit kind in its time limited ones ("Free for 1 hour / Until 2pm", the cerulean, discAfterpass, the parking timer's
  chip; a stay never past the next paid hours), and in a free hour (mixFree) "Free until" whichever comes first, green; no alerts, no
  time limited rule in a watch; the street pages "Paid …; Time limit …"; check-city reads one in its paid hours, its time limited ones
  and a free hour after the paid ones (perth-page.test.mjs in a VM).
  Barcelona (public 2026-12-15): the Àrea Blava, the Àrea Verda and the residents-only curbs from the City's sections (Open Data
  BCN, CC BY 4.0) placed on OpenStreetMap streets (ODbL, segments.json marked), in Spain's Spanish. See docs/multi-city/barcelona.md.
  Valencia and Madrid (public 2026-12-15), in Spain's Spanish the same way: Valencia's ORA blue zone (paid), orange zone (paid, then
  residents only, the view above; a blue or orange side only where its bays mark a quarter of its curb or 30 m, Lisbon's rule,
  after Street View found bike lanes and motorcycle bays under thinner sides) and green zone (residents only, the never kind) from the colour of
  its road markings (CC BY 4.0);
  Madrid's SER spaces (CC BY 4.0) on their streets, the paid card's price a span by the car's
  environmental label (city.json paidNote says so). Both on OpenStreetMap streets (ODbL, segments.json marked). See
  docs/multi-city/valencia.md and madrid.md.
  France's French is the French layer's other dialect (city.json `languages: ['fr-FR', 'en']`, city-page.mjs starting the layer with
  `'fr-FR'`): "voiture", "garé", "stationnement payant", "aire de livraison", "forfait post-stationnement (FPS)" for not paying and
  "amende" for the rest, "jours fériés", vous; the 24 hour clock as French signs write it ("9 h–19 h", word joiners hold the dash),
  dates day first, French spacing before : ; ! ?. EXACT_FR, ATTR_FR, PHRASES_FR, RULES_FR and KEYED_FR (shared rules worded
  otherwise, by key) go only through franceOf: Montréal's words never change. CURB_FR.text turns the share texts and calendar
  events French while the page is. Pushes: COPY_FR_FR in lib/notify-core.js (a 'fr' watch whose city's config carries `dialect:
  'fr-FR'`), the web button "J’ai déplacé ma voiture". Strasbourg, Rennes and Paris (public 2026-12-15; Rennes draws only the
  sides a 2024 paid bay backs: rennes.md): the City's paid,
  free and delivery curbs placed on OpenStreetMap streets (ODbL, segments.json marked), the paid card's span from the first hour's
  price to the dearest hour's (French grids go by duration), the FPS in paidAfterpass, holidays from scripts/cities/france.mjs
  (Alsace-Moselle's two more in Strasbourg). A side whose rules list dates reads city.json `datedAfterpass` under its facts:
  Strasbourg's Christmas market, the Grande-Île's sides no parking each day through 24 December when built on or before it (a
  test fails from the 25th until it is rebuilt). Dated guards fail when a known change is due: Strasbourg's 30 free minutes (4
  January 2027), Paris's rules after the 2026 DVD 114 vote (1 March 2027). A page in another language than English gives the
  verdict headline room above an accented capital (city-page.mjs, `html:not([lang^="en"])`). See docs/multi-city/strasbourg.md,
  rennes.md and paris.md.
  Switzerland's French is the layer's third dialect (city.json `languages: ['fr-CH', 'en']`, city-page.mjs starting the layer with
  `'fr-CH'`; Geneva, public since 2026-12-15): France's words written as the Canton writes them ("8h–19h", "11h30", no space before
  : ; ! ?, "CHF 2.80 l’heure · 90 minutes maximum", "Zone bleue", "Disque de stationnement"), EXACT_CH, RULES_CH and TYPESET_CH
  applied after France's tables, so France's and Québec's French never change; pushes in France's French (configs.mjs `dialect:
  'fr-FR'`). The Blue Zone is a kind of its own (rule flag 512, Basel's design: lib/city.js `kindOf` 'disc'): free with the parking
  disc in its hours, worded and drawn like a paid side ("Parking disc / Until 7PM", the paid card with its longest stay and the side's
  macaron zone, segments.json `paid` ZB keys) in its own cerulean, #0B8FCF (city-page.mjs's Blue Zone edits, only on a page with such
  sides), city.json `discAfterpass` under its facts and `freeAfterpass` under a free side's; the readable pages name it (city-hoods.mjs,
  city-pages.mjs), and the share card's sign is that cerulean too (city.json og.sign, og-city.mjs; owner pick 2026-12-15, "Launch with
  blue"). A city in Switzerland takes an address with the number last ("Rue de Lausanne 12"). Geneva: the Canton's map of
  street parking (SITG, access level A, credited "Portail des données SITG (État de Genève)" with its extraction date: city.json
  `credit`, words.source) on OpenStreetMap streets (ODbL, segments.json marked); the free white zones whose disc limit holds at any
  hour (664 sides) left out (the time limit kind below could draw them with a `limit` in Geneva's city.json: the owner's call), the paid
  hours (Monday to Saturday 8 to 19) as a summary of the Fondation des Parkings' 2021 directive gives them, not yet read on a meter. See
  docs/multi-city/geneva.md.
  The time limit kind (owner pick 2026-12-15, "Build it next") is the Blue Zone kind, shared: a side whose every rule is flagged 512 is
  free up to a longest stay in its hours (segments.json `paid` { max, disc, zone } at rule[7]) and without a limit outside them, drawn in
  the cerulean in every city, with no alerts (as a paid side). A city whose city.json has `limit: { name, about }` (Copenhagen's 3 hour
  zones, "Time limit"; Brussels's blue zones, "Blue zone") says the stay while the limit holds: "Free for 3 hours" / "Until 2PM" (now
  plus the limit, chained through windows that meet, so a shorter limit in the day ends sooner; the hours' next start when the stay
  outlasts them, "Until Thu 8AM": city-page.mjs `limitStay`), the card "Parking disc · 3 hours max" with its hours and zone, the legend
  and readable pages in `limit.name` and `limit.about` (city-hoods.mjs, city-pages.mjs), and the parking timer's first chip at the limit
  ("Until 2 PM · 3 hr limit", `limitChip`, only when the limit ends inside the hours); outside them "Free until / Mon 8AM". The stay is
  counted from now, never from the disc's rounded mark: never later than the sign allows. Geneva has no `limit`, so its page keeps
  "Parking disc / Until 7PM" byte for byte. Builds: dutch-curbs.mjs `sideWeek(bays, { limited: true })` (a side most of whose open kerb
  is time limited is kind 'limit'; one time limited at some hours and paid or restricted at others is left out), `limitRules` (flag 512,
  cut where the stay changes) and `limitAt` (the stay most of the kerb has, the shorter on a tie). Danish words in lib/i18n-da.js, French
  and Dutch as Brussels's phrases (brussels-words.mjs `blueZone`). Checks: time-limit.test.mjs (the generated pages in a VM, in each
  language) and scripts/check-city.mjs (a time limited side in each of the city's languages).
  British English works through lib/i18n-gb.js (city.json `languages: ['en-GB']`; lib/cities.js `gb`): the page as it renders, and at
  build time the readable pages and the map page's head (gbHtml): "kerb" (never in "curb.guide"), "Pay by phone" for paid, "PCN",
  "bank holiday", dates day first, "8.30am"; a readable page's description is measured as it reads (city-hoods.mjs pickDesc).
  Pushes in British English (lib/notify-core.js COPY_GB, BAN_COPY_GB), with no language switch. Camden (London, public
  2026-12-15): Camden Council's parking bays (OGL v3.0) placed on OpenStreetMap streets (ODbL, segments.json marked), prices in
  the shared paid card and no maximum stay (owner, 2026-12-15), the permit line under a side's facts only where it has permit
  hours (city.json noPermitAfterpass for the others), its bay suspensions read live like SF's temporary no parking
  line (lib/camden-suspensions.js), and the bays the Council enforces on bank holidays held through them (flag 1 | 32). See
  docs/multi-city/camden.md.
  Australian English is its dialect (city.json `languages: ['en-AU']`, Brisbane; lib/i18n-gb.js EXACT_AU, RULES_AU over Britain's
  tables): "8:30am" (owner pick 2026-12-15; the separator is CURB_GB.CLOCK_SEP, which lib/notify-core.js reads too), "Metered
  parking", a "fine", "public holiday", towed, "suburb", "Ute"; a city's own words as phrases (city.json words_au.phrases: Brisbane's
  "Clearway" for its no parking windows) on the page and its readable pages (city-pages.mjs britishOf), and in its pushes
  (words_au.ban, "tow away" where city.json tow is 'yes': lib/cities.js au). Brisbane (public since 2026-12-15, owner: data + licence +
  gates = publish): Brisbane City Council's clearways, no stopping yellow lines and meters (CC BY 4.0) on OpenStreetMap streets (ODbL,
  segments.json marked), each clearway at its own signs' hours (the Council's sign register: the Clearways layer's hours disagree on
  about one line in five), holidays by Queensland Road Rules s 318(3) (a sign naming days is off on public holidays), except a clearway
  signed "MON-SUN", which applies on them too (owner pick 2026-12-15, the safer reading: clearways only); a metered kerb its meters'
  record says is a clearway in the peaks (and nothing else) is paid, then clearway (the mixed view above; brisbane.mjs meterClearway,
  the clearway's hours its signs' where the Clearways layer draws one); a no stopping side's own fine and line (city.json kindFines,
  noStopAfterpass: city-page.mjs). See docs/multi-city/brisbane.md.
  Sydney (public since 2026-12-15, owner pick "A": without Transport for NSW's 2018 clearway file, which Street View found missing
  extended clearways) covers what its data holds and says so (city.json words.title, covers and cardNote: public.mjs seoWords,
  city-pages.mjs): Waverley's kerbs (about 2021) and the Chatswood CBD's signs (May 2026, its street sweeping bans among them, each
  face's rule run the way its arrow points), both CC BY 4.0 on the Transport for NSW Open Data Hub, and the New Year's Eve and
  Australia Day special event clearways typed from Transport for NSW's pages (rules on their dates, flag 1 | 2 | 32), on OpenStreetMap
  streets (ODbL, segments.json marked). Each side carries its sources (segments.json d[3], lib/city.js row.src) and says where its rules
  come from and how old they are (city.json srcAfterpass: city-page.mjs); a sweeping side has its own fine and line (kindFines.sweep,
  sweepAfterpass). CURB's first city with southern hemisphere daylight saving. See docs/multi-city/sydney.md.
  Perth (public since 2026-12-16 UTC, owner: data + licence + gates + Street View = publish) covers the City of Perth's own streets, mostly the CBD, and says so (city.json words.title, covers and
  cardNote): the City's Parking Bays Restrictions (CC BY 4.0, one polygon per restriction per bay, joined back into bays, the sign's text
  read by perth.mjs windowsOf) on OpenStreetMap streets (ODbL, segments.json marked): metered sides at the fee schedule's rate by OSM
  locality ($7.00 in the CBD), metered kerbs that are clearways in the peaks (Brisbane's "paid, then clearway" view; Main Roads WA tows,
  the local law fines $200), metered kerbs free with their time limit at other hours (owner pick 2026-12-16: the "paid, then time
  limited" view above, 205 sides, the CBD's and Northbridge's Sunday afternoons, East Perth's weekends), time limited sides (the time
  limit kind), loading zones (owner pick 2026-12-16, 89 sides: below; St Georges Terrace's under its clearways stay out with them), resident permit zones and no standing at any time. Holidays by the
  Road Traffic Code 2000 r 303 (a sign naming its days is off on public holidays). Left out, with the owner's questions in perth.md: St
  Georges Terrace's clearways (time limited between; data and signs disagree), 27 bays paid, time limited and a clearway (three rules),
  loading zones that are taxi or pick up zones at other hours. A Sunday window a FEE Y row doesn't mark "NO FEE" stays paid (the stricter
  reading; owner, 2026-12-16: keep). Its page is the first with both the time limit kind and the mixed view (city-page.mjs's mixed card
  edit follows the time limit kind's). A loading zone's window is a no parking rule flagged 1024 (as Paris's delivery bays, flag 32, with
  its limit at rule[7]), worded by the page itself wherever it says "no parking" for it (city-page.mjs's permit words: banWord,
  isLoadingRow), so Perth's "Clearway" phrase never names it: "Loading zone / Until 6pm", "loading zone, 30 min for vehicles loading",
  city.json kindFines.loading and loadingAfterpass, "Loading zone, any time" for one at all times (its own kind, grey); the street
  pages "Loading zone Mon to Sat 8am to 6pm" (city-hoods.mjs); its pushes "loading zone 8am to 6pm", never towed (lib/notify-core.js
  BAN_COPY_GB, api/_spot.js keeps 1024): any Australian city's loading zones read the same. See docs/multi-city/perth.md.
  The Gold Coast (public since 2026-12-16 UTC, owner: data + licence + gates + Street View = publish) covers the City of Gold Coast's parking bays
  and says so (city.json words.title, covers, cardNote): its Parking Bays (CC BY 4.0, one polygon per bay, the sign's text read by
  gold-coast.mjs windowsOf, the type's limit or fee where the text has none) on OpenStreetMap streets (ODbL, segments.json marked), off-street
  car parks dropped (the City's PARKING_OFFSTREET areas, OSM car parks, a car park's "street"): time limited sides (the time limit kind; the
  Traffic Areas' limits for unrestricted bays with no sign of their own; Main Beach's on the Gold Coast 500's 2027 dates, rules on the list
  `gc500`), metered ones at the City's fees by area (Burleigh Heads' without a price), metered then time limited, loading zones (Perth's
  words). No clearways or no stopping: the City publishes none, and its about page says so; no `words_au`, `tow: 'no'`, fine $115. Holidays:
  Queensland's without the Ekka, with the Gold Coast Show; s 318(3), but meters in its five metered areas and time limits in Surfers Paradise,
  Broadbeach and Burleigh Heads held on them (the City's pages, the stricter reading), a "SAT, SUN & PUBLIC HOLS" window on the weekday
  holidays as a list (`hol12345`). check-city's en-AU block needs a clearway or a no stopping side only where city.json has words_au.ban or
  kindFines.nostop. See docs/multi-city/gold-coast.md.
  Queensland's road event notices (owner, 2026-12-17; TMR's key, 17 Dec: 2,000 a second, 100,000 a day, CC BY 4.0, commercial use too)
  show on Brisbane's and the Gold Coast's street cards where SF's temporary no parking line goes (city.json `suspensions.script:
  'qld-events'`, lib/qld-events.js with lib/tow.js's names). api/qld-events.js?city= (api/_qld-events.js) reads QLDTraffic's v2 events
  with env QLDTRAFFIC_API_KEY (server only, never in the page or the answer), keeps the special events, closures and notices that
  mention parking inside the city's bounds (city.json `bounds`, copied in QLD_CITIES; v2's area alert polygon left out), trimmed,
  cached 10 minutes at the edge and in the instance, the last good read for 6 hours when the feed fails, an empty list (`fallback`)
  without a key or a read: never an error page, never a line. The page reads it once per 10 minutes for the map and shows one amber
  line on a street the event's road passes within 40 m of, beside it (never only past its ends: a cross street isn't on it), while the
  event is on or starts within 3 days, in Queensland time (UTC+10, no daylight saving); an event over weeks that names its days
  only when one falls in them. Words from the event's own text: "Special event · Fri 18 Dec, 5pm to 11pm · parking restrictions", a
  closure by its impact ("Road closed to all traffic · now until 3pm"), "parking restrictions" only where the event's whole text says
  so (TMR: not in every notice; the function's `restrictions`). Its details are the event's words as written (city-page.mjs marks them
  data-no-i18n, so Brisbane's "Clearway" phrase never rewrites a "No parking" in them), its times, last update, TMR's credit line
  ("QLDTraffic data © State of Queensland (Department of Transport and Main Roads), licensed under Creative Commons Attribution 4.0
  International (CC BY 4.0)", QLDTraffic linked) and the sign line. The about pages credit it, the licence linked (a source's
  `licenseUrl`: city-pages.mjs). Checks: api/_qld-events.test.mjs, lib/qld-events.test.mjs (lib/fixtures/qld-events-v2.json, the
  public events.geojson re-dated in v2's shape), check-city's qld-events block (a fixture answers /api/qld-events).
  Melbourne (public since 2026-12-16 UTC, owner pick "Launch without them": data + licence + gates + Street View = publish, the zones coded
  MP3P left out until the City confirms the code, twice signed "2P METER"; Street View's 13 drawn sides all agree) covers the City of Melbourne's metered kerbs and loading zones where its bay sensors place
  them, and says so (city.json words.rule, covers, cardNote): the City's sign plates (CC BY 4.0 on its own portal: a zone's days, hours and
  code) placed by its in-ground sensors (each a point with its zone; one silent for over 120 days before the newest is left out, its bay may
  be gone) on OpenStreetMap streets (ODbL, segments.json marked). Codes as the dataset's description defines them: MP<n>P metered (the
  shared paid card at the City's fee for the hour and area, $7.30 or $4.20 in the central city, $4.20 or $2.10 outside, none along its
  edge), FP<n>P free, LZ<n> a loading zone; a plain "2P" leaves out whether it is paid (Street View found "2P METER" and "1P METER" typed
  so), left out with PP, SP, DP2P, FP15 and MP3P (melbourne.mjs UNCONFIRMED). A zone whose weekday plates leave a hole, start after 7:30am or end before 6:30pm is left out
  (a clearway or no stopping sign the data doesn't carry fills it: the City's own example). A side metered with a loading zone 7am to 4pm
  on weekdays is the "paid, then no parking" view with its no parking hours a loading zone's (city-page.mjs `loadMix`, only on such a page:
  "Loading zone until" in the other side's row and the hover card, "Loading zone" in its fact); check-city reads it with the loading word
  and fine, and sweep-window-words.test.mjs's car pill test skips a mixed side (its pill is a paid side's, hidden). Holidays: Victoria's, the weekend holiday and its additional day both (the City's day in lieu), r 318 for every plate (all
  name their days); 2027's Grand Final Friday left out until the AFL sets it. No clearways (no open data has them), no `words_au`, `tow:
  'no'`, fine $104 (loading $209). Its clock is AEDT/AEST (melbourne.test.mjs across both changes).
  Darwin (public since 2026-12-16 UTC, owner pick "Fix and recheck": data + licence + gates + Street View = publish; the first pass's 2
  disagreements, a school's Kiss & Go kerb and a stretch signed Zone C over bays typed Zone B, left out with their causes, then 12 of 12
  drawn sides agree) covers the City of Darwin's CBD bays and says so (city.json words.title, covers,
  cardNote): the City's CBD Parking Spaces (CC BY 4.0, the layer its own parking map draws: one outline per bay, its zone) on OpenStreetMap
  streets (ODbL, segments.json marked). Zones A, B and C at the City's Fees and Charges 2026/27 (A $3.30 Mon to Fri 8am to 5pm and $2.00 Sat
  8am to 2pm, 2 hours; B $2.40, 3 hours; C $2.00, $10.00 a day, no longest stay; the PayStay layer's older prices not used), each a use of
  its own so a side changing zone is cut; 1/4P bays the time limit kind at all times (flag 512 | 1, 15 min); loading zones at all times
  (flag 32 | 1024 | 1, the data gives no hours), Perth's words. The PayStay Zones (CC BY 4.0) only leave out the two Zone B polygons paid
  "1530" to "17" (darwin.mjs psHour reads its whole hours and HHMM both) and mark the Zone C polygon priced as Zone B (no price). Holidays:
  the NT's (the additional days in; Christmas Eve's and New Year's Eve's evenings and the Darwin Show Day out), free in every zone (the City:
  "Public holidays are FREE all day"), r 318(3) for signs naming days. No yellow lines or clearways (no data), no `words_au`, `tow: 'no'`,
  fine $40 (NT Traffic Regulations reg 49; loading $50). check-city's en-AU price check takes a price with no longest stay (Zone C).
  Left out after Street View: the paid bays of Lindsay and Smith Streets within 25 m of a school's grounds (OSM amenity=school: drop-off
  hours not in the data; darwin.mjs SCHOOL_STREETS, SCHOOL_M) and the stretches whose City sign-plate asset names another zone than most of
  its bays (plateMismatch, grown along the kerb across 10 m gaps: 4 stretches, 49 bays); the plates' layer (no licence read) is read only to
  leave bays out, never published.
  Casey (public since 2026-12-16 UTC, owner: data + licence + gates + Street View = publish; Street View 11 of 11) covers the City of Casey, all of it (Narre Warren, Berwick, Cranbourne and the
  rest), wherever its data places a sign, and says so (city.json words.title, covers, cardNote): the City's Parking Restriction Zones ("CC BY 3"
  on its own portal: 4,361 kerb lines with free text days and times and a sideroad) in 5 m pieces on OpenStreetMap streets (Brisbane's way;
  ODbL, segments.json marked), on the side where they lie or, near the centreline, the one their sideroad names (a piece whose sideroad
  names the other side is left out): no stopping at any time (signs, yellow edge lines, bus zones: a car can't stop in one, r 183; flag 1 |
  32 | 64), school zones on school days (rules on the list `school` in segments.json `dates`: the Department of Education's government
  school terms less public holidays, casey.mjs TERMS), no stopping hours (flag 32), time limits (the time limit kind), loading zones (Perth's
  words). Its no parking hours read "No stopping" (city.json words_au, Brisbane's way with "Clearway"), so its No Parking signs are left out
  with car parks, accessible bays and permit zones, "When Flags Displayed", bin days, event days and unreadable times. Holidays: Victoria's
  (melbourne.mjs HOLIDAYS), r 318, a sign the data gives as "All Days" kept in force (flag 1). Fines by the Road Safety (General) Regulations
  sch 6: $209, $125 on a yellow line or in a bus zone, a time limit $41 to $104 (the Council's to set). A city with no paid sides gets its
  kinds' own lines (city-page.mjs: disc, no stopping and loading lines no longer need paidAfterpass), and check-city's en-AU block reads a
  city with no meters on its other sides with its own no parking word. See docs/multi-city/casey.md.
  Swedish the same way through lib/i18n-sv.js (city.json `languages: ['sv','en']` + `words_sv`; Stockholm, public since
  2026-12-15): the words of Stockholm's signs and the City (servicetid, servicedag, felparkeringsavgift, flyttas), the 24 hour clock
  as the signs write it ("0–6", "8–16", "kl. 21"), dates day first ("ons 16 dec"), badges as the plates abbreviate ("ONSD"), and a
  window from midnight named by its night, "natten mot ons 16/12, kl. 0–6" (CURB's "Tue night"). Same switch and rule as French
  (curbLang, Swedish unless the browser's first language is English). Its readable pages (/<id>/about, /<id>/n) load the layer too
  (city-pages.mjs `swedishOf`: the city's sentences, words_sv.pages for its sources; a "In English" / "På svenska" link by the
  breadcrumb) and read Swedish as they render. Pages save `lang: 'sv'`; lib/notify-core.js words that watch from COPY_SV with the
  occurrence's whole window ("Krukmakargatan (södra sidan): servicetid i natt kl. 0–6"), "Jag har flyttat bilen" on the web button.
  A season with days (segments.json rule[8], "11-01/05-15": lib/city.js `suspended`) is Stockholm's too. See
  docs/multi-city/stockholm.md.
  Malmö (public since 2026-12-15) speaks the same Swedish in its own word for its rule: city.json `words_sv.terms` (miljöparkering,
  miljöparkeringen, miljöparkeringar, städdag where the layer says servicetid, servicetiden, servicetider, servicedag) goes to the
  layer's startI18n `terms` (city-page.mjs, city-pages.mjs), which puts them in after every rule in the case written (the card's fact
  label takes words_sv.fact, "Städning": "Miljöparkering" runs into the next column), and through
  lib/city-configs.js to a Swedish watch's pushes (lib/notify-core.js `svTermed`). Its ban is once a month on a date ("8-12 Gäller den
  24:e varje månad"), weekends and holidays included: rules on listed dates, one list per day ("d24"), worded on the street pages "8 AM
  to 12 PM on the 24th of every month" (city-hoods.mjs `monthDay`; "8–12 den 24:e varje månad" in Swedish). See docs/multi-city/malmo.md.
  Italian the same way through lib/i18n-it.js (city.json `languages: ['it','en']` + `words_it`; Florence, public since
  2026-12-15): the words of Florence's signs, the Comune and Alia (pulizia strada, divieto di sosta, rimozione, multa, festivi, "lato
  nord-ovest", "Rioni", "tu"), the 24 hour clock as the signs write it ("0–6", "13.30–18.30", "ore 21"), dates day first ("ven 25
  dic", "25/12"), a window from midnight named by its night, "notte tra gio e ven 25/12, ore 0–6", the street pages in the signs' words
  ("2° martedì del mese 13.30–18.30", "venerdì dispari 0–6"), and "Florence" as Firenze (words_it.name). Same switch and rule as French.
  Its readable pages load the layer (city-pages.mjs `italianOf`). Pages save `lang: 'it'`; lib/notify-core.js words that watch from
  COPY_IT ("Via Gino Capponi (lato nord-ovest): pulizia stanotte ore 0–6"), "Ho spostato l'auto" on the web button. A weekday on odd
  or even dates ("venerdì dispari": the Fridays with an odd date, Alia's FAQ and lookup) is a rule on listed dates. A city in Italy
  (region "Italy") takes an address the Italian way in its search ("Via Guelfa 20", "Via Guelfa, 20"), as Spain's does. See
  docs/multi-city/florence.md.
  Danish the same way through lib/i18n-da.js (city.json `languages: ['da','en']` + `words_da`; Copenhagen, public since
  2026-12-15): the words of Copenhagen's signs and the Kommune (betalingsparkering, parkering forbudt, standsning forbudt, beboerlicens,
  P-skive, parkeringsafgift / P-afgift, fjernelse, helligdage, "du"), the 24 hour clock as the signs write it ("7–9", "7.30–8.30",
  "kl. 21"), dates day first ("tirs. 15. dec.", "16/12"), kroner after the amount ("510 kr.", "1.020 kr."; city.json writes "DKK 510"),
  "Ulige side" / "Lige side" as the Kommune's data names the sides, a night from midnight "natten til ons.", and "Copenhagen" as
  København (words_da.name); the paid card's zone lines in words_da.zones. Same switch and rule as French. Its readable pages load the
  layer (city-pages.mjs `danishOf`; their slugs spell æ and ø out, "oesterbro"). Pages save `lang: 'da'`; lib/notify-core.js words that
  watch from COPY_DA and BAN_COPY_DA ("Islevhusvej (ulige side): parkering forbudt kl. 15–18. Flyt bilen inden da."), "Jeg har flyttet
  bilen" on the web button. A paid side that charges around the clock (Copenhagen's four zones; since 2026-12-15 also 716 of
  Amsterdam's paid sides and two of Austin's, in a city with other paid hours too) says "Paid parking / Any time" and "Daily, all
  day" (city-page.mjs; paid-around-the-clock.test.mjs), not "Until 12AM" ("Tot 24:00"). Its 3 hour zones (2,132 sides) are time limit
  sides (the kind above: "Gratis i 3 timer / Til kl. 14", "P-skive · maks. 3 timer"). A city in Denmark takes an address with the
  number last ("Istedgade 20"). See docs/multi-city/copenhagen.md.
  Czech the same way through lib/i18n-cs.js (city.json `languages: ['cs','en']` + `words_cs`; Prague, public from its launch commit, prepared 2026-12-18):
  the words of Prague's signs, TSK and the City (blokové čištění, zákaz zastavení, zákaz stání, odtah, pokuta, zóny placeného stání,
  modrá / fialová / oranžová zóna, svátky), formal "vy" and never a gendered past tense ("Auto je přeparkované"), the 24 hour clock as
  TSK writes it ("8:00–15:00"), dates day first ("út 7. 4."), Czech plurals ("za 2 hodiny", "za 5 dní"), koruny after the amount
  ("1 500 Kč"; city.json writes "CZK 1,500"), and "Prague" as Praha (words_cs.name; its genitive words_cs.nameGen, "mapa Prahy"). Same
  switch and rule as French. Its readable pages load the layer (city-pages.mjs `czechOf`). Pages save `lang: 'cs'`; lib/notify-core.js
  words that watch from COPY_CS and BAN_COPY_CS, "Auto je přeparkované" on the web button. A city in the Czech Republic takes an
  address with the number last ("Vinohradská 12"). Prague: TSK's block cleaning (LUK, on listed dates, 8 to 15, both sides) and the
  paid zones (Golemio's TSK sections and tariffs) on OpenStreetMap streets (ODbL, segments.json marked), each zone on the side its
  sections' bays lie (a section's outline is its share of the whole street, no curb: Street View, 18 December 2026). Most of its paid
  hours run on past midnight (Praha 1's blue zone 8:00 to 6:00, Praha 5 Sunday 20:00 to Friday 20:00), so on a page with such sides
  the paid head follows the windows that meet, "Until Fri 8PM" / "Do pátku 20:00", never the day's "Until 12AM", and the card says a
  whole day "all day" (city-page.mjs `paidRunEnd`). See docs/multi-city/prague.md. Paid windows that meet within a day, where the
  price or the longest stay changes (Melbourne, Brisbane, Sydney, Brussels), read the same way: "Until 10pm", and under the price
  "From 7pm · $4.20 an hour · 2 hours max" (`paidDay`); until 29 December 2026 the head stopped at the change, "Until 7pm".
  Dutch the same way through lib/i18n-nl.js (city.json `languages: ['nl','en']`, Gent's `['nl-BE','en']`, + `words_nl`; Amsterdam,
  Den Haag and Gent, public since 2026-12-15): the 24 hour clock ("9:00–19:00", an end at midnight "24:00"), dates day first ("di 15
  dec"), euros with a no-break space and a decimal comma ("€ 6,98 per uur"), "betaald parkeren", "parkeerverbod", "alleen
  vergunninghouders", "je"; Gent's page in Belgium's words (`{be:true}`: "betalend parkeren", "ma t.e.m. za", "alleen bewoners",
  "wagen") and a city's own word for its neighborhoods (`words_nl.hood`: Den Haag's "wijk"). Same switch and rule as French. Its
  readable pages load the layer (city-pages.mjs `dutchLayer`). Pages save `lang: 'nl'`; lib/notify-core.js words that watch from
  COPY_NL and BAN_COPY_NL ("Parkeerverbod vanaf 9:00 morgen"; Belgium's "Verplaats je wagen" for a city whose region is Belgium).
  The three are built from each City's bays (scripts/cities/dutch-curbs.mjs: a side takes the rule of most of its bays, quarter hour
  by quarter hour) on the countries' own road files (NWB, Gent's segments), never OpenStreetMap; their prices fill the shared paid
  card. A side for permit holders at every hour (seven all-day rules flagged 1 | 32 | 256: Gent's residents' streets) is its own
  kind on a page that has one ("Permit holders only" / "Any time", city-page.mjs `permitKind`), not "No parking". Gent's live
  temporary parking bans show on a street's card where SF's tow line goes (lib/gent-bans.js, lib/tow.js's names; city.json
  `suspensions.script`). See docs/multi-city/amsterdam.md, den-haag.md and gent.md.
  Rotterdam and Utrecht (built 2026-12-18; public since 2027-01-01, the owner's pick of 2026-12-18: "Yes, on January 1", parking kerbs
  only) are a zone fill (scripts/cities/dutch-zones.mjs): neither City publishes its bays
  with their rules, so a side takes the hours and price of the RDW paid area (area managers 599 and 344) its parking kerb lies in,
  drawn only where Rijkswaterstaat's Wegkenmerkendatabase parkeervlakken (CC0: the BGT's parking surfaces along each side of every
  NWB segment) puts parking along it, by the 40% rule; a kerb outside every paid area stays blank, never free. Paid sides only (flag
  128; Utrecht's 129: no holiday exception), a day or evening card left out; the card's zone line says Rotterdam's Stop & Shop first
  half hour and Utrecht's zone (A1, A2, BC). The stretch of a weekly market (each City's market decree, typed in rotterdam.mjs and
  utrecht.mjs MARKETS with its square or street and the City's address, and in `kerbs` the square's kerbs that bear another street's
  name, from their signs; dutch-zones.mjs `marketOf`) is left out, never drawn: Breedstraat's sign in Utrecht bans parking there Friday
  7 PM to Saturday 4 PM, with towing, the Visserijplein's in Rotterdam Thursday and Saturday 5 to 19, hours the register prices as paid.
  Built `--as-of 2027-01-01` (the 2027 prices, Utrecht's new Sunday hours, Rotterdam's 2027 holiday list), rebuilt from the register
  of 2026-12-29 for the launch. See docs/multi-city/rotterdam.md and utrecht.md.
  Brussels (public 2026-12-15) speaks three languages (city.json `languages: ['fr-BE', 'nl-BE', 'en']`, `words_fr` + `words_nl`):
  its French is France's (`dialect: 'fr-FR'`) with Belgian words only where its signs differ, as the city's phrases
  (scripts/cities/brussels-words.mjs: "riverains", "redevance forfaitaire", Belgium's holidays), and its Dutch Gent's Belgian words.
  The page shows the language kept in curbLang, else Dutch when the browser's first language is Dutch, English when it is English,
  French otherwise (`window.CURB_LANG`, set in the head); the ⓘ menu offers the other two (city-page.mjs `threeLangs`), a save
  carries 'fr' or 'nl' and its pushes come in it. Its readable pages are English. parking.brussels's spaces and rule table (CC BY
  4.0) on OpenStreetMap streets (ODbL, segments.json marked), a paid side's rules cut where its price changes; its blue zones (3,717
  sides) time limit sides (the kind above; the City of Brussels's 9 to 19, its regulation's, where the table says 9 to 21: brussels.mjs
  `OWN_HOURS`), its 30 and 60 minute and shop & go spaces left out (no hours in the data). See docs/multi-city/brussels.md.
  Portuguese the same way through lib/i18n-pt.js (city.json `languages: ['pt-PT','en']` + `words_pt`; Lisbon, public since
  2026-12-15), in dialects: Portugal's (`'pt-PT'`, the base tables) and Brazil's (`'pt-BR'`: São Paulo; EXACT_BR, ATTR_BR and the BR
  word swaps over the base tables, below), city-page.mjs starting the layer with `{dialect, hood}` and configs.mjs writing the config's `dialect`. The third
  person EMEL and the phones write in ("Toque", "Mude o carro", "o seu carro"; never "tu" nor a spelled out "você"),
  "estacionamento", "lugar", "troço" for a block, "Só residentes" for a permit side (EMEL's "exclusivo a residentes com dístico da
  zona"), "coima", "rebocado", the 24 hour clock as the signs write it ("9h–19h", "até à 1h"), dates day first ("ter. 15 dez."),
  euros after the amount ("0,85 €/hora"), the paid card's "Tarifa verde · zona 007". Same switch and rule as French; its readable
  pages load the layer (city-pages.mjs `portugueseOf`, a "Em português" / "In English" link, their title and description read
  too). Pages save `lang: 'pt'` (city-page.mjs's Portuguese edits; `<html lang>` is the dialect); lib/notify-core.js words that
  watch from COPY_PT by the city's dialect (PT_DIALECTS: a city in another Portuguese dialect fails notify-core-pt.test.mjs until
  its copy is written), "Já mudei o carro" on the web button. Lisbon: EMEL's paid and residents' lines (CC BY-SA) on OpenStreetMap
  streets (ODbL, segments.json marked), its four tariffs' August 2026 prices in the shared paid card (a test fails from 1 February
  2027 until they are read again), the curbs paid by day and residents' at night in the "paid, then residents only" view (the
  residents' every night, weekends and holidays included, free by day on weekends and holidays, as the signs read), the ZAAC left out. A side
  whose lines cover under 60% of its curb is drawn only along them (scripts/cities/lisbon.mjs `sideSpans`): its block is cut into
  pieces, ids `<block>.1`, `.2`, each carrying the sides drawn along it (one side draws on the centerline, the page's way). See
  docs/multi-city/lisbon.md.
  German the same way through lib/i18n-de.js (city.json `languages` + `words_de`), in three dialects over one set of tables:
  Switzerland's (`'de-CH'`, the base: "parkieren", "Busse", ss for ß; Basel, on its own branch), Germany's (`'de'`) and Austria's
  (`'de-AT'`, Vienna: Germany's spelling, then the AT tables: "Kurzparkzone" for a paid side, "Parkpickerl", "Anrainerparkplätze",
  "Ladezone", "Halte- und Parkverbot", "Strafe", "Organstrafverfügung", "Jänner", "Christtag", „…“, "18.30 Uhr", "€ 3,40", and "Sie", as
  the City's pages, its HANDYPARKEN app and WienMobil say it: AT_SIE turns the tables' "du" formal). Austria's words live only in the AT
  tables, so the Swiss and German words never change (lib/i18n-de.test.mjs pins them, and reads every fixed string for a "du" left in
  Austria's). Pages save `lang: 'de'`; lib/notify-core.js words a German watch by its city's `dialect` (configs.mjs, de-CH or de-AT, "Sie"
  through ATDE_WORDS; else Germany's). Vienna (built 2026-12-18; public with the launch commit prepared that day, on the owner's go): a
  zone fill on the City's own
  data, all CC BY 4.0 ("Datenquelle: Stadt Wien – data.wien.gv.at"): the City's street graph, its multi-purpose map's parking surfaces
  (a side is drawn where they cover 40% of it, so main roads stay blank, and only along them where they cover under 60%, Lisbon's
  sideSpans: Street View found motorbike parking and a hotel's front on sides drawn whole), the short-stay zone's hours (Monday to Friday 9 to 22, 2
  hours, €3.40, werktags: holidays off), and the City's own lines cutting a block where they apply (shopping streets' hours, loading
  zones' windows with the zone's paid hours around them, residents' spots at every hour); the card names the Parkpickerl that parks free
  there. See docs/multi-city/vienna.md.
  Brazil's Portuguese (`'pt-BR'`, 2026-12-18) is CET's: its imperatives with "você" where a pronoun is needed ("Avisamos você", never
  "Avisamo-lo") and a possessive without its article ("seu carro"), "vaga", "quadra" (CET's "face de quadra"), "placa" (a "sinal" is a
  traffic light in Brazil), "multa", "guinchado", "Tire o carro", tela, compartilhar, baixar, "o app", "Ajustes", "a Prefeitura", reais as
  "R$ 6,95" (lib/i18n-pt.js REAIS; city.json writes "R$195.23"), counts as "3.578", "1º de janeiro", "Grátis até", "até a 1h" and a
  day's end "até às 24h" (the verdict's "ATÉ À MEIA-NOITE" broke at 390 px), São Paulo's districts with their articles ("no Tatuapé",
  "na Sé": SP_ART), the iPhone's "Adicionar à Tela de Início"; whole strings in EXACT_BR and
  ATTR_BR, the words in BR (applied after the base rules, their articles changing with them: o troço → a quadra, o lugar → a vaga, o
  sinal → a placa, a app → o app). Pushes from COPY_PT['pt-BR'] (and BAN_COPY_PT_BR, Brazil's timer and "I moved my car" words:
  "⏱ Seu tempo está acabando", "Vaga liberada"), "Já tirei o carro" on the web button. Portugal's words never change: none of it runs on a
  'pt-PT' page or watch. sweep-window-words.test.mjs fails a Brazilian page on Portugal's words too. São Paulo (built 2026-12-18,
  public since 2026-12-19 after three Street View rechecks; /cities draws it on a South America picture of its own, hub-map.mjs PICTURES, while
  the maps zoomed out keep the Americas' outlines): the City's Zona Azul layer on GeoSampa (CC BY-SA
  4.0, source CET, credited "GeoSampa / Prefeitura de São Paulo") on OpenStreetMap streets (ODbL, segments.json marked for both), each
  line on the street its own name gives (scripts/cities/sao-paulo.mjs lineStreet: the cadastre's spellings, "IV" and "Quarto" as 4, a
  letter apart; never another street, but a square's lines, named for a square or park of GeoSampa's registers, go on the named street
  that fronts the square, on the square's side only: squareOf, squareSide), each side placed by its parity: a block's odd side from
  GeoSampa's lots and their door numbers (lote_cidadao: lotSide), else its odd and even lines' offsets (oddSide), its street's next
  blocks (streetSide), its pieces off the line; a line the City's parity contradicts goes on the curb it lies on, 4 m or more from the
  street's middle (trustLines: Rua Silva Bueno's east curb), nearer it is left out, and a median's line says its side only 2 m off the
  line. A side is drawn along its lines (zaSpans), less the mid-block crosswalks, taxi ranks, bus stops (10 m either side of the
  stop, CTB art. 181, XIII: stopCut; one whose own name says there is none left out, NO_STOP) and bike share stations on its curb
  (OpenStreetMap) and GeoSampa's loading, charter bus and motorcycle bays (vaga_especial), each bay where its address puts it, not its
  point (about 20 m off): its door's lot's front (lotFront), else where its number falls between its street's lots of its parity
  (doorT, São Paulo's metric numbering), else its point within 10 m of that lot, else left out; a line's end run less than 30 m past a
  crosswalk, a taxi rank, a bus stop or a bike station ending there, and a line whose own place ends its stretch at a door ("DO N 592 ATE R
  JACQUES FELIX": stretchEnds) ending at that door's lot when it runs 5 to 20 m, and less than half its length, past it. GeoSampa's
  bike bays (BK) are left out (their addresses misplace them) and it has no taxi layer. The CAD at R$ 6,95 an hour, 2 hours at most (4
  by the Ibirapuera and Aclimação parks, 6 at Praça Charles Miller: the paid card's `parque` and `pacaembu`), holidays stopping every
  window but the lines' own holiday hours (rules on the list
  `hol`, flag 128 | 1: the City's holiday notices list exactly those places), the fine R$ 195,23 (CTB art. 181, XVII). The Theatro
  Municipal's night Zona Azul (18 to 2, no parking at every other hour) and a right-hand bus lane's hours along a side (GeoSampa's
  faixa_onibus, no parking on the curb right of its traffic, flag 32, a holiday stopping them; never a window meeting the side's paid
  hours) are the "paid, then no parking" view, their fine R$ 130,16 (kindFines.ban). Outside a side's rules its plate rules (owner pick
  2026-12-19, "Follow the plate": city.json `followSign`, city-page.mjs's followSign edits, only on a page with it): never free nor "Park
  until", but "Outside the paid hours" / "Posted sign" in gray ("Fora do horário pago" / "Siga a placa", lib/i18n-pt.js EXACT_BR), no
  countdown in green and no alert for those hours, the other side's row and fact, the hover card, the line on the street and citywide
  and the legend the same; the street pages "other hours: follow the posted sign" ("outras horas: siga a placa", city-hoods.mjs); checks
  in follow-sign.test.mjs and check-city's posted sign block. Its share card's sign in Geneva's cerulean (city.json og.sign; owner pick
  2026-12-18, "Zona Azul blue"). See docs/multi-city/sao-paulo.md.
  A side inside its window reads in the page's language wherever it shows (2026-12-15, after French pages said "RESTRICTED / SWEEPING
  NOW"): the verdict, the facts and schedule line, the other side's row, the hover card, the car pill and its label, the alerts toast
  and the watch's pushes. sweep-window-words.test.mjs runs every language page (and Buenos Aires's and Brazil's dialects) in a VM, draws
  a day and a night sweep and the city's no parking or permit hours inside their windows, lets the layer translate them and fails on
  the window's English. On any page whose city has no parking rules (flag 32; English ones too, since 2026-12-15: Austin, Chicago,
  Toronto), the car pill says the rule the car is under while it is on ("No parking now", "Permit holders only now"; city-page.mjs),
  never "Sweeping now"; the verdict, facts and hover card already did. The card's OTHER SIDE fact while the rule across the street is
  on reads "now", in red, as the car pill counts it (index.html `_otherOn`; until 2026-12-26 it read the window's start, a Paris delivery
  bay's "lun. 7 h" at Monday 6 PM), in French "en cours" (lib/i18n-fr.js FACT_VALUE: "maintenant" ran past a quarter of the card at 390
  px); other-side-now.test.mjs reads it on every city's page.
  A city whose city.json has `winter` (Madison's alternate side parking, rules flagged 4 on date lists stored once in
  segments.json `dates`; the modes below: tonight's side, declared, per night, weekly and its daily kind) also gets lib/winter-ui.js (design A,
  "tonight's side", owner pick 2026-10-18): winter rules apply
  only while `data/<id>/winter.json` says the City enforces them (lib/city.js `suspended`; the page reads the file before
  drawing, the alert sender at start, vercel.json includeFiles). Waiting: dashed sides, a "Not in effect yet" plate, alerts
  can be on early (the sender holds them: lib/notify-core.js `winterPlan`). On: the plate names tonight's side, closed side
  red, open side green; one "starts tonight" push per switch-on, then the 9 PM push of each night the side closes. Flip it
  with `node scripts/cities/winter.mjs madison on --reason "…"` and push; .github/workflows/winter-watch.yml emails the owner
  when the City's news mentions a snow emergency or plowing (it never flips it). See docs/multi-city/madison.md.
  Milwaukee uses the same view all year (owner pick 2026-10-19): `winter.night: 'evening'` (the evening's date names the
  side), `permit: true`, flag 8 for its winter ban on both sides of bus routes, free Sunday and holiday mornings (absent from
  the lists), `words.what: 'night parking'` (title, words, no day chips), switch always on. See docs/multi-city/milwaukee.md.
  Toronto (owner pick 2026-10-20: the snow route ban follows the City's announcements) has `winter.declared` (start 0, end 24):
  its snow routes close both sides all day on the days the switch is on (`node scripts/cities/winter.mjs toronto on --reason
  "…"`, off with `waiting` when the City ends it); dashed while waiting, red both sides while declared, the plate says which;
  one push when it turns on (lib/notify-core.js `winterPlan`, declared branch), none while it lasts. The former North York's
  2 to 6 AM ban (December to March) is seven weekly rules flagged 32 (a no parking rule, not a sweep: the night push and the
  sheet say "no parking"). Chicago's winter overnight ban is flagged 32 too (2026-12-01, scripts/cities/chicago.mjs WINTER_FLAGS
  35): on a page without a winter view, index.html `isBanRow` words it "No parking" in the verdict during it, the facts, the
  schedule line ("no parking every night, December to March"), the other side's badge and the hover card, and city-page.mjs keeps
  flag 32 in its alerts (the welcome key says "no parking soon" only where every rule is one, Toronto). winter-watch.yml also reads toronto.ca/news every 30 minutes, November to April, and emails when a
  release declares or ends a Major Snowstorm Condition. See docs/multi-city/toronto.md.
  Calgary and Winnipeg (previews, 2026-11-30) use the same declared view. Calgary emails, like Toronto: winter-watch.yml reads
  the status card on calgary.ca/snow and the newsroom RSS every 30 minutes, October to May, and emails when a snow route
  parking ban is declared or lifted (the card once per change, memory.card in the cache); the switch is flipped by hand.
  Its downtown and business area routes close only 9 PM to 6 AM during a ban (owner pick 2026-12-01): their rule is
  [-1, 21, 6, ...], and a declared rule whose hours differ from winter.start/end keeps them on the map, sheet, card, calendar and
  push (lib/winter-ui.js `ownHours`; winter.span words the plate). Toronto's and Winnipeg's rules carry their city's window.
  Winnipeg switches itself: .github/workflows/winter-switch.yml (scripts/cities/winter-switch.mjs, `contents: write`) reads
  the City's Snow Parking Bans (mfzv-893p) every 30 minutes, November to April, and when `switchFromBans()` differs from
  data/winnipeg/winter.json, writes it, commits and pushes to main (never forced; one rebase on a race, else an email), and
  emails the owner. A hand flip is undone on its next run: disable the workflow to hold it. Residential and extended bans are
  only emailed (their shifts need a rebuild). See docs/multi-city/calgary.md and winnipeg.md.
  Edmonton (public since 2026-12-08) uses the declared view for its Phase 1 parking ban (major roads and bus routes), in its own
  words (city.json winter.route / routes / event: "Phase 1 road"). Its switch flips itself, like Winnipeg's (owner pick 2026-12-08,
  "Flip it automatically"): winter-switch.yml runs scripts/cities/winter-switch.mjs edmonton (`edmontonDecide`) every 30 minutes,
  November to April, on the status line of its seasonal parking ban page and the City's Media Releases open data (r9z6-7mh8): on
  from the day a Phase 1 ban takes effect (the page, or a release announcing it), off when the page says no ban (or a Phase 1 end
  release has come while the page shows Phase 2 or can't be read); Phase 2 releases are only emailed. See docs/multi-city/edmonton.md.
  Ottawa, Sherbrooke and Trois-Rivières (built 2026-12-08, owner pick "Edmonton now, then night bans"; public the same day) are per night: the
  City calls each night, so city.json `winter.nightly` (`default` 'on' or 'off', `decides` the hour of the call, `zones`,
  `windows`, and the plate's sentences `call`, `none`, `why`, `lifted`, `offDays`, in French in words_fr.winter.nightly) and
  data/<id>/winter.json's `nights`: { "<date>": { state: on | lifted | pending, zones?, windows?, words?, at?, hand? } }. A night
  is named by the local date its window starts on (the morning's for Sherbrooke's midnight to 7 AM and Trois-Rivières's 1 to
  7 AM, the evening's for Ottawa's 7 PM to 7 AM). No entry takes `default` (Sherbrooke's bylaw bans every night unless lifted);
  pending counts as on; `zones` and `windows` narrow a night to the rules of those zones (a block's `z`, row.zone) or hours
  (lib/city.js nightApplies, through suspended). The page: amber before a window that applies, red during it, dashed when
  nothing applies tonight, the plate in the City's terms (lib/winter-ui.js, its per night branch: the same plate, cards and
  pills), French in lib/i18n-fr.js (WINTER, only inside the plate and cards). The push: one per night the City calls on for the
  watched street, after the call and before the window, with that night's hours, zone and the City's words (Ottawa's post);
  none for a night lifted, not declared or pending; de-duped per night (lib/notify-core.js nightlyPlan). The City's calls:
  api/winter-refresh.js (Vercel Cron every 15 minutes, November to April) reads each source once (Sherbrooke's
  get-night-parking-state JSON, Ottawa's posts through Bluesky's public API, Trois-Rivières's "Dernières fermetures" box:
  lib/winter-sources.js), keeps the nights in Upstash (curb:winter) and each city's outcome and failures in a row in
  curb:cron `winter` (in ?status=1); a fetch or answer that fails keeps the last good nights. The page reads /api/winter?city=
  (store over file, a minute at the edge, the file when it fails) and again every 5 minutes; the sender reads the store at the
  start of a run (api/_winter.js freshenPlaces: 1.5 s at most, never throws). By hand, winning once deployed:
  `node scripts/cities/winter.mjs <id> night <date> on|lifted|pending|clear [--zones A,C] [--window overnight]`, `paused`,
  `resume`. winter-watch.yml emails the owner when the refresh stops or a City's source goes unread for an hour, and when it's
  back (scripts/cities/winter-refresh-check.mjs, reading ?status=1 with CRON_SECRET; never the monitor's public issues: owner pick
  2026-12-08). See docs/multi-city/ottawa.md, sherbrooke.md and trois-rivieres.md.
  Duluth (public 2026-12-14, owner pick "Weekly view") is weekly, all year: the City's calendar names each Monday to Sunday week ODD or
  EVEN, park on that side; Sunday 4 to 8 PM both sides are legal (the changeover), and from 8 PM the other side is closed until 4 PM
  the next Sunday (City Code Sec. 33-97.8). city.json `winter.weekly` = { from: 16, to: 20, alert: 15, odd, even }: the changeover, the
  alert's hour and the switches, the Sundays an ODD or EVEN week begins on (the City's rows typed in scripts/cities/duluth.mjs CALENDAR
  with the source; its test fails a month before they run out). A side has one rule, [-1, 20, 24, 0, 0, 7, "even"] on the odd side,
  naming the weeks it is closed; its window is each closing's first evening, where alerts and the calendar arm, and the week comes
  from the mode. lib/city.js `weekAt` (the week, the changeover, before or over the calendar), `weekSide` (a side's closing under way
  and its next), `weekClosing`, `weekOf` and `winterPark` read the lists, never a date's parity. The page (lib/winter-ui.js, its
  weekly branch): the plate "This week: park on the even side" / "Switch Sun Dec 20, 4 to 8 PM", in the changeover "Either side until
  8 PM" / "From 8 PM: park on the odd side"; a side closed this week red, "No parking until Sun 4 PM", the open one green, "Park until
  Sun 8 PM", and in the changeover the side that closes at 8 PM amber, "Move by 8 PM tonight"; the legend's "Park here this week";
  quiet lines in the citywide view; the facts (this week's side, the switch, the fine, the other side), the cards, the hover card and
  its color, the car pill, the alerts toast and panel, the calendar and the Share texts (city-page.mjs's weekly edits, which leave
  every other city's page as it was). The push (lib/notify-core.js `weeklyPlan`): one a week for a watched side, the Sunday it closes,
  from 3 PM until 5 minutes before the 8 PM switch ("Switch to the odd side by 8 PM tonight" / "E 5th St, even side: no parking from
  8 PM tonight to Sun Dec 27, 4 PM."), key `winter` (no "I moved my car"), de-duped by the closing's start; none on the other days,
  while the side stays closed or while the switch (data/duluth/winter.json, on) is off. English only. A city that joins the mode is
  reviewed first and listed in lib/notify-core.test.mjs `WEEKLY`. Checks: lib/city.test.mjs, lib/winter-ui.test.mjs,
  lib/notify-core.test.mjs, scripts/check-city.mjs (a Wednesday and the Sunday changeover). See docs/multi-city/duluth.md.
  Syracuse (public 2026-12-14, owner pick "the daily view") is the weekly mode's daily kind, all year: on signed streets a side closes
  24 hours at a time from 6 PM (City Code Sec. 15-318(a)(2)): from 6 PM on an odd date to 6 PM the next day park on the odd side, from
  6 PM on an even date on the even side; the 31st and the 1st, both odd, keep the even side closed 48 hours. city.json `winter.daily` =
  { at: 18, alert: 17, season: 'November 1 to April 1' } (the switch, the alert's hour, a sign's dates in words) beside winter.from/to.
  lib/city.js `cycleOf` makes it the same model as Duluth's weeks (`weekly`, kind 'day': a switch on every date, its side the date's
  parity, no changeover, `next` the day after), so weekAt, weekSide, weekClosing, weekOf and winterPark serve both; weekSide (with
  `weekRun`) reads closings that meet (the 31st, then the 1st) as one. A side has one rule, [-1, 18, 24, 0, 0, 7, "even"] on the odd
  side; the 20 blocks whose tickets show a sign's "NOVEMBER 1ST TO APRIL 1ST" name "winterEven"/"winterOdd" (the periods from 6 PM
  Oct 31 to the one from 6 PM Apr 1). The page (the weekly branch, `DAILY`): the plate "SYRACUSE · ODD/EVEN PARKING" / "Today until
  6 PM: park on the odd side" / "From 6 PM: the even side" ("Until 6 PM tomorrow" from 6 PM, "Until Sat 6 PM" from the 31st), the
  open side green "Park until 6 PM", the closed one red "No parking until 6 PM", never amber; a seasonal side says its dates and that
  the posted sign wins, and the Share text says "as posted". The push (`weeklyPlan`, the same plan): one at 5 PM the day a watched side
  closes, "Switch to the even side by 6 PM" / "Lancaster Ave, odd side: no parking from 6 PM today to 6 PM tomorrow." ("to Sat Jan 2,
  6 PM" on the 31st); none the 1st after the 31st, the side closed already (also for a watch saved that day). The switch
  (data/syracuse/winter.json) is on. Checks: the same tests, scripts/check-city.mjs (an odd and an even date, the 6 PM switch, the
  31st). See docs/multi-city/syracuse.md.
  Another pattern is one more kind in lib/city.js `cycleOf`: its `switches` ({ iso, park }: each date a period begins, at its own
  hours, and the side it allows; 'odd' or 'even', or a label of its own where that differs by block, never null: `weekOf` gates the
  plate and the push) and `next(iso)` (the switch that ends it); its words go in a branch beside `DAILY` in lib/winter-ui.js and in
  lib/notify-core.js `weekCtx`, and a side's rule names the switches its closings begin on, as now.
  Buffalo (alternate parking, owner pick 2026-12-14 "the half-week view"; its bus route night ban is unchanged beside it) is the
  third kind, 'half': city.json `winter.semiweekly` = { at: 18, alert: 17, days: [1, 4] } beside winter.from/to: a period from 6 PM
  on each Monday and Thursday to the next of them, no changeover; which side closes from Monday differs by block (read from the
  City's tickets, scripts/cities/buffalo-alternate.mjs), so a period's `park` is its label ("mon-thu", "thu-mon") and a side's rule,
  [-1, 18, 24, 0, 0, 5, "mon"] or "thu" (no tow flag), names the Mondays or the Thursdays its closings begin on (segments.json
  `dates`). The page (the weekly branch, `HALF`): the plate "BUFFALO · ALTERNATE PARKING" / "Sides switch Mon and Thu at 6 PM" /
  "Next switch: Thu 6 PM"; the closed side red "No parking until Thu 6 PM", the open one green "Park until Thu 6 PM", never amber;
  the legend keeps the page's words (the bus route sides share it); city.json words.winterAfterpass ("Side read from the City's
  tickets. The sign on your block wins.") is the line under an alternate side's facts, words.afterpass the bus route side's
  (city-page.mjs). A side with both rules (Berkshire Ave: scripts/cities/buffalo.mjs puts the alternate rules on the bus blocks they
  run along): the map ranks each rule and keeps the stricter color; the sheet keeps the page's own verdict and line (the night
  ban's) while the side is open and the ban comes first, with the alternate line under them, else the alternate verdict with both
  lines. The push (`weeklyPlan`): one at 5 PM the Monday or Thursday a watched side closes, "Switch sides by 6 PM tonight" /
  "Lafayette Ave, north side: no parking from 6 PM tonight to Thu Dec 17, 6 PM."; a bus route watch keeps its 9 PM push. The switch
  (data/buffalo/winter.json) is on. Checks: the same tests, scripts/check-city.mjs (a Tuesday, the Thursday 6 PM switch, a side with
  both rules). See docs/multi-city/buffalo.md.
  Montréal's snow loading (Info-Neige, owner pick 2026-12-10 "Preview map + alerts"; CC BY 4.0, credit "Ville de Montréal") is a
  PREVIEW at /montreal?neige=1 (localStorage curbNeige; ?neige=0 forgets it): montreal.html carries a dormant loader and two
  hooks (city-page.mjs, when data/<id>/snow.json exists) that do nothing without lib/snow-core.js + lib/snow-ui.js. Geometry:
  data/montreal/snow.json (scripts/cities/montreal-snow.mjs, the season's static Géobase double). States: api/_snow.js
  refreshSnow after the night bans in api/winter-refresh.js (env INFO_NEIGE_KEY; Upstash curb:snow; curb:cron `snow`), read by
  /api/snow?city=montreal and the sender (freshenSnow, snowEntry: nothing older than 2 hours). Pushes: lib/notify-core.js
  snowPlan, for watches whose spot carries `snow` (the side's COTE_RUE_ID, api/_spot.js). See docs/multi-city/montreal.md.
- README.md — human-facing run/deploy notes.

## Run / deploy
- Local: just open index.html, or `npm run dev` (http://localhost:3077, never 3000) for a localhost origin (better for
  geolocation testing).
- Deploy (static): `vercel` from this folder (zero config), or any static host.

## Roadmap — likely next task: push notifications
The calendar reminder (＋Reminder button → .ics with a 30-min VALARM) already covers
~90% of "remind me before sweeping" with zero backend. True push is the open item:
- Needs deployment + a service worker + Web Push (VAPID) subscription, and a tiny
  backend/cron (e.g. Vercel cron or Cloudflare Worker) to fire notifications at
  sweep-time minus N.
- iOS gotcha: Web Push only works when the site is installed to the Home Screen as a
  PWA (needs a manifest + service worker). Plan for an "Add to Home Screen" prompt.
- Persist the user's saved spot/schedule (localStorage is fine post-deploy; note it
  is intentionally NOT used in the in-chat artifact version).

## Option B layout (owner, 2026-11-09: "ok lets ship it") — supersedes the corner layout, the day row and the sheet order below
Designed on the "CURB mobile layout" canvas (rows B and "B · every case"). Every element id and handler kept; markup moves, styles change.
- **Search pill** (`.barrow`): logo, a light gray magnifier, `#q`, `#locate` (no border), a divider, `#infoBtn` as three plain lines (no circle,
  owner: "can the hamburger menu not be in a circle"). Focus rings sit on the whole pill.
- **Bottom bar** (`#mapbar`): the curb legend (`.legend2`, moved in at load by `initMapBar`; its " · within 24h" words are `.lsx`, hidden there),
  `#dayBtn` "Any day ▾" and `#barDate` (today, the weather, "Tap a curb for its rules"). The day row (`.dayrow`: the date chip + the day chips) is
  moved into `#dayMenu`, a popover over the button; `setDayFilter` names the lens on the button. Moved at load so the city/Boston generators
  still find the markup where it was (the winter plate edit needs the day row to end `.top`). Its height feeds `--barH` (layers, toast,
  attribution sit above it). Desktop: the bar floats bottom-left; the sheet covers it while open. Zoomed out to the pins (z9 and below,
  PIN_ZOOM) the bar is hidden on every map page and its day menu closed (chromeAtZoom; owner, 2026-12-16: "this should be shown when zoom
  in, no need for it right when zoom out"), back from z10; while hidden `--barH` is the safe area's inset alone, so the right-hand stack,
  the toast and the attribution come down to the screen's edge.
- **Right-hand stack** (phones): `.layers` holds `#carBtn` (only with a car on the map; flies to it) over a round icon-only `#layersBtn`; the
  panel opens upward. No +/- on phones (pinch). Desktop keeps the layers top-right and the zoom bottom-right. `#layersBtn` is hidden
  zoomed out to the pins (z9 and below, PIN_ZOOM; chromeAtZoom closes the panel too) and back from z10 (owner, 2026-12-16).
- **Car pill** (`#carPill`, under the search): "YOUR CAR" (or "THE CAR" from a shared link) · "Move by <head>" · the countdown, plus a second
  row with the wheels move on a graded block. Reads the car side's rows (SF's `carRows` now selects the schedule; the city pages' rows carry
  it) into `CARINFO`; `updateCarPill` runs after `drawCar` and every minute. A tap opens the car's side.
- **Block card** (`openSheet`): `.peek` = verdict (46px) · the block with the meter chip · the permit chips · holiday card · hill strip ·
  `.facts` (SWEEPS · IN or ENDS IN · TICKETS, else the city's FINE from CITY_CONFIGS · OTHER SIDE; a fact CURB lacks drops out) · the
  afterpass line (a red strip while `.verdict.now`) · Sweep alerts + Calendar (no longer sticky). Then labelled sections (`.secl`): On this
  hill, When tickets land, The sweeper, Schedule (`.asched` + holiday row + other sides), the car row, Alert style, notes. The phone peek is
  measured (`sizePeek`, a ResizeObserver on `#peekBox`: verdict to buttons, clamped; it ends `PEEK_GAP` 24 px under the buttons on every
  phone, never the sheet's own bottom padding, which carries the iPhone app's home indicator: owner, 2026-11-09), `.tall` stays 84dvh. One Share in the header opens
  `#shareChoice` (Share this block / Share where I parked); `#centerBtn` is hidden on phones. The first-sheet tip moves to the top while a
  card is open. Snippets the generators match (the afterpass line, `${aSched}\n    ${_holRow}`, the chips div, the meter/permit loads, the
  data notes, the calendar button) are byte-for-byte unchanged: rerun both generators after any template edit.
- **Copy**: no widows (`text-wrap:pretty` on sheet text and the bar, non-breaking spaces before the last word of fixed lines).

## UI features added 2026-06-09 (constraints — don't regress)
- **Basemap style**: Google tiles are styled with `MAP_STYLE` ("Parchment Draft" from
  styledmap.com, passed via createSession `styles`). Roads are deliberately neutral
  near-paper (#f6f1e6/#d8d2c4), NOT the theme's orange-tan — the amber "soon" curb lines
  must keep ~3:1 contrast against the road fill. CARTO fallback stays unstyled.
- **Desktop layout** (`@media min-width:768px`): the bottom sheet docks as a floating
  card bottom-left; top search cluster capped at 480px; zoom control moves bottomright
  (tracked live via `mqDesktop` change listener, not a one-time check).
- **Hover previews**: curb polylines bind a sticky Leaflet tooltip (`previewHtml`) on
  hover-capable pointers only (`CAN_HOVER`). The "sweeps DAY h–h" line must use
  `side.row` (the rule that produced `side.ns`), never `rows[0]` — multi-day sides are
  ~22% of SF and the tooltip otherwise contradicts itself.
- **Day filter** (`.dchip` row + `dayFilter`): a VISIBILITY lens only. It decides which
  sides are drawn; `side.rows`/`side.ns`/color/sheet/alerts always come from the FULL
  rule set, so a filtered view can never arm a reminder for the wrong sweep.
  `placeYou()` resets the filter — "where I parked" must see every curb side. Both the street level and the
  citywide overview match rows with `sweepsOnDay` (lib/sweep-core.js), so a side's holiday schedule shows on the
  chip of the day it sweeps that week (MON the week of Indigenous Peoples Day), never by `normDay` alone.
- **Locate** lives inside the search field (`.field .loc`, navigation glyph); there is
  no floating FAB anymore.
- **Google Cal button** (`openGoogleCal`): template URL with floating wall-clock times
  pinned via `&ctz=America/Los_Angeles`. It cannot set a notification — the sheet note
  reflects that; only .ics and push promise the 30-min lead.
- **Info menu** (`#infoBtn` ⓘ at the right of the search field → `#infoMenu`): the single
  hub for the other pages — Sweep alerts first (`#imAlerts`, opens the Sweep alerts panel, see "Sweep alerts
  panel" under Saved alerts below; its line says "2 on · Normal", "None on yet" or, in red, "Off in iPhone
  Settings"), How CURB works (opens the welcome explainer), Cities (`/cities`), About (`/about`), then the San Francisco
  group: Rules & holidays (`/san-francisco`, like a city's), Neighborhoods (`/n/`), Sweeping holidays (`/holidays`),
  Parking tickets (`/tickets`); the welcome card's How it works opens `/san-francisco` too. The App Store item
  (`#imGet`) lights up with "Android beta · Join on Google Play" (`#imPlay`) under it: every App Store link on the site
  has "Android beta: join on Google Play" under it, to /android (android.html: the three steps to join the open beta on
  Google Play; owner, 2026-10-20; hidden in the iPhone app). The welcome card no longer opens by itself on a first visit (owner,
  2026-10-18): a first visit lands on the map, and the logo or How CURB works opens it. The old buried `lp-link` to /tickets in the Layers panel
  was removed; don't re-add scattered page links. Opens/closes like the Layers panel
  (outside-click + Esc, mirrored via `closeInfoMenu`).
- **Truck-route day**: routes are per-day (`drawRoutes` keys off `dayFilter ?? today`). The
  bottom-left legend shows a `#rtDayLeg` "Truck route · <Day>" line ONLY while routes are on,
  kept in sync by `updateRouteDay()` (called from the route toggle + `setDayFilter`). In "All"
  day mode the route shows today's run, so the label appends "today" — don't let All mode
  imply an all-days route (there is no such thing; one run per day per corridor).
- **Corner layout (Google-Maps style — don't re-scatter; superseded on 2026-11-09 by Option B above: pill, bottom bar, right-hand stack)**: top-left = logo + search + info
  ⓘ button + ONE day-chip row; top-right = the `.layers` control (button + `#layersPanel`).
  The panel is a Google-style 2-col TILE GRID (`.lgrid`/`.ltile`: preview symbol + label;
  active tile fills ink) — previews ALWAYS show the layer's true map appearance.
  Truck routes carries an amber .beta chip (font-style:normal — no italics rule). Active
  layers show as badges on the button (`refreshLayerBadges()`). Bottom-right: locate button
  stacked above the JOINED +/- zoom pill (one bordered container, divider between).
  Bottom-left: the tappable curb-color legend (.legend2/.lst — show/hide per status;
  hollow dashed swatch = hidden) + `#ovlLeg`, the DYNAMIC legend: every active overlay
  gets a row with its true symbol (`renderOvlLegend()`, called from all four toggles +
  `showArea`); tapping a row clicks the matching tile (single source of toggle logic).
  The permit row carries an inline area `<select>` (`#areaSelLeg`), mirrored by the
  panel's `#areaSelPanel` — both sync in `showArea`. Toggling Truck routes below z15
  auto-zooms to 16 (citywide view has no street data); routeLayer clears on zoom-out.
  Truck routes read `segCacheAll` (every side passing the day filter), NOT `segCache`
  (status-filtered, drives taps/nearest) — hiding all curb colors must leave routes
  visible on their own. Keep both caches cleared together (drawSegments start + z<15).
  Gotcha: the `hidden` attribute loses to any author `display:` rule — elements styled
  display:flex/grid need an explicit `[hidden]{display:none}` (rtday + adisc bit us).
- **Permit-area browser** (`showArea()`, `areaLayer`): area list fetched once into
  `AREAS` (`^[A-Z]{1,2}$` filters junk; colors via `areaColor()` from the sign-disc
  palette — same color drives disc, badge, legend swatch, map highlight, and sheet chip);
  selecting from either dropdown fetches that area citywide (≤2500 rows), draws a
  zoom-scaled highlight + hull boundary + big disc, fitBounds, and toasts the area's
  most-common rule as "typically … (2017 data)".
- **Loading/color-curb layer** (`loadToggle` → `loadOn`, `loadLayer`): toggle loads
  `6cqg-dxku` ⋈ meter coords ONCE (`loadCache`), renders colored dots per viewport; tap →
  popup with days/hours/limit. PLUS unmetered white zones (`whiteCache` ←
  `data/white-zones.json`, built by `npm run build:whitezones`): SFMTA Digital Curb
  ArcGIS layer `Curb_Zones_with_All_Policies` (services.arcgis.com/Zs2aNLFN00jrS4gG,
  anonymous/no-key but UNDOCUMENTED — snapshot at build time, never query live from
  clients) filtered to Passenger/Accessible Loading, grouped by CZ_ID, schedules merged,
  school-tagged via schools dataset 7e7j-59qk proximity (150m) + ZONE_SPECS text from the
  MTA.colorcurb point layer (25m). Drawn as white polylines with ink casing under the
  dots. This is the data hi6h-neyh's title excludes; re-check quarterly whether SFMTA
  ships the promised public CDS Curbs API (none as of June 2026) and migrate when live.
  2026-11-01: SFMTA removed that layer (their map now reads a token-only
  services.sfmta.com digitalcurb MapServer), so build:whitezones keeps the last snapshot
  (Oct 23, 1975 zones) with an Actions warning instead of failing the monthly refresh.
- **Enforcement overlay** (`ENF`/`enfFor`): lazy-loads `data/enforcement.json`; sheet shows
  a 🎯 callout + per-side line, tooltip shows a compact `tip-enf`. Keyed by cnn → JS dow.
  Degrades silently if the JSON is absent (e.g. before deploy). Rebuild with
  `npm run build:enforcement`.
- **Sheet structure (post-distill; reordered on 2026-11-09 by Option B above, the density rules still hold)**: mobile opens at a 46dvh PEEK
  (`.sheet.open`, `.tall` expands via the grab button); order is verdict → where(+center
  icon) → 🎯 callout → actions → chips → sides → `<details>` data-notes. Exactly TWO
  actions: 🔔 Sweep alerts (the one filled primary) and Calendar (one button; first tap
  shows a Google/.ics chooser, remembered in `curbCalPref`, ▾ reopens it). Under them, one full-width outline row: Share where I parked
  (owner, 2026-10-30; see "The little car" under Native iOS). UI glyphs are
  inline SVGs (`ICONS`) — emoji only in toasts/push copy. The date chip IS the today
  filter (toggles `dayFilter` to today).
  DENSITY RULES (2026-06-12 de-dup pass — each number appears ONCE): side rows use
  `relPhrase().short` (date + countdown only — the sign badge beside them owns
  day + window; never render the window twice); the 🎯 callout is exactly two lines
  (avg + minutes-into-window, then earliest + sample size — "latest seen" was cut as
  noise); other-side enfline = avg + count only (deep stats live in the callout when
  that side is active); meter chip says "Metered street" with the meter count in its
  title attr; the data-notes summary keeps "Data notes ▸" in a nowrap span (orphan
  arrow bug).
- **Canonical domain is `curb.guide`** — all og/twitter meta URLs + the OG card footer use
  it (absolute). Add `https://curb.guide/*` to the Google Maps key referrer allowlist.
- **Overview fallback (`ovMode`, don't regress)**: detail mode is gated by a `count(*)`
  probe, not zoom alone — wide windows at z15-16 can hold 10x the `SEG_CAP` (2,500) rows
  and a truncated fetch draws a misleading random subset. Over cap → `enterOverviewMode()`
  keeps the complete citywide overview (weight 3 at z15+, 2 below). All "are we in citywide
  view" checks (map click → flyTo, day/status recolor, route toggle auto-zoom, meter/loading
  guards) read `ovMode`, NOT `getZoom()<MIN_ZOOM_DATA`.
- **Performance invariants**: head carries preconnects to every data origin (fonts.gstatic,
  cdnjs, data.sf.gov, tile.googleapis.com, carto). The citywide overview draws in
  1,500-line chunks across frames (`drawOverview`, token-guarded) — never synchronously.
  Meters/loading zones load from the static `data/zones.json` (regen: `npm run build:zones`);
  the live Socrata join survives only as a fallback. Static data assets: enforcement.json,
  overview.json, zones.json — all `npm run build:*`, refresh every few months.
- **Socrata gotcha**: any `$where` containing `%` wildcards must be percent-encoded
  (see loadMeterChip) or the request dies before CORS and fails silently. Page big tables
  with a `:id` cursor (`:id > 'last'`), NOT deep `$offset` (times out past ~400k).

## Other backlog ideas
- Pin meters per-block (requires spatial join of meters to sweeping segments;
  currently street-level count only).
- Inferred sweeper-route animation from schedule adjacency + citation ordering, and a
  records-request push for FleetRoute/AVL — see `docs/sweeper-data-research.md`.

---

## PWA / Push scaffold (added — start here)

Files now present for the push feature:
- `manifest.json` — installable PWA (icons in `icons/`, theme #E0322E).
- `sw.js` — service worker: app-shell cache + `push` and `notificationclick`
  handlers. ALREADY FUNCTIONAL once a push arrives.
- `index.html` — now links the manifest, adds iOS PWA metas, and registers `sw.js`
  on load (guarded; no-op in sandbox).
- `api/_store.js` — subscription store backed by Upstash Redis (hash `curb:subs`,
  field = subscription.endpoint). Accepts `KV_REST_API_*` (Vercel Upstash integration)
  or `UPSTASH_REDIS_REST_*`. Exports saveSub / loadAllSubs / deleteSub / markNotified.
  Multi-watch (2026-10, GitHub #11 "both sides of the street"): a device keeps up to `MAX_WATCHES` = 5
  watches, one per curb side. Watch 0 is the device's own field (so every record from before is watch 0,
  untouched); watch n is `<endpoint>#<n>` (n 1..4) in the same hash (endpoints with a `#` are refused).
  Each watch is a complete record (own spot, rules, `notified`, savedAt), so the cron loops, `casUpdate`
  and the never-re-arm-a-Turn-off guarantee hold per watch unchanged; `loadAllSubs` returns `{ field, slot,
  endpoint }` per watch (`field` for advanceSpot / markNotified, `endpoint` = the device). Fixed slots, not
  side-named fields: a save reads the 5 known fields in ONE `HMGET` (raw strings) and `pickSlot` picks, in
  order, the armed watch on this side (in place, no duplicate), a watch turned off on this side (`offKeys`
  remember it, so off → on keeps its de-dupe), a pre-multi turned-off record (reused with its de-dupe, as
  before), an empty slot, a watch turned off on another side (fresh de-dupe), then a DEAD watch (`watchDead`
  in api/_schedule.js: savedAt past `MAX_WATCH_AGE`, or a one-shot spot with no rule, once its sweep window is
  over; never one whose window hasn't ended), fresh de-dupe, so dead watches can't hold slots forever; 5 live
  on other sides → `{ full: true }` (409 `alert limit reached`). Sides match on cnn + sideKey or cnn + blockside (auto-park
  keys by cnnrightleft), else corridor|limits|blockside. A save writes through `claimField` (HSETNX for an
  empty slot, else the same CAS script) and re-reads on a lost race, so two new sides tapped at once both
  land and a cron write between a save's read and write is not dropped. `deleteSub` / `deleteIosSub` remove
  all 5 fields (a dead device is pruned once). Storage is capped at 5 records per device.
  THE MULTI MARKER (don't drop it): the page puts `multi: 1` in every save's spot (arm, daily refresh, style
  save; web body and both iOS bridges, which forward the spot untouched). Both save endpoints read it from the
  raw spot before `sanitizeSpot` drops it. A save WITHOUT it comes from a page loaded before multi-watch (an
  open PWA tab, the iOS app's web view, which never reloads, an SW-cached navigation), which tells the user
  "Turning them on here moves them to this curb" / "<A> won't alert anymore" and can't see or turn off other
  watches. So it keeps the single-watch meaning (`legacy`, `pickLegacy`): it lands on this side's watch (armed
  or off on this side, de-dupe kept), else watch 0, never 409s, and turns off every other armed watch of the
  device (de-dupe and `offKeys` kept), re-reading the slots after its write so a save landing meanwhile goes
  off too. Then the old page writes ONE side to `curbAlert`, which the new page reads as the whole truth.
  TURN OFF STORES NO BLOCK (2026-10-20, privacy.html: Turn off "removes the block and sweep time"): a turned-off
  watch keeps `offKeys`, HMACs of the side (keyed with VAPID_PRIVATE_KEY, one per way `sameSide` matches), never
  the side itself. Before that it kept `offSide` in plain text: still matched, and the sender's next run rewrites
  each one (`scrubOffSides`, counted as `scrubbed` in its run record).
  THE CAR SLOT: auto-park (`atBase`, `api/parked.js`; latent on the web, nothing calls enable-auto-park today; the
  iPhone app's Save Parking Spot uses it through `parkIosCar`, see Native iOS below) tags its
  watch `car: true` and writes the slot already holding `car: true`, else the slot `pickSlot` gives it (409
  when 5 sides are live: parked.js says so, no "Alerts armed" push), so it follows the car and never
  overwrites a side the user armed. After its write it re-reads the slots and turns off another armed watch
  on the car's side (skipping the slot just written). A page save on the car's slot takes it over (drops the
  tag). `MAX_WATCH_AGE` (~120 days) lives in api/_schedule.js, imported by the store and the sender (and the
  page's `WATCH_MAX_AGE` is held equal by a test).
- `api/save-subscription.js` — persists `{ subscription, spot }` via the store, with
  input validation (https push-host allowlist, size caps, spot sanitize/clamp); like the iOS twin, only a
  brand-new endpoint is throttled (per client IP, 10 s), a re-save of a known one always lands. `DELETE
  { subscription, spot? }` turns alerts off: proven by endpoint + a constant-time `keys.auth` match, it
  DISARMS (`spot = null`, the cron skips it) so auto-park keeps resolving the subscription. `spot` names
  the side (`sanitizeSide`, clamped like sanitizeSpot): only that watch goes off, the others are never
  touched; no side (a page from before multi-watch) turns off every watch of the device. A POST without the
  multi marker moves the alerts (see THE MULTI MARKER above). Auto-park (`api/parked.js`) saves with
  `{ atBase: true }`: the car slot follows the car (see THE CAR SLOT), and another armed watch on that same
  side is turned off (no double push).
- `api/send-notifications.js` — the sender: loads subs, sends the touchpoint `dueAlert` says is due
  over web-push / APNs, de-dupes via `notified`, prunes on 410/404. A push's deep link names its side,
  `/b/<cnn>?side=<blockside>` (letters only, which /b/ passes on to the live map link), so with both sides
  of a block watched a tap opens the side the push is about (sw.js appends `&p=1` after a `?`). Auth: an Upstash QStash
  `Upstash-Signature` JWT (official `Receiver`, raw body — so the schedule's body must be EMPTY — and the exact URL
  `https://curb.guide/api/send-notifications`) OR `Bearer CRON_SECRET`; refuses anything else.
  `?test=ios` and `GET ?status=1` (last run time/outcome/trigger, no sends) are Bearer-only.
- Triggers — TWO primaries + one backup. Vercel Cron in `vercel.json` (`7,22,37,52 * * * *`, Bearer
  CRON_SECRET sent automatically; offset from QStash so the two alternate). The team is on Vercel Pro — Hobby
  rejects sub-daily crons, so REMOVE the `crons` block before any move to Hobby or deploys fail. PRIMARY: an Upstash QStash
  schedule, every 15 min, POST, EMPTY body (REQUIRED: on Vercel the runtime's helpers consume a
  non-empty body before the handler — `bodyParser:false` doesn't stop them — so even `{}` makes the
  signature check fail and every QStash run 401s), destination exactly the URL above; env
  `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY`. QStash never holds CRON_SECRET (it also
  unlocks `?test=ios`, a push to every iOS device). BACKUP: `.github/workflows/sweep-alerts-cron.yml`
  curls with `Bearer ${{ secrets.CRON_SECRET }}` (repo secret, NEVER committed); a manual dispatch is a
  normal run and it deliberately has NO test input (a token able to dispatch workflows, like the
  monitor's QStash PAT, must not be able to broadcast `?test=ios`; run that test by hand with curl and
  the bearer). GitHub schedules are best-effort (Sep 2026: ~7 runs/day, not 96). Overlap is safe: a 120 s run lock — released once a run
  fully succeeds (web loop done, no APNs error), so a GitHub run just before a QStash tick no longer
  swallows that tick; deliberately NOT released on error (a retry would re-send a push whose
  markNotified failed) — plus the per-sweep `notified` de-dupe. Every run records itself in Upstash
  (`curb:cron`: last + last success, plus the last QStash-triggered run `lastQstash` {at, ok, error?}
  and last successful one `lastQstashOk` {at}, so backup runs can't hide a dead primary) for the
  monitor's `?status=1` check; optional `HC_PING_URL` (healthchecks.io) is pinged by successful QStash
  runs and `/fail` on errors. The monitor workflow can also be dispatched by QStash (`mode` input).
  A 200 run is not proof of delivery: each run counts attempted / sent / failed (by status) / pruned per
  channel (`checked` = devices with any record, off included, as before; `watches` = armed watches), and
  `judgeDelivery` keeps the last 6 devices tried per channel in `curb:cron` `delivery`. With several watches
  on a device, a failed send skips its other watches until the next tick (one failure and one timeout per
  device, never per watch) and a 410/404 prunes all of them once. Watch n's pushes use `<tag>-<n>` (web tag
  and apns-collapse-id) so two sides' eve pushes at 8 PM don't collapse into one notification. At
  least 3 failed and twice the deliveries (or the APNs pass erroring 2 runs in a row, or armed iOS
  watches with no APNs config) sets `delivery.failing`: HC gets `/fail` and the monitor's alerts-sender
  check fails. Devices, not sends, so one dead subscription retried every tick can't trip it; 410/404
  prunes never count.
- `.env.example` — VAPID keys (`npx web-push generate-vapid-keys`), KV/Upstash vars, CRON_SECRET,
  QStash signing keys, HC_PING_URL.

**Native iOS (APNs) — added 2026-06-16.** The iOS app is a WKWebView wrapper, so it gets native
push alongside Web Push:
- `api/_apns.js` — minimal APNs sender (ES256 .p8 JWT over `node:http2`, no deps; key via
  `APNS_KEY_P8_B64` preferred / `APNS_KEY_P8`). `api/save-ios-subscription.js` stores a hex APNs
  device token + spot in the `curb:apns` Upstash hash (sibling of `curb:subs`, identical shape).
  Only brand-new tokens are throttled (per client IP); re-saves of a known token always land (a
  per-token 60 s throttle used to drop block switches and style changes). Off: `DELETE {token, spot?}` or
  `POST {token, spot:{off:true, cnn, sideKey, corridor, limits, blockside}}` — the shipped app's bridge can
  only POST the page's spot, but it forwards that object untouched (builds 6 and 7 build the body
  themselves around it), which is how multi-watch works on iOS with NO app update: the side rides in the
  spot, and so does the `multi: 1` marker (no marker = a page from before, whose save moves the alerts).
  `{off:true}` alone (an old page) turns off every watch of the token. Off DISARMS (`spot = null`,
  like web) rather than deleting, so the de-dupe survives turning alerts back on. Watch n's iOS record has
  no `token` property (the field names the device), so code from before multi-watch, run against it after a
  rollback, would send to the field (refused by APNs) rather than repeat a push every tick.
- `api/send-notifications.js` runs a SECOND loop over `loadAllIosSubs()` with the IDENTICAL
  lead-window / night-before / dedupe / forever-watch logic, delivering over APNs instead of
  web-push; `?test=ios` (authed) sends a one-off delivery test, one per device. Env: `APNS_KEY_P8_B64`/`APNS_KEY_P8`,
  `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` (see `docs/native-push-plan.md`).
- On the native wrapper the "🔔 Sweep alerts" button is diverted to `window.__curbNativePush`
  (the `curbPush` bridge → APNs registration), NOT the PWA "Add to Home Screen" hint.
- Time Sensitive + Open Settings (1.0.5): the app has the `com.apple.developer.usernotifications.time-sensitive`
  entitlement and the sender marks the act-now APNs pushes (notify-core `urgent`: the 30 min lead, a night sweep's
  "move it tonight") `interruption-level: time-sensitive`, so a Focus that allows Time Sensitive notifications (Sleep
  at 9 PM) lets them through; the night-before and morning pushes stay active. Builds without the entitlement get
  them as active, as before. The pushScript adds `__curbOpenSettings()` (posts `{settings:true}` on curbPush; the
  PushBridge opens `UIApplication.openNotificationSettingsURLString` before touching any pending save or test), and
  the Sweep alerts panel's "Notifications are off for CURB" card shows an Open Settings button only when it exists.
- App Store rating ask (1.0.4): `ios/CURB/ReviewPolicy.swift` (pure rules) + `ReviewPrompt.swift` ask iOS for
  the rating sheet 3 s after the page a REAL sweep alert opened has loaded (payload `tag` starts `curb-sweep`;
  test pushes are `curb-test*`, so keep notify-core TAGS on that prefix), never on the first open (an open =
  one stay in the foreground), once per app version, never over a sheet or system prompt.
  `ios/CURB/ReviewPrompt.test.mjs` checks the tag contract and compiles the policy with swiftc when present.
- Auto-save where you park (1.0.6; owner, 2026-10-29: "lets add the feature", after a competitor's CarPlay/Bluetooth
  auto-save): `ios/CURB/Parking.swift` holds two App Intents, Save Parking Spot and Clear Parking Spot, that a Shortcuts
  automation runs when the car's CarPlay or Bluetooth disconnects / connects (`CurbShortcuts` puts them in Shortcuts with
  no setup). Save takes an optional Location, else gets a fix itself (`OneShotLocation`; While Using was enough with the
  action run from Shortcuts in the iOS 27 simulator; a locked phone is untested until a device run), and POSTs
  {token, lat, lng, level, voice} to `api/parked-ios.js`. The token is the APNs token the AppDelegate now keeps in
  UserDefaults (`CurbDevice`, refreshed at every launch when notifications are allowed); level / voice are the panel's
  Alert style, which the page hands over and the app keeps. The server picks the block (`api/_park.js`, shared with
  parked.js), builds the watch a sheet would (sanitizeSpot, alertAnchors) and saves it with `parkIosCar`: the car's own
  watch (`atBase`), unless an armed watch the user set on that side covers it (left byte for byte, and the car's watch goes
  off). Clear is `disarmIosCar` (the car's watch only, its tag kept). The coordinates are never stored. The app shows the
  answer as a local notification (tag `curb-parked`, url = the block) and keeps the spot (`CarSpot`) for the page.
  The panel's side: `autoParkScript` / AutoParkBridge (`window.__curbAutoPark`: status, prepare, clear, openShortcuts,
  answered by id) and `apAutoPark` in index.html (SF's map, app builds with the bridge only): the car's row comes through
  the same `alertSides` path as a curb's (key = blockside || sideKey); the steps follow the iOS version (`iosMajor`: iOS 27
  folded automations into shortcuts, so +, Edit, then a trigger from the Automation actions; before it, the Automation
  tab), and Bluetooth must name the car (iOS 27's default is Any Device, so AirPods would save spots). Gaps: the page's
  "N of 5" doesn't count the car's watch (a 6th save gets the server's 409), a style change reaches the car's watch at its
  next park, SF only (DataSF). Checked by api/_parked-ios.test.mjs, ios/CURB/ContentView.test.mjs and the auto-park part
  of scripts/check-alerts-panel.mjs.
- The little car (owner, 2026-10-30: "a little car that shows you where you parked", then "share where you parked if you're
  parking for someone else"): one car marker on the map (`CAR`, `drawCar` in index.html), halfway along a curb side by length
  (`lineMid`: a block drawn as one straight line has no middle vertex), on the side the map draws (`sideSigns`, shared with
  drawSegments). Owner, 2026-10-31 ("more gta 2 style like looked from above", picked bold red): `carTop` draws it seen from
  above in sign red, turned along the curb with traffic (the line's right side faces the way it was drawn, the left side the
  other way; `lineMid` gives the curb's heading), and the ink shadow sits on the unturned box so it always falls down right.
  Then "let pick the style of the car": owner, 2026-11-01 ("design a few different cars") picked the red D plus six new
  shapes, pickup F, van G, taxi H, convertible I, sports car J, surf wagon K (`CAR_STYLES`, name + drawing; A, B, C and E
  were color swaps of D, dropped), in a "Your car" row on the car's own curb sheet only (`syncCarPick`), kept on the device (localStorage curbCarStyle); a shared
  link carries the sender's pick (`&car=<style>`, the recipient sees that car; `&car=1` and the dropped a, b, c, e show D). It shows the app's auto-saved car (SF, `ownCar` from `__curbAutoPark.status()` at launch, on every return to
  the page, and when the panel reads, prepares or clears it), or, winning over it, the spot a shared link names. The sheet's
  Share where I parked sends "I parked on <street> (<cross streets>), <side> side. Next sweep <when>." with
  `/<city page>?b=<cnn>&side=<side key>&car=1`; `carLink` puts the car there for that visit only (nothing saved). The
  block's rows come from `carRows` (DataSF here; the city and Boston generators swap in the city's file). Never the exact
  spot: the app keeps only the block. Checked in scripts/check-alerts-panel.mjs.

### What's DONE vs TODO
DONE (all of it, end-to-end):
1. Client subscribe flow — "🔔 Sweep alerts" button beside ＋Reminder (`onAlertTap` in
   `index.html`): permission → `serviceWorker.ready` → `pushManager.subscribe({
   userVisibleOnly:true, applicationServerKey:<VAPID public> })` → POST `{ subscription,
   spot }` to `/api/save-subscription`. `spot = { corridor, limits, blockside,
   nextSweepISO: active.ns.start.toISOString(), leadMinutes: 30 }`.
2. Storage layer — `api/_store.js` (Upstash, keyed by endpoint), used by both routes.
3. iOS — `#iosHint` "Add to Home Screen" modal; tapping alerts on a non-installed iPhone
   diverts to it. Auto-shown once for un-installed iOS Safari.
4. Re-subscription + 410/404 prune; cron de-dupe via `notifiedFor`; VAPID-key self-heal.

Forever-watch (implemented): the saved `spot` carries `rules` — EVERY schedule row of the curb side
(multi-day sides are ~25% of SF; the side's holiday schedule is a rule too, stored as weekday 'holiday';
`sanitizeRules` drops invalid rows one by one, dedupes, caps at 16)
— plus `rule` (the row behind `nextSweepISO`, kept for back-compat). After each sweep window ends the
cron's `recomputeSpot` advances `nextSweepISO` to the EARLIEST next occurrence across the rules (plus
fresh anchors) via `advanceSpot` / `advanceIosSpot`, which re-read the record and skip the write if the
user turned the watch off or re-saved it since the run's snapshot (a Turn off must never be re-armed).
Those and `markNotified` / `markIosNotified` write through one compare-and-set EVAL (`casUpdate` in
api/_store.js), so a Turn off or block switch landing between a cron read and its write is never
overwritten either; don't turn them back into a plain HGET + HSET.
The `notified` de-dupe map is NEVER reset (not by
the advance, a re-save, a block switch or Turn off): each entry holds the sweep instant it fired for, so
it only blocks that sweep — an off → on of the same sweep can't re-send a push. A watch stops
auto-advancing once it goes stale past `MAX_WATCH_AGE` (~120 days, api/_schedule.js) so a frozen rule can't
track a city schedule change. In the sheet, ties between a side's rows go to the earliest next sweep.
Watches saved before the holiday model carry no Holiday rule (the old page and server dropped it), and old pages
still re-save without one, so every run the sender adds the side's Holiday rows from data/schedules.json
(`withHolidayRules` in api/_schedule.js, matched by cnn + blockside, else sideKey) before `recomputeSpot` /
`dueAlert`; they are stored only through an advance, whose CAS compares the stored spot, never the filled one.
The file is in vercel.json includeFiles for the sender (a test holds it there).

Cadence (`lib/notify-core.js`, don't regress): Light = lead, Normal = eve + lead, Intense = eve +
morn + lead; sweeps starting before 07:00 SF get ONE "move it tonight" push from 21:00 SF the evening
before instead, at every level, derived at send time (sent after SF midnight — a late arm or tick — it
keeps key `tonight` but uses the `early` copy: no "tonight / before bed"). eve is eligible 20:00 →
min(23:00, sweep − lead); morn only when start−2h lands 06:00-21:59 SF on the sweep's own day; lead is skipped with
< 5 min left. The anchor rule is `alertAnchors()` in `lib/sweep-core.js`, shared by the page, the cron
re-arm and the send-time guard. `dueAlert` returns `expiresAt` (lead/tonight: the sweep; morn: sweep
− lead; eve: SF midnight) used for web-push TTL (min 60 s) and apns-expiration, and `urgent`
(lead/tonight: Urgency high + requireInteraction). No web-push Topic (Apple rejects it). Test pushes
are titled "Test · <which alert> (<when it really fires>)". The holiday table covers through
2029-01-01 (2027-2028 derived by rule; a test fails 150 days before it runs out).

Saved alerts (index.html): localStorage `curbAlert` is a MAP keyed on the curb side (`cnn|sideKey` →
{cnn, sideKey, corridor, limits, blockside, level, voice, armedAt, v}), up to `MAX_ALERTS` = 5 (= the
server's MAX_WATCHES, a test holds them equal); a single value (from before multi-watch, or written since by
a page loaded before it, over the map) becomes a one-entry map in `savedAlerts()` and REPLACES the map, never
merges: that page's save carried no marker, so the server turned every other watch off, and merging would show
sides as on that the server dropped (ios/page-bridge.test.mjs runs main's writer against the real endpoint).
Keyed on the side, NOT the
sweep instant — the old instant key read "off" after the first sweep while pushes kept coming. "On"
is claimed only while the watch is alive (< MAX_WATCH_AGE, web permission granted); legacy
`curbAlertKey` values migrate by corridor|limits|blockside; a matching sheet silently re-arms once a
day (a same-sweep re-save keeps the stored eve/morning anchors and `notified` — the sheet drops anchors
it thinks are past, and an 8:05pm refresh used to wipe that night's eve push; a save from a sheet left
open since before the cron re-armed — same side + rules, an older sweep that has already started — keeps
the stored spot and applies only level/voice, `staleResave` in api/_store.js). Tapping "✓ Alerts on"
offers Turn off, which names its side (web DELETE `spot`, iOS `{off:true, ...sideOf(spot)}`) and forgets
only that side. Any other side shows the normal 🔔 Sweep alerts, which ADDS a watch, with one muted line
under the actions (`#alertNote`): "Also on for Crestline Dr, NE side · Kansas St, West side"
(`alertLabel`: compound sides abbreviated, cross streets only to tell two blocks of a street apart). At 5
live watches the button reads "5 of 5 alerts in use" (`.btn.full`, dashed), the line adds "Turn one of them
off on its sheet to add this curb." and a tap toasts the limit without saving; the server's 409 reads the
same (build 7+ passes `save-failed:409`; build 6 can't tell, so the page checks before asking). Intensity /
Voice are global prefs: a change re-saves the open side at once and each other side on its next sheet open
(refreshWatch sees the style differ). A silent re-arm (`reArm`: refresh, style save) never undoes a Turn off:
web re-arms and Turn off DELETEs go through one queue (`webQueue`, like `_nativeQ`), so a re-arm in flight
lands before the DELETE; a re-arm reaching the front of its queue after a Turn off of its side is not sent
(it is sent only while `alertSpotMatches`), and one that a Turn off overtook in flight (`_offSeq`, bumped by
`turnOffAlerts`) answers 'off', so it is not marked armed. The iOS bridge comes in two shapes: build
<= 6 calls `__curbNativePushResult(ok, msg)` and `__curbRequestPush(spot)` resolves a boolean; build 7+
calls `__curbNativePushResult` with ONE object `{ok, reason, message, status}` (`reason` is a stable code:
saved, denied, denied-settings, save-failed, registration-failed, timeout, …; `message` the server/iOS
text; `status` the save's HTTP code) and adds `__curbRequestPushDetail(spot)`, which resolves that object
(`__curbRequestPush` stays boolean). The page prefers `__curbRequestPushDetail`, classifies on `reason`
(`denied*` → Settings guidance, never a report) and keeps the rest for reports (`ios save-failed:429 slow
down`). Every native call, test pushes included, goes through ONE queue (the app keeps one pending call);
failures report `push-save-failed` / `push-off-failed` via `curbReport`. Headless check:
`scripts/check-alerts-ui.mjs` (runs build 6's bridge and build 7's real pushScript);
`ios/page-bridge.test.mjs` runs the page's bridge code against both in vitest.

Sweep alerts panel (2026-10-11, owner ask: "a notifications setting separated in the menu, turn them off"):
ⓘ → Sweep alerts opens `#alertsPanel` (the iOS hint's bottom card, `.apanel`). It lists `liveAlerts()`, soonest
sweep first: each side's name + cross streets, "Next sweep …" (relPhrase) and "Pings you tomorrow 8 PM and Tue
8:30 AM" (`pingLine`: the server's anchors from alertAnchors + the spot's eve/morning ISOs + 30 min before; one
~9 PM push for a night sweep), with Show on map (`openCurb`, shared with the /?b= deep link) and Turn off
(`turnOffAlerts`, which now repaints the sheet only when it shows that side: `sheetSpot`). From 2 curbs a Turn off
all (confirm first) sends ONE off naming no side (iOS `{off:true}`, web DELETE without `spot`): the server turns
off every watch of the device and stops its parking timer (owner, 2026-12-01: api/_store.js disarmSub / disarmIosSub drop the
`#t` slot; the page forgets curbTimer and says "All alerts and your timer are off."); a curb's own Turn off leaves the timer. The rows come from one DataSF query (`cnn in(...)`, `alertSides`) through the
sheet's own `sideNext` / `armFor` / `alertSpotFor` (extracted from drawSegments / openSheet, so the panel can
never disagree with a sheet), and those spots let the panel's Intensity / Voice re-save EVERY curb at once (one
queued reArm each; a failure snaps the dials back, like saveStyleSoon). Opening it re-saves the soonest curb (a
same-sweep save, as a sheet's daily refresh) and refreshWatch()es the rest: in the app that save's answer is the
ONLY way the page can learn that notifications are off for CURB in iPhone Settings (`denied-settings`, no
prompt): it sets `pushState` ('ok' | 'denied', set by every native call), which drives the red "Notifications
are off for CURB" card and the menu line, and it also re-registers a push token iOS rotated. "Send me a test"
(sheet and panel) now waits for the app's answer: off in Settings says so instead of a silent "Sending a test".
Coming back to the page (visibilitychange, often from iPhone Settings) forgets a 'denied' and re-checks if the panel
is open. Gotchas the review caught: the panel is an 800 layer, so `.toast` sits at 900 (every panel action
toasts); Show on map calls `showEveryCurb()` (placeYou's day-chip + legend reset: a filtered map opened the other
side, or the next block) and names the side by its KEY (tryPendingOpen matches key or blockside: ~255 blocks have
no blockside); pings from two days out carry the date ("Tue 10/20 8 PM"), a sweep on some weeks only can be 10 days
away; focus goes to Close on open (inert is cleared first: the MutationObserver sync runs after the task) and to
Close again when a redraw removes the focused button.
Headless check: `scripts/check-alerts-panel.mjs` (in verify.yml; hermetic: answers DataSF and /api itself; which
curb sweeps first is read from the page's nextSweep, so holiday weeks can't reorder its fixture).

"I moved my car" (owner pick 2026-12-01, Option 1; research and platform table in curb-research-2026-11-30/moved-my-car.md):
one button on every sweep push (eve, morn, lead, tonight: notify-core `SWEEP_KEYS`; never the winter switch's `winter` pushes
nor tests), every watch, every city. It stops the rest of THAT sweep and keeps the forever-watch: `notified.moved = <sweep>`
(api/_store.js `muteSweep`, through `casUpdate`, never in `spot`, which would make the advance skip), and `dueAlert` returns
null while it equals `nextSweepISO`; like every de-dupe entry it names its sweep, so it survives re-saves, off → on and the
advance and never blocks another sweep. The request names the sweep (api/_moved.js: POST `spot: { moved: true, sweep, undo?,
<side> }` on save-subscription.js, proven by endpoint + keys.auth like DELETE, and on save-ios-subscription.js, the token):
only while the watch's `nextSweepISO` is that sweep does anything change, so a late tap answers `over`. The car's own watch
(`car: true`, the iPhone app's Save Parking Spot) is turned off instead (`cleared`, as `disarmIosCar`). One mute and one Undo
per device every 5 s (`movedSlot`). The answer carries the words (`movedCopy`): "Got it. No more alerts for <block> (<side>)
this sweep. Next sweep: Tue 12/8, 9 AM." only when pushes were left (`alertsLeft`), else "You're set. Next sweep: …"; "Parking
spot cleared. CURB will alert you where you park next."; "That sweep is over. Alerts stay on for the next one."; Undo
"Undone. Alerts stay on for <block>." The sender puts `sweep`, `side` (Turn off's fields) and `car: 1` in every sweep push,
web `actions: [{action:'moved', title:'I moved my car'}]` (the server picks the words), APNs `aps.category: 'curb-sweep'`
(1.0.8 ignores it), and the tap opens the MAP on that side (SF's `/?b=<cnn>&side=<blockside|sideKey>&sw=<epoch s>`, no longer
/b/; other cities' block links already were the map). sw.js: the button POSTs with the worker's own subscription, closes that
sweep's notifications for the side and shows the server's words quietly under the same tag (a tap on that opens the map with
`&mv=1`); on any failure it opens the push's link. Chrome, Edge and Firefox 152+ show the button (macOS hides it behind a
hover; the Android Play app is a TWA, so it should too, unchecked on a device); Safari, iPhone Home Screen apps and the
iPhone app before 1.0.9 don't, so the page's banner (`#movedBar` under the search, `MOVED` … `movedBanner` in index.html)
is the main path: shown while that sweep hasn't ended (the side's rules from `alertSides`) for a side in `curbAlert`, or the
app's own uncovered car (`__curbAutoPark.clear()`, no Undo). It sends the mute like Turn off (web queue with the
subscription; the app's bridge with the side in the spot, which 1.0.8 forwards untouched), writes its own words (the same as
`movedCopy`, from the anchors as `pingLine`) and offers Undo; the saved side keeps `movedFor` (rememberAlert carries it), so
the Sweep alerts panel says "You moved your car: no more pings this sweep". A covered car (the side's own watch alerted) is
muted and its saved spot cleared too. The iPhone app from 1.0.9 (ios/CURB/Parking.swift `MovedAction`, AppDelegate): the
category is declared at launch, the action runs in the background (no `.foreground`, no `.authenticationRequired`), posts
the same body with `CurbDevice.apnsToken`, forgets `CarSpot` when it is on that side, removes that sweep's delivered alerts,
and posts "Couldn't reach CURB" only on failure. Gaps: a mute landing inside a sender run can't stop the push that run is
about to send (as Turn off); a mute from a button reaches the panel's line only through the `mv=1` tap; the sweep after
(`sweepAfter`) is read from the stored rules, without the Holiday rows the sender adds. Tests: moved-banner.test.mjs,
sw.test.mjs, api/_store.test.mjs, api/_save-subscription.test.mjs, api/_send-notifications.test.mjs, lib/notify-core.test.mjs,
ios/CURB/ReviewPrompt.test.mjs.

The parking timer (owner pick 2026-12-01, Option B of curb-research-2026-11-30/meter-timer.md): "Start a timer" with 30 min, 1 hr,
2 hr, 4 hr or "Paid until __:__", one push before it ends, worded with the end time ("⏱ Time's almost up" / "Your 2 hours on Guerrero St
end at 3:40 PM.", "Your time on … ends at …" for Paid until: CURB never says what someone paid), every city. Never started on its own
(permit holders and paid sessions differ). A watch of kind 'timer': `sanitizeTimer` (api/_spot.js: end ahead and within a day, `mins` or
`paid`, the side as sanitizeSide clamps it; `sanitizeSpot` refuses kind 'timer', so it can never land in a sweep slot), its OWN slot per
device `<endpoint>#t` / `<token>#t` (api/_store.js TIMER_SLOT; splitField returns slot 't'; `allSlots` has it, so deleteSub/deleteIosSub
prune it with the device; hasSub/hasIosSub count it; readWatches/pickSlot never see it, so it never takes a sweep watch's place nor counts
toward the 5, and muteSweep never touches it). Start and Extend are one save (saveTimer/saveIosTimer through claimField; the de-dupe map is
kept, `notified.timer` names the end it fired for, so a new end gets its own push); Stop is POST spot {kind:'timer', stop:true} (web proven
by keys.auth like DELETE; iOS by the token; a plain HDEL that wins any race, like Turn off). Both save endpoints branch on kind 'timer'
before anything else; the iPhone app 1.0.8 forwards the spot untouched, the Android app is web push. dueAlert routes it to `timerDue`
(lib/notify-core.js): due from TIMER_LEAD = 13 minutes before the end (Vercel Cron and QStash leave 7 and 8 minute gaps, so a tick always
lands 13 to 5 minutes before) until 2 minutes before, tag `curb-timer` (no slot suffix, not `curb-sweep*`, so no rating ask), urgent
(time sensitive), no eve, morning or tonight, no "I moved my car" button, no re-arm; its tap opens the map on its side (`/?b=&side=`).
planWatch returns `{free}` once it has ended and the sender deletes it with a compare-and-delete (`freeTimer`: an Extend landing meanwhile
keeps it); runs count `freed`. Exact timing (api/_timer.js, OFF by default): only when a QSTASH_TOKEN env var exists, a save books one
QStash delayed message (empty body, deduplication id, one per device every 10 s) to the sender's own URL for the end minus 10 minutes; the
timer stores that moment as `exactISO` and timerDue holds it until then, the cron being the fallback after. Such runs count as QStash
runs in curb:cron. The page (index.html "the parking timer", localStorage `curbTimer`, one per device): in the peek under the buttons on
the car's side (CAR.at) or the side a timer runs on, else behind "Parking timer" lower down; SF's strip and its ⓘ (data/curb-limits.json,
loaded only when CITY is 'sf'; hours with corrected starts, see the curb-limits bullet) and a first chip "Until 3:40 PM · 2 hr limit" with
the earliest hard stop (`.tchip.tsug`: plain `.sug` is the search list's absolute dropdown and hid the chip); running: "Ends 3:40 PM" with
the time left, +30 min and Stop. The Sweep alerts panel lists a running timer above the curbs (Show on map, Stop); its Turn off
all stops the timer too. The Parked answer
(api/parked-ios.js via api/_park.js `parkedLimitLine`) adds "2 hr limit here until 9 PM. Open CURB to start a timer." when a limit is in
force at that moment (`limitNow`, corrected starts; "here" only when both sides share the limit and its end, else "on one side of this
block"). Tests: api/_timer.test.mjs,
lib/curb-timer.test.mjs, scripts/build-curb-limits.test.mjs.

Setup to run live: see README "Push notifications". Env: VAPID_{PUBLIC,PRIVATE}_KEY,
VAPID_SUBJECT, CRON_SECRET, QSTASH_{CURRENT,NEXT}_SIGNING_KEY, HC_PING_URL (optional), QSTASH_TOKEN (optional: the timer's exact push),
KV_REST_API_URL/TOKEN (Upstash). Embedded VAPID *public* key
lives in `index.html` (`const VAPID_PUBLIC_KEY`).

### Local dev note
Service workers + push need a secure origin. `npm run dev` (serve) gives http
localhost which is treated as secure for SW. For push end-to-end testing, deploy or
use a tunneled https origin; iOS testing requires the installed PWA.
