# Valencia, Spain

Built 2026-12-15 by [city-build.md](city-build.md), after Barcelona ([barcelona.md](barcelona.md)) and beside Madrid
([madrid.md](madrid.md)). **Public since 15 December 2026** (`scripts/cities/public.mjs`); its orange zone joined the same day in
the page's "paid, then residents only" view (below).
Build: `node scripts/cities/valencia.mjs [--refresh]` (inputs cached in `private/cache/valencia/`, about 110 MB: the ordinary
white bays are 188,220 strokes), tests: `npx vitest run scripts/cities/valencia.test.mjs`. Output: `data/valencia/segments.json`
(0.44 MB), `city.json`, `report.json`. Every number below is in `report.json`. No people's names.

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
- **796 sides on 607 blocks**: 455 blue (234 at the centre's rate, 221 at the rest's), 258 orange, 83 green.
- **The orange zone is paid, then residents only** (the owner's pick B, built 15 December 2026): 258 sides, 13.9 km of curb in
  Ciutat Vella (66 sides, paid to 8 PM), Russafa, El Botànic, La Roqueta and La Petxina (192, to 7 PM). In its hours the page is a
  paid side ("Aparcamiento de pago / hasta las 20 h", the card at €2.10 an hour, 2 hours max); outside them "Solo residentes hasta
  / jue. 9 h" in red, the card under it and the zone's line; its alerts warn before the residents' hours. A side shows only where
  its orange bays mark a quarter of its curb or 30 m (15 thinner sides left out); blue sides the same (58 left out).
- **The paid card**: "€1.00 an hour · 2 hours max" in Ciutat Vella, L'Eixample and Extramurs, "€0.80 an hour" elsewhere, the
  first hour's price (the rate isn't by the car's label in Valencia), the side's hours and "Zona Azul (visitors)".
- **In Spain's Spanish** (lib/i18n-es.js 'es-ES', Barcelona's dialect), English on a browser whose first language is English.
- **Street View**: 10 places, 9 sides read: 8 agree, 1 disagreed and was fixed in the build (blue bays at one corner had made a
  whole side blue; ordinary white bays now count against them), 3 more can't be told. The orange zone, 20 sides in two rounds:
  the first found 2 of 9 read disagreeing (a few metres of orange at a corner had drawn a bike lane and motorcycle bays), the
  coverage rule fixed both, and the second found 6 of 6 read agreeing.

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
  green, seven all-day rules (flag 1|32, the never kind). Holidays stop the blue rules (`holidayRule` all). Orange (`orangeRules`):
  its rotation hours, flag 128 at `naranja` (€2.10, 120 min), Monday to Friday to 20 in district 1 (Ciutat Vella, from the side's
  own strokes), to 19 elsewhere, Saturday 9 to 15; then the residents' hours around them (`residentsAround`): permit rules (flag
  1|32|256) cut at midnight, a weeknight 8 PM to midnight and midnight to 9 AM, Saturday 3 PM to Monday 9 AM day by day, and on
  the holidays' dates the paid hours too (rules on `dates` lists, `hol12345` for a weekday's, `hol6` for a Saturday's: a holiday
  stops the paid rules, and the orange zone is residents only all day then).
- **A blue or orange side** needs its bays of that colour along a quarter of the block's curb (less 20 m of corners, at least half
  of it) or 30 m (`oraEnough`, Lisbon's rule for a side's lines): Street View found Gran Via de Ferran el Catòlic's 107 m northeast
  side drawn orange from 6 m of strokes at its corner, a bike lane, and Carrer de les Garrigues's 127 m from 21 m, motorcycle bays.
  15 orange and 58 blue sides are left out so (the blue ones checked below); the blue sides read earlier all stay.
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

### The orange zone (15 December 2026)

