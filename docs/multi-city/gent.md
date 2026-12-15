# Gent (Ghent, Belgium)

Built 15 December 2026 (`scripts/cities/gent.mjs` → `data/gent/`), the same way as [amsterdam.md](amsterdam.md) (the shared
`scripts/cities/dutch-curbs.mjs`), in Flemish Dutch (`lib/i18n-nl.js` with Belgium's words). **Public since 15 December 2026** (`scripts/cities/public.mjs`). Every number below is in `data/gent/report.json`. No people's names.

## Short version

- **The City publishes its street parking bays** (Straatparkeerplaatsen-Gent, 33,351, Modellicentie Gratis Hergebruik, "Stad Gent") with
  their regime (blue zone, red, orange, yellow, green, free, residents only, reserved), type and tariff zone, and **its own road segments**
  (Wegsegmenten Gent, with the same CRAB street codes), so the streets are the City's, not OpenStreetMap's.
- 3,506 blocks, 4,843 sides: paid 2,882, restricted at every hour 416 (229 residents' streets, "Alleen bewoners / Altijd"; 187 reserved
  bays, "Parkeerverbod / Altijd"), free 1,545. The paid card says the zone's price ("€ 2,20
  tot € 4,60 per uur" in the red zone, a span from the evening rate to the day rate) and the zone by name ("Rode zone").
- **The zones' hours** (stad.gent, the Retributiereglement from 1 April 2026): red and orange every day 9 to 23, holidays too; yellow and
  green Monday to Saturday 9 to 19, free on Sundays, Belgium's ten public holidays and 11 July. The blue zone (a parking disc, 2 hours, 9 to
  18 on working days) isn't drawn yet.
