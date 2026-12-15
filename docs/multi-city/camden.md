# Camden (London)

Built 15 December 2026 (`scripts/cities/camden.mjs` → `data/camden/`), following [city-build.md](city-build.md), the paid curb
pattern of [austin.md](austin.md) (city.json `kinds`) and the European groundwork of [europe.md](europe.md). CURB's first city
outside North America and its first in British English. A **local preview**: not in `scripts/cities/public.mjs`, by the owner's
decision of 14 December, until the shared paid card ("Hours + price", built for Barcelona) is on main and wired to Camden's prices.
Every number below is in `data/camden/report.json`. No people's names.

## Short version

- **The Council publishes every parking bay** with its restriction, hours, tariff and zone (Parking Bays, 8,861
  bays, Open Government Licence v3.0). CURB puts each bay on its side of the street and shows the rule of most of the side's
  bays, hour by hour: permit holders only (1,918 sides), pay by phone (375), loading or a bay no car may use (the rest of the
  2,009 timed sides), never (209), free (2). 2,595 sides on 1,711 streets.
- **The Council's own penalty charge notices agree with it**: 96.9% of this year's permit bay PCNs and 98.7% of its pay and
  display PCNs were written while CURB's data reads the street as restricted; on bank holidays the Council writes almost none.
- **Yellow lines aren't in the data.** A side is drawn only where bays cover 40% of its kerb; a street with too few bays stays
  blank, and the page says a blank street isn't free.
- **Bay suspensions show live** on the street's card, SF's temporary no-parking line, from the Council's suspensions data.
- **The page and its alerts are British English**: "Tue 15 Dec", "8.30am to 6.30pm", "permit holders only", "Pay by phone",
  "PCN £160", "kerb", "bank holiday". American English is unchanged for every other city.
- **Street View: 14 bays read.** The rule CURB shows (who may park, the days, the hours, the zone) matched the sign on 13; the
  14th is 2021 imagery from before the zone's hours changed. On any field, 5 of 14 disagree: the maximum stay (2 of 6 pay plates),
  one "resident" missing from a plate's type, a loading bay's 20 minute limit, and that 2021 plate. See the checks below.

## How parking works

Camden is one big controlled parking zone split into zones, CA-B Belsize to CA-X Elm Village (vf6e-iymu). In a zone's hours a car
may park only in a bay whose sign allows it; outside them anyone may park in a permit bay or on a single yellow line. Bays:

| Bay (`restriction_type`) | For a car without a permit | On the map |
|---|---|---|
| permit holders only, resident permit holders only | no parking in its hours | permit holders only (flag 32 \| 256) |
| paid-for; shared use (paid-for / permit holders, / resident permit holders) | pay by phone in its hours, up to the maximum stay on the sign | pay by phone (flag 128) |
| loading | loading only in its hours | no parking (flag 32) |
| disabled (Blue Badge, dedicated, green permit), car club, electric charging, doctor, ambulance, taxi rank, diplomatic, police, trader, cycle and bike hire, buses | not for this car in its hours (most say "at any time") | no parking, or never |
| solo motorcycles, paid-for (solo motorcycles only) | never | never |
| free | free | free |

Outside its hours a bay is free: a bay's sign governs only its hours. A side's rule, quarter hour by quarter hour: restricted
where more than half its bays' kerb is restricted (the larger of permit and other no parking names it), else pay by phone or
free as most of the open kerb is (`sideWeek`). A side paid at some hours and restricted at others is left out (6), as Austin's.

