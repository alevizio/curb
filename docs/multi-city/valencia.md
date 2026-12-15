# Valencia, Spain

Built 2026-12-15 by [city-build.md](city-build.md), after Barcelona ([barcelona.md](barcelona.md)) and beside Madrid
([madrid.md](madrid.md)). **Public since 15 December 2026** (`scripts/cities/public.mjs`), without the orange zone (below).
Build: `node scripts/cities/valencia.mjs [--refresh]` (inputs cached in `private/cache/valencia/`, about 110 MB: the ordinary
white bays are 188,220 strokes), tests: `npx vitest run scripts/cities/valencia.test.mjs`. Output: `data/valencia/segments.json`
(0.31 MB), `city.json`, `report.json`. Every number below is in `report.json`. No people's names.

## Short version

- **The rule is the ORA, by the colour painted on the curb.** In the **blue zone** (Zona Azul) everyone pays at the meter, 2 hours
  at most, Monday to Saturday 9 AM to 2 PM and 4 PM to 8 PM (on twelve streets Saturday mornings only); free outside those hours
  and on holidays. The **green zone** (Zona Verde) is for residents only, "24h los 365 días del año". The **orange zone** (Zona
  Naranja) is paid for everyone else in its hours (€2.10 the first hour, 2 hours at most) and residents only the rest of the
  time, nights, Sundays and holidays included.
- **The data is the colour of the ORA's road markings** (València Open Data, CC BY 4.0, credit "Ajuntament de València"): the
  33,423 lines of "Aparcamientos ORA", read from "Señalización Horizontal", which holds the same lines to the vertex with the
  street each is on. Each stroke is placed on an OpenStreetMap street (ODbL), so `segments.json` is a derived database of
  OpenStreetMap, offered under the ODbL (`_meta.license`; city.json marks the source `derived`).
- **596 sides on 472 blocks**: 513 blue (272 at the centre's rate, 241 at the rest's), 83 green.
- **The orange zone is left out**: 273 sides, 14 km of curb (Ciutat Vella, Russafa, El Botànic, La Roqueta, La Petxina). A side
  both paid and closed to visitors has no view on CURB's page yet: the paid card would say "Free until 9 AM" at night, when a
  visitor's car would be fined. The owner's call (below).
- **The paid card**: "€1.00 an hour · 2 hours max" in Ciutat Vella, L'Eixample and Extramurs, "€0.80 an hour" elsewhere, the
  first hour's price (the rate isn't by the car's label in Valencia), the side's hours and "Zona Azul (visitors)".
- **In Spain's Spanish** (lib/i18n-es.js 'es-ES', Barcelona's dialect), English on a browser whose first language is English.
- **Street View**: 10 places, 9 sides read: 8 agree, 1 disagreed and was fixed in the build (blue bays at one corner had made a
  whole side blue; ordinary white bays now count against them), 3 more can't be told.

## How parking works

Sources, read 15 December 2026: the ORA service's own pages (ora-valencia.es, "Horarios y tarifas" and its FAQ, the concession of
the Ajuntament), the Ordenanza Fiscal Reguladora de la Tasa por Estacionamiento de Vehículos en la Vía Pública (sede.valencia.es,
its rate tables, in force since 1 November 2021), the City's Fallas notices (valencia.es, 10 March 2025 and 9 March 2026), the
City's 2027 local holidays (the Pleno, July 2026) and the BOE's lists of holidays for 2026 and 2027.

1. **Blue zone hours** (ora-valencia.es): "lunes a sábados de 9h a 14h y de 16h a 20h", except twelve streets ("Brasil,
   Democracia, Linares, Lorca, Emilio Baró, Dolores Marqués, Dr. Vicente Pallarés, Campoamor, Santos Justo y Pastor, Pobla de
   Farnals, Rodríguez de Cepeda, Plaza San Felipe Neri"), paid Monday to Friday 9 to 14 and 16 to 20 and Saturday 9 to 14 (the
   hours page puts them in L'Olivereta 1, Camins al Grau 2, Algirós and Benimaclet). "Los días festivos la zona azul está exenta
   de pago." 2 hours at most ("según lo estipulado en la Ordenanza de Movilidad").
2. **Blue zone rates** (Ordenanza Fiscal art. 6.2): Ciutat Vella, L'Eixample and Extramurs ("Zona Azul Centro y Ensanches"):
   0.55 € up to 25 minutes, 1.00 € the hour, 1.70 € for 2 hours; the rest of the city: 0.30 €, 0.80 €, 1.50 €. The district comes
   from where a side's blue strokes lie (the City's districts layer). No discount by label: the zero emission exemption of the
   ordinance's first transitional provision ran two years from 8 February 2022.
3. **Green zone** (ora-valencia.es): "24h los 365 días del año exclusivo de residentes con tarjeta en vigor y bono activo", in
   Ciutat Vella, Russafa, El Botànic and La Roqueta. For anyone else: never (seven all-day no parking rules, flag 1|32).
