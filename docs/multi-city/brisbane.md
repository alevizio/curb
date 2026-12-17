# Brisbane

Built 15 December 2026 (`scripts/cities/brisbane.mjs` → `data/brisbane/`), following [city-build.md](city-build.md), Lisbon's way of
cutting a block where its kerbs' rules begin and end ([lisbon.md](lisbon.md)) and the kinds Geneva, Copenhagen, Valencia and Amsterdam
use. CURB's first city in Australia, and the first outside Europe and the Americas, in Australian English (`lib/i18n-gb.js`, `'en-AU'`).
**Public since 15 December 2026** (`scripts/cities/public.mjs`; owner: data + licence + gates = publish, Street View 11 of 11). Every
number below is in `data/brisbane/report.json`. No people's names.

## Short version

- **What is on the map**: 12,659 kerb sides on 8,449 blocks (10,467 blocks and pieces; 3,521 blocks cut where a rule begins or ends):
  - **No stopping at any time**, 11,196 sides: 10,942 yellow edge lines and 254 clearways "AT ALL TIMES", drawn in the no stopping ink
    ("No stopping at any time", fine "$345 to $518", tow away, no alerts).
  - **Clearway hours**, 615 sides: no stopping in the hours on the signs, tow away (rules flagged 2 | 32), drawn and alerted like any
    side with no parking hours, and worded "Clearway" on the page and in the pushes ("Clearway / Until 9am", "Clearway from 7am
    tomorrow", "… clearway 7am to 9am, tow away. Move your car before then.").
  - **Metered**, 802 sides: the shared paid card, "$6.85 an hour · 3 hours max", the side's hours ("Mon to Fri, 7am to 7pm, 7pm to
    10pm · Sat to Sun, 7am to 7pm"), the zone line ("Zone 1 · first 15 minutes free · capped at $18.25 a day · pay by app only").
  - **Metered, then clearway**, 46 sides (35 kerbs, 3.4 km, owner pick 2026-12-15): a metered kerb that is a clearway in the peaks
    (its meters' record says so: "CLEARWAY 7AM-9AM,4PM-7PM MON-FRI TOWAWAY"), read by the hour in the page's mixed view (below).
- **The clearways follow their signs**: the Clearways layer's `operational_time` disagrees with the Council's own sign register on about
  one line in five (Merivale Street's south-west side typed "7AM-9AM 4PM-7PM", signed "AT ALL TIMES"; Newnham Road's north side typed
  6:30 to 9:30 AM, signed 3:30 to 6:30 PM). Each 5 m of a clearway now takes the hours of its nearest clearway sign within 12 m of the
  line: 387 lines agree with their signs, 142 had hours corrected (19.8 of 86.2 km placed), 113 have no sign and keep their own (9.1 km).
  After it, of the 570 clearway sides with a sign on them, 554 match their signs, 14 change hours partway (a side drawn with the hours
  of most of it) and 2 don't (Ann Street, where one sign stands nearer the next block's line).
- **Street View**: 11 sides read, 11 agree (table below). The first read, Merivale Street, disagreed with the layer and led to the fix above.
  Then 4 metered, then clearway sides: 4 agree on the view's hours, 2 with a note (a 2022 plate's longest stay, a loading zone along
  part of a kerb).
- **Left out for a second pass**: the 51,984 signs' own rules (time limits, 2P, 1/4P, permits, loading, bus, taxi and mail zones, timed
  no stopping and no parking), the 23 traffic and permit areas' default limits, event day rules (Suncorp Stadium, the Gabba, Ballymore,
  the Tennis Centre: by hand later, owner pick 2026-12-15), 66 metered sides (70 meter zones) whose meters name a bus, loading, taxi
  or timed no stopping rule on the kerb. A blank kerb is not in the data, not free.
- **Holidays**: Queensland Road Rules s 318(3), read in the Regulation in force on 11 December 2026: a sign that names days of the week
  has no effect on a public holiday unless it says so; one with no days applies every day. One exception, for clearways only (owner
  pick 2026-12-15): a clearway sign that names every day ("MON-SUN", 11 sides) applies on public holidays too, the safer reading over
  s 318(3) read literally, as a wrong "free" costs a tow. Every other sign, meters included, keeps s 318(3). Queensland's 2026 and
  2027 holidays as qld.gov.au lists them, the Ekka (Royal Queensland Show, Brisbane only: 12 August 2026, 11 August 2027) among them.