**Penalty charges.** Camden is a band A borough (its PCN data says "Band A (Higher)" and "(Lower)"): £160 for a higher level
contravention (a permit bay without a permit, a yellow line), £110 for a lower one (not paying, overstaying), half if paid within 14
days (the Mayor's decision MD3328, in force from April 2025). city.json `fine` is £160. A car in a suspended bay can be removed:
13 of this year's 4,187 suspended bay PCNs (codes 21, 21R) came with a removal, so `tow` is "sometimes".

**Bank holidays.** England and Wales bank holidays from GOV.UK (OGL), 2026 and 2027, with `holidayRule: 'all'`. The Council's
public holiday page (read in a browser on 15 December 2026): on a bank holiday it doesn't enforce resident and shared use bays,
single yellow lines, paid for, business permit, doctors', loading and market trader bays, and it still enforces double yellow
lines, loading bans, bus stops, car club, coach and diplomatic bays, Blue Badge, green badge and dedicated disabled bays, electric
charging bays and suspended bays. So the permit, pay by phone, loading, doctors' and trader hours stop on bank holidays, and the
held bays' hours don't (flag 1): on a timed side whose held bays alone are more than half its kerb (14 sides), and on every never
side. The Council's PCNs agree: on the 8 bank holidays of 2025-26 it wrote 4 permit or pay by phone PCNs in all, against 443 on an
ordinary weekday. Its Christmas table for 2026-27 is CURB's holidays exactly: 23 and 24 December enforced (218 such PCNs on 24
December 2025), 25 December no enforcement at all (CURB keeps double yellow lines and held bays: stricter, never looser), 26 and
27 December normal days, 28 December and 1 January bank holidays.

**Payment.** Every pay plate read in Street View says "Pay by phone 020 3003 2532 quoting location NNNNN" and a maximum stay; none
said "pay and display" or "pay at machine". The data's `cashless_identifier` is that location number. So the page says "Pay by
phone" for these bays everywhere (decision 2 below), and "Quote the location number on the bay's sign" under it.

## What the Council publishes