4. **Orange zone**: rotation hours in Ciutat Vella Monday to Friday 9 to 20, Saturday 9 to 15; in Russafa, El Botànic, La Roqueta
   and La Petxina Monday to Friday 9 to 19, Saturday 9 to 15; "Fuera de ese horario, la zona naranja es exclusiva de residentes
   con tarjeta en vigor y bono activo durante las 24h del día los 365 días del año". Non-residents: 1.10 € up to 25 minutes, 2.10 €
   the hour, 3.30 € for 2 hours.
5. **Fallas**: in 2025 the blue zone was free "desde hoy lunes, 10 de marzo, hasta el próximo día 20" (until 9 AM), the orange
   zone residents only all day, the green unchanged; in 2026 the same until 9 AM on 20 March (notice of 9 March). The City
   announces it each March: 2027's is not in the data (until then the map says paid on those days, the safe side).
6. **Fines**: the ORA's rate table ends each zone with "Anulación Denuncia: 4,00 €" (a ticket cancelled at the meter); the fine's
   own amount was not found in a City source (news reports give 30 € and 60 €). city.json has no `fine`, the cancellation in
   `fineNote`; `tow` is null.
7. **Holidays**: Spain's and the Comunitat Valenciana's from the BOE (Comunitat Valenciana column: 19 March, Easter Monday, 9
   October; 24 June in 2026, not in 2027), and the City's two (Sant Vicent Màrtir, 22 January; Sant Vicent Ferrer, 13 April 2026
   and 5 April 2027), 14 a year.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| The ORA's bays by colour | Aparcamientos ORA (geoportal layer 205) and Señalización Horizontal (layer 238), CC BY 4.0 | 205: 33,423 lines, colour only (Azul 14,698, Naranja 8,924, Blanco 6,279, Verde 2,211, Amarillo 1,311). 238: every road marking with CALLE, TIPOCALLE, GRUPO, COLOR; its ORA groups (EstacionamientoORA, EstacionamientoORAMotos, EstacionamientoORAMinus, ZigzagORA) are 205's lines to the vertex. Each line is one painted stroke, a dash about 1 m long |
| Ordinary bays | Señalización Horizontal, GRUPO Estacionamiento10, white | 281,969 strokes; the 188,220 around the ORA are read to weigh a side's ORA bays |
| Districts and barrios | Distritos (layer 225), Barrios (layer 224), CC BY 4.0 | the blue rate by district; each block's `h` |
| Street centerlines | OpenStreetMap (Overpass API), ODbL | `name:es` on 85% of named ways: the City's street names are Spanish, OSM's Valencian |
| Hours and rates | ora-valencia.es; the Ordenanza Fiscal | no machine-readable table |

There is no per-ticket fines file (the portal has monthly ORA ticket counts, 2024 to 2026), so no check of the hours against
tickets as Madrid has.

## How it was built

- **Strokes to blocks.** Each stroke goes to the nearest block of the street the City names for it (OSM `name`, `name:es`,
  `name:ca`, `alt_name`, `old_name`, without the street words and articles) within 25 m, another street's only within 10 m:
  33,374 of 33,423 (32,070 on their own street; 49 on Avenida de Aragón are left). Median 3.0 m off the centerline.
- **The side** is the side of the line a stroke lies on. A side's curb is measured along the block: its strokes' stretches joined
  across gaps of 6 m (a dashed line counts the curb it runs along, not its paint).
- **A side's colour** is the ORA colour (blue, green, orange) that marks most of its curb, when it has 5 m of it, at least half as
  much as its motorcycle, reduced mobility and loading marks (or 20 m), and more than its ordinary white bays: Street View showed
  Carrer de la Reina Na Germana drawn blue from 12 m of blue bays at the Ciscar corner while its curb is white bays (73 sides
  left out so). Sides whose strokes lie, by their median, within half a metre of the centerline (a median parking strip, or a
  street drawn along its parking lane: Carrer de Ciril Amorós, Passeig de la Petxina's east end) are left out too: 53.
- **Rules**: blue, twelve rules (eleven on the twelve streets), flag 128, the rate named at rule[7] (`centro` or `general`);
  green, seven all-day rules (flag 1|32, the never kind). Holidays stop the blue rules (`holidayRule` all).
- **Labels**: compass sides (the City's ORA lines carry no house numbers; "Portales de las calles" has them by street code, a
  later step); `h` the barrio of the block's middle (the City's names, accents restored).

## Street View checks (15 December 2026)

The paint tells the colour: blue or green dashes along the bays; a "ZONA VERDE" sign at a street's entrance.

