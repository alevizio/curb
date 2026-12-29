# Amsterdam

Built 15 December 2026 (`scripts/cities/amsterdam.mjs` → `data/amsterdam/`), following [city-build.md](city-build.md), the paid curb
pattern of [austin.md](austin.md) (city.json `kinds`), the bays-to-sides method of Camden (build/camden, `docs/multi-city/camden.md`)
and the European groundwork of [europe.md](europe.md). CURB's first city in Dutch (`lib/i18n-nl.js`). **Public since 15 December 2026** (`scripts/cities/public.mjs`). Every number below is in `data/amsterdam/report.json`. No people's names.

## Short version

- **The City publishes every parking bay** (Parkeervakken, about 260,000, CC0) with its street, how it lies, whether it is paid
  (FISCAAL), free (NIET FISCAAL) or signed (MULDER), and each sign's days and hours. **The national parking register (RDW, CC0)**
  holds the paid areas, their hours, prices and special days. Each bay goes on its side of the street; a side shows the rule of most
  of its bays, quarter hour by quarter hour. 11,220 blocks, 16,565 sides: paid 15,187, never 804, loading or no parking at set hours 8,
  free 566.
- **Paid hours by area**, as the Nadere regels Parkeerverordening 2025 (Bijlage I) set them: around the clock in the centre (area 1a:
  Herengracht, Prinsengracht), Monday to Saturday 9 to 24 and Sunday 12 to 24 in much of Oud-Zuid, De Pijp and Oud-West, 9 to 19 or 9
  to 21 further out, and the RDW's own odd ones (Westpoort's night tariff, 19 to 6). The paid card shows each side's price an hour
  (€8.05 in the centre down to €1.29), a span where it varies.
- **Holidays priced as Sundays** ("Op feestdagen gelden dezelfde parkeertarieven en tijden als op zondagen"): each paid side gets its
  Sunday hours on those dates as listed rules; **King's Day is free** everywhere. Signed bays apply on holidays too.
- **The streets are the national road file (NWB, Rijkswaterstaat, CC0)**, not OpenStreetMap: named carriageways with their house
  numbers, so the data files stay CC0 and an address search works ("12 Prinsengracht").
- **What CURB can't draw is left out, never drawn as free**: a side paid at some hours and restricted at others (178, mostly market
  streets: Westerstraat's Monday market bays), a parking disc zone (44), and sides whose bays cover under 40% of their kerb (2,934).
- **Street View**: 9 sides read; none disagrees with the map (one can't be told: its imagery is from 2016).

## How parking works

Sources: the Nadere regels Parkeerverordening Amsterdam 2025 (version 1 July to 31 December 2026), the Parkeerverordening Amsterdam
2025, amsterdam.nl (parking on holidays, the parking ticket, towing) and the Openbaar Ministerie's Feitenboekje parkeren en overlast
2026, all read 15 December 2026.

1. **Paid parking ("betaald parkeren")** is a parking tax by area. Hours are set per hour area (1a, 2a, 3a: 24 hours a day, 7 days;
   2b, 4a, 6a: Monday to Saturday 9 to 24, Sunday 12 to 24; 2c, 3b, 6b: Monday to Saturday 9 to 24; 3c, 4b, 6c: Monday to Saturday 9
   to 21; 2d, 3d, 4c, 7c: Monday to Saturday 9 to 19; 3e, 6f, 7e: Monday to Friday 9 to 19; and others), prices per price area (1
   €8.05 to 8 €1.29 an hour in 2026). Pay in an app or at a parking meter with the licence plate ("Als u betaalt bij de parkeerautomaat
   voert u uw kenteken in"); scan cars check.
2. **Signed bays** (RVV 1990 signs, art. 1.4 of the Parkeerverordening: no parking tax there) are enforced with fines: E7 laden en
   lossen, E9 vergunninghouders (car sharing bays among them: Autodate, Greenwheels, MyWheels), E6 disabled drivers (E6a any card,
   E6b one licence plate), E8 a vehicle category (mostly "Opladen elektrische voertuigen"), E5 taxis, E1 parkeerverbod, E10 a parking
   disc zone. Outside a sign's hours the bay is an ordinary bay of its area.
3. **Holidays**: "Op feestdagen gelden dezelfde parkeertarieven en tijden als op zondagen" (Nieuwjaarsdag, Tweede Paasdag,
   Bevrijdingsdag, Hemelvaartsdag, Tweede Pinksterdag, Eerste en Tweede Kerstdag), and an area with no Sunday hours is free then; "Op
   Koningsdag kunt u in de hele stad gratis parkeren op straat." RDW's SPECIALE DAG table for Amsterdam (area manager 363) lists the same
   dates (ZONDAG, VRIJPARK), 2026 and 2027: those are city.json's holidays. Good Friday is an ordinary Friday.
4. **Fines**: an E9, E7, E5, E8 or E1 bay €130 (R 397 i, h, d; R 584) plus €9 costs, a disabled bay €400 (R 402 b); not paying, a
   parking ticket (naheffingsaanslag) of €84.30 (2027, gmb-2026-585795; €79.10 in 2026) plus at least an hour's tax. city.json `fine` is €139 (shown on the never and timed
   sides), `paidAfterpass` the naheffingsaanslag.
5. **Towing ("wegslepen")**: from a disabled or loading bay, a dangerous or blocking car, €499 the first 24 hours (2027; €484 in 2026). `tow`: sometimes.
6. **2027's hourly prices start on Monday 11 January** in the register, which the parking apps charge by and this map follows (€8.05
   becomes €8.34, €6.98 €7.23, €5.37 €5.56, €4.19 €4.34, €3.01 €3.12, €1.72 €1.78, €1.29 €1.34); the ordinance says 1 January, as it
   did a year before, when the register's began on 12 January. A test fails from the 11th until the data is rebuilt (`--refresh`).

