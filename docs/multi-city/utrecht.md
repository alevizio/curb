# Utrecht

Built 18 December 2026 (`scripts/cities/utrecht.mjs` → `data/utrecht/`), following [city-build.md](city-build.md), in Dutch
(`lib/i18n-nl.js`), as a **zone fill** like [rotterdam.md](rotterdam.md) (`scripts/cities/dutch-zones.mjs`): the City publishes no
parking bays with their rules, so each kerb takes the rule of the paid area it lies in. **Public since 1 January 2027**, the owner's pick of
18 December 2026 ("Yes, on January 1", parking kerbs only; `scripts/cities/public.mjs`): the launch commit was prepared that day on
build/rotterdam-utrecht-launch, and the branch rebased onto main and rebuilt from the register of 29 December for the launch. Every
number below is in `data/utrecht/report.json`. No people's names.

## Short version

- **No bay data with rules.** The City's open data (data.utrecht.nl, its GeoServer, all CC0) has the BGT, parking meters (2022),
  disabled bays (2022) and "Bijzondere Parkeercapaciteit", "een subset van de Parkeer ondergrond": 6,200 disabled, loading, car sharing
  and charging bays with no days or hours. No general bay file.
- **So: the national parking register's paid areas** (RDW Open Data Parkeren, area manager 344, public domain: CC0), 67 areas in
  force on 1 January 2027 with their outlines, hours and prices (their day and evening cards left out), **drawn only where a street
  has parking along it** (Rijkswaterstaat's Wegkenmerkendatabase parkeervlakken, CC0, the BGT's parking surfaces by side of every NWB
  segment). Each side with parking shows the hours, price and zone (A1, A2, BC) of the area it lies in.
- **2,848 blocks, 4,156 paid sides, 206 km of kerb**: zone A1 (the city centre) 96 sides at €8.30, A2 1,184 at €7.19, BC 2,870 at
  €5.53, 6 across two zones. No loading, permit holders', disabled or car sharing bays: the map says so, and leaves a kerb outside every
  paid area blank.
- **Built as of 1 January 2027** (`--as-of 2027-01-01`), the day it went public: zones A1 and A2 charge on Sundays from then, 9 AM to
  11 PM (decided 12 November 2026), and the 2027 prices.
- **The stretch of a weekly market is left out** (below): Breedstraat's sign bans parking from Friday 7 PM to Saturday 4 PM, with
  towing, hours the register prices as paid.
- **Holidays change nothing**: "Er is geen uitzondering meer voor betaald parkeren op feestdagen. Op feestdagen geldt het
  parkeertarief van de zone waar u parkeert." Every paid rule runs on holidays (flag 1), and city.json lists none, as Den Haag's: the
  landing page says in the City's terms that you pay as on any other day (`words.holidays`).
- **Street View**: the 12 sides read on 18 December 2026: 8 agree, 1 partly, 0 disagree, 3 inconclusive (below).

## How parking works

Sources, read 18 December 2026: the Verordening parkeerbelastingen gemeente Utrecht 2027 (gmb-2026-537252, in force 1 January 2027:
the zones, their prices, art. 11 the ticket), the change of the Aanwijzingsbesluit parkeerapparatuurplaatsen from 1 January 2027
(gmb-2026-558915: the hours), utrecht.nl's "Betaald parkeren" and "Kosten" pages.

1. **Zones**: A1 the city centre, A2 the ring of neighbourhoods around it, BC further out (each area its own hours), DA the rest of the
   City, free. From 1 January 2027: "rayon 1, 2, 9: maandag t/m zaterdag van 07.00 tot 01.00 uur en zondagen van 09.00 tot 23.00 uur,
   rayon 3, 4, 5, 8: maandag t/m zondag van 09.00 tot 23.00 uur" (until then A1 on Sunday 12 to 18 only, A2 Monday to Saturday).
   Zone BC's areas: Monday to Saturday 9 to 21 (most), weekday mornings 6 to 11 (the window a new paid area gets, Verordening art.
   10.2: Grauwaart, Ondiep and Voordorp among them), Monday to Friday 9 to 14 or 9 to 18, every day 9 to 21 (Leidsche Rijn Centrum). New areas join in 2027 (Maarschalkerweerd-
   Mereveld from 1 May): the register will carry them, and a rebuild draws them.
2. **Prices in 2027** (Tarieventabel, art. 1): "Zone A1: € 8,30 b. Zone A2: € 7,19 c. Zone BC: € 5,53" an hour (2026: €8.01, €6.94,
   €5.34). A shopping street ("winkelstraatregime": Monday to Saturday 9 to 18, Thursday to 21) sells 9 hours at most (the register's
   longest stay).
3. **Holidays**: none: "Er is geen uitzondering meer voor betaald parkeren op feestdagen" (utrecht.nl). RDW lists no special days for
   Utrecht in 2026 or 2027.