| Need | Dataset | Notes |
|---|---|---|
| Every bay | Parking Bays, [7hiv-3r9k](https://opendata.camden.gov.uk/d/7hiv-3r9k) | 8,861 bays, uploaded daily. OGL v3.0, attribution "London Borough of Camden Council". Outline (GeoJSON), restriction type (37 kinds), `times_of_operation` as the sign gives it (65 strings, all read), maximum stay, tariff, road, zone, permits valid, cashless location, length |
| Zones | Camden Controlled Parking Zones, [vf6e-iymu](https://opendata.camden.gov.uk/d/vf6e-iymu) | 53 rows: each zone and sub-zone's hours and outline. The welcome card's neighbourhoods are the zones, framed by their outlines |
| Suspensions | Camden Parking Suspensions, [av3b-8trg](https://opendata.camden.gov.uk/d/av3b-8trg) | One row per parking space (35,297), 1,709 in one of 617 suspensions on 15 December: type, reason, status, start and end (London time), where. Refreshed every morning, CORS-open: read live by the page |
| Penalty charges | Parking Services Penalty Charge Notices, [current year](https://opendata.camden.gov.uk/d/4k7m-4gkk) and [2025-26](https://opendata.camden.gov.uk/d/fpzn-r8uh) | Every PCN with its time to the second and, for 131,546 this year, the officer's GPS fix: the cross-check. Never the vehicle, the case or a person |
| Streets | OpenStreetMap (ODbL 1.0), named highways through a public Overpass instance (overpass-api.de refuses this address) | Camden publishes no street centrelines; OS Open Roads comes only as all of Great Britain (586 MB) |

## How it was built

- **Streets**: 17,820 named OpenStreetMap ways (driveways, parking aisles and the like left out), cut where a third way end meets
  them or the name changes, ways of one street drawn end to end joined: 15,408 blocks (`buildBlocks`). A block's id is
  `o<node>-<node>`, its end nodes: stable while those junctions stay in OpenStreetMap. Cross streets from the names at its ends.
  Side labels are compass words ("North side"). No house numbers: an address search finds the street.
- **Bays to sides**: each bay on the block of its own road (the same name) nearest to it within 30 m and along it, on the side most
  of its outline lies, over the stretch of kerb it covers (`placeBay`). 8,694 placed; 167 (1.9%) have no block of their name close
  by (private roads and estates) and are left out, never put on another street.
- **Coverage**: a side is drawn when its bays cover 40% of its kerb, the block less 10 m at each end for the junction (no parking
  within 10 m of one). 564 sides are under it. 40%, not Austin's 50%: in a zone the kerb between bays is mostly single yellow line,
  restricted in the zone's hours, which are usually the permit bays' hours.
- **The data's licence**: segments.json's blocks are OpenStreetMap's ways, so the file is a derived database offered under the
  ODbL, said in its `_meta.license` and the source's `derived` mark in city.json (a test in `scripts/cities/launch.test.mjs`).

## Result (15 December 2026)

1,711 streets, 2,595 sides (884 streets with both): permit holders only 1,918 sides, other timed no parking 91, pay by phone 375
(15.9 km), never 209, free 2. 14,822 rules; segments.json 0.85 MB; the basemap 12.2 MB (planet build 20261214, z0 to 13).
`scripts/check-city.mjs camden` passes, with the British checks below.

## The cross-check against the Council's PCNs

Each PCN of 1 April to 11 December 2026 with the officer's GPS fix, on the nearest drawn street within 15 m, at its time:

| PCNs | On a drawn street | Written while the street reads restricted | While it reads free | A side of the bay's own kind then |
|---|---|---|---|---|
| Permit and shared use bays (12, 16, 19) | 34,147 | 96.9% (82.6% on the side the fix lies) | 3.1% | 74.8% |
| Pay by phone (11, 05) | 34,187 | 98.7% (76.9%) | 1.3% | 50.0% |
| Loading bays (25) | 3,486 | 92.7% (71.0%) | 7.3% | 54.9% |

The hours hold. Half of the pay by phone PCNs land on streets drawn as permit holders only: there the pay bays are a minority
of the side, and the side shows the majority's rule (an open question below).

## Street View checks (15 December 2026)

Fourteen bays across 12 zones, read in Google Street View, each against its row in the data:

| Bay | Street (kerb) | Data | Sign | Imagery | Verdict |
|---|---|---|---|---|---|
| 46043470 | Mortimer Place (south) | permit holders only, CA-K, Mon to Fri 8.30am to 6.30pm | the same | Sep 2026 | agrees |
| 46045042 | Raydon Street (north) | permit holders only, CA-U, Mon to Fri 10am to noon | the same | Oct 2026 | agrees |
| 46035341 | Heath Drive (west) | permit holders only, CA-S, Mon to Fri 12.30 to 2.30pm | the same | Aug 2025 | agrees |
| 46136532 | Buckland Crescent (west) | resident permit holders only, CA-B, Mon to Fri 9am to 6.30pm, Sat 9.30am to 1.30pm | the same | Aug 2022 | agrees |
| 46137999 | Gayton Road (east) | resident permit holders only, CA-H, Mon to Sat 9am to 8pm | the same | Sep 2024 | agrees |
| 46048248 | Clarence Way (north) | **resident** permit holders only, CA-F, Mon to Fri 8.30am to 11pm, Sat and Sun 9.30am to 11pm | "Permit holders only", the same zone and hours (both kerbs) | Sep 2025 | type differs; the map shows both as permit holders only |
| 46043170 | Acton Street (north) | resident permit holders only, CA-D, Mon to Fri 8.30am to 6.30pm, Sat 8.30am to 1.30pm | the same | May 2014 | agrees, old imagery |
| 46042819 | Rosebery Avenue (west) | paid-for, Mon to Fri 8.30am to 6.30pm, Sat 8.30am to 1.30pm, max 2 hours | the same, pay by phone | Aug 2025 | agrees |
| 46036301 | Huntley Street (east) | paid-for, Mon to Sat 8.30am to 6.30pm, **max 4 hours** | the same hours, **max 2 hours** | Sep 2022 | maximum stay differs |
| 46047871 | Jeffrey's Street (north) | paid-for, CA-F, Mon to Fri 8.30am to **11pm**, Sat and Sun 9.30am to **11pm**, max 2 hours | Mon to Fri 8.30am to 6.30pm, Sat and Sun 9.30am to 5.30pm | Jun 2021 | hours differ; the imagery predates the zone's evening hours (Clarence Way's 2025 plates in the same zone say 11pm) |
| 46133520 | St Cuthbert's Road (southeast) | shared use, CA-Q, Mon to Fri 8.30am to 6.30pm, **max 2 hours** | the same, **max 3 hours** | Sep 2026 | maximum stay differs |
| 46048099 | King Henry's Road (north) | permit holders only, CA-J, Mon to Fri 8.30am to 6pm | the same | Oct 2026 | agrees |
| 46048860 | Rosslyn Hill | paid-for, Mon to Sat 9am to 6pm, max 2 hours | the same | Sep 2025 | agrees |
| 46129454 | Percy Street (north) | loading, Mon to Sat 8.30am to 6.30pm | the same, "20 mins max" | Apr 2023 | the limit isn't in the data |

On what the map shows today (who may park, days, hours, zone), 13 of 14 agree, and the 14th is imagery from before the hours
changed. On every field, 5 of 14 disagree, more than the 1 in 6 the owner set: the maximum stay is wrong on 2 of the 6 pay plates,
in both directions, and missing on a loading bay. So the maximum stay is left out of Camden's data (decision 1 below). Also seen:
a yellow "Parking suspension" notice on Percy Street (2023).

## Decisions (15 December 2026, the owner, after the Street View checks)

1. **No maximum stay in Camden's data.** The data's was wrong on 2 of the 6 pay signs read, in both directions, so the build never
   reads `maximum_stay` and nothing in `data/camden/` carries one (report.json `paidFacts` keeps the tariffs only). The shared paid
   card shows hours and price only for Camden; where it has a line about the stay, it says to check the sign, as Camden's own
   words already do ("check the sign for the maximum stay").
2. **"Pay by phone", not "pay and display"**, wherever Camden's map, sheets, about pages and pushes would say "pay and display" for
   these bays: what every pay sign read says. In the British layer (`lib/i18n-gb.js`: "Paid parking" and "PAID" on the card, the
   hover card, the readable pages' "pay by phone bays"), the suspension details ("Pay by phone, 2 spaces") and Camden's city.json
   words. Not in the shared paid card's code. A test holds Camden's words free of "pay and display".

## What the page and the push say (British English)

`lib/i18n-gb.js` rewrites the page as it renders, for everyone on a city whose city.json lists `languages: ['en-GB']`: dates day
first ("Tue 15 Dec", "Mon night 14 Dec"), the clock as UK signs write it ("8.30am to 6.30pm", "noon", "midnight", badges
included), "kerb", "colour", "neighbourhood", "street" for a block, "Pay by phone", "No parking at any time", "Bank holiday",
"PCN" for the fine, "Parking alerts", "Customise". city.json's own words are written British. No language switch; American
English stays for every other city (the layer loads only on a British page). The permit words are the city page generator's,
for a city whose rules carry flag 256: "Permit holders only / Until 6.30pm" in the verdict, "Permit only" in the facts (a narrow
column), "permit holders only" on the schedule line, "PERMIT HOLDERS" on the other side's badge and the hover card.

A watch on a British city gets British pushes with no field of its own (`lib/cities.js` gb from city-configs' `lang`): "Permit
holders only from 9am tomorrow" / "Belsize Park Gardens (Southwest side): permit holders only 9am to 6.30pm. Without a permit,
move your car before then.", then "🚗 Move your car · ~30 min"; a loading side "No parking from 8.30am tomorrow"; "I moved my
car" answers "Next restriction: Thu 17 Dec, 8.30am."; the timer "Your 2 hours on … end at 3.40pm." The saved rule keeps flag 256
(`api/_spot.js`). Pay by phone and free sides have no alerts, as in Austin.

**Suspensions** (`lib/camden-suspensions.js`, SF's `lib/tow.js` names): one line under the street's name while a suspension on it
is on or starts within 3 days, "Bay suspended · now until Fri 22 Jan · north side", "Bay suspended · Thu 17 Dec, 8.30am to 6.30pm";
long works with no live suspension ("Suspension not live, spaces unavailable") dashed: "Bays out of use here until 16 Feb 2028 ·
temporary traffic restriction". Its ⓘ: why, when, where (the Council's words, unless "Waiting for review"), the bays in the
signs' words and spaces, the side, the reference, "Source: Camden Council, Parking Suspensions (Open Government Licence v3.0),
updated 14 Dec." and "The posted sign wins." The street's own spaces only: within 20 m of its line, along it, on a road of its
name. No suspension or a failed read: no line, never a line that says a street is clear.

## The price on the paid card (15 December 2026)

The shared paid card (index.html paidCard, Barcelona's) shows a pay by phone side's price an hour, from segments.json's `paid`
table (rule[7]), no maximum stay (decision 1) and no zone line: "£4.05 to £9.50 an hour", then its hours ("Mon to Sat, 9am to
6pm"), then "Quote the location number on the bay's sign · check the sign for the maximum stay". The span runs from the cheapest
band to the dearest with its air quality surcharge, as the Council writes each tariff: an electric car £4.05, a band 1 car £4.87
plus £1.21 (petrol) or £2.43 (diesel), a band 2 car £6.33 plus £1.58 or £3.17, so a band 2 diesel £9.50 (`tariffSpan`). Each side
takes its paid bays' most common tariff; all 375 pay by phone sides have one: £4.05 to £9.50 (156 sides), £5.10 to £11.93 (126),
£7.00 to £16.38 (93).

## What the map can and cannot say

- It can say: this side is permit holders only until 6.30pm, free until Monday 8.30am, pay by phone until 6pm, no parking at any
  time; a bay suspension on the street; with alerts before permit and loading hours.
- It cannot say: yellow lines (not in the data), dropped kerbs, a bay's maximum stay (left out: check the sign), its price (the
  shared paid card, next), which
  bays of a mixed side are which, house numbers. A blank street is not free.

## Open questions

For the owner:
1. **Mixed sides**: half the pay by phone PCNs land on sides drawn as permit holders only, where pay bays are a minority. A line
   on such a side's card ("Also pay by phone bays here") would need a field in segments.json.
2. Duluth, Rochester and Syracuse cite OpenStreetMap (ODbL) for odd and even sides and carry no licence mark; Camden's segments are
   OpenStreetMap's ways and carry one (europe.md's question).

For the Council:
1. The public holiday page: is 24 December 2026 a bank holiday enforcement day? (CURB enforces it, as the PCNs of 2025 show.)
2. Maximum stays: Huntley Street (location 14140) and St Cuthbert's Road (13140) disagree with their plates.
3. Are the CA-F evening hours (to 11pm) permanent? The experimental order expired 8 April 2026; the data and 2025 plates have them.
4. "Waiting for review" in a suspension's location: does it mean the place isn't written yet (CURB's reading), or that the
   suspension isn't approved?
5. Street centrelines with the bays' road names, or USRNs on the bays, would place them without OpenStreetMap.
6. Resident bays at every hour on a bank holiday: the Council's page says it doesn't enforce resident bays then; CURB keeps
   the 34 sides for permit holders at every hour restricted (flag 1, as every side restricted at every hour). Free them?

## Launch (15 December 2026)

- Done 15 December: the shared paid card on main (Barcelona, 24fe7c71), Camden's prices wired in (below), the launch commit.
- The readable pages (`/camden/about`, `/camden/n`), written at launch by `scripts/cities/city-pages.mjs` and `city-hoods.mjs`
  through `lib/i18n-gb.js` (gbHtml: "Thursday 1 January 2026", "a PCN", "neighbourhood", a block a "section" since the pages
  count streets too), the about page with `words.owner` ("the Council's page"): read once generated, British throughout. Two
  fixes the launch test found: the kerb rule had turned CURB's own address into "kerb.guide" in the share tags (og:url,
  og:image, twitter:image) of the map and the readable pages, and the British words made 14 neighbourhood pages' descriptions longer
  than 160 characters after they were picked. The rule now leaves "curb.guide" alone, and a British page's description is
  measured as it reads (city-hoods.mjs pickDesc).
- Fixed at launch, found in its screenshots: the permit line under the facts ("Permit holders only: ... Outside the hours
  anyone can park.") showed on the 302 sides with no permit hours too, where it is wrong: 209 Blue Badge, car club, charging
  and other bays at any time, 91 loading, doctors', market trader and other timed bays, and 2 free sides. They now read
  city.json `noPermitAfterpass`, "Parking against the sign: a £160 penalty charge notice, £80 if paid within 14 days."
  (city-page.mjs, for a side none of whose rules carry the permit flag 256); check-city reads one.
- The usual first city of a country (europe.md): Request a city answers "Camden" with "UK", "United Kingdom", "England",
  "London" or "Greater London", never the name alone (Camden, New Jersey, stays a request like any other), nor "London" alone;
  client errors count GB; /about, README and llms.txt count 48 cities in the US, Canada, Spain and the UK; the share card's
  words are city.json's `og`.
- After launch (15 December, from the screenshots): the pay by phone sheet says the maximum stay once, in the card's line
  ("check the sign for the maximum stay"), no longer in the line under it too (city.json paidAfterpass).
- After launch: the 34 sides whose bays are permit holders only at every hour (of the 209 restricted at every hour) carry the permit flag on their seven
  all-day rules (1 | 32 | 256, `report.json` out.allHoursPermitSides): they read "Permit holders only / Any time", the kind the
  Dutch build added (8db90621), with the plain line under them ("Parking against the sign: ...": they have no "outside the
  hours"). The other 175, Blue Badge, car club, charging and other bays a car can't use, stay "No parking / Any time". Like
  every side restricted at every hour, those 34 keep flag 1, so a bank holiday doesn't stop them, as before: the Council's
  page says it doesn't enforce resident bays then (open question 6).
- The camden.gov.uk pages (holidays, suspensions, payment) sit behind a bot check that this build's tools may not pass: read them in
  a browser and confirm the holiday rule and the Christmas days above.
  READ 15-Dec-2026 in a browser (www.camden.gov.uk/parking-public-holidays, its Christmas and New Year table for 2026-27):
  Wed 23 and Thu 24 December enforcement (CURB's 24 December stands); Fri 25 December no enforcement at all, not even double
  yellow lines; Sat 26 and Sun 27 December enforcement (normal days); Mon 28 December and Fri 1 January "bank holiday
  enforcement". That is data/camden/city.json's holidays exactly (2026-12-25, 2026-12-28, 2027-01-01). On a bank holiday the
  Council still enforces double yellow lines, loading bans, bus stops, zig-zags, dropped footways, car club, coach and diplomatic
  bays, dedicated disabled and blue and green badge bays, electric vehicle charging bays and suspended bays; it doesn't enforce
  resident and shared use bays, single yellow lines, paid for bays, business permit, doctors', loading and market trader bays.
  The suspensions page: yellow warning signs on the street are the source ("Refer to these signs for the exact location ... and
  up-to-date information"), booked at least 3 days ahead, 17 advised; nothing on "Waiting for review". The zones page lists no
  hours (a map search only), so CA-F's evening hours stay an open question for the Council.
- Fixed (15 December, from that page): the bays a car can't use that the Council enforces on bank holidays (Blue Badge, green
  badge, dedicated disabled, car club, electric charging, diplomatic and coach bays, and those its page doesn't name: taxi
  ranks, ambulance, police, bike and cycle hire) are `held` in the build, their runs flagged 1 | 32, so bank holidays don't
  stop them; doctors', market trader and loading bays still stop. 14 timed sides changed (`report.json` out.heldSides); a test
  reads one on 28 December 2026.

## Build

`node scripts/cities/camden.mjs` (add `--refresh` to fetch again; about 40 MB cached in `private/cache/camden/`, gitignored),
then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/camden.pmtiles`, cut with `pmtiles extract` from planet build
20261214 over the region `basemap-city.mjs` would use: z12 tiles around every block, z0 to 13; its line in
`basemap/cities/index.json`), `node scripts/cities/city-page.mjs camden`, and `node scripts/check-city.mjs camden <site>`. Tests:
`scripts/cities/camden.test.mjs`, `lib/i18n-gb.test.mjs`, `lib/camden-suspensions.test.mjs`, `lib/notify-core-gb.test.mjs`.