## What the Council publishes

All on data.brisbane.qld.gov.au (Opendatasoft, mirrored on data.qld.gov.au), CC BY 4.0, "© Brisbane City Council", read 15 December 2026.

| Need | Dataset | Notes |
|---|---|---|
| Clearways | [Parking — Clearways](https://data.brisbane.qld.gov.au/explore/dataset/parking-clearways/) | 648 lines, 89.5 km, monthly (last 19 November). Drawn 7 to 16 m from the OSM centreline on the kerb they hold, one per kerb (Coronation Drive's on its city side only). "Clearways are also tow away zones"; "If there are no times on the sign, the clearway applies 24 hours a day" |
| Yellow lines | [Parking — Line locations](https://data.brisbane.qld.gov.au/explore/dataset/parking-line-locations/) | 53,829 lines; 33,013 "No Stopping", yellow, in service (1,126 km), with their street and suburb |
| Clearway signs | [Parking — Sign locations](https://data.brisbane.qld.gov.au/explore/dataset/parking-sign-locations/) | 51,984 points; 2,209 clearway signs with their days and times (":7am-9am ,MON-FRI:4pm-7pm", "MON-FRI:7:00AM-7:00PM", "AT ALL TIMES:-") |
| Meters | [Meter locations](https://data.brisbane.qld.gov.au/explore/dataset/brisbane-parking-meters/) | 943 zones, 8,979 bays: days, hours, weekday and after hours rates, longest stay, tariff zone, daily cap, pay by app only, any other kerb rule |
| Rules | [Street parking rules and signs](https://www.brisbane.qld.gov.au/transport-and-parking/parking/street-parking-rules-and-signs), [Parking meters and fees](https://www.brisbane.qld.gov.au/transport-and-parking/parking/parking-meters-and-fees), [Parking tickets and fines](https://www.brisbane.qld.gov.au/transport-and-parking/parking/parking-tickets-and-fines), [Towed and seized vehicles](https://www.brisbane.qld.gov.au/transport-and-parking/parking/towed-and-seized-vehicles) | "Yellow lines work the same way as full-time No stopping signs and apply at all times"; Zone 1 $6.85 an hour up to 3 hour meters, $4.50 for 4 hours and longer (capped $18.25), weeknights and weekends $3.70; 15 minutes free |
| Holidays | [qld.gov.au public holidays](https://www.qld.gov.au/recreation/travel/holidays/public), [Road Rules Regulation 2009](https://www.legislation.qld.gov.au/view/whole/html/inforce/2026-12-11/sl-2009-0194) s 318 | Christmas Eve's 6 PM to midnight is a part day holiday: left out (a date stops a whole day's rules; over-warning those hours is the safe side) |

Contact for the data: the portal's feedback form or the Contact Centre, 07 3403 8888 (not written to).

## How it was built

- **Streets**: OpenStreetMap (ODbL), trunk to residential roads and named service roads, in four Overpass tiles over the Council's lines;
  68,118 ways cut into blocks at every junction (`barcelona.mjs blocksOf`).
- **Clearways**: each line in 5 m pieces, each on the nearest arterial (OSM trunk to tertiary) within 20 m running within 37° of it, else
  any street; its side by which side of the block it lies (none within 3 m of the centreline); its hours from its nearest clearway sign.
  "AT ALL TIMES" is no stopping at any time.
- **Yellow lines**: 5 m pieces on the nearest block of their own street within 25 m (else any within 8 m), side by where they lie.
- **Meters**: each zone on the nearest block of its street within 30 m, on the side its point lies; a side is metered all along the block
  when its zones' bays (6 m each) hold a quarter of it or 30 m. Rates by window: weekdays before 7 PM the weekday rate, evenings and
  weekends the after hours rate. A side whose zones name a clearway on the kerb and nothing else ("CLEARWAY 7AM-9AM,4PM-7PM MON-FRI
  TOWAWAY", "C/W 7-11AM,2-7PM MON-SAT TOWAWAY") is metered, then clearway: its paid rules around the clearway's hours, then the
  clearway's. The clearway's hours are the side's own clearway signs' where the Clearways layer draws one along it (35 sides; 32 agree
  with the meters' record, 3 don't: Ipswich Road's meter says 4 to 7 PM, its signs and Street View 4 to 6 PM; Ann Street's says Monday
  to Saturday, its signs and Street View Monday to Friday), else the meters' record's (5 sides). A zone naming any other rule ("BUS ZONE
  4PM-7PM", "LOADING ZONE 5AM-7PM", "NO STOPPING 7AM-9AM", a taxi zone, alone or beside a clearway) leaves its side out, as before: a
  clearway the Clearways layer draws there shows (its tow, its alert) and the meter doesn't.
- **A side's rule**: a rule is drawn where it runs 25 m or more (a corner's 10 m of yellow line, the road rule's own 10 and 20 m, is left
  out), joined across 10 m gaps, run to the block's end within 10 m, all the block at 80% of its kerb; on each piece of a block a side
  takes its strictest rule covering half of it: no stopping, then a meter under a clearway, then a clearway's hours, then a meter.
- **Rules**: no stopping `[d, 0, 24, 31, 0, 99]` (1 | 2 | 32 | 64) every day; a clearway's windows flag 2 | 32, plus 1 where its sign
  names no days ("DAILY", "7AM - 7PM") or every day ("MON-SUN"); a meter's windows flag 128 at their rate (`paid`, 31 entries). Signs
  naming some days stop on holidays (s 318(3)); every meter's hours name days, so meters stop on them, "MON-SUN" too.
- **Neighbourhoods**: the suburbs in the Council's data; the welcome card shows the 24 with most kerb drawn.

## Australian English

`lib/i18n-gb.js` gains its second dialect (city.json `languages: ['en-AU']`): the British page, then Australia's words where Britain's
differ: "8:30am" (owner pick 2026-12-15; the separator is `CLOCK_SEP`, one line), "Metered parking" and "METER" for paid, "Meter" for the
other side's fact, a "fine" (never a PCN), "public holiday", towed (never removed), "suburb", "Ute", "Surf wagon", "No stopping"; "kerb",
day first dates and CURB's own name as Britain has them. A city's own words come in as phrases (city.json `words_au.phrases`: Brisbane's
"Clearway" wherever the page says "No parking", since its only no parking windows are clearways). The readable pages go through the same
dialect (`city-pages.mjs britishOf`). Pushes (`lib/notify-core.js`, `lib/cities.js au`): the clock from `CURB_GB.CLOCK_SEP`, the City's
word for its no parking rule (`words_au.ban`, "Clearway") and "tow away" where the City tows (city.json `tow: 'yes'`). No language switch.
City-page edits added for any city: `kindFines` (a kind's own fine: Brisbane's no stopping sides "$345 to $518") and `noStopAfterpass` (a no
stopping side's own line); every other page is byte for byte as before.

## Metered, then clearway (15 December 2026)

Owner pick 2026-12-15 (open question 1 below). A metered kerb that is a clearway in the peaks is the page's "paid, then residents
only" view (Valencia's orange zone, Lisbon's nights: CLAUDE.md) with a clearway as the rule outside the paid hours: `city-page.mjs`
MIX_BAN (its rows' test, flag 32 without 256, and its words), the same markMix, mixNow and alerts, so Valencia's and Lisbon's pages
stay byte for byte. In its paid hours it is a metered side: "Metered parking / Until 4pm", the paid card (price, longest stay, its
paid hours around the clearway, zone), the clearway's next window as its facts ("Clearway Wed 4pm to 7pm · In 6 hr") and line, the
paid line then city.json `mixedAfterpass` ("Clearway: no stopping in its hours. A car left there is towed: a $518 fine plus the tow
company's release fee."). In the clearway's hours it reads as Brisbane's clearways do: "Clearway / Until 9am", red, "Ends in 1 hr",
the $518 fine, the window's line and holiday card, then the paid card (the next paid window's rate) and the clearway line. Outside
both, "Park until Thu 7am". Its alerts arm the clearway windows only (its paid rules stay out of the watch), and pushes read as any
clearway's ("… clearway 7am to 9am, tow away"); the other side's row and the hover card say "Clearway until Wed 9am" (the view's
words, "No parking until", in Brisbane's). The street pages: "Paid Mon to Fri 9am to 4pm; Mon to Fri 7pm to 10pm; Sat and Sun 7am
to 7pm; Clearway Mon to Fri 7am to 9am, tow-away; …" (`city-hoods.mjs`). `check-city.mjs` reads one an hour into a weekday clearway
that a paid window follows, and an hour after it.

## Oceania on /cities

`scripts/cities/hub-map.mjs` CONTINENTS gains `oceania` (Australia and New Zealand, Albers at -18 and -36, Australia's state lines;
`node scripts/cities/hub-map.mjs oceania` writes only its own files) → `basemap/oceania.svg` (1000×606) and `oceania.json` (48 KB);
`city-pages.mjs` writes a continent's section after North America's for Europe and Oceania alike ("Oceania", "By country.", its cards under
Australia, a jump link); `index.html` CONTINENTS has its window for the zoomed out outlines. Nothing shows until Brisbane is public: /cities
and every about page come out byte for byte the same today. Its launch adds it to CITY_MAPS (configs.mjs), so a first visit in Brisbane
opens it and one elsewhere in Australia is shown Oceania's maps (first-visit.test.mjs and check-first-visit.mjs with a stand-in).

## Street View

Read on 15 December 2026 in Claude in Chrome, the camera aimed at the Council's own sign points on the side. 11 sides, 11 agree.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Merivale Street, south-west side, Ernest St to Tribune St (26336174-26336194.1) | No stopping at any time (a clearway at all times) | "C … AT ALL TIMES" plates (118 Merivale St) | Nov 2024 | Agrees (the layer's 7-9, 4-7 disagreed: fixed from the signs) |
| 2 | Abbotsford Road, west side, at Folkestone St (11984815025-26336529) | Clearway Mon to Fri 4 to 7pm | "C, tow away, 4-7 PM Mon-Fri" over a bus zone 7-9 AM | Aug 2019 | Agrees (the morning bus zone isn't on the map) |
| 3 | Logan Road, east side, Upper Mount Gravatt (253449483-12164853312) | Clearway Mon to Fri 3 to 7pm, Sat 10am to 2pm | "C 3-7 PM Mon-Fri, 10-2 Sat, tow away", 2P all other times | Oct 2024 | Agrees |
| 4 | Ipswich Road, north-west side, Annerley (21477700-317932487) | No stopping at any time | A continuous yellow edge line | Sep 2026 | Agrees |
| 5 | Rogers Street, south side, West End (88485869-88485867) | No stopping at any time | A continuous yellow line | Sep 2024 | Agrees |
| 6 | Torrington Street, east side, Spring Hill (75124478-26334572) | No stopping at any time | No stopping signs, no cars | Sep 2020 | Agrees |
| 7 | Wynnum Road, north side, Norman Park (77667884-313154801) | No stopping at any time | A continuous yellow line | Sep 2026 | Agrees |
| 8 | The Esplanade, north-west side, St Lucia (11834788135-1438207435) | No stopping at any time | A continuous yellow line (the St Lucia traffic area's 2P sign behind it) | Jun 2026 | Agrees |
| 9 | Moggill Road, north side, Indooroopilly (47490405-47490444) | No stopping at any time | A continuous yellow line | Aug 2018 | Agrees |
| 10 | Carl Street, east side, Woolloongabba (119106846-1583480711) | Metered, $3.45 an hour, 12 hours, Mon to Fri 7am to 7pm, Zone 2 | "12P METER 7am-7pm", zone plate | Nov 2024 | Agrees |
| 11 | Merivale Street, north-east side (26336174-26336194.1) | Metered, 3 hours, Zone 1 | "3P METER", zone 5394, cars in its bays | Nov 2024 | Agrees |

The metered, then clearway sides, read the same day (a meter and a clearway sign on one kerb). 4 sides, 4 agree on the view's hours:

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 12 | Ipswich Road, east side, Woolloongabba (1312962672-183922588) | Clearway Mon to Fri 7 to 9am, 4 to 6pm; metered 9am to 4pm, $6.85, 2 hours | "C 7-9, 4-6 Mon-Fri, tow away" over "2P METER 9-4" | Oct 2026 | Agrees (its meters' record says 4 to 7 PM; the signs, 4 to 6) |
| 13 | Turbot Street, north-west side, Creek St to Bowen St (73074311-26335167) | Clearway Mon to Fri 7 to 9am, 4 to 7pm; metered 9am to 4pm, 7 to 10pm, weekends 7am to 7pm, 3 hours | "C 7-9, 4-7 Mon-Fri, tow away" over "3P METER 9-4, 7-10, 7-7", zone 4273 | Jul 2022 | Agrees |
| 14 | Wickham Street, south-east side, Ballow St to Constance St (26335152-26335153) | As Turbot Street's | "C 7-9, 4-7 Mon-Fri, tow away" over "1P METER 9-4, 7-10, 7-7", zone 4355 | Jul 2022 | Agrees on the hours; the 2022 plate says 1P where the zone's record (and the card) says 3 hours |
| 15 | Ann Street, north-west side, Clark Lane to Wharf St (288428645-12317670245.1) | Clearway Mon to Fri 7 to 11am, 2 to 7pm; metered 11am to 2pm, 7 to 10pm, 3 hours | "C 7-11, 2-7 Mon-Fri, tow away" over "3P METER 11-2" on its south-west part; at 417 Ann St the same clearway over "LOADING ZONE 11-2 Mon-Fri" on its north-east part | Jun 2025 | Agrees on the clearway (Monday to Friday, its signs, not its meter's record's Monday to Saturday); the loading zone, a sign's own rule, isn't on the map |

Not counted, where the imagery couldn't tell: Caxton Street's north-east side (a clearway "C" over 2P, its hours unreadable), Waterworks
Road's north side (a T2 transit lane sign with a small plate under it), Wickham Terrace (a bus in the way), Austin and Wyandra Streets (no
sign readable), Crown Street (imagery from 2007), Kingsford Smith Drive (a junction, no kerb in view).

## Event notices from QLDTraffic (17 December 2026)

The owner's go, 17 December 2026 ("Can you do it?"). TMR issued CURB a private QLDTraffic key that day (2,000 requests a second, 100,000
a day; the data CC BY 4.0, commercial use too), asked for its credit ("QLDTraffic data © State of Queensland (Department of Transport and
Main Roads), licensed under Creative Commons Attribution 4.0 International (CC BY 4.0)", with links to QLDTraffic and the licence where
practical) and said parking restrictions are in a notice only where the event's details record them. The Gold Coast shares all of it.

- **The function**: `api/qld-events.js?city=brisbane` (`api/_qld-events.js`) reads `https://api.qldtraffic.qld.gov.au/v2/events` with
  `QLDTRAFFIC_API_KEY` (Vercel env, added by the owner; server only), one read for both Queensland maps, kept 10 minutes in the instance
  and at the edge. A failed read serves the last good one for up to 6 hours, else an empty list; no key, an empty list and no call. Kept:
  special events, closures (the impact, or a recurrence's, is "Closures") and notices whose text mentions parking, with a point inside the
  map's bounds, not ended, starting within 4 days, not a closure marked Reopened. Each trimmed to its road's lines and points (v2's area
  alert polygon left out), type, impact, description, advice, information, roads, start, end, days, times, last update, an http(s) link,
  and whether its whole text says "parking restrictions".
- **The line**: on a street the event's road passes within 40 m of, beside it (not only past its ends, so a cross street at the end of a
  closure isn't on it), while the event is on or starts within 3 days in Queensland time; amber, SF's temporary no parking line.
  "Special event · Fri 18 Dec, 5pm to 11pm · parking restrictions", "Road closed to all traffic · now until 3pm"; an event over weeks that
  names its days ("Sunday, 6am to 3pm, until Sun 27 Jun 2027") only when one of them falls in the 3 days. "Parking restrictions" only
  where the event's text says so. The details: the event's own words as written (the en-AU layer leaves them alone, so "No parking" never
  becomes "Clearway"), when, its times, last update, its reference, TMR's credit with QLDTraffic linked, and "The posted sign wins. Check
  it before you leave the car." No event, no key or a failed read: no line, never one that says a street is clear.
- **Credit**: the about page's sources, the licence linked (the source's `licenseUrl`).
- **Checked** with a fixture, never the real API: `lib/fixtures/qld-events-v2.json`, QLDTraffic's public `events.geojson` (2018) with
  Suncorp's and the Gabba's notices, re-dated to December 2026 in v2's shape, plus four made for what it lacks (a Sunday market with an
  area alert, a Reopened closure, a notice with no end, a Gold Coast street festival). Suncorp's notice falls on 25 of Brisbane's streets
  (Castlemaine Street, Caxton Street, Hale Street, Milton Road), the Gabba's on 15. Screenshots: `qld-event-brisbane-line.png` and
  `qld-event-brisbane-details.png` in `~/Documents/curb-next-cities/shots/`.
- **Not yet**: the kerb's colour and alerts (the line is the card's only), and the stadium traffic areas' own event day limits, which the
  notices name but the map doesn't draw.

## What the map can and cannot say

- It can say: where a clearway stands and its hours, as its signs read; where a yellow line or a clearway at all times means no stopping;
  a meter's hours, rates, longest stay, zone, free minutes and daily cap; a metered kerb that is a clearway in the peaks, paid between
  them; what Queensland's public holidays change.
- It cannot say (yet): time limits (2P, 1/4P), permit and resident permit excepted parking, loading, bus, taxi and mail zones, timed no
  stopping and no parking signs, the traffic and permit areas' default limits, event days (only QLDTraffic's notices, on a street's card:
  above), school zones, temporary signs. The signs hold most of it, a second pass.

## Open questions

For the owner:
1. ~~**A metered kerb that is a clearway in the peaks**~~ Decided 15 December 2026: the "paid, then clearway" view, built the same day
   (46 sides above). Still left out: 66 metered sides whose meters name a bus, loading, taxi or timed no stopping rule.
2. ~~**"MON-SUN" on a clearway sign**~~ Decided 15 December 2026: it applies on public holidays too, as "DAILY" does (11 sides; the
   safer reading, as a wrong "free" costs a tow). Clearways only: every other sign keeps s 318(3) read literally.
3. **Signs as the clearways' hours**: the sign register wins over the Clearways layer where they differ (142 lines); 113 lines have no
   clearway sign within 12 m and keep the layer's hours, the less certain part (9.1 of 86.2 km).
4. **Second pass**: the signs' own rules (time limits, permits, loading zones), each run from its sign the way its arrow points; and the
   23 traffic and permit areas' defaults (most: 2 hours, 7am to 6pm weekdays and to noon on Saturdays, unless a sign says otherwise),
   typed from the Council's "Traffic and parking permit areas" page.

For the Council (not written to):
1. The Clearways layer's hours disagree with the sign register on 142 lines (Merivale Street, Newnham Road, Wellington Road, Wickham
   Street): which is current?
2. 13 clearway lines carry no hours ("NO TIME DATA AVAILABLE", blank).

## Launch (15 December 2026)

`brisbane` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s order
(configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs
brisbane` (the share card: a CLEARWAY / MON – FRI / 7–9 AM / TOW AWAY sign, "from Brisbane City Council open data") and `npm run
build:llms`, with: Oceania's map on /cities with Brisbane's pin and its card under Australia, the maps' zoomed out outlines over
Australia and New Zealand, a first visit in Brisbane opening it (one elsewhere in Australia shown Oceania's maps), Request a city's
names (Brisbane by Australia or Queensland, never Brisbane, California: api/_live-cities.js), app events from Australia
(api/client-error.js), and the README's and /about's 64 cities. Both open questions above go to the owner after the launch.

## Build

`node scripts/cities/brisbane.mjs` (add `--refresh` to fetch again; the Council's GeoJSON exports, 170 MB, and the four OSM tiles cached in
`private/cache/brisbane/`, gitignored), `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/brisbane.pmtiles`, 9.1 MB, cut with
`pmtiles extract` from planet 20261215 over the region basemap-city.mjs uses, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs brisbane`, `node scripts/check-city.mjs brisbane <site>`. Tests: `scripts/cities/brisbane.test.mjs`,
`lib/i18n-gb.test.mjs`, `lib/notify-core-au.test.mjs`, `first-visit.test.mjs`, `scripts/cities/launch.test.mjs`.