Orange dashes along the bays, often faded to a red orange; motorcycle bays are white, loading bays yellow zigzags. (The first
round's imagery dates weren't written down; the second's are.)

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Carrer de la Mare de Déu de la Misericòrdia, east | not noted | Orange bays along the curb | Orange | Agrees |
| Carrer del Matemàtic Marzal, north (34366709) | not noted | Orange bays | Orange | Agrees |
| Carrer del Cronista Carreres, north | not noted | Orange bays | Orange | Agrees |
| Carrer del Dr Sumsi, southwest | not noted | Orange bays | Orange | Agrees |
| Carrer de Pinzón, east | not noted | Orange bays | Orange | Agrees |
| Carrer del Túria, west | not noted | Orange bays | Orange | Agrees |
| Carrer de la Llanterna, north | May 2024 | A car and a van over orange dashes; a disabled bay | Orange | Agrees |
| Carrer de les Garrigues, northeast (127 m) | not noted | Motorcycle bays; the data's 21 m of orange lies under a loading zigzag | Was orange | **Disagreed**: left out now (coverage rule) |
| Gran Via de Ferran el Catòlic, northeast (107 m) | not noted | A bike lane; 6 m of orange strokes at the corner | Was orange | **Disagreed**: left out now (coverage rule) |
| Carrer de Castelló, Carrer del Palleter, Carrer de Quart | not noted | Parked cars over the paint, or the pano at a corner | Orange (Palleter's west side left out now) | Can't tell |

Two of nine read disagreed, over the one in six: both were whole sides drawn from a few metres of orange, so the build now asks
for a quarter of the curb or 30 m (above). A second round, on sides it keeps:

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Carrer de Julio Antonio, north (Convent de Jerusalem to Estrela), La Roqueta | May 2024 | Orange bay lines between the cars | Orange, to 7 PM | Agrees |
| Carrer del Comte de Trénor, south (Pl. dels Furs), La Seu | Feb 2022 | Orange red bays beside white motorcycle bays, a P sign | Orange, to 8 PM | Agrees |
| Carrer del Duc de Calàbria, southwest, Russafa | May 2024 | Faded orange red bay lines | Orange, to 7 PM | Agrees |
| Carrer de Salvador Giner, east, El Carme | May 2024 | Orange red bay lines, yellow by the motorcycles | Orange, to 8 PM | Agrees |
| Carrer de Pere III el Gran, southeast, Russafa | May 2024 | Orange dashes along the cars | Orange, to 7 PM | Agrees |
| Carrer de Pelai, west (Julio Antonio to Ermita), La Roqueta | May 2024 | Orange bay lines | Orange, to 7 PM | Agrees |
| Carrer de Martí l'Humà, northeast, La Petxina | May 2024 | Cars in angled bays, their lines hidden | Orange | Can't tell (La Petxina's zone began in July 2025, the City's notice of May 2025: after the pano) |
| Carrer de Villanueva i Gascons, north, La Petxina | Mar 2023 | White bay lines | Orange | Can't tell (the same: the pano is two years older than the zone) |

Six of six read agree.

### Blue sides the same rule leaves out (15 December 2026)

58 blue sides had their blue bays along under a quarter of the curb and under 30 m. Six of them, at the strokes and along the rest:

| Side | Imagery | What the street shows | Verdict on leaving it out |
|---|---|---|---|
| Carrer de Fèlix Pizcueta, northeast (Colón to Ciril Amorós, 149 m; 9 m of blue at its south end) | May 2024 | A pavement with no bays along it; the motorcycles park across the street | Agrees |
| Avinguda de Peris i Valero, northwest (Cadis to Sueca, 133 m; 13 m of blue) | Sep 2026 | Two cars where the strokes are; a bike lane and a crossing along the rest | Agrees |
| Carrer del Pintor Vilar, north (Hug de Montcada to Almassora, 86 m; 16 m) | May 2024 | A pedestrian corner and bins past the few bays | Agrees |
| Carrer del Comte d'Altea, northwest (Salamanca to Av. de Jacinto Benavente, 128 m; 16 m at its end) | May 2024 | A two way bike lane along the curb, a garage ramp | Agrees |
| Carrer de Jesús, southeast (Sant Francesc de Borja to Salas Quiroga, 98 m) | May 2024 | Roadworks barriers along it | Can't tell |
| Carrer d'Emili Baró, east (Rector Zaragoza to Francesc Martínez, 55 m; 5 m) | May 2024 | A bus stop on its first half, then cars, the bay paint unreadable | Can't tell |

Four of four read agree: those sides were mostly something else, so the map now leaves them blank (no data), never paid.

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

A green side reads "PROHIBIDO APARCAR / SIEMPRE" and "Zona Verde: solo residentes, a todas horas, todos los días." An orange side
in Ciutat Vella, Wednesday 16 December, 11 AM, then 10 PM (the screenshots `valencia-3-zona-naranja-paid-wed-11am.png` and
`valencia-4-zona-naranja-night-wed-10pm.png`):

    APARCAMIENTO DE PAGO                  SOLO RESIDENTES HASTA
    HASTA LAS 20 H                        JUE. 9 H
    Carrer de Sant Vicent Màrtir · ...    Carrer de Sant Vicent Màrtir · ...
    2,10 €/h · máximo 2 horas             2,10 €/h · máximo 2 horas
    Lun. a vie., de 9 a 20 h · Sábado, de 9 a 15 h
    Zona Naranja (visitantes)             Zona Naranja (visitantes)
    La señal y el parquímetro mandan. Zona Naranja: fuera de este horario, noches, domingos y festivos incluidos, solo pueden
    aparcar los residentes con la tarjeta de la ORA.

Saturday after 3 PM it reads "Solo residentes hasta / lun. 9 h"; Christmas Day "hasta / sáb. 9 h". Its alerts warn before 8 PM
("Solo residentes mañana desde las 20 h", "solo residentes de 20 a 9 h"; Saturday's "de 15 h al lunes a las 9 h"). The parking
timer now reads Spanish too ("Temporizador", "Activar ▸": lib/i18n-es.js had it in English on Barcelona's page as well). Blue
sides have no alerts; green sides are never sides (no next time, no push).

## What the map can and cannot say

- It can say: this side is the blue zone, paid until 2 PM (then 4 to 8 PM) at €1.00 or €0.80 the first hour, 2 hours at most;
  free until Monday 9 AM; this side is the green zone, residents only, always; this side is the orange zone, paid until 8 PM, then
  residents only until 9 AM (on Saturday from 3 PM to Monday 9 AM, holidays all day).
- It cannot say: Fallas; motorcycle, loading and reduced mobility bays; the white ORA bays
  (EstacionamientoORA, white: 1,009 strokes, meaning unknown); a side whose bays sit on the centerline; addresses (no numbers yet).

## Decision for the owner: the orange zone

A: leave it off the map (as built). B: a paid side whose other hours are residents only, its own view: "Paid parking / Until 7 PM"
with the card (€2.10 an hour, 2 hours max), then "No parking · residents only / Until Mon 9 AM", and an alert before 7 PM
(shared code in lib/city.js and index.html; Barcelona's "paid in the hours, no parking the rest" hours, H99, are the same kind).
C: show it as residents-only hours
only (no price, and "Park until 7 PM" would hide the 2 hour limit). B is the one that says the rule.

Decided 15 December 2026: A for the launch; B is on the owner's list. Built the same day: B ("Build the view"), the shared
"paid, then residents only" view in scripts/cities/city-page.mjs (CLAUDE.md), with Lisbon's curbs paid by day and residents' at
night.

## Unverified

- Whether the blue zone keeps its hours in August (the ORA's pages name no August hours).
- Fallas 2027's dates. In Fallas the orange zone is residents only all day; the map says paid in its hours then.
- La Petxina's orange zone (from July 2025, as reported) on newer imagery: Street View there is from 2023 and 2024.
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
  owner's call), which joined the same day in the "paid, then residents only" view (`node scripts/cities/valencia.mjs`, then
  configs.mjs, `city-page.mjs valencia lisbon`, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`, `npm run build:llms`).
