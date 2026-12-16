# Melbourne

Built 16 December 2026 (UTC) (`scripts/cities/melbourne.mjs` → `data/melbourne/`), following [city-build.md](city-build.md), Perth's way of
placing a City's bays on their kerb ([perth.md](perth.md)), the Gold Coast's loading zones ([gold-coast.md](gold-coast.md)) and Sydney's
southern daylight saving ([sydney.md](sydney.md)). CURB's fifth city in Australia, its first in Victoria (Australia/Melbourne: AEDT, UTC+11,
from the first Sunday of October to the first Sunday of April; AEST, UTC+10, the rest of the year). **A preview, not public**: Street
View read 18 sides and 4 disagreed (below), more than the owner's 1 in 6, so it waits on the owner's call. It covers the City of
Melbourne's metered kerbs and loading zones where the City's bay sensors place them, and says so. Every number below is in
`data/melbourne/report.json`. No people's names.

## Short version

- **499 kerb sides on 452 blocks and pieces** (481 blocks cut where a zone begins or ends), from the City's sign plates:
  - **Metered**, 355 sides (12.4 km): the shared paid card at the City's fee for the hour and area, "$7.30 an hour · 2 hours max", the
    side's hours ("Mon to Fri, 7am to 7pm, 7pm to 10pm · Sat to Sun, 7am to 10pm"), "Central city"; 32 sides along the central city's
    edge with no price ("the price on the meter").
  - **Metered, then a loading zone**, 142 sides (3.4 km): a loading zone 7am to 4pm on weekdays and metered after it and at weekends
    ("LOADING ZONE 30 MINUTE 7am-4pm MON-FRI" over "2P METER 4pm-10pm MON-FRI, 7am-10pm SAT & SUN"), the page's "paid, then no parking"
    view with its no parking hours a loading zone's: "Loading zone / Until 4pm", its $209 fine and line, alerts before it.
  - **Loading zones**, 2 sides.
- **By area**: the CBD 291 sides, Carlton 131, East Melbourne 46, West Melbourne 26, Southbank 5. The municipality's other suburbs
  (Docklands, North Melbourne, Kensington, Parkville, South Yarra) have no side: their zones are plain time limits (left out, below), have
  no sensor, or their sensors have gone silent.
- **No clearways, no stopping or no parking signs**: no open data has them (Victoria's clearway layer is gone with its host), and the
  plates never carry them. A zone whose weekday plates leave a hole, start after 7:30am or end before 6:30pm is left out, as a rule the
  data doesn't carry likely fills the hole (the City's own example is a "No stopping 4pm-7pm Mon-Fri" plate): 97 zones. The about
  page, the data notes and the FAQ say a blank kerb is not free.