## What the City and RDW publish

| Need | Dataset | Notes |
|---|---|---|
| Every bay | Parkeervakken, [api.data.amsterdam.nl/v1/parkeervakken](https://api.data.amsterdam.nl/v1/docs/datasets/parkeervakken.html) | 260,373 bays (versiedatum 14 December 2026), CC0. Outline (read in WGS84 with `Accept-Crs`), street, `type` (Langs, Haaks, Vissengraat), `soort`, `eType`, `regimes` (sign, days, hours). No temporary reservations carry dates. The API will soon ask for a key |
| Paid areas, hours, prices, special days | RDW Open Data Parkeren: GEBIED REGELING, GEOMETRIE GEBIED, TIJDVAK, TARIEFDEEL, SPECIALE DAG, area manager 363 | CC0, refreshed daily. 30 paid areas with outlines and current hours: an area is often several polygons, and its street section exceptions ("T12B_U01") have their own regulations |
| Streets | NWB Wegen (Rijkswaterstaat) through PDOK's WFS, filtered to gmeNaam Amsterdam, no cycle paths, footpaths or bus lanes | CC0. 30,850 segments with street names, junction ids and left and right house numbers |

## How it was built

- **Streets**: NWB carriageways (RB, PAR, ERF, OVB and others; no cycle paths, footpaths, bus lanes, parking lots or ramps), joined end
  to end through junctions no other street touches: 22,599 blocks (`blocksOf`). A block's id is "n" + its first wegvak id. Cross streets
  from the junctions' other names; house numbers and the odd side from the segments' ranges.
- **A bay's week**: a paid bay is paid in its area's hours (the base regulation's windows with a right to claim at a price above zero;
  the area's day, evening and Sunday tickets are products, not hours, and are left out; a window with no right to claim, "verbod
  16-19", is no parking), free outside them; a signed bay is its sign's use in the sign's hours ("E9" with no hours followed by "E9 ma
  07:00 to 17:00" is the Monday window only) and an ordinary bay of its area outside them.
- **Bays to sides**: each bay on the block of its own street (the same name) nearest to it within 40 m, along it; a bay the data leaves
  unnamed ("ONBEKEND", 5,917) on the nearest block within 20 m it lies along, lying as it does. 247,582 placed, 12,791 not (parking lots
  and estates far from the street, names NWB doesn't have).
- **A side's rule** (scripts/cities/dutch-curbs.mjs `sideWeek`): restricted where more than half its bays' kerb is, else paid or free as
  most of the open kerb is; drawn when its bays cover 40% of its kerb.
- **Rules**: paid runs flagged 128 (stopped by holidays), with their price at rule[7] (segments.json `paid`: "€6.98", or ["€3.01",
  "€5.37"]) and, on the holidays priced as Sundays, the side's Sunday windows as listed rules (flag 129, the dates in segments.json
  `dates.sundays`); signed hours flagged 32 | 1 (permit holders 32 | 256 | 1); a side restricted at every hour the never kind, which the
  page words as permit holders only at every hour where its rules carry 256 (city-page.mjs's permit edits).

## Result (15 December 2026)

11,220 blocks, 16,565 sides (5,345 blocks with both): paid 15,187 (971.6 km of kerb), never 804 (12 of them permit holders at every
hour, "Altijd alleen vergunninghouders"), timed 8, free 566. 103,621 rules; `segments.json` is 5.95 MB, under city-build.md's 6 MB:
the lines' points to 5 decimals (about a metre), not 6, saved the 0.2 MB the paid card's prices added. Prices on the
card: €1.72 (5,977 sides), €5.37 (3,573), €6.98 (2,279), €3.01 (1,694), €4.19 (1,021), €8.05 (440), €1.29 (165), a few spans.
`scripts/check-city.mjs amsterdam` passes, with the Dutch checks.

## Street View checks

Nine sides read in Google Street View on 15 December 2026, against what the map shows (city-build.md: stop when more than 1 in 6
disagree). Paid parking in Amsterdam is signed where an area begins, not on each block, so a block with bays and parked cars and no
sign is what a paid side looks like.

| | Side | Street View | The map | |
|---|---|---|---|---|
| A1 | Raamgracht (Verversstraat to Zwanenburgwal), northeast | [Oct 2026](https://www.google.com/maps/@52.3695397,4.8996472,3a,25y,76h,72t/data=!3m4!1e1!3m2!1sXxSOy07gR3okR0ya8L-ggQ!2e0): a loading zone for works (E7, plates dated to 23 Oct and 20 Nov 2026, tow-away zone), a site cabin | Paid around the clock, €8.05 | Agrees: the one sign was temporary and has ended |
| A2 | Tweede Van der Helststraat (Lutmastraat to Pastelstraat), west | [Sep 2022](https://www.google.com/maps/@52.3497043,4.894732,3a,75y,290h,88t/data=!3m4!1e1!3m2!1s47yLLyrOiAZ4XyKMlk_Jxg!2e0): marked bays, cars, no sign | Paid Mon to Sat 9 to 24, Sun 12 to 24, €6.98 | Agrees |
| A3 | Niersstraat (Europaplein to Zoomstraat), northwest | [Jun 2023](https://www.google.com/maps/@52.3425247,4.8927601,3a,30y,355h,90t/data=!3m4!1e1!3m2!1sWA1Xpg5NO-Mtq8Ozm1HaPg!2e0): one charging bay (E4), the rest marked bays | Paid Mon to Sat 9 to 24, €5.37 | Agrees |
| A4 | Senefelderstraat (James Wattstraat to Kamerlingh Onneslaan), northeast | [May 2024](https://www.google.com/maps/@52.3517768,4.9269873,3a,75y,320h,88t/data=!3m4!1e1!3m2!1sYNzfu0nCVNv-hUGdRKihjw!2e0): parked cars, no sign; no parking on the other side | Paid Mon to Sat 9 to 21, €5.37; the other side not drawn | Agrees |
| A5 | Derkinderenstraat (Wijnand Nuijenstraat to Johannes Hilverdinkstraat), west | [Apr 2026](https://www.google.com/maps/@52.3665952,4.8404166,3a,90y,0h,90t/data=!3m4!1e1!3m2!1svdd4A7MCnARdZRR2OCN04Q!2e0): marked bays, cars | Paid Mon to Sat 9 to 19, €5.37 | Agrees |
| A6 | Aurikelstraat (Campanulastraat to Nigellestraat), northeast | [Mar 2026](https://www.google.com/maps/@52.3976453,4.9166402,3a,90y,315h,90t/data=!3m4!1e1!3m2!1s_h-9H8vkvZXsqWg0M-IYTA!2e0): cars on both sides | Paid Mon to Sat 9 to 19, Sun 12 to 19 | Agrees |
| A7 | Grote Bickersstraat (Bickersgracht to Zandhoeksbrug), northwest | [Oct 2016](https://www.google.com/maps/@52.386649,4.8894697,3a,60y,300h,88t/data=!3m4!1e1!3m2!1shswzTe9AV6tfRGRHUgBd-Q!2e0), the latest: a parking meter, a sign too blurred to read, cars | No parking at any time: the City's bays there are now a car share bay, two charging bays and one paid bay | Can't tell: ten years old |
| A8 | Rijswijkstraat (Kwintsheulstraat to Delflandlaan), south | [May 2024](https://www.google.com/maps/@52.3500839,4.8406248,3a,15y,249.4h,90t/data=!3m4!1e1!3m2!1sGnNSPbzUcSTCTjBkzGz4Yg!2e0): E7 loading, "ma t/m za 09.00 t/m 19.00" | No parking Mon to Sat 9:00 to 19:00 | Agrees to the hour |
| A9 | Linnaeusparkweg (Aragohof to Curiestraat), southwest | [May 2024](https://www.google.com/maps/@52.3501418,4.9402825,3a,15y,295h,90t/data=!3m4!1e1!3m2!1slYagDZ1VTP9dPhV-w0pufQ!2e0): a disabled bay (E6), its plate unreadable | No parking Mon to Sat 9 to 21 (loading bays and disabled bays, Mon to Sat 9 to 21) | Agrees in part: the loading bays weren't seen |

None of the nine disagrees; one can't be told.

## What the page and the push say in Dutch

`lib/i18n-nl.js` turns the page into Dutch as it renders (Dutch unless the browser's first language is English; the ⓘ menu's
"English" / "Nederlands" switches): "Betaald parkeren · Tot 24:00", "Gratis tot ma 9:00", the paid card "€ 6,98 per uur" and "ma t/m za,
9:00–24:00 · zondag, 12:00–24:00", "Parkeerverbod" and "Alleen vergunninghouders" for signed hours, "Altijd parkeerverbod" for a never
side, dates day first ("di 15 dec"), the 24 hour clock, holiday names ("Koningsdag", "Tweede pinksterdag"). The readable pages
(`/amsterdam/about`, `/amsterdam/n`, written at launch) load the same layer.

A watch turned on from the Dutch page carries `lang: 'nl'` and gets Dutch pushes (`lib/notify-core.js` COPY_NL), the same words in
every voice. Rijswijkstraat's loading bays (A8): "Parkeerverbod vanaf 9:00 morgen" / "Rijswijkstraat (zuidkant): parkeerverbod
9:00–19:00. Zet je auto daarvoor weg." the evening before, "🚗 Verplaats je auto · ~30 min" before the window; a permit rule "Alleen
vergunninghouders vanaf 9:00 morgen … Geen vergunning? Zet je auto daarvoor weg." (no Amsterdam side has one today); the timer "Je
parkeertijd van 2 uur op Prinsengracht loopt af om 15:40."; "I moved my car" "Genoteerd … Volgende keer: do 17 dec, 9:00." Paid and free
sides have no alerts, as in Austin.

## Open questions

For the owner:
1. **NWB, not OpenStreetMap**, for the streets: CC0 (no share-alike mark), house numbers for the address search, and Den Haag's own spots
   name NWB segments. Fine to keep?
2. **Mixed sides**: 178 sides are paid at some hours and restricted at others (market days, a rush hour clearway); a way to draw them
   needs a shared change.
3. **"je" or "u"**: amsterdam.nl writes "u"; the Dutch layer and pushes say "je", as consumer apps do.
4. **E8 charging bays** count as no parking for an ordinary car, so a side mostly of them reads "Altijd parkeerverbod".
5. **A block with no cross streets** (1,251 here, as in Barcelona and Madison) reads "Rijswijkstraat ·" on the sheet: one shared edit in
   index.html would drop the dot.

For the City (data-helpdesk@amsterdam.nl):
1. Are the FISCAAL regimes with a company in `opmerking` and hours but no days (e.g. 07:00 to 16:00) reservations, and on which days?
2. 5,917 bays have the street "ONBEKEND".

## Build

`node scripts/cities/amsterdam.mjs` (`--refresh` to fetch again; about 200 MB cached in `private/cache/amsterdam/`, gitignored), then
`node scripts/cities/configs.mjs`, the basemap (`basemap/cities/amsterdam.pmtiles`, cut with `pmtiles extract` from planet build
20261214 over the region `basemap-city.mjs` would use, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs amsterdam`, and `node scripts/check-city.mjs amsterdam <site>`. Tests:
`scripts/cities/amsterdam.test.mjs`, `scripts/cities/dutch-curbs.test.mjs`, `lib/i18n-nl.test.mjs`, `lib/notify-core-nl.test.mjs`.