- **Temporary parking bans show live** on a street's card, the way Camden shows its bay suspensions: Gegunde parkeerverboden Gent (1,645
  granted bans of more than 5 days, 1,306 on today) read by the page per street (`lib/gent-bans.js`, SF's tow line).
- **Left out, never drawn as free**: blue zone and short stay sides (87), market bays whose hours the data doesn't give (36), and sides
  whose bays cover under 40% of their kerb (1,380).
- **Street View**: 9 sides read; none disagrees with the map (two can't be told: road works and a building site).

## How parking works

Sources: stad.gent "Parkeertarieven op straat", the Retributiereglement straatparkeren (from 1 April 2026), the GAS4 police regulation,
the Wegcode (KB 1 December 1975), werk.belgie.be and the Royal Observatory for the holidays; read 15 December 2026.

1. **Paid zones** ("betalend parkeren"): red, every day 9 to 23, 3 hours max 9 to 19, €0.07666 a minute (about €4.60 an hour) 9 to 19
   and about €2.20 19 to 23; orange, every day 9 to 23, 5 hours max 9 to 19, about €2.20, €1.80 19 to 23; yellow, Monday to Saturday 9 to
   19, 5 hours max, about €2.20; green, Monday to Saturday 9 to 19, €1.20 an hour or a €4.20 day ticket. Two free sessions a day (20
   minutes in red, orange and yellow, 30 in green). Pay in an app (ParkD, EasyPark, Yellowbrick and others), by SMS or at a cashless
   machine with the licence plate ("Het invoeren van de nummerplaat van het voertuig is verplicht"). Prices are indexed each February.
2. **Holidays**: "het parkeren op zon- en feestdagen en op 11 juli in de groene en gele tariefzone" is free; "In de rode en oranje tariefzone
   moet je wel betalen"; "De voorbehouden parkeerplaatsen controleren we ook op zon- en feestdagen." city.json lists Belgium's ten legal
   holidays and 11 July, 2026 and 2027; red and orange rules run on them (flag 1).
3. **Residents' bays** (E9a with "bewoners", "voorbehouden voor voertuigen waarop de bewonerskaart is aangebracht"): a car without the card
   pays a €108 retributie. **Reserved bays** (disabled drivers, car sharing, electric cars, loading, taxis): a €58 GAS fine (€116 a disabled
   bay). Not paying, or a blue zone without a disc: €48. city.json `fine` is €108.
4. **Towing ("takelen")**: not confirmed on a City page; a towing tax decision (2026 to 2031) exists. `tow`: sometimes.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Every bay | [Straatparkeerplaatsen-Gent](https://data.stad.gent/explore/dataset/straatparkeerplaatsen-gent/) | 33,351, updated 30 July 2026; `pregime`, `ptype` (the attached "Metadata Straatparkeren PTypes.xlsx"; regime 7 in the data holds the table's reserved types 8xx), `zone`, `straatcode` (CRAB), `capaciteit`. No hours for the time window types |
| Streets | [Wegsegmenten Gent](https://data.stad.gent/explore/dataset/wegsegmenten-gent/) | 15,785 road segments with `straatnaam`, `crabcode`, road class; no junction ids (ends within half a metre are one node) |
| Zones | [Parkeertariefzones Gent](https://data.stad.gent/explore/dataset/parkeertariefzones-gent/) | 85 outlines, no hours or prices: those are the City's page and the reglement |
| Temporary bans | [Gegunde parkeerverboden Gent](https://data.stad.gent/explore/dataset/gegunde-parkeerverboden-gent/) | 1,645 granted bans over 5 days, refreshed daily, CORS-open: area, first and last day, hours, type (worksite vehicles, loading, E3 no stopping or parking), status. `dagen` is empty everywhere |

Licence: Modellicentie Gratis Hergebruik v1.0: attribution required ("de naam van de licentiegever"); the menu and welcome card say
"Parking data: Stad Gent, under the Modellicentie Gratis Hergebruik." No share-alike.

## How it was built

- **Streets**: the City's segments (not paths, private roads or motorways) joined end to end through nodes no other street touches: 10,808
  blocks, ids the first segment's `wegsegid` ("WEGO002768"). No house numbers in the segments: the search finds streets by name.
- **Bays to sides**: each bay on the blocks of its own CRAB street code, nearest within 30 m, along it: 31,175 placed, 2,176 not.
- **A bay's week**: a zone bay paid in its zone's hours; a free bay free; a residents' bay permit holders only at every hour; a reserved bay
  no parking; a blue zone or short stay bay a time limit; a market bay unknown.
- **Rules**: paid runs flagged 128 (129 in red and orange), priced at rule[7]; a side restricted at every hour is seven all-day rules,
  flagged 1 | 32 | 256 (289) where it is residents only at every hour and 1 | 32 (33) otherwise (reserved bays: no parking). The page
  words a 289 side as its sign: "Alleen bewoners" / "Altijd" on the card, "Altijd alleen bewoners" for the other side and the hover card
  (English "Permit holders only, any time"), gray like a never side (city-page.mjs's permit edits, on pages whose data has flag 256).

## Result (15 December 2026)

3,506 blocks, 4,843 sides (1,337 blocks with both): paid 2,882 (180.7 km; green 1,602, orange 614, yellow 506, red 160), never 416, free
1,545. 20,978 rules; `segments.json` 1.5 MB. `scripts/check-city.mjs gent` passes, with the Dutch checks and a fixture ban.

## Street View checks

Nine sides read in Google Street View on 15 December 2026, against what the map shows (city-build.md: stop when more than 1 in 6
disagree). Gent signs its zones where they begin and on its machines; most imagery predates the 1 April 2026 rules.

| | Side | Street View | The map | |
|---|---|---|---|---|
| G1 | Frans Rensstraat (Tolhuislaan to Meerhem), north | [Sep 2021](https://www.google.com/maps/@51.0657268,3.7283953,3a,15y,39.4h,93t/data=!3m4!1e1!3m2!1sIzcZiDplsQh2xarpELGqBg!2e0): the zone sign, "ZONE ORANJE", "MAANDAG-ZATERDAG", hours blurred; a disabled bay | Orange zone, every day 9 to 23 | Agrees: the zone; the 2026 rules made orange every day |
| G2 | Zwijnaardsesteenweg (Lucas de Heerestraat to Merelstraat), east | [Apr 2026](https://www.google.com/maps/@51.0353434,3.7260325,3a,15y,44.6h,93t/data=!3m4!1e1!3m2!1shLmJpcylDwdwHNhb-EEQPw!2e0): a parking lane with cars; a no parking sign pointing north from Merelstraat, on the next block | Yellow zone, Mon to Sat 9 to 19, €2.20, 5 hours max | Agrees |
| G3 | Meerhem (Sint-Salvatorstraat to Justus Lipsiusstraat), east | [Oct 2024](https://www.google.com/maps/@51.0654632,3.7285291,3a,15y,314.6h,80t/data=!3m4!1e1!3m2!1sfUFHDFTg5hVitUP6VTL3jg!2e0): road works, no cars, no sign | No parking at any time (reserved bays) | Can't tell: road works |
| G4 | Noorderlaan (Griendijk to Halfweg), south | [Apr 2026](https://www.google.com/maps/@51.04978,3.6910931,3a,90y,270h,90t/data=!3m4!1e1!3m2!1sw-rt4Vknl7WwPoRloyyY0A!2e0): a row of parked cars, no sign | Free | Agrees |
| G5 | Bevelandstraat (Voormuide to Muidelaan), southwest | [Mar 2023](https://www.google.com/maps/@51.0682744,3.7312267,3a,90y,315h,90t/data=!3m4!1e1!3m2!1sKPuoQ38cz6rann6y9Ov8FQ!2e0): parked cars, a sign seen edge on | Orange zone | Agrees; the zone wasn't read |
| G6 | Harelbekestraat (Armand Heinsstraat to Ottergemsesteenweg), east | [Jun 2009](https://www.google.com/maps/@51.0283121,3.7316,3a,90y,0h,90t/data=!3m4!1e1!3m2!1sVu03OqOy0JOtF9Wx4y1DxQ!2e0), the only imagery: parked cars, no sign | Green zone, Mon to Sat 9 to 19, €1.20 | Agrees; the zone wasn't read |
| G7 | Hector Van Wittenberghestraat (Begijnhoflaan to Basseveldestraat), northeast | [Aug 2020](https://www.google.com/maps/@51.0592234,3.7125752,3a,90y,135h,90t/data=!3m4!1e1!3m2!1skpOwmOLWRCGXQFlqinezGA!2e0): cars on a parking strip, a sign seen edge on | Orange zone | Agrees; the zone wasn't read |
| G8 | Lange Boomgaardstraat (Hippoliet Lippensplein to Notarisstraat), east | [Oct 2024](https://www.google.com/maps/@51.0506814,3.730495,3a,90y,180h,90t/data=!3m4!1e1!3m2!1s0YH7N2oBlqlGT4GEST8hJA!2e0): a building site | No parking at any time for visitors (residents' bays) | Can't tell: a building site |
| G9 | Merelstraat (Zwijnaardsesteenweg to Sperwerstraat), south | [Oct 2024](https://www.google.com/maps/@51.0353745,3.7258775,3a,75y,265h,88t/data=!3m4!1e1!3m2!1sq2ZP-vRODjYgV-ZFnD-9Kw!2e0): a row of parked cars, no sign in the street | Yellow zone, Mon to Sat 9 to 19 | Agrees |

None of the nine disagrees; two can't be told (works).

## The temporary bans on the page

`lib/gent-bans.js` (the names of SF's `lib/tow.js`, loaded where it is through city.json `suspensions.script`): one line on a street's card
while a ban on it is on or starts within 3 days, "Tijdelijk parkeerverbod · nu tot vr 18 dec · 7:00–17:00 · noordkant", and its ⓘ: what
("Tijdelijk stilstaan- en parkeerverbod", "uitgezonderd werfvoertuigen", "alleen laden en lossen"), when, hours, side, status, reference,
"Bron: Stad Gent, gegunde parkeerverboden (Modellicentie Gratis Hergebruik)" and "Het bord op straat gaat voor." The street's own bans only:
an area within 20 m of its line, along it. No ban or a failed read: no line. The data doesn't say whether the hours run each day or from the
first day's to the last day's, so the line gives the dates and the hours as the City writes them.

## What the page and the push say (Flemish)

Belgium's words where they differ (the research of 15 December 2026): "Betalend parkeren", "ma t.e.m. za", "Alleen bewoners" for residents'
bays, "wagen", "takelen", "Stilstaan verboden", the holidays "Paasmaandag", "Pinkstermaandag", "Kerstmis", "O.L.H. Hemelvaart", "Feest van de
Vlaamse Gemeenschap", "Wijken". A Gent watch's pushes: "Alleen bewoners vanaf 9:00 morgen … Geen bewonerskaart? Zet je wagen daarvoor
weg.", "🚗 Verplaats je wagen · ~20 min". The clock is the same as the Netherlands' ("9:00–19:00"; stad.gent writes "9 - 23 uur").

## Open questions

For the owner:
1. **The blue zone** (761 bays, a parking disc) and **short stay bays**: a time limit kind would draw them.
2. Does a ban's time window run each day? (The City's data doesn't say; the line gives dates and hours as written.)

For the City (data.stad.gent contact form; mobiliteit@stad.gent):
1. The hours of the time window bays (ptype 7xx: markets, school buses, loading "van-tot").
2. The pregime values in the data (7 holds the reserved types the table numbers 8).

## Build

`node scripts/cities/gent.mjs` (`--refresh` to fetch again; inputs cached in `private/cache/gent/`), then `node scripts/cities/configs.mjs`,
the basemap (`basemap/cities/gent.pmtiles`, planet 20261214), `node scripts/cities/city-page.mjs gent` and `node scripts/check-city.mjs gent
<site>`. Tests: `scripts/cities/gent.test.mjs` (with the ban line).