- **Left out, blank on the map**: zones typed with a plain time limit ("2P", "1P", "4P", QP: 139), which Street View found metered
  ("2P METER AREA 968", "1P METER") with free hours the plates leave out; codes the City doesn't define (PP, SP, DP2P, FP15: 37 zones);
  zones whose plates hold two kinds at once (bays of different rules in one zone: 14); plated zones with no sensor (164: no side);
  916 sensors silent for more than 120 days before the newest reading (Royal Parade's showed a kerb that is now a loading zone); a
  loading zone that is time limited at other hours (no view for it).
- **Holidays**: Victoria's, with the City's day in lieu ("Melbourne City Council has decided to apply public holiday parking rules on the
  public holiday and the day in lieu"): both Boxing Day 2026 (a Saturday) and Monday 28 December, Christmas and Boxing Day 2027 and their
  additional days. Road Safety Road Rules 2017 r 318, as the City puts it: "If any day of the week is stated on the parking sign, that sign
  doesn't apply on a public holiday", so every plate (all name their days, "2P METER 7am-10pm MON-SUN" among them) stops on them; a
  "Mon-Sun" plate in the data is kept in force (flag 1), the stricter reading (none is built). Melbourne Cup Day (3 November 2026, 2
  November 2027) and the Friday before the 2026 AFL Grand Final (25 September) are in; 2027's Grand Final Friday is "Subject to AFL
  schedule" and stays out until it is set (signs kept in force that day).
- **Street View: 18 sides read, 14 agree, 4 disagree** (3 in categories now left out, 1 in the built data: Leicester Street signed "2P
  METER" where the plates say MP3P). Not public: more than 1 in 6.

## Sources

All read 16 December 2026 (UTC).

| Need | Source | Licence | Notes |
|---|---|---|---|
| Rules | [Sign plates located in each Parking zone](https://data.melbourne.vic.gov.au/explore/dataset/sign-plates-located-in-each-parking-zone/) | CC BY 4.0, City of Melbourne (the City's own portal; data.vic.gov.au's relist says "other-open") | 1,821 plates in 622 zones, modified 25 June 2026: zone, days ("Mon-Fri", "Sat-Sun"), start and finish, code. The dataset's description defines FP1P, MP2P, LZ30 and QP and says the display "indicates the parking period in hours, unless specific codes are used" |
| Placement | [On-street Parking Bay Sensors](https://data.melbourne.vic.gov.au/explore/dataset/on-street-parking-bay-sensors/) | CC BY 4.0, City of Melbourne | 6,324 in-ground sensors with their zone, processed 16 December 2026; 916 last heard more than 120 days before the newest |
| Streets | [Parking zones linked to street segments](https://data.melbourne.vic.gov.au/explore/dataset/parking-zones-linked-to-street-segments/) | CC BY 4.0, City of Melbourne | 926 links: a zone's street, to put its sensors on the right block |
| Fees | [Kerbside parking and fees](https://www.melbourne.vic.gov.au/kerbside-parking-and-fees) (read in Chrome: the site answers scripts with nothing) | City page | Inside the central city $7.30 an hour on weekdays before 7pm, $4.20 after 7pm and at weekends; outside it $4.20 and $2.10; "Within Southbank, off-peak rates begin at 4pm on weekdays"; free for 15 minutes in EasyPark. The central city's map: the Hoddle Grid, north to Dudley, William and Victoria streets, south to Clarendon Street, City Road, Southbank Boulevard and St Kilda Road, Siddeley Street to the west (traced in `CENTRAL`) |
| Holiday rule | [Parking signs and rules](https://www.melbourne.vic.gov.au/parking-signs-and-rules) | City page | Quoted above, with its example "2P Meter, Mon-Fri, 7am-10pm would not apply on a public holiday" and the day in lieu |
| Holidays | Business Victoria, [2026](https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2026) (updated 21 May 2026) and [2027](https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2027) (updated 2 December 2025) | Victorian Government pages | Typed by hand; "ANZAC Day is commemorated on the day it falls. There is no replacement holiday" |
| Fines | [Parking fines](https://www.melbourne.vic.gov.au/parking-fines); Merri-bek City Council's [refund note](https://www.merri-bek.vic.gov.au/my-council/news-and-publications/news/parking-fines-refund-scheme2/) | City pages | "Parking fines range from $104 to $209 for the 2026-27 financial year": half a penalty unit ($209.10) for overstaying or not paying (the most a council may set in the "discretionary range of penalties – ranging from 0.2 penalty units to 0.5"), one unit for a loading zone, which has a "statutory penalty" |
| Towing | [Towed and impounded vehicles](https://www.melbourne.vic.gov.au/towed-and-impounded-vehicles) | City page | "Clearway or Tow Away zone $504.70 ... $209" as at 1 July 2026; $984.68 after 14 days. Not on the map (no clearways), said in the FAQ and fine note |
| Streets, suburbs | OpenStreetMap (Overpass): roads and named service roads over the municipality; localities (admin level 9 or 10) | ODbL (segments.json marked) | |

Contact for the data: the City's open data [contact form](https://data.melbourne.vic.gov.au/pages/contact_us_form) (not written to).

## How it was built

- **A zone's week** (`weekOf`): each plate decoded (`codeOf`): MP<n>P a meter with an n hour limit, FP<n>P n hours free, LZ<n> a loading
  zone of n minutes; each day cut where its plates begin and end. Two kinds at once leave the zone out; two meters over the same hours
  take the shorter limit (MP2P and MP3P bays in one zone read 2 hours). Then the holes: every weekday must have plates, from 7:30am or
  before to 6:30pm or after, with no gap, and no day may have a gap. A Saturday ending at 12:30pm or a free Sunday is a sign's usual week.
- **A zone's use** (`useOf`): paid, paid then a loading zone, a loading zone (paid then time limited would be the shared view too; none is
  built). Its rules: each window on its day, flag 128 paid (its fee at rule[7]), 32 | 1024 a loading zone's (its 30 minutes).
- **Fees** (`paidEntry`, `cutAtRates`): a weekday window cut at 7pm (4pm in Southbank) so each paid rule carries its hour's fee; a block
  whose middle is within 20 m of the central city's edge has no price.
- **Placing** (Perth's way, with points): each live sensor on the nearest block within 30 m of its zone's street (another street's only
  within 12 m), not past the block's ends, on the side it lies; within 2 m of a two-way street's centreline it is centre parking, within
  0.5 m of a one-way carriageway's line it has no side. Most CBD streets are mapped as two one-way carriageways either side of the tram
  tracks, so a median's bays (Lonsdale Street's angle parking) are the median side of a carriageway ("North side" of the westbound one).
  A bay is 3 m either side of its sensor; a zone is drawn where its bays run 12 m or more, joined across 10 m gaps, to the block's end
  within 10 m, all of it at 80%; on each piece of a block a side takes its strictest zone covering half of it (a zone left out or with no
  plates, which leaves the piece blank, a loading zone, paid then a loading zone, paid), and of two zones of one use the one whose own
  bays lie along more of the piece.
- **Suburbs**: the OSM locality most of a block's bays lie in ("Melbourne" shown as "Melbourne CBD").

## Australian English and the shared view

Brisbane's dialect (`lib/i18n-gb.js` `'en-AU'`), with no city phrases (no clearways, so no `words_au`). The "paid, then no parking" view
(city-page.mjs MIX_BAN) with a loading zone's hours as its no parking ones (`loadMix`, only on a page with such a side: every other page
is byte for byte as before): the verdict is the page's own "Loading zone / Until 4pm", the facts "Loading zone" and $209, the schedule line
"loading zone, 30 min for vehicles loading", city.json mixedAfterpass (the loading zone's line, as loadingAfterpass); `loadMix` makes the
other side's row and the hover card say "Loading zone until" and the other side's fact "Loading zone", where Brisbane's say "No parking".
check-city reads such a side in its loading hours with the loading word and fine; sweep-window-words.test.mjs's car pill test skips a
mixed side, whose pill is a paid side's (hidden). Pushes: "Little Bourke Street (South side): loading zone 7am to 4pm. Move your car before
then." (lib/notify-core-au.test.mjs), never towed.

## Street View

Read on 16 December 2026 (UTC) in Claude in Chrome. The City's new signs carry the zone's number on an EasyPark plate, so each sign
confirms which zone it is. 18 sides read.

| # | Side (zone) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Lonsdale Street, median, Exhibition to Spring Street (7570) | 2 hours metered, 7am to 10pm every day | "2P METER 7-10 ↔" (its days small), 7570 | Nov 2025 | Agrees |
| 2 | Collins Street, north side, King Street to Church Lane (7362) | the same | "2P METER 7am-10pm MON-SUN ←", 7362, a GoGet permit zone beside | Dec 2025 | Agrees |
| 3 | Elizabeth Street, east side, Collins Street to Flinders Lane (7378) | Loading zone Mon to Fri 7am to 4pm, then 2 hours metered to 10pm; weekends metered 7am to 10pm | "LOADING ZONE 30 7-4" over "2P METER 4-10, 7-10", 7378 | Nov 2025 | Agrees |
| 4 | Waterfront Way, northeast side, Docklands (7232) | First build: free for 2 hours, Mon to Sat 7:30am to 6:30pm (plate "2P") | "2P METER AREA 968 7:30-6:30 MON-SAT" and "2P 7:30-6:30 SUN", 7232 | Nov 2025 | Disagrees: metered, and a Sunday limit the plates lack. Fixed: plain limit codes left out |
| 5 | Leveson Street, east side, North Melbourne (7739) | First build: free for 1 hour, Mon to Fri 7:30am to 6:30pm, Sat to 12:30pm (plate "1P") | "1P METER 7:30-6:30, 7:30-12:30" and a free 1P in the evenings, 7739 | Nov 2025 | Disagrees: metered. Fixed (the same) |
| 6 | Lygon Street, east side, Carlton (7076) | 2 hours metered, 7am to 7pm every day | "2P METER 7am-7pm MON-SUN ↔", 7076 | Nov 2025 | Agrees |
| 7 | Little Bourke Street, south side, Albion Alley to Staughton Place (7514) | Loading zone Mon to Fri 7am to 4pm, then metered | "LOADING ZONE 30 MINUTE 7am-4pm MON-FRI" over "2P METER 4pm-10pm MON-FRI, 7am-10pm SAT & SUN", 7514 | Nov 2025 | Agrees |
| 8 | Royal Parade, west side, Parkville (7800) | First build: 2 hours metered, 7am to 10pm (five sensors last heard January 2025) | "LOADING ZONE 30 MIN" and no stopping, no bays | Nov 2025 | Disagrees. Fixed: silent sensors left out |
| 9 | Lonsdale Street, median at Elizabeth Street (7551) | 2 hours metered, 7am to 10pm every day | "2P METER 7am-10pm MON-SUN ↔", 7551 | Nov 2025 | Agrees |
| 10 | Russell Street, east side at Little Bourke Street (7634) | the same | "2P METER 7am-10pm MON-SUN ←", no stopping →, 7634 | Nov 2025 | Agrees |
| 11 | Elizabeth Street, west side, A'Beckett to Franklin Street (7384) | the same | "2P METER 7am-10pm MON-SUN ↔", 7384 | Nov 2025 | Agrees |
| 12 | Russell Street, east side, Carlton (7632) | the same | "2P METER 7am-10pm MON-SUN" beside "P MOTOR CYCLES ONLY", 7632 | Nov 2025 | Agrees |
| 13 | Elizabeth Street, east side, north of Victoria Street (7393) | the same, outside the central city | "2P METER 7am-10pm MON-SUN ←" beside a disability bay, 7393 | Nov 2025 | Agrees |
| 14 | Pelham Street, north side, Carlton (7089) | 2 hours metered, 7am to 7pm every day | "2P METER 7am-7pm MON-SUN ←", 7089 | Nov 2025 | Agrees |
| 15 | Swanston Street, east side, Carlton (7119) | 2 hours metered, 7am to 10pm every day | "2P METER 7am-10pm MON-SUN ↔", 7119 | Nov 2025 | Agrees |
| 16 | Cardigan Street, east side, Carlton (7028) | 2 hours metered, 7am to 7pm every day | "2P METER 7am-7pm MON-SUN ←", no stopping →, 7028 | Nov 2025 | Agrees |
| 17 | Clarendon Street, west side, East Melbourne (7030) | the same | "2P METER 7am-7pm MON-SUN ↔", 7030 | Nov 2025 | Agrees |
| 18 | Leicester Street, east side, Carlton (7056) | Loading zone Mon to Fri 7am to 4pm, then **3 hours** metered (plates MP3P) | "LOADING ZONE 30 MINUTE 7am-4pm MON-FRI" over "**2P** METER 4pm-10pm MON-FRI, 7am-10pm SAT & SUN", 7056 | Nov 2025 | Disagrees on the longest stay (the map the looser): in the built data |

Not counted: Flinders Street's south side at Russell Street (imagery February 2023, before the City's new signs), A'Beckett Street (signs
edge on), Queen Street, Bourke Street, Collins Street at Bank Place, Gisborne and Eades Streets, Spring Street, Little Lonsdale Street and
Little Bourke Street at Celestial Avenue (no sign in reach), Bourke Street in Docklands, Kay Street, Little Collins Street, Haig Street and
Queensberry Street (imagery 2018 to 2022), Gresham Street (an indoor pano), Parliament Place (a 2024 user pano). Evidence:
`curb-next-cities/shots/melbourne-sv-01-lonsdale-paid-7570.png` to `melbourne-sv-17-leicester-2P-meter-vs-MP3P-7056.png` (Royal Parade's
not saved); the page's sheets: `melbourne-metered-russell-street.png`, `melbourne-loading-zone-little-bourke-street.png`,
`melbourne-loading-then-metered-little-bourke-5pm.png`.

## What the map can and cannot say

- It can say: the City's metered kerbs where its sensors place them, their hour's fee and longest stay, the loading zones on metered kerbs
  and their hours, Victoria's public holidays with the City's day in lieu, Melbourne's clock across daylight saving.
- It cannot say (yet): clearways, no stopping and no parking signs (no data), free time limits (their code doesn't say whether a meter
  applies), permit, disability and special zones, zones with no live sensor, other councils (Yarra, Port Phillip, Stonnington), event
  days (no City data; the Grand Prix is in Port Phillip), temporary signs.

## Open questions

For the owner:
1. **Street View, 4 of 18**: 3 disagreements were in categories now left out (plain time limit codes that are metered, silent sensors);
   the fourth is in the built data (Leicester Street, MP3P signed 2P; 34 sides carry MP3P). On the built categories 1 of 15 disagrees.
   Launch as is, cap MP3P sides at 2 hours (the stricter reading), leave MP3P sides out, or hold?
2. **Plain time limits** (139 zones, most of Docklands, North Melbourne and Kensington): metered in two of two signs read, with free
   hours the plates leave out. Ask the City for a code that says so, or leave them out (as now)?
3. **Zones with no sensor** (164 plated zones): the street segment links give their street, not their side.

For the City (not written to): what PP, SP, DP2P and FP15 mean; whether a plain "2P" is metered; MP3P at Leicester Street; the kerbside
restriction table behind the plates, with its clearway, no stopping and public holiday fields; the silent sensors.

## Build

`node scripts/cities/melbourne.mjs` (`--refresh` to fetch again; the City's exports, its metadata (the licence is checked on every run),
the OSM roads and localities cached in `private/cache/melbourne/`, gitignored), `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/melbourne.pmtiles`, 3.9 MB, cut with `pmtiles extract` from planet 20261215 over basemap-city.mjs's region, z0 to 13),
`node scripts/cities/city-page.mjs melbourne`, `node scripts/check-city.mjs melbourne <site>`. Tests: `scripts/cities/melbourne.test.mjs`
(the codes, a zone's week and its holes, the rules, fees and holidays, Melbourne's clock across both daylight saving changes and the day
in lieu, the data), `lib/notify-core-au.test.mjs` (a loading zone's pushes).
