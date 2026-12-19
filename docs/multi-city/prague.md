# Prague (Praha)

Built 18 December 2026 (`scripts/cities/prague.mjs` → `data/prague/`), following [city-build.md](city-build.md) and the European
groundwork of [europe.md](europe.md), with OpenStreetMap streets as Stockholm's build places its lines. CURB's first city in Czech
(`lib/i18n-cs.js`). Rebuilt 19 December 2026 after the Street View check: each zone now sits on the side its bays are, and a paid
head says where paid hours that run past midnight end (Street View, below). **A preview**: not in `PUBLIC` (scripts/cities/public.mjs)
until the owner decides (below). Every number below is in `data/prague/report.json`. No people's names.

## Short version

- **Block cleaning (blokové čištění)**: TSK, the City's roads company, serves its summer maintenance program (LUK) from a public
  ArcGIS MapServer: 431 block outlines, 13,377 street segments between two crossings, and each block's dates (846 rows, one day a block
  in spring and one in autumn). TSK answered by email on 18 December 2026: the data is public data about a public service and needs no
  consent (credit "Technická správa komunikací hl. m. Prahy, a.s." with a link to the [LUK map app](https://tskarcgis.westeurope.cloudapp.azure.com/luk/));
  the ban is 8:00 to 15:00 at every block; the 2027 dates go in in February or March 2027.
- **The 2026 season is over** (1 April to 29 October, its last date): today no side has a cleaning date to come. What a cleaning side
  says until the 2027 dates are in is the owner's call (decision 1 below).
- **Paid zones (zóny placeného stání, ZPS)**: TSK's 4,981 sections (blue 3,466, violet 1,454, orange 61) and their tariffs, served by
  Golemio (Operátor ICT, the City's data platform). **Licence**: Prague's open data catalogue lists Golemio's
  [Parkování API](https://lkod.cz/catalog/praha/datasets/https%3A%2F%2Fapi.lkod.cz%2Flod%2F03bdf7d6-a255-4e22-83f9-4b17b6822602%2Fcatalog%2F5c93758e-3f50-4293-afd9-cf11c12ba01d)
  with the national terms of use (podmínky užití): "neobsahuje autorská díla", "není autorskoprávně chráněnou databází", "není chráněna
  zvláštním právem pořizovatele databáze", "neobsahuje osobní údaje": no copyrighted work, no database right, free to reuse. The same
  sections are also in the catalogue from IPR Praha under CC BY 4.0
  ([Úseky parkování v zónách placeného stání](https://lkod.cz/catalog/praha/datasets/https%3A%2F%2Fapi.lkod.cz%2Flod%2F03bdf7d6-a255-4e22-83f9-4b17b6822602%2Fcatalog%2Fe2b1b059-1d95-4d56-b360-8217018c2534)).
- **The map**: 10,249 blocks, 19,761 sides: block cleaning 11,881, paid 7,880 (blue 5,601, violet 2,232, orange 47); segments.json 5.4 MB.
  A zone is on the side where its sections' bays are; until 19 December 2026 the build read each section's outline as a curb, and
  11,509 sides were paid: 199 have moved across the street since and 4,079 are left out, 3,019 of them with no bay at all (Street View,
  below).
- **The fine**: up to CZK 1,500 on the spot, CZK 2,000 to 5,000 when the City's office decides (zákon č. 361/2000 Sb., § 125c odst. 1
  písm. k), odst. 5 písm. d), odst. 7 písm. a), the text in force from 1 January 2026). A car left where the street is closed for
  cleaning can be moved by the road's owner and put back nearby, at its operator's cost when the signs stood 7 days ahead
  (zákon č. 13/1997 Sb., § 19b): `tow: 'sometimes'`, flag 2 on every cleaning rule.
- **Czech**: the interface, the readable pages and the push alerts (lib/i18n-cs.js, lib/notify-core.js COPY_CS), with the other
  layers' rule: the ⓘ menu switches, Czech unless the browser's first language is English; pages save `lang: 'cs'`.

## What TSK and the City publish

| Need | Source | Notes |
|---|---|---|
| Block cleaning | [LUK MapServer](https://tskarcgis.westeurope.cloudapp.azure.com/server/rest/services/LUK/LUK/MapServer) (TSK) | Layer 2 "Plochy programů údržby": 431 outlines, 424 block ids, each with its label ("P6-D6") and district number. Table 1 "Uliční úseky údržby": 13,377 segments, each a street (its name and number in TSK's network) between two crossings (CROSSING1, CROSSING2, and their names in LAPNAME: "NN3788 - GENERÁLA PÍKY"). Table 0 "Termíny údržby": 846 dates, 422 blocks with two, 2 with one. No side, no hours: the hours are TSK's answer. Last edited 16 October 2026 |
| TSK's street network | [Uliční síť](https://tskarcgis.westeurope.cloudapp.azure.com/server/rest/services/OBECNE/ULICE_STABIL/MapServer/2), the LUK app's street layer | 50,306 segments with the same street numbers and crossing ids: read only to find each cleaning segment on the ground, never published |
| Paid zones | Golemio [`/v3/parking`](https://api.golemio.cz/docs/public-openapi/) (primary source tsk_v2) and `/v3/parking-tariffs` | Per section: its colour (`filter`: blue, violet, orange), its tariff, its capacity, an outline (the section's share of the street, building line to building line or to the next section's: no curb) and its bays (`space`, 15,539 in all: a polygon per stretch of marked parking, its spaces, those for disabled drivers or coaches marked). A tariff: its paid periods by weekday in Prague time, off and on public holidays (`PH_off`, `PH_only`), the price a minute and the longest stay. The key (by email to golemio@operatorict.cz) is read from the Keychain at build time and sent only as a header |
| Who parks in each zone | [parking.praha.eu, Parkování v zónách](https://parking.praha.eu/cs/moznosti-parkovani-v-praze/parkovani-v-zonach/) | Blue: "časově neomezené parkování" for long-term permit holders, "krátkodobé, časově omezené parkování pro návštěvníky"; violet and orange: anyone, "na časově omezenou dobu uvedenou na dopravní značce", online or at the meter; orange: "Dlouhodobé parkovací oprávnění v oranžové zóně neplatí" |
| The signs | TSK's [press release of 24 March 2020](https://praha9.cz/sites/default/files/200324_tsk_tz_jarni_blokove_cisteni_prahy_udelame_rucne.pdf) and its 2026 photo | Portable signs, "přenosné dopravní značení o dočasném zákazu zastavení": the B28 "Zákaz zastavení" sign over a plate "ČIŠTĚNÍ KOMUNIKACE" with the date and hours |
| Fines | [zákon č. 361/2000 Sb.](https://www.e-sbirka.cz/eli/cz/sb/2000/361), § 125c (read on [zakonyprolidi.cz](https://www.zakonyprolidi.cz/cs/2000-361#p125c), version 63, 1 January 2026) | k) "jiným jednáním … nesplní nebo poruší povinnost stanovenou v hlavě II": CZK 2,000 to 5,000 (odst. 5 d), on the spot up to CZK 1,500 (odst. 7 a). Stopping where it is banned "a způsobí tím překážku" is f) 17: CZK 4,000 to 10,000 |
| Moving a car | [zákon č. 13/1997 Sb., § 19b](https://www.zakonyprolidi.cz/cs/1997-13#p19b) | The road's owner may remove a car left against a temporary ban and must put it back where it was or nearby; its operator pays when the signs stood 7 days ahead |
| Holidays | [zákon č. 245/2000 Sb.](https://www.zakonyprolidi.cz/cs/2000-245) | 13 a year, Good Friday and Easter Monday included |
| Streets | OpenStreetMap (ODbL 1.0), named highways over the City through Overpass (25 tiles) | The blocks, their cross streets and sides; segments.json is offered under the ODbL |
| Districts | OpenStreetMap's city districts (městské části: Praha 1 to 22 and the 35 others, admin level 9) | A block's district by its middle point: the welcome card (the 28 with the most blocks) and the street pages' areas |

## The rules

**Block cleaning.** Twice a year, each LUK block's streets are cleaned on the block's day, 8:00 to 15:00, under portable "Zákaz
zastavení" signs put up about a week before (a no stopping ban). A segment has no side: the signs close the whole street, so both sides
carry the rule (LUK gives no side and CURB invents none). On the map a cleaning side has one rule on listed dates (the file's `dates`,
one list per LUK block, "luk95408587"), 8 to 15, flags 1 (TSK sets the dates itself: a holiday never stops one; none of 2026's 846
fell on one) and 2 (the car can be moved). In 2026 the dates ran 1 April to 29 October, weekends included (76 on a Saturday or a
Sunday), with no dates in July.

**Paid zones.** A section's tariff gives its paid hours by weekday, often two windows a day ("0:00–6:00" and "8:00–24:00" in the blue
zones of Praha 6 and 10: free from 6 to 8), the price (CZK 40 an hour in most blue zones, 80 in Praha 1's) and the longest stay (blue
1 to 3 hours, violet 2 to 24, orange 2 to 4). A tariff that charges on public holidays too (most violet and orange ones: the same
periods `PH_only`) carries flag 1; the blue zones don't charge on them. A paid side carries its tariff's windows as paid rules (flag
128; rule[7] its entry in `paid`: the rate, the longest stay and the zone's line from parking.praha.eu's words).

How Golemio writes the hours: a tariff has charge bands (one in force), each with charges of type `other` (the rate: CZK per
`charge_interval` seconds, 0.5 per 60 is CZK 30 an hour), `minimum` and `maximum` (amount caps), each over `periods_of_time`: a weekday
(`Mo` to `Su`), a start and an end in Prague time, not UTC ("08:00:00" to "19:59:00" is 8 to 20; "23:59:00" ends at midnight) and `ph`
(`PH_off` ordinary days, `PH_only` public holidays). Paid hours that run past midnight are two periods, one each side of it, and the
build keeps them so, a rule a day; a band's `maximum_duration` is the longest stay in seconds. Most of the City's paid hours run on past
midnight: 6,285 of the 7,880 paid sides (9,029 of 11,509 on 18 December), from Praha 1's and Praha 2's blue zones ("denně od 8:00 do
6:00", Praha 1's page) to Praha 5's whole week, Sunday 20:00 to Friday 20:00 since August 2026. So the page's head says where they
end through the windows that meet ("Until Fri 8PM", "Do pátku 20:00"; "Until Wed 6AM", "Do středy 6:00"), never the day's midnight
("Until 12AM", "Do 24:00", which read as free after it), and the card a whole day "all day" ("Mon to Thu, all day", "Po–čt, celý
den"): scripts/cities/city-page.mjs `paidRunEnd`, on a page with such sides only (Prague's, and one side of Camden's when its page is
next built); paid-around-the-clock.test.mjs.

The violet zone's signs say "Po-Pá 08-20 h nebo s platným parkovacím oprávněním": in its hours a car pays at the meter or online, or
holds a parking permit for the area; outside them anyone parks free ("mimo vyznačenou dobu je parkování pro všechna vozidla bezplatné
a časově neomezené", parking.praha.eu). That is CURB's paid kind as it stands: paid rules in the hours, nothing outside them. The
permit holders have no rule of their own, so the zone's line on the paid card names them, as parking.praha.eu does ("Neomezené
parkování pro obyvatele s trvalým pobytem, podnikatele nebo vlastníky nemovitostí s dlouhodobým parkovacím oprávněním"): "Violet zone:
long-term parking permit holders park with no time limit; anyone else pays at the meter or online, for no longer than the sign allows"
("Fialová zóna: držitelé dlouhodobého parkovacího oprávnění parkují bez časového omezení; ostatní platí u automatu nebo online, nejdéle
na dobu uvedenou na dopravní značce"), as the blue zone's line already did. "Paid, then residents only" doesn't fit: outside the hours
the zone is free for everyone, not only for permit holders.

## How it was built

- **Streets**: named OpenStreetMap ways over the City (41,061 ways in 25 tiles), cut at junctions and where the name changes
  (stockholm.mjs `buildBlocks`): 38,401 blocks, ids `o<node>-<node>`, cross streets from the names at their ends, compass side labels.
- **TSK's geometry**: its services are in S-JTSK (EPSG:5514); asked for WGS 84 with the server's default transformation they land 9 m
  south-west of OpenStreetMap's streets (fitted over 10,351 points: 4.8 m west, 8.0 m south). ESRI's S_JTSK_To_WGS_1984_1
  (`datumTransformation=1623`) brings them to a median 0.6 m. prague.mjs `DATUM`.
- **Cleaning segments to blocks**: each segment's line from TSK's network (its street and both crossings, in either order: 11,209;
  else the network's segments of its street joining the two crossings, where the network split it since: 205), a point every 4 m on
  the OpenStreetMap block of its street (TSK's capitals and abbreviations read: "NÁM. MÍRU" is "náměstí Míru") nearest within 15 m;
  a block takes a LUK block's dates where its segments run along half of it. Left out: 984 segments of TSK's unnamed streets ("NN2074":
  housing estates' access roads, with no name to match), 272 with no line in the network, 20 whose street OpenStreetMap doesn't
  name the same way, 687 not placed (mostly pieces under 50 m across a junction, past the ends of the blocks either side, and squares
  OpenStreetMap draws apart).
- **Zone sections to sides** (since 19 December 2026): each section's bays, not its outline (Street View, below), on the block of its
  street (the section's name: "P10-0105; Vršovická") nearest within 22 m, a point every metre of each bay's outline, on the side where
  its points lie on average (prague.mjs `baySides`); a bay whose middle lies under 0.5 m from the centreline is drawn along the middle
  of its street, tells no side and is left out (`BAY_D`). A side is a zone's where the bays of one zone and tariff cover 40% of its curb
  (its length less 20 m for the corners). Of the 15,210 bays of the sections it reads: 12,083 placed, 1,256 for disabled drivers or
  coaches and 484 with no spaces (not the zone's), 60 along the middle of their street, 1,327 not along a block of their street (most
  on another street than their section's name). Left out: the 17 coach sections (BUS-…), 2 sections whose tariff CURB can't show (a
  free period inside the paid hours), 27 whose street OpenStreetMap names otherwise, 12 whose bays all lie along the middle of their
  street, 135 none of whose bays lie along their street, 1,293 sides under 40%.
- **A street with both**: a paid side shows its zone only, because the page has no view for a paid side with a cleaning day (6,739
  sides of 4,580 blocks in a LUK block; decision 2 below). Their dates are counted in the report.
- **Districts**: OpenStreetMap's městské části (admin level 9: 57, every block in one), a block's by its middle point; the welcome card lists the 28 with 20 points or more.

## Street View

**4 agree, 1 partly, 2 disagree, 5 inconclusive** (18 December 2026). On 19 December both disagreements were traced to the build
reading each section's outline as a curb and fixed citywide, and the partly to Praha 5's hours, which changed after the imagery: "What
was wrong, and the fixes" and the "Street View recheck" list, below the table.

Read in Google Street View on 18 December 2026 in Claude in Chrome, at each link and along its block to the signs at its ends. A
zone side agrees when its painted lines and signs show its colour and nothing on the sign contradicts its hours or longest stay. The
blue sides had blue lines; the violet and orange sides only white ones, so they were read from their signs (a P with the meter
symbol over a plate with the hours). Block cleaning signs are portable and stand only a week before each date: none showed, so the
three cleaning sides are inconclusive. Both disagreements put a zone on a side with no parking at all, the cars, lines and meters
across the street (3, 9); the partly is the hours (5). Links 3, 5, 6 and 8 open a user's photo sphere (2014 to 2019), not Google's
imagery; their rows link Google's too.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | U nových domů II, southeast side (o102437279-274866400) | Blue zone, CZK 40/h, max 180 min, MTWTF 8-20, holidays free | A blue line along the side; at its Neveklovská end "P Réservé", "Po-Pá 08-20 h s platným parkovacím oprávněním" on a blue band, P4-1776 | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.046547,14.441884&heading=134&pitch=-5&fov=80) | Agree |
| 2 | Bylanská, northwest side (o1052191691-1052193297) | Blue zone, CZK 40/h, max 180 min, MTWTF 0-6; MTWTF 8-24, holidays free | Blue lines; at its U Hráze end "P Réservé", "Po-Pá 00-06 a 08-24 h s platným parkovacím oprávněním" on a blue band, P10-0378 | [Jul 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.068843,14.485428&heading=330&pitch=-5&fov=80) | Agree |
| 3 | Divadelní, west side (o10703812-10703813) | Blue zone, CZK 80/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free | No parking on this side: the park's wall and a pavement from Betlémská to Konviktská, no line, no sign, no car. The blue line, the cars and the signs (a 15 minute stopping bay; at Konviktská "P Réservé", "Po-Ne ... s platným parkovacím oprávněním", P1-0367) are on the east side | [May 2024](https://www.google.com/maps/@50.0831478,14.4139162,3a,75y,254h,85t/data=!3m4!1e1!3m2!1sS0FLF5nOsunyeCGTgGt2Dw!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.083160,14.413909&heading=254&pitch=-5&fov=80) opens a 2019 user photo | **Disagree**: the zone is the east side's |
| 4 | Hálkova, south side (o10703829-25936014) | Blue zone, CZK 60/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free | Blue lines on both sides; near Sokolská "P Réservé", "Po-Ne [hours blurred] s platným parkovacím oprávněním", "Oblast 1-2" on a blue band; a yellow zigzag by Nos. 4 to 6, and at the Sokolská corner a loading bay, "Po-Pá 08-20 h pro zásobování max. 15 min" (Sep 2025) | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.076259,14.428156&heading=174&pitch=-5&fov=80) | Agree: colour and days (the plate's hours too blurred to read) |
| 5 | Újezd, west side (o1030967180-2100509959) | Violet zone, CZK 30/h, max 1440 min, S 20-24; MTWT 0-24; F 0-20, holidays paid | At both ends of the side a P with the meter symbol, "Po-Pá 08-20 h nebo s platným parkovacím oprávněním", "Oblast 5.1", P5-1420; a parking meter by No. 9 | [Sep 2025](https://www.google.com/maps/@50.0803528,14.4046058,3a,75y,263h,85t/data=!3m4!1e1!3m2!1ssMsPHPBi6liBzJTC52oqCw!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.080426,14.404623&heading=263&pitch=-5&fov=80) opens a 2019 user photo | **Partly**: paid at the meter or with a permit, as mapped, but Mon to Fri 8 to 20 only, where the map has Sunday 20:00 to Friday 20:00 around the clock |
| 6 | Divadelní, west side (o10703811-25658455) | Violet zone, CZK 60/h, max 960 min, SMTWTFS 8-24, holidays free | Under the bridge to the Nová scéna: vans parked along the National Theatre and a parking meter on its wall; no zone sign in view, the lines white | [Aug 2025](https://www.google.com/maps/@50.0811747,14.4138622,3a,75y,265h,85t/data=!3m4!1e1!3m2!1sJ1X50MXVRIgWif39iLJfFA!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.081269,14.413811&heading=265&pitch=-5&fov=80) opens a 2014 user photo | Inconclusive: paid, but no sign for its colour or hours |
| 7 | U Nádražní lávky, east side (o108643851-13228571982) | Violet zone, CZK 60/h, max 720 min, MTWTF 8-20, holidays paid | Angled bays in front of the Bufet at No. 2 behind a white dashed line, no zone sign in view (a direction sign only); a parking meter across the street | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.093230,14.446286&heading=73&pitch=-5&fov=80) | Inconclusive: no sign |
| 8 | Komunardů, west side (o11694145388-11694288409) | Orange zone, CZK 40/h, max 120 min, MTWTF 8-18, holidays paid | At its Dělnická end a P with the meter symbol, "Po-Pá 08-18 h max. 2 h" on an orange band, beside a loading bay, "Po-Pá 08-18 h pro zásobování max. 15 min" | [Sep 2025](https://www.google.com/maps/@50.1024523,14.4500754,3a,75y,269h,85t/data=!3m4!1e1!3m2!1sE7FGN_Wqp8b-XtZTtjkmgA!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.102530,14.450067&heading=269&pitch=-5&fov=80) opens a 2019 user photo | Agree |
| 9 | Štefánikova, west side (o172512-300107261) | Orange zone, CZK 40/h, max 120 min, S 20-24; MTWT 0-24; F 0-20, holidays paid | No kerbside parking on this side: a widened pavement with bollards and benches along the block; the cars and a parking meter are on the east side | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.077253,14.404186&heading=271&pitch=-5&fov=80) | **Disagree**: no parking here |
| 10 | Národní, south side (o1014525982-1265637966) | Block cleaning: 2026-04-26, 2026-09-19, 8:00 to 15:00 | No cleaning sign; one car at the kerb by the Nová scéna, no zone sign | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.081486,14.414507&heading=178&pitch=-5&fov=80) | Inconclusive |
| 11 | Kbelská, west side (o1018232685-1018233590) | Block cleaning: 2026-04-15, 2026-10-09, 8:00 to 15:00 | No cleaning sign; cars parked along the side, no zone sign | [Jul 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.105434,14.531098&heading=277&pitch=-5&fov=80) | Inconclusive |
| 12 | Vlastina, north side (o10231846522-10231846523) | Block cleaning: 2026-05-20, 2026-09-07, 8:00 to 15:00 | No cleaning sign (July, between the dates); no car or sign on the side, seen from the tram line | [Jul 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.090564,14.313410&heading=346&pitch=-5&fov=80) | Inconclusive |

### What was wrong, and the fixes (19 December 2026)

**The sides (3, 9): a section's outline is no curb.** Golemio gives each TSK section an outline and its bays. The outline is the
section's share of the street, from the building line across the carriageway to the next section's (78% of the outlines lie on both
sides of their street, 28 m wide in the middle); the bays (`space`) are the marked parking, a polygon per stretch of curb. The build read
every point of the outline as curb, so a section went on whichever side its outline reached: on Divadelní both sides (its bays are on
the east side only); on Štefánikova the west side, where P5-1433's outline lies (its only bay is past the block's north end) and where
P5-1435's outline reaches 2 m past the centreline, its bays 5 m east of it. Ruled out: the line's direction (each point's side is its
own, whichever way a line runs) and a shift like TSK's server's 9 m: Golemio's bays sit on OpenStreetMap's streets, their offsets
averaging 0.0 m east on north-south blocks (3,551 bays) and 0.0 m north on east-west ones (5,070). **Fix**: each section's bays, on the
side where their points lie on average (prague.mjs `baySides`), a bay within 0.5 m of the centreline left out (drawn along the middle
of its street: Škrétova's, Doubravčická's), bays for disabled drivers or coaches and bays with no spaces not counted; a side is a zone's
where its bays of one zone and tariff cover 40% of its curb, as before.

| Paid sides of 18 December (11,509) | Sides | OpenStreetMap on that side: parking / none |
|---|---|---|
| Unchanged | 7,186, and 45 with another tariff | 742 / 54 |
| Moved across the street | 199 (blue 149, violet 48, orange 2) | 5 / 23 on the side they left; 20 / 4 on the side they moved to |
| Left out: no bay on that side | 3,019 | 39 / 304 |
| Left out: bays under 40% of the curb | 1,001 | 23 / 41 |
| Left out: on a block whose bays lie along its middle | 59 | 2 / 2 |
| New (bays the outline had placed under 40%, or on the other carriageway's block) | 450 | 48 / 4 |

OpenStreetMap's parking tags (parking:left, :right, :both and the older parking:lane:*, where they cover most of a side) are the
check: of the paid sides they tag, they said "no parking" on 425 of 1,240 before (34%) and on 63 of 877 now (7%). Where they tag a
side, they agree with a bay's side 91% of the time when its middle is 0.5 to 1 m off the centreline, 93% from 2 to 5 m, and 1 time in
2 under 0.5 m (the bays left out). Paid sides now: 7,880.

**The hours (5): Praha 5 changed them.** Praha 5's zones are paid "od neděle 20 hodin do pátku 20 hodin", Sunday 20:00 to Friday 20:00,
across the district since the second half of August 2026; before, Monday to Friday 8 to 20 ([praha5.cz, 12 August
2026](https://www.praha5.cz/praha-5-sjednoti-cas-placeneho-parkovani/): "Dosud tak činili jen od pondělí do pátku mezi 8. a 20.
hodinou", new plates "do závěru srpna"; [Praha 5's paper, September 2026](https://noviny.praha5.cz/09-2026/strana-5)). Street View's
Újezd is from September 2025 (its link a 2019 photo), the old plate. Golemio has the new hours (Újezd's tariff 58442b9c…, in force from
30 June 2026: Monday to Thursday 00:00 to 23:59, Friday 00:00 to 19:59, Sunday 20:00 to 23:59), and so does the map: they are right.
What was wrong was the head: "Paid parking / Until 12AM" on a Tuesday, as if free from midnight; it now says "Until Fri 8PM" ("Do pátku
20:00"), and Praha 1's blue zone at 23:00 "Until Wed 6AM" (The rules, above). The zones' hours against the City's and the signs:

| Zone, district | The map (TSK's tariffs, sections) | The City or the district | The sign (Street View) |
|---|---|---|---|
| Blue, Praha 1 | every day 0–6 and 8–24, CZK 80/h, 1 h (228 of 228) | "denně (pondělí – neděle) od 8:00 do 6:00 hod.", 80 Kč, visitors 1 hour ([praha1.cz](https://www.praha1.cz/faq/v-jakych-casech-plati-placeny-parkovaci-rezim-v-zone-placeneho-stani/), 2019) | Divadelní (3): "Po-Ne", the hours not read |
| Violet, Praha 1 | every day 8–24, CZK 60/h, 16 h (54 of 54) | "od pondělí do neděle v čase 8:00 –24:00 hod." (praha1.cz, the same page; its 40 Kč and 24 hours are older than TSK's tariff) | Divadelní (6): no sign |
| Blue, Praha 2 | every day 0–6 and 8–24, CZK 60/h, 1 h (194 of 195) | no page of the district's found | Hálkova (4): "Po-Ne", the hours blurred |
| Violet, Praha 2 | Monday to Friday 8–20 (73 of 107), 0–24 (26), every day 8–24 (2), 6 others | no page found | none read |
| Blue, violet, orange, Praha 5 | Sunday 20:00 to Friday 20:00 (blue 436 of 438, violet 194 of 194, orange 7 of 8) | the same since August 2026 ([praha5.cz](https://www.praha5.cz/praha-5-sjednoti-cas-placeneho-parkovani/)) | Újezd (5): the old plate, "Po-Pá 08-20 h", September 2025 |
| Blue, Praha 4 | Monday to Friday 8–20 (505 of 563), Sunday 17:00 to Friday 17:00 (42), Monday to Friday 8–18 (16) | | U nových domů II (1): "Po-Pá 08-20 h" |
| Blue, Praha 10 | Monday to Friday 0–6 and 8–24 (719 of 719) | | Bylanská (2): "Po-Pá 00-06 a 08-24 h" |
| Orange, Praha 7 | Monday to Friday 8–18, 2 h (15 of 17) | | Komunardů (8): "Po-Pá 08-18 h max. 2 h" |

Where hours run on past midnight is the City's own wording too: Praha 1's blue zone is "od 8:00 do 6:00". On holidays the map follows
TSK's tariffs (the blue zones and Praha 1's violet one free, the other violet and the orange ones paid); Praha 1's page names no holiday.

### Street View recheck

The three sides above and six the fixes moved, read again: the side each zone now sits on, looking toward it. Praha 5's imagery from
before September 2026 shows the old plates (Monday to Friday 8 to 20): its hours are settled only by imagery from September 2026 on.

**7 agree, 1 partly, 1 inconclusive, none disagree** (19 December 2026, Google's imagery of May 2024 to September 2025, none newer than
Praha 5's August 2026 change): the three fixed sides now lie where their bays, cars and signs are; U družstva Práce (R4) has its cars on
the northwest side but no blue line or zone sign, and Radlická (R6) its cars on the north side but no meter or plate in view.

| # | Side (block) | The map | Look for | Imagery | |
|---|---|---|---|---|---|
| R1 | Divadelní, east side (o10703812-10703813) | Blue zone, CZK 80/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free; the west side block cleaning only | The blue line, the cars and the "P Réservé" plates on the east side; none on the west side (3) | [May 2024](https://www.google.com/maps/@50.0831478,14.4139162,3a,75y,15h,80t/data=!3m4!1e1!3m2!1sS0FLF5nOsunyeCGTgGt2Dw!2e0), the latest; the Konviktská plate [June 2019](https://www.google.com/maps/@50.0829027,14.4140422,3a,15y,0.5h,92t/data=!3m5!1e1!3m3!1sPqN1lqmtXXOB2k1mIKlD0w!2e0!5s20190601T000000); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.083160,14.413909&heading=74&pitch=-5&fov=80) opens a 2019 user photo | Agree: a blue line and cars along the east kerb from Konviktská to Betlémská; by No. 24 "P Réservé", "mimo zásobování zastavení max. 15 min"; at the Konviktská corner "P Réservé", "Po-Ne 08-06 h s platným parkovacím oprávněním", "Oblast 1", P1-0363 (June 2019; the same pole in May 2024, its plates behind a tree). The west side is the park's wall and a pavement: no line, sign or car |
| R2 | Štefánikova, east side (o172512-300107261) | Orange zone, CZK 40/h, max 120 min, S 20-24; MTWT 0-24; F 0-20, holidays paid; the west side not drawn | The cars, the meter and an orange plate on the east side (9) | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.077253,14.404186&heading=91&pitch=-5&fov=80), the latest; the plate [by No. 40](https://www.google.com/maps/@50.0768907,14.4041546,3a,15y,30h,88.5t/data=!3m4!1e1!3m2!1saId4mhlhZik5saDs6CutBA!2e0) | Agree, hours older than the Aug 2026 change: cars in white-lined bays along the east side, a meter by the minimarket, its label banded orange, and by No. 40 a P with the meter symbol, "Po-Pá 08-20 h max. 2 h" on an orange band, P5-1435; within the side a delivery bay ("Po-Pá 08-20 h pro zásobování max. 15 minut") and a disabled driver's bay. The west side is a widened pavement with bollards, benches and café tables: no kerbside parking |
| R3 | Újezd, west side (o1030967180-2100509959) | Violet zone, CZK 30/h, max 1440 min, S 20-24; MTWT 0-24; F 0-20, holidays paid ("Until Fri 8PM" in the week) | A plate from Sunday 20:00 to Friday 20:00 by P5-1420, imagery from September 2026 on (5) | [Sep 2025](https://www.google.com/maps/@50.0803528,14.4046058,3a,75y,263h,85t/data=!3m4!1e1!3m2!1ssMsPHPBi6liBzJTC52oqCw!2e0), the latest, none from September 2026 on; the plate [south of No. 7](https://www.google.com/maps/@50.0800735,14.4046552,3a,15y,192h,88t/data=!3m4!1e1!3m2!1stZXQoAflo57yd6ykJMJnzQ!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.080426,14.404623&heading=263&pitch=-5&fov=80) opens a 2019 user photo | Agree, hours older than the Aug 2026 change: cars along the west kerb, a meter by No. 9, its label banded violet, and south of No. 7 a P with the meter symbol, "Po-Pá 08-20 h nebo s platným parkovacím oprávněním", P5-1420, a two-way arrow (its band too dark to read). The Sunday 20:00 to Friday 20:00 plate is still to be read: no imagery is newer than September 2025 |
| R4 | U družstva Práce, northwest side (o208485619-208485639), Praha 4 | Blue zone, CZK 40/h, max 180 min, MTWTF 8-20, holidays free; was the southeast side's, now block cleaning | The blue line and the cars on the northwest side, at the block's middle (802 m, the longest side moved) | [Sep 2025](https://www.google.com/maps/@50.041826,14.430635,3a,75y,47h,80t/data=!3m4!1e1!3m2!1s06FCc8vvgxDteuIFJdFhKw!2e0), the latest; [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.041582,14.430329&heading=314&pitch=-5&fov=80) opens a June 2019 user photo | **Partly**: the cars are on the northwest side, as mapped, but there is no blue line and no zone sign. Cars along the northwest kerb from just northeast of the middle to the bend; the southeast side a grass verge with no car, "zákaz zastavení" on its kerb from No. 75; at the middle "zákaz zastavení" for the northwest kerb toward the southwest. The link's June 2019 photo has the cars on the southeast kerb |
| R5 | Václavské náměstí, northeast side (o110613008-12086868558), Praha 1, the northeast carriageway | Blue zone, CZK 80/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free; was the southwest side's, facing the other carriageway | The blue bays along the northeast kerb, by Opletalova | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.081441,14.427635&heading=48&pitch=-5&fov=80), the latest | Agree: cars nose-in along the northeast kerb behind a blue line, and by the crossing "P Réservé", "Po-Ne 08-06 h s platným parkovacím oprávněním", "Oblast 1", P1-0452. The carriageway's southwest side is the square's pedestrian middle (hedges, benches, bollards): no parking |
| R6 | Radlická, north side (o954274938-8524409444), Praha 5 | Violet zone, CZK 30/h, max 1440 min, S 20-24; MTWT 0-24; F 0-20, holidays paid; was the south side's | The cars and a meter on the north side, toward U Komína | [Aug 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.056000,14.379592&heading=342&pitch=-5&fov=80); the bays [east of the hotel](https://www.google.com/maps/@50.0561007,14.3801784,3a,75y,10h,85t/data=!3m4!1e1!3m2!1sDnxMkFQ7V6BsLFLwl61BXA!2e0) | Inconclusive: the side is right, the zone unread. Cars in the bays along the north kerb east of the Zleep Hotel, and the south side a retaining wall with no parking; but no meter in view, and the signs by the bays seen only from behind |
| R7 | Budějovická, northeast side (o722993-722995), Praha 4, the southwest carriageway | Violet zone, CZK 30/h, max 720 min, MTWTF 8-20, holidays paid; was the southwest (outer) side's | The bays on the strip between the two carriageways | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.046413,14.446664&heading=43&pitch=-5&fov=80), the latest | Agree: cars nose-in in the bays on the strip between the carriageways, and in the strip a P with the meter symbol, "Po-Pá 08-20 h nebo s platným parkovacím oprávněním", "Oblast 4" on a violet band, P4-1768 (blurred). The outer side is a pavement by the houses: no parking |
| R8 | náměstí Bratří Synků, west side (o704080-8554191721), Praha 4 | Orange zone, CZK 30/h, max 120 min, MTWTF 8-20, holidays paid; was the east side's | The orange plates and the angled bays on the west side, above Čestmírova | [Jul 2025](https://www.google.com/maps/@50.0644733,14.4413759,3a,75y,269h,85t/data=!3m4!1e1!3m2!1ss4hseIvZLvD1xXQI8s8GKA!2e0), the latest; [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.064416,14.441358&heading=269&pitch=-5&fov=80) opens a November 2019 user photo | Agree: cars nose-in in the bays along the square, a meter, and at each end a P with the meter symbol, "Po-Pá 08-20 h max. 2 h" on an orange band (its section number blurred, an arrow). The east side's kerb by No. 5 has a yellow zigzag and no bays |
| R9 | Komunardů, west side (o11694145389-11694145392), Praha 7, the west carriageway | Orange zone, CZK 40/h, max 120 min, MTWTF 8-18, holidays paid | The orange plate of 8, now on the west kerb's own block: Street View read it from the east carriageway's block (o11694145388-11694288409), which has no bay and is no longer drawn | [Sep 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.102554,14.449965&heading=268&pitch=-5&fov=80); the meter [by the Chinese restaurant](https://www.google.com/maps/@50.102545,14.4500733,3a,30y,215h,88t/data=!3m4!1e1!3m2!1s53jwYjT8xiFc3zfMTT5BOw!2e0) | Agree: along the west kerb a dashed line and cars the length of the block, and a meter by the Chinese restaurant, its label banded orange; the east kerb is a tram stop with a yellow zigzag and, at the Rossmann, a loading bay ("P Réservé", "zásobování max. 15 min"). The pole at the west kerb's Dělnická end was seen only edge-on |

## What the page and the push say in Czech

`lib/i18n-cs.js` (loaded on a city whose city.json lists `languages: ['cs', 'en']` and `words_cs`) rewrites the page as it renders, as
lib/i18n-da.js does Danish: "Placené stání / Do pátku 20:00" and the paid card ("30 Kč za hodinu · max. 24 hodin", "Po–čt, celý den ·
pátek, 0:00–20:00 · neděle, 20:00–24:00", the zone's line), "Probíhá čištění" inside a cleaning window, "Řiďte se značením" on a side with no date posted, dates day
first ("út 7. 4."), the 24 hour clock as TSK writes it ("8:00–15:00"), Czech plurals ("za 2 hodiny", "za 5 dní"), koruny after the amount
("1 500 Kč"), "Severní strana", "Městské části", and "Prague" as Praha. Formal "vy", as TSK and the City write, and never a gendered past
tense ("Auto je přeparkované"). The ⓘ menu's language item says "English" / "Čeština"; the choice is localStorage `curbLang`, else Czech
unless the browser's first language is English. The readable pages (at launch) load the same layer, with an "In English" / "Česky" link.

A watch saved from the Czech page carries `lang: 'cs'` (api/_spot.js), and its pushes come from COPY_CS in every voice, with the whole
window: "🧹 Zítra blokové čištění" / "Kafkova (severní strana): čištění 8:00–15:00. Přeparkujte už dnes večer a zítra máte klid."; the
button "Auto je přeparkované"; its answer "Rozumím" / "… k tomuto čištění už další upozornění nepřijdou. Příští čištění: út 5. 10. v
8:00."; the timer "Vaše 2 hodiny parkování v ulici Vinohradská končí v 15:40."; the test push "Test · Večer předem (út 20:00)". Paid
sides have no alerts, as in Copenhagen.

## What the map can and cannot say

- It can say: each block's cleaning days (once TSK posts them) and hours, that a car can be moved, the fine; a paid side's zone, price,
  longest stay, paid hours and what a holiday changes.
- It cannot say (yet): the cleaning days of a paid side (decision 2), TSK's unnamed streets, Praha 1's and other districts' own extra
  cleanings (Praha 1's "komplexní úklid", 8:00 to 15:00 on its own dates), reserved spaces inside a section (disabled, loading), the
  zone of a bay drawn along the middle of its street (60 bays), and temporary signs. A side the map leaves blank is not a side where
  parking is free. A block cleaning side is not a side where parking is allowed either: cleaning closes both sides of a street, so a
  side with no parking at all can carry it (Divadelní's west side, the park's wall, beside the blue east side).

## Decisions for the owner

1. **How a cleaning side reads until TSK posts the 2027 dates** (February or March 2027). Today every cleaning side has only 2026's dates, all past, and
   reads as the page reads any side whose listed dates are over: "Schedule / Posted sign" ("Harmonogram / Řiďte se značením"), the
   badge "NO MORE DATES", gray on the map, no alerts. The options, all in words the code already has:
   - **A. As built**: keep 2026's dates; the side says "Posted sign" until the 2027 rebuild. With TSK's 2027 dates in, the off season
     words take over by themselves ("No sweeping until April · next Tue 4/6", "Bez čištění do dubna"), then the countdown a week out.
   - **B. Off the map until the dates are in**: the build leaves out a cleaning side with no date ahead; only the paid zones show,
     and a blank street reads as on every kinds city's map ("Blank doesn't mean free").
   - **C. The extended season's words** ("Sweeping extended to …, watch for posted signs"): they exist, but say cleaning is still
     running, which it isn't. Not recommended.
   - **D. The off season's words now** ("No sweeping until April"): they need a next date, and taking one from 2026's would invent it.
   **Recommendation: A** while Prague is a preview, and go public the day TSK posts the 2027 dates, rebuilt that day: the off season
   words then read right with nothing new. If the paid zones go public first, **B** until the dates arrive, so no side says "Posted
   sign" for three months.
2. **A paid side with a cleaning day.** 6,739 sides on 4,580 cleaning blocks are in a paid zone: over a third of the
   cleaning blocks' sides, the dense centre. The page has no view for a paid side with a cleaning date, so such a side shows its zone only, and
   in the 2027 season it would not warn of its cleaning day. The options:
   - **A. As built**: the zone wins; the cleaning day shows on the sides outside the zones.
   - **B. Strasbourg's way** (its Christmas market): the build gives such a side its cleaning rule instead of its zone from 7 days
     before its date, when the signs go up, to the date; it needs a daily rebuild in the season, and the zone vanishes that week.
   - **C. A "paid, then cleaning" view** on the mixed side machinery ("paid, then clearway" is its nearest kin), the cleaning date
     read before the paid hours: new wording and a design pass.
   **Recommendation: C** before the 2027 season starts in April, as most of the cleaning a driver meets is inside the zones; A until
   then.
3. **The tow flag**: the cleaning signs' plate was not read (the Street View pass is still to do, and the portable signs rarely show in its imagery); the rule carries flag 2 from the law
   (§ 19b), the stricter reading. A plate read on the street settles it.

For TSK (none sent): the side question is settled (none); is there a public licence for the street network layer (ULICE_STABIL), and
do the unnamed (NN) segments' streets have names in the field?

## Launch (prepared 18 December 2026, not pushed)

The branch `build/prague-launch` holds the launch, ready for the owner's call: `prague` in `PUBLIC` (scripts/cities/public.mjs), then the
generators in [launch-when-approved.md](launch-when-approved.md)'s order (configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs,
city-hoods.mjs, `npm run build:hoodpages`), hub-map.mjs (the Czech Republic drawn on /cities' Europe picture, Prague inside its frame),
`node scripts/cities/og-city.mjs prague` (the share card in Czech: "Víte, kde smíte parkovat v Praze", the portable sign "ZÁKAZ ZASTAVENÍ /
ČIŠTĚNÍ KOMUNIKACE / 8–15") and `npm run build:llms`, with: Request a city's names (Praha, Prag, Praga, by the Czech Republic, Czechia or
Česko, never for Prague, Oklahoma or Nebraska: api/_live-cities.js), app events from the Czech Republic (api/client-error.js), the first
visit checks' eighteenth map in Europe, and the README's and /about's 71 cities. Its readable pages (/prague/about and 30 street pages
by district) load the Czech layer. Before pushing it: decide 1 above (with the 2027 dates in, rebuild the data first) and read the 9
sides of the Street View recheck (the 12 of 18 December were read).

The rebuild of 19 December regenerated Prague's own pages (prague.html, /prague/about, /prague/n/), index.html's CITY_MAPS and
lib/city-configs.js (Prague's bounds 33 m further north, and its place in the list, by blocks, after Brisbane's), /cities' date, the
sitemaps; the basemap's tiles are the same 40. The other 71 map pages, boston.html among them, still carry Prague's CITY_MAPS line of
18 December until they are next generated (`node scripts/cities/city-page.mjs && node scripts/cities/boston-page.mjs`, as at the
rebase onto Vienna's launch).

## Build

`node scripts/cities/prague.mjs` (add `--refresh` to fetch again; LUK, the street network, Golemio and 25 OpenStreetMap tiles cached in
`private/cache/prague/`, gitignored; Golemio's key from the Keychain, `security find-generic-password -s golemio-api-key`), then `node
scripts/cities/configs.mjs`, the basemap (`basemap/cities/prague.pmtiles`, cut with `pmtiles extract` from planet 20261214, z0 to 13;
its line in `basemap/cities/index.json`), `node scripts/cities/city-page.mjs prague`, and `node scripts/check-city.mjs prague <site>`.
With Prague public (this branch), its readable pages and the sitemaps after the page: `node scripts/cities/city-pages.mjs && node
scripts/cities/city-hoods.mjs && npm run build:hoodpages`, then `npm run build:llms`.
Tests: `scripts/cities/prague.test.mjs`, `lib/i18n-cs.test.mjs`, `lib/notify-core-cs.test.mjs`, `sweep-window-words.test.mjs`,
`paid-around-the-clock.test.mjs` (paid hours that run past midnight).