| Place | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Carrer de la Reina Na Germana (Ciscar to Salamanca), La Gran Via | Sep 2026 | White bays along the southeast curb, a yellow box; blue bays only at the Ciscar corner | Was blue (12 m of blue strokes) | **Disagreed**: fixed (ordinary white bays now count); the block is blank now |
| Carrer de Lepant (Gran Via de Ferran el Catòlic to Doctor Peset Cervera), El Botànic | Oct 2026 | "ZONA VERDE El Botànic" sign at its entrance, green bay marks along the north curb | North side green (never) | Agrees |
| Carrer del Pintor Salvador Abril (Pere III el Gran to Maties Perelló), Russafa | May 2024 | Green dashes along the west curb | Southwest side green | Agrees |
| Carrer d'Ernest Ferrer (Polo y Peyrolón), Mestalla | Apr 2023 | Blue dashes along the south curb, an ORA sign | South side blue | Agrees |
| Passeig de la Petxina (Av. de Pérez Galdós to Terol), La Petxina | May 2024 | Blue bays along both curbs | Southeast side blue; the northwest left blank | Agrees (the north side is blue too: the data's strokes don't reach it) |
| Carrer de Quart (Gran Via de Ferran el Catòlic to Nord), La Petxina | Oct 2026 | Blue dashes along both curbs | Blue, both sides | Agrees (both) |
| Carrer de Jesús (Av. de Giorgeta to Callosa d'en Sarrià), La Raïosa | Aug 2026 | Blue dashes along both curbs; a bus stop on part of the northwest curb | Blue, both sides | Agrees (both) |
| Avinguda de Gaspar Aguilar (Forata to Av. del Primer de Maig), Favara | Aug 2026 | A taxi rank at the corner | Northwest side blue | Can't tell |
| Carrer de l'Estrela (Ermita to Julio Antonio), La Roqueta | Mar 2023 | The pano is at the corner | West side green | Can't tell |
| Carrer de Císcar (Borriana to Comte d'Altea), La Gran Via | none | Only indoor photospheres | Northeast side blue | Can't tell |

One disagreement in nine sides read (under the one in six that would stop the build); it was the build's, and is fixed.

## What the page says, in Spain's Spanish

The page translates as it renders (`languages: ['es-ES', 'en']`). A blue side in L'Eixample, Tuesday 15 December, 11 AM:

    APARCAMIENTO DE PAGO
    HASTA LAS 14 H
    Carrer de Quart · entre ...
    1,00 €/h · máximo 2 horas
    Lun. a sáb., de 9 a 14 h, de 16 a 20 h
    Zona Azul (visitantes)
    Paga en el parquímetro o con una app de aparcamiento con tu matrícula · 2 horas como máximo
    La señal y el parquímetro mandan.

A green side reads "PROHIBIDO APARCAR / SIEMPRE" and "Zona Verde: solo residentes, a todas horas, todos los días." The parking
timer now reads Spanish too ("Temporizador", "Activar ▸": lib/i18n-es.js had it in English on Barcelona's page as well). Paid
sides have no alerts; green sides are never sides (no next time, no push).

## What the map can and cannot say

- It can say: this side is the blue zone, paid until 2 PM (then 4 to 8 PM) at €1.00 or €0.80 the first hour, 2 hours at most;
  free until Monday 9 AM; this side is the green zone, residents only, always.
- It cannot say: the orange zone (left out); Fallas; motorcycle, loading and reduced mobility bays; the white ORA bays
  (EstacionamientoORA, white: 1,009 strokes, meaning unknown); a side whose bays sit on the centerline; addresses (no numbers yet).

## Decision for the owner: the orange zone

A: leave it off the map (as built). B: a paid side whose other hours are residents only, its own view: "Paid parking / Until 7 PM"
with the card (€2.10 an hour, 2 hours max), then "No parking · residents only / Until Mon 9 AM", and an alert before 7 PM
(shared code in lib/city.js and index.html; Barcelona's "paid in the hours, no parking the rest" hours, H99, are the same kind).
C: show it as residents-only hours
only (no price, and "Park until 7 PM" would hide the 2 hour limit). B is the one that says the rule.

Decided 15 December 2026: A for the launch; B is on the owner's list.

## Unverified

- Whether the blue zone keeps its hours in August (the ORA's pages name no August hours).
- Fallas 2027's dates.
- The meaning of the white ORA bays, and the fine's amount.
- The side where all of a block's strokes lie on one side of OSM's line but the street has parking on both (Passeig de la
  Petxina): the map leaves the other side blank, not free.

## Questions for the City

Contact through the portal (no role address found).

1. Could the ORA layer carry each line's zone hours and side of the street (or the bay outlines, not their strokes)?
2. What is an ORA bay painted white, and an ORA yellow bay?
3. The fine for no ticket or overstaying, and when a car is towed.
4. The Fallas suspension's dates each year, as data.

## Build and preview (15 December 2026)

- `node scripts/cities/valencia.mjs`, the basemap (`basemap/cities/valencia.pmtiles`, `pmtiles extract` from Protomaps build
  20261214, box -0.43, 39.43, -0.31, 39.51, z0 to 13), `node scripts/cities/configs.mjs`, `node scripts/cities/city-page.mjs
  valencia`, `node scripts/check-city.mjs valencia <site>`.
- Public on 15 December 2026 by [launch-when-approved.md](launch-when-approved.md), without the orange zone (option A, the
  owner's call; a "paid, then residents only" view is on the owner's list).