4. **The ticket** (art. 11): "De kosten van de naheffingsaanslag bedragen ... € 78,41" (2027) plus the parking tax. city.json `fine` is
   €78.41, `tow` no.

## What the City and RDW publish

| Need | Dataset | Notes |
|---|---|---|
| Paid areas, hours, prices | RDW Open Data Parkeren, area manager 344 | Public domain (CC0). 342 outlines; 67 paid areas in force on 1 January 2027, whose rows for zones A1 and A2 already carry the Sunday hours from that day. Day cards ("Dagkaart") and evening cards ("Avondkaart") are products and are left out |
| Where streets have parking | Wegkenmerkendatabase parkeervlakken (Rijkswaterstaat, [data.overheid.nl](https://data.overheid.nl/dataset/73736-wegkenmerkendatabase-voor-parkeervlakken)) | CC0, NWB edition of 1 January 2026 |
| Streets | NWB Wegen, gmeNaam Utrecht, through PDOK | CC0, 17,214 segments |
| Neighbourhoods | CBS Wijken en Buurten 2025, through PDOK | CC0, 111 buurten |
| Special bays | Bijzondere Parkeercapaciteit (data.utrecht.nl) | CC0, no hours: not used (see the open questions) |

## How it was built

As Rotterdam's ([rotterdam.md](rotterdam.md), "How it was built"): 13,129 blocks from the NWB; 20,831 WKD stretches placed (4,148 car
parks reaching the street and 9,582 stretches along no Utrecht block left out); a side drawn where its parking kerb covers 40% of it
(1,825 sides with less left out, 3,554 outside every paid area, 4 mostly outside, 23 on the stretch of a weekly market, below). Paid rules carry flag 1 as well as 128 (holidays
don't stop them), their price at rule[7] and the card's zone, "Zone A1", "Zone A2" or "Zone BC", from the area's tariff group (RDW fare
codes TAR01, TAR02, TAR03: the Tarieventabel's zones).

## Weekly markets

Breedstraat's sign (U2 below) bans parking from Friday 7 PM to Saturday 4 PM, with towing, for the Saturday market, hours the register
prices as paid, so since 29 December 2026 the build leaves the stretch of every weekly market out, never drawn (Amsterdam's rule for its
market streets): a side that would be drawn, on a block named after the market's square or street within the market's radius
(`scripts/cities/utrecht.mjs` MARKETS, `dutch-zones.mjs` marketOf; the list in `report.json` `markets`). The markets are the
Inrichtingsplan markten gemeente Utrecht's (gmb-2024-484501, art. 1, read 29 December 2026, the same list as utrecht.nl/markten), each
placed by its square or street through PDOK's Locatieserver (CC0). Only Breedstraat's ban hours are known, from its sign; no decree or
page read gives the others', and the register doesn't mention the markets.

| Market | Days and hours (the Inrichtingsplan) | Paid sides left out |
|---|---|---|
| Breedstraat, the Lapjesmarkt | Sat 8-13; its sign: no parking Fri 19:00 to Sat 16:00, towing | 7, on the 5 blocks named Breedstraat (the whole street: n273312079 (U2), n273312083, n273312098, n273312145, n273312146) |
| Janskerkhof (trees, flowers and plants) | Sat 8-17 | 2, on the 2 blocks named Janskerkhof |
| Hoograven, Smaragdplein | Tue 9-14 | 7, on the 5 blocks named Smaragdplein |
| Ondiep, Plantage | Wed 9-13 | 7, on the 5 blocks named Plantage |
| Oudegracht (trees, flowers and plants) | Sat 8-17 | 0: the decree and the City's page name only the Oudegracht; the market's own listings put it by the Bakkerbrug (Oudegracht 133, Zakkendragerssteeg to Bakkerstraat), where no side is drawn, and the Oudegracht sides the map draws (U1 among them) are 450 m and more away |
| Vredenburg (Wed 9-17, Fri 9-17 with the Boerenmarkt, Sat 8-17, one Sunday a month 11-17), Overvecht (Zamenhofdreef, Thu 9-13), Kanaleneiland (Van Starkenborghhof, Fri 9-13), Vleuten (Hindersteinlaan, Tue 12-17), Parkwijk (Verlengde Houtrakgracht, Fri 9-16), Leidsche Rijn Centrum (Brusselplein, Thu 9-18) | | 0: no paid side on any of them (a pedestrian square, outside every paid zone, or no parking surfaces along them); the list keeps them so a paid area that reaches one later leaves it out by itself |

Every market in the Inrichtingsplan is placed; the Oudegracht market's stretch is the one not placed from an official source.

The paid kerbs by those markets that bear another street's name were read in Google Street View on 29 December 2026: no market sign on
any, so they stay paid. Predikherenkerkhof, at Breedstraat's west end, has the ordinary paid sign
([May 2023](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.095200,5.118080&heading=181&pitch=3&fov=12)), and so has Wijde Begijnestraat at its east end (Dec 2020, its hours hard
to read); Drift by the Janskerkhof (Dec 2020) and Trumanlaan by the Van Starkenborghhof (Aug 2026) have marked bays and no sign about a market.

## Result (29 December 2026, as of 1 January 2027)

2,848 blocks, 4,156 sides (1,308 blocks with both), all paid, 205.7 km of kerb. 24,538 rules; `segments.json` 1.51 MB. 72
neighbourhoods. `scripts/check-city.mjs utrecht` passes, with the Dutch checks. Checked by hand against the City's 2027 hours and prices:
Oudegracht and Breedstraat (A1; Breedstraat since left out for its market), Kanaalstraat (A2, Lombok), the Schildersbuurt (BC, Monday to
Saturday 9 to 21), Grauwaart (BC, weekday mornings).

Rebuilt 29 December 2026 from fresh inputs (`--refresh --as-of 2027-01-01`) for the launch: the register's 67 paid areas, their hours
and prices are the ones read on 18 December (not one area, regulation or fare changed), so the prices and ticket above weren't read
again; the WKD gave 13 more stretches, none placed. The 23 sides that went are the market ones (above): 18 December's build had 2,865
blocks, 4,179 sides, 206.8 km, 24,678 rules. The A2 boundary in the Verordening runs along "Biltstraat (even zijde niet inbegrepen)": the register puts Biltstraat's even
side between Kapelstraat and Obrechtstraat in rayon 8, which is A2 too (U4 below).

## Street View checks

**8 agree, 1 partly, 0 disagree, 3 inconclusive.**

Read in Google Street View on 18 December 2026 in Claude in Chrome, at each link and along its block. Paid parking is signed where a
zone begins and at its meters; a side agrees when nothing on it contradicts the map. Imagery older than 2027 can't show the Sunday
hours: both signs read (U1, U2) still give Sunday 12 to 18. Imagery from 2021 or before (U6, U7, U12) is too old to tell. The partly
(U2) is Breedstraat's market: its sign bans parking from Friday 7 PM to Saturday 4 PM, with towing, hours the map showed as paid; since
29 December the stretch of every weekly market is left out (below), Breedstraat's among them.
Biltstraat's two sides (U4, U5) look alike, so the street can't settle whether its even side is in A2. Link U1 opens a 2018 user
photo inside a museum; its row links Google's imagery too.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| U1 | Oudegracht, east side (Hamburgerbrug - Lange Smeestraat; block n273310044) | €8.30 an hour, Zone A1; Mon-Sat 7-1; Sun 9-23 | The block is the west bank's street (Nos. 203 to 277), its east side the canal kerb: cars along it; a sign, "P", "ma t/m za 07.00-01.00 uur en zondag 12.00-18.00 uur" | [Jul 2026](https://www.google.com/maps/@52.087368,5.1215705,3a,75y,77h,86t/data=!3m4!1e1!3m2!1sWqWawK5zlid5KVmo5eojDA!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.087332,5.121600&heading=77&pitch=-5&fov=80) opens a 2018 user photo | Agree (the sign's Sunday hours are the ones before 2027) |
| U2 | Breedstraat, south side (Smalle Begijnestraat - Wijde Begijnestraat; block n273312079) | €8.30 an hour, Zone A1; Mon-Sat 7-1; Sun 9-23 | "P" (meter), "ma. t/m do. 7.00-01.00 uur", "vrij. 7.00-19.00 uur", "za. 16.00-01.00 uur", "en zondag 12.00-18.00 uur", over "P", "uitgezonderd vrij. 19.00 uur t/m za. 16.00 uur", "wegsleepregeling" | [May 2023](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.095333,5.120831&heading=168&pitch=-5&fov=80) | **Partly**: no parking, and towing, from Friday 7 PM to Saturday 4 PM, which the map showed as paid; left out since 29 December (the market's stretch) |
| U3 | Kanaalstraat, north side (Soendastraat - Pieter Bothstraat; Lombok-West; block n269311047) | €7.19 an hour, Zone A2; every day 9-23 | On part of it a loading bay: "P", "ma t/m za 7.00 - 12.00 uur", "overige tijden betaald parkeren" | [Sep 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.090822,5.095187&heading=351&pitch=-5&fov=80) | Agree (the loading bay is part of the side, mornings only, and paid parking at other times) |
| U4 | Biltstraat, north (even) side (Kapelstraat - Obrechtstraat; Wittevrouwen; block n274312065) | €7.19 an hour, Zone A2; every day 9-23. The Verordening leaves "Biltstraat (even zijde)" out of A2's boundary | Cars in the parking lane; no sign | [Jul 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.095183,5.128945&heading=354&pitch=-5&fov=80) | Agree (the street can't show which zone the even side is in) |
| U5 | Biltstraat, south (odd) side (Kapelstraat - Obrechtstraat; block n274312065) | €7.19 an hour, Zone A2; every day 9-23 | Cars in the parking lane; no sign | [Jul 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.095183,5.128945&heading=174&pitch=-5&fov=80) | Agree |
| U6 | Vlietstraat, northeast side (Kersstraat - Wolter Heukelslaan; Oudwijk; block n600127889) | €5.53 an hour, Zone BC; Mon-Sat 9-21 | Cars on both sides | [Jul 2014](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.091890,5.137361&heading=47&pitch=-5&fov=80), the only imagery | Inconclusive: 2014 imagery |
| U7 | André Voltenlaan, southeast side (Jan Wolkerssingel - Pieter d' Hontlaan; Grauwaart; block n265313080) | €5.53 an hour, Zone BC; Mon-Fri 6-11 | Cars along it | [May 2019](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.096035,5.061230&heading=116&pitch=-5&fov=80), the only imagery | Inconclusive: imagery older than this paid area |
| U8 | Galjoenstraat, north side (Loggerstraat - Aakplein; Schepenbuurt; block n267313005) | €5.53 an hour, Zone BC; Mon-Sat 6-11 | Cars at the kerb; no sign | [Sep 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.098317,5.079845&heading=7&pitch=-5&fov=80) | Agree |
| U9 | Romestraat, northeast side (San Marinostraat - Vallettastraat; Leidsche Rijn-Centrum; block n266312080) | €5.53 an hour, Zone BC; every day 9-21 | A marked parking strip with a car | [Jul 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.095314,5.068197&heading=65&pitch=-5&fov=80) | Agree |
| U10 | Bertha von Suttnerlaan, northeast side (Olof Palmelaan - Florence Nightingalelaan; Transwijk-Noord; block n269309007) | €5.53 an hour, Zone BC; Mon-Fri 9-14 | A zone sign: "Zone", "P", "ma. t/m vrij. 9.00-14.00 uur", "herhaling" | [Sep 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.081334,5.094769&heading=61&pitch=-5&fov=80) | Agree |
| U11 | Amsterdamsestraatweg, northeast side (Van Beuningenplein - Egelantierstraat; block n270314141) | €5.53 an hour, Zone BC, 9 hours max (Thursday's evening hours without a longest stay); Mon-Wed, Fri, Sat 9-18; Thu 9-21 | Parking bays with cars along the shops | [Sep 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.102623,5.096674&heading=43&pitch=-5&fov=80) | Agree |
| U12 | Kranenburgerweg, northwest side (Koningsweg - Fransestraat; block n275308021) | €5.53 an hour, Zone BC; Mon-Fri 9-18 | At the corner charging bays, "P", "opladen elektrische auto's"; bays with cars along the rest | [Jan 2021](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.077270,5.134020&heading=294&pitch=-5&fov=80) | Inconclusive: 2021 imagery |

## What the page and the push say in Dutch

As Rotterdam's: "Betaald parkeren · Tot 23:00", the card "€ 7,19 per uur", "elke dag, 9:00–23:00" and "Zone A2", dates day first, the
24 hour clock, "buurten" for the neighbourhoods. Paid sides have no alerts; the parking timer's push is Dutch from a Dutch page.

## Open questions

For the owner:
1. **A zone fill** (as Rotterdam's question 1): where and when you pay, and how much, on streets with parking along them, without the
   signed bays.
2. **Only kerb with parking along it**: every kerb in a paid area would be 12,556 sides, 8,377 more than drawn; every side with any
   parking along it (no 40% rule) 6,004.
3. **Built as of 1 January 2027.** Settled 18 December: "Yes, on January 1", so the Sunday hours never showed early.
4. **The City's special bays** (disabled, loading, car sharing, charging; CC0, no hours) could leave out the sides where they are most
   of the parking. Not used: a loading bay's hours aren't in them.

For the City (data.utrecht.nl):
1. Is the full "Parkeer ondergrond", of which Bijzondere Parkeercapaciteit is a subset, open data, with each bay's sign and hours?

## Build

`node scripts/cities/utrecht.mjs --as-of 2027-01-01` (`--refresh` to fetch again; inputs cached in `private/cache/utrecht/`), then
`node scripts/cities/configs.mjs`, the basemap (`basemap/cities/utrecht.pmtiles`, Protomaps build 20261217, z0 to 13), `node
scripts/cities/city-page.mjs utrecht` and `node scripts/check-city.mjs utrecht <site>`. Tests: `scripts/cities/utrecht.test.mjs`,
`scripts/cities/dutch-zones.test.mjs`.
