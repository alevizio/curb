# Prague (Praha)

Built 18 December 2026 (`scripts/cities/prague.mjs` → `data/prague/`), following [city-build.md](city-build.md) and the European
groundwork of [europe.md](europe.md), with OpenStreetMap streets as Stockholm's build places its lines. CURB's first city in Czech
(`lib/i18n-cs.js`). **A preview**: not in `PUBLIC` (scripts/cities/public.mjs) until the owner decides (below). Every number below is
in `data/prague/report.json`. No people's names.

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
- **The map**: 10,762 blocks, 20,986 sides: block cleaning 9,477, paid 11,509 (blue 8,292, violet 3,112, orange 105); segments.json 6.4 MB.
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
| Paid zones | Golemio [`/v3/parking`](https://api.golemio.cz/docs/public-openapi/) (primary source tsk_v2) and `/v3/parking-tariffs` | One polygon per section along the curb, its colour (`filter`: blue, violet, orange), its tariff, capacity and reserved spaces. A tariff: its paid periods by weekday, off and on public holidays (`PH_off`, `PH_only`), the price a minute and the longest stay. The key (by email to golemio@operatorict.cz) is read from the Keychain at build time and sent only as a header |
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
- **Zone sections to sides**: each section's outline, a point every 2 m, on the block of its street (its name: "P10-0105; Vršovická")
  nearest within 22 m, on the side the points lie; a side is a zone's where one zone and tariff cover 40% of its curb (its length less
  20 m for the corners). Left out: the 17 coach sections (BUS-…), 2 sections whose tariff CURB can't show (a free period inside
  the paid hours), 27 whose street OpenStreetMap names otherwise, 109 not placed, 946 sides under 40%.
- **A street with both**: a paid side shows its zone only, because the page has no view for a paid side with a cleaning day (9,143
  sides of 4,943 blocks in a LUK block; decision 2 below). Their dates are counted in the report.
- **Districts**: OpenStreetMap's městské části (admin level 9: 57, every block in one), a block's by its middle point; the welcome card lists the 28 with 20 points or more.

## Street View

Not done yet. On 18 December the Chrome extension wasn't connected to this session (no browser listed), and Google's imagery
shows nothing headless, so no side was read; nothing was put in its place. The 12 sides below (4 blue, 3 violet, 2 orange, 3 block
cleaning), each a link opening Street View at its block's middle turned toward its side, are ready to read in Claude in Chrome as
Copenhagen's were: a zone side agrees when its painted lines and signs show its colour and nothing on the sign contradicts its hours
or longest stay. Block cleaning signs are portable and stand only a week before each date, so the imagery will rarely show one; a
cleaning side can still show a zone the map lacks.

| # | Side (block) | The map | Imagery | |
|---|---|---|---|---|
| 1 | U nových domů II, southeast side (o102437279-274866400) | Blue zone, CZK 40/h, max 180 min, MTWTF 8-20, holidays free | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.046547,14.441884&heading=134&pitch=-5&fov=80) | to read |
| 2 | Bylanská, northwest side (o1052191691-1052193297) | Blue zone, CZK 40/h, max 180 min, MTWTF 0-6; MTWTF 8-24, holidays free | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.068843,14.485428&heading=330&pitch=-5&fov=80) | to read |
| 3 | Divadelní, west side (o10703812-10703813) | Blue zone, CZK 80/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.083160,14.413909&heading=254&pitch=-5&fov=80) | to read |
| 4 | Hálkova, south side (o10703829-25936014) | Blue zone, CZK 60/h, max 60 min, SMTWTFS 0-6; SMTWTFS 8-24, holidays free | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.076259,14.428156&heading=174&pitch=-5&fov=80) | to read |
| 5 | Újezd, west side (o1030967180-2100509959) | Violet zone, CZK 30/h, max 1440 min, S 20-24; MTWT 0-24; F 0-20, holidays paid | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.080426,14.404623&heading=263&pitch=-5&fov=80) | to read |
| 6 | Divadelní, west side (o10703811-25658455) | Violet zone, CZK 60/h, max 960 min, SMTWTFS 8-24, holidays free | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.081269,14.413811&heading=265&pitch=-5&fov=80) | to read |
| 7 | U Nádražní lávky, east side (o108643851-13228571982) | Violet zone, CZK 60/h, max 720 min, MTWTF 8-20, holidays paid | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.093230,14.446286&heading=73&pitch=-5&fov=80) | to read |
| 8 | Komunardů, west side (o11694145388-11694288409) | Orange zone, CZK 40/h, max 120 min, MTWTF 8-18, holidays paid | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.102530,14.450067&heading=269&pitch=-5&fov=80) | to read |
| 9 | Štefánikova, west side (o172512-300107261) | Orange zone, CZK 40/h, max 120 min, S 20-24; MTWT 0-24; F 0-20, holidays paid | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.077253,14.404186&heading=271&pitch=-5&fov=80) | to read |
| 10 | Národní, south side (o1014525982-1265637966) | Block cleaning: 2026-04-26, 2026-09-19, 8:00 to 15:00 | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.081486,14.414507&heading=178&pitch=-5&fov=80) | to read |
| 11 | Kbelská, west side (o1018232685-1018233590) | Block cleaning: 2026-04-15, 2026-10-09, 8:00 to 15:00 | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.105434,14.531098&heading=277&pitch=-5&fov=80) | to read |
| 12 | Vlastina, north side (o10231846522-10231846523) | Block cleaning: 2026-05-20, 2026-09-07, 8:00 to 15:00 | [Street View](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.090564,14.313410&heading=346&pitch=-5&fov=80) | to read |

## What the page and the push say in Czech

`lib/i18n-cs.js` (loaded on a city whose city.json lists `languages: ['cs', 'en']` and `words_cs`) rewrites the page as it renders, as
lib/i18n-da.js does Danish: "Placené stání / Do 24:00" and the paid card ("30 Kč za hodinu · max. 24 hodin", "Po–čt, 0:00–24:00 ·
pátek, 0:00–20:00", the zone's line), "Probíhá čištění" inside a cleaning window, "Řiďte se značením" on a side with no date posted, dates day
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
  cleanings (Praha 1's "komplexní úklid", 8:00 to 15:00 on its own dates), reserved spaces inside a section (disabled, loading), and
  temporary signs. A side the map leaves blank is not a side where parking is free.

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
2. **A paid side with a cleaning day.** 9,143 sides on 4,943 cleaning blocks are in a paid zone: half of the
   cleaning sides, the dense centre. The page has no view for a paid side with a cleaning date, so such a side shows its zone only, and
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
by district) load the Czech layer. Before pushing it: decide 1 above (with the 2027 dates in, rebuild the data first) and read the 12
Street View sides.

## Build

`node scripts/cities/prague.mjs` (add `--refresh` to fetch again; LUK, the street network, Golemio and 25 OpenStreetMap tiles cached in
`private/cache/prague/`, gitignored; Golemio's key from the Keychain, `security find-generic-password -s golemio-api-key`), then `node
scripts/cities/configs.mjs`, the basemap (`basemap/cities/prague.pmtiles`, cut with `pmtiles extract` from planet 20261214, z0 to 13;
its line in `basemap/cities/index.json`), `node scripts/cities/city-page.mjs prague`, and `node scripts/check-city.mjs prague <site>`.
Tests: `scripts/cities/prague.test.mjs`, `lib/i18n-cs.test.mjs`, `lib/notify-core-cs.test.mjs`, `sweep-window-words.test.mjs`.
