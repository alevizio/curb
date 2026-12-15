# Barcelona, Spain

Built 2026-12-15 by [city-build.md](city-build.md), CURB's first city in Europe (the groundwork is in [europe.md](europe.md)).
Build: `node scripts/cities/barcelona.mjs [--refresh]` (inputs cached in `private/cache/barcelona/`), tests: `npx vitest run
scripts/cities/barcelona.test.mjs`. Output: `data/barcelona/segments.json` (2.2 MB, 0.37 MB gzipped), `city.json`, `report.json`.
Every number below is in `report.json`. No people's names.

## Short version

- **The rule is paid parking by zone.** Most of Barcelona's curbs are the **Àrea Verda** (residents of the zone first: they pay
  0.20 € a day; everyone else pays by the hour, 1 or 2 hours at most), the busy areas the **Àrea Blava** (everyone pays, 1 or 2
  hours), and a few streets of the old town, Gràcia and Sarrià are **for residents only**. Usually Monday to Friday 8 AM to 8 PM
  in the Àrea Verda and 9 AM to 8 PM in the Àrea Blava, Saturdays too in the center; free outside those hours and on the City's
  14 holidays a year. The City (with BSM, its parking company) runs it.
- **The data is the City's own, by street section, with hours and rates** (Open Data BCN, CC BY 4.0, credit "Ajuntament de
  Barcelona"): 17,275 pieces of 10,596 sections, 79,000 spaces, the same counts BSM gives (5,400 Àrea Blava, 57,000 Àrea Verda,
  2,900 residents only). The sections are placed on OpenStreetMap's streets (ODbL), so `segments.json` is a derived database of
  OpenStreetMap, offered under the ODbL (its `_meta.license` says so, and the about page lists both licenses).
- **6,064 block sides on 5,058 blocks**: 5,684 paid (5,107 Àrea Verda, 577 Àrea Blava) and 380 residents only (154 at set
  hours, 226 all day). Loading and coach spaces are left out, and a street the map leaves blank is not in the data, not free.
- **The paid card** (the owner's pick of 14-Dec-2026, "Hours + price"): the rate an hour by the car's environmental label, the
  longest stay, the side's own hours and the zone by its City name, "Àrea Blava (visitors)" or "Àrea Verda (residents first)".
- **In Spain's Spanish** (the owner's decision of 14-Dec-2026: a city's language complete before it goes public): the page and
  its pushes, in tú, "coche", "aparcar", "acera"; English on a browser whose first language is English, or from the ⓘ menu.
- **Street View**: 11 places checked; 8 agree, 2 can't be told, 1 disagreed and was fixed in the build (below).

## How parking works

Sources, read 14 and 15 December 2026: BSM's pages for each kind of space (areaverda.cat: Àrea Blava, Àrea Verda, Exclusives
Residents, DUM), the tax ordinance on regulated parking (Ordenança Fiscal 3.12, in force from 1 January 2025), BSM's 2026 rate
leaflet, its page on cancelling a ticket at the meter, its beach season news, and the City's holiday calendar.

1. **Àrea Blava** ("afavorir una elevada rotació"): every car pays, residents too, with the meter or the smou app; the longest
   stay is the sign's, "habitualment d'1 o 2 hores". Monday to Friday 9 AM to 8 PM; in the center Saturdays too; in the beach
   zone every day in season. Two rates by demand: A (Eixample, Ciutat Vella) and B.
2. **Àrea Verda** ("prioritzar l'estacionament dels vehicles dels residents"): residents of the zone pay 0.20 € a day (1 € a
   week at most, all year, August included); everyone else pays by the hour, 1 or 2 hours at most. Monday to Friday 8 AM to
   8 PM, Monday to Saturday in some areas. "Fora d'aquest horari, l'estacionament és lliure."
3. **Residents only** (Ciutat Vella, old Gràcia, old Sarrià, Camp de l'Arpa, Carmel): "només hi poden estacionar els vehicles
   dels residents autoritzats". Some spaces are the residents' from 8 AM to 8 PM, "de dilluns a diumenge i festius", and free to
   anyone 8 PM to 8 AM; others are theirs all day (Barceloneta, Born); BSM's page says it both ways for the Raval. The data names
   each section's hours: "Exclusiu resident 08:00 a 20:00" or "de 0 a 24".
4. **Rates.** Ordinance 3.12, annex A: a base rate (Àrea Blava A 2.50 €, B 2.25 €; Àrea Verda A 3.00 €, B 2.75 € an hour),
   which is the Eco label's and the data's `IMPORT_FRACCIO`, plus 0.75 € for a C label, 1.00 € for B, 1.25 € for a car with no
   label; zero emission cars pay half the B label's rate (BSM's leaflet: 1.25 € and 1.15 € in the Àrea Blava). A declared
   pollution episode adds 2 € an hour (Eco and zero emission excepted). So the card says the span, "€2.50 to €3.75 an hour", not
   the base alone: a C label car, the commonest, pays 3.25 €.
5. **Holidays.** The City's 14 a year (ajuntament.barcelona.cat/calendarifestius, 2026 and 2027): national, Catalan and its two
   local days (Whit Monday, La Mercè on 24 September). The paid hours say "laborables"; the data's INCLUS_FESTIUS marks the few
   that charge on holidays too (the beach zone in season, Montjuïc, Tibidabo, the Hospital del Mar). Residents-only spaces stay
   theirs on holidays.
6. **The beach zone's seasons** (BSM news, "L'estacionament regulat a la zona de platges finalitza la temporada 2026"): from 1
   April to 30 September every day 9 AM to 8 PM, holidays too; from 1 October Avinguda d'Icària stays Àrea Blava Monday to
   Friday 9 AM to 8 PM, Carrer de Salvador Espriu becomes Àrea Verda Monday to Friday 8 AM to 8 PM, Avinguda del Litoral keeps
   every day. The City's data lists the summer hours all year; the build gives those 13 sides both seasons (rule `months`).
7. **Tickets.** BSM: a ticket for staying past the time on your ticket can be cancelled at the meter for 9 € ("un import
   especial de 9,00 €"); one for no ticket can't. The fine's amount was not found in a City source, so city.json has no `fine`
   and says the cancellation in `fineNote`. `tow` is "sometimes" (no source names when).

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Every regulated section | Trams (trams-aparcament-superficie), TRAMS.csv | 17,275 rows, one per straight piece; the rows of a section share its ID_TRAM. Ends (LATITUD/LONGITUD _I and _F), TIPUS_TRAM (AZL Àrea Blava, VM Àrea Verda, VR residents only, DUM loading, BUS coaches), ID_HORARIO, ID_TARIFA (and a second pair, the residents' rate), PLACES, ADREÇA ("ROGER DE FLOR, 79, C"). Quarterly snapshots since 2018; the datastore's copy has the 2026 Q3 file's size to the byte |
| Each hours id in words | Horaris (horaris-aparcaments-superficie) | 105 rows: CODI_HORARI, DESCRIPCIO ("de Dl a Dv de 08:00 a 20:00"), INCLUS_FESTIUS, PARQUING_SOLS_DINS_HORARI |
| Each rate | Tarifes (tarifes-aparcament-superficie) | 27 rows: CODI_TARIFA (A, B, MA1, MA2, MB2, RES, CYD ...), IMPORT_FRACCIO (euros an hour, the Eco label's), TEMPS_MAXIM (hours) |
| Neighborhoods | Districtes i barris (20170706-districtes-barris) | 73 barris with WGS84 polygons, for each block's `h` |
| Street centerlines | OpenStreetMap (Overpass API), ODbL | Roads a car parks along, cut at every junction; a named service road counts, an unnamed one (a driveway, a parking aisle) doesn't |

The portal's file downloads answer 403 to scripts; its datastore API (CKAN `datastore_search`) serves the same tables and is
what the build reads. All four of the City's datasets are CC BY 4.0.

## How it was built

- **Blocks** are OpenStreetMap roads cut at every junction with another road; a block's id `c` is its two end nodes
  ("30236715-30236773"), stable while those junctions stay. Cross streets are the other named roads at each end ("Pau Claris",
  "Av. Diagonal": the Catalan "Carrer de" left out).
- **Sections to blocks.** Each piece goes to the block whose line is nearest its middle, within 25 m, running within about 32°
  of it, and of the street its address names (another street only within 12 m). A piece on an Eixample corner's chamfer, at
  45°, goes to neither street: 951 pieces. Of 17,275 pieces, 15,439 are placed (15,041 on their own street).
- **The side.** A section lies on one curb: its side is where its pieces lie, by length, left or right of the line. Barcelona
  numbers one side of a street odd and the other even, and every section names the number it faces, so a section within 2 m of
  the line takes its number's side in that block (361 sections). The odd side is the side whose sections are odd (691 blocks
  with no number on either side say their compass side instead).
- **A side's rule** is the kind of most of its curb a car may use (paid, or residents only), when it has 5 m of it and at least
  half as much as its loading and coach spaces (corners, mostly) or 20 m of its own; then that kind's most common hours and
  rate. Left out: 1,533 sides of loading or coach spaces only, 32 where those are most of the curb, 3 sides of football day
  hours (free on match days, whose dates the data doesn't give), and 1 side whose residents only section has the paid zone's
  hours (Carrer del Torrent d'en Vidalet 45, H5, the only such section in the data: whose hours are the residents' isn't said).
- **Rules.** Paid: one rule a day and window, flagged 128 (129 where the City charges on holidays too), naming its rate in
  `segments.json`'s top level `paid` table (rule[7] "MB2": `{ rate: ["€2.75", "€4.00"], max: 120, zone: "Àrea Verda (residents
  first)" }`, read by lib/city.js and the paid card). Residents only: no parking in the exclusive hours, every day, holidays
  too (flag 1|32), or seven all-day rules (never) where they are the residents' all day or outside the loading hours.

## Result (15 December 2026)

6,064 sides on 5,058 blocks (1,006 with both sides): Àrea Verda 5,107 (MB2 4,718, MA2 329, MA1 60), Àrea Blava 577 (B 449, A
128), residents only 380 (at set hours 154, all day 226). Hours: Monday to Friday 8 to 20 on 5,043 sides. 22 blocks with no
OSM name take the section's street; 21 blocks have both sides' numbers of one parity (report.json lists them); 7 blocks fall
outside the 73 barris (the port, the Zona Franca's edge).

## Street View checks (15 December 2026)

Eleven places, in Google Street View. The paint on the curb tells the zone (blue bays Àrea Blava, green Àrea Verda); the signs
and meters, where readable, the hours and the longest stay.

| Place | Imagery | What the street shows | Data | Verdict |
|---|---|---|---|---|
| Carrer del Bruc 1 to 6 (Ronda de Sant Pere to Trafalgar), Dreta de l'Eixample | Jul 2024 | Blue bays both sides; BSM meter; sign "Àrea Blava, per minuts", 2 h disc, "Tiquet de control obligatori. Laborables de dilluns a dissabte 9-20 h" | Àrea Blava A, Monday to Saturday 9 to 20, 2 h | Agrees (the even side was left out until the side rule counted half as much paid curb as loading: fixed) |
| Carrer de Guinardó (Sant Antoni Maria Claret to Indústria), Camp de l'Arpa | Jan 2022 | Green bays; sign "Àrea Verda, residents i per[sones visitants], Zona 18", "Temps màxim: 2 h", "Laborables de dilluns a divendres" | Àrea Verda MB2, Monday to Friday 8 to 20, 2 h | Agrees (the hours' digits are behind the pole) |
| Carrer d'Elkano 29 to 38, el Poble-sec | Aug 2026 | Green bays; BSM meter at the corner | Àrea Verda MB2, Monday to Friday 8 to 20 | Agrees (colour) |
| Carrer de Villarroel 178 to 186 (París to Còrsega) | Jul 2026 | Blue bays along the even side | Àrea Blava A on the even side | Agrees (colour) |
| Carrer de l'Escorial 161 (Balcells to Camèlies), Gràcia | Mar 2023 | Blue bays both sides | Àrea Blava B both sides | Agrees (colour) |
| Carrer d'Àvila 91 (Pere IV to Pujades), el Poblenou | Jul 2024 | Green bay corners both sides | Àrea Verda MB2 both sides | Agrees (colour) |
| Carrer de los Castillejos 324 (Indústria to Còrsega) | 2026 | Green bays both sides | Àrea Verda MA2 both sides | Agrees (colour) |
| Avinguda d'Icària 185, Vila Olímpica | Jul 2024 | Blue bays along the north side, empty in summer | Àrea Blava B; its seasons from BSM | Agrees (colour); the off-season hours come from BSM's notice, not the data |
| Carrer de Casanova 163 (París to Londres) | Jul 2026 | The NE curb is a bus and taxi lane ("Laborables dilluns a divendres 7-22 h"); motorcycles along the SW curb | Both sides were Àrea Verda MA1, from corner chamfer sections | **Disagreed**: fixed by leaving chamfer pieces off both streets; only the SW side is drawn now |
| Carrer de Sant Miquel 62 to 64, Barceloneta | Jul 2024 | Cars on the west side only; no sign in view | Residents only, all day, the west side | Can't tell the rule; the side agrees |
| Carrer de Bailèn 233 to 242 (Travessera de Gràcia to Sant Antoni Maria Claret) | Jul 2024 | Motorcycle bays and a disabled space by the corner, cars further on; no zone sign in view | Àrea Blava B, Monday to Friday 9 to 20, Saturday 9 to 14 | Can't tell |

One disagreement in nine places that could be told, under the one in six that would stop the build; it was the build's (corner
chamfers), not the City's data, and is fixed. Raval's narrow streets (Carrer del Doctor Dou) have no Google imagery.

## What the page and the push say, in Spain's Spanish

The page translates as it renders (lib/i18n-es.js, Spain's dialect: `languages: ['es-ES', 'en']` in city.json, so city-page.mjs
starts it with `'es-ES'`). The Àrea Blava side checked on Street View, at 11 AM on a Tuesday:

    APARCAMIENTO DE PAGO
    HASTA LAS 20 H
    4 a 8 Carrer del Bruc · entre Ronda de Sant Pere y Trafalgar
    De 2,50 a 3,75 €/h · máximo 2 horas
    Lun. a sáb., de 9 a 20 h
    Àrea Blava (visitantes)
    OTRA ACERA  De pago
    Paga en el parquímetro o con la app smou · el precio depende de la etiqueta ambiental del coche
    La señal y el parquímetro mandan.

In English: "Paid parking / Until 8PM", "€2.50 to €3.75 an hour · 2 hours max", "Mon to Sat, 9AM to 8PM", "Àrea Blava
(visitors)", "The sign and the meter win." An Àrea Verda side (Carrer d'Elkano 29 to 38) reads "De 2,75 a 4,00 €/h · máximo 2
horas", "Lun. a vie., de 8 a 20 h", "Àrea Verda (prioridad para residentes)"; a paid side on Saturday night, "Gratis hasta /
lun. 9 h". A residents-only side reads "Prohibido aparcar / Hasta las 20 h" or "Aparca hasta / mié. 8 h", with "Àrea Verda solo para
residentes: el resto de coches no puede aparcar en su horario." under it; one all day reads "Prohibido aparcar / Siempre".

Pushes come only for a residents-only side's hours (paid sides have none), in the page's language (a watch saved from the
Spanish page carries `lang: 'es'`; lib/notify-core.js picks Spain's words from the city's `dialect`):

    Prohibido aparcar mañana desde las 8 h
    Carrer del Doctor Dou (Acera impar): prohibido aparcar de 8 a 20 h. Mueve el coche antes de las 8 h.

    🚗 Mueve el coche · ~30 min
    Carrer del Doctor Dou (Acera impar): prohibido aparcar de 8 a 20 h.

## What the map can and cannot say

- It can say: this side is the Àrea Verda (or Blava), paid until 8 PM at about this rate by your car's label, for at most 2
  hours; free until Monday 8 AM; residents only until 8 PM, or always.
- It cannot say: a resident's own zone (it draws the visitor's rule); loading, coach, motorcycle and disabled spaces; the
  pollution episode surcharge; football days around the stadium; a space with no section; whether a corner chamfer is paid.
- The paid card's rate is the span from the Eco label to no label; the meter asks for the plate and charges the car's own.

## Unverified

- Whether the residents-only 8 AM to 8 PM hours hold on weekends: the data says "de Dl a Dv" for the ticket, BSM's page says
  "de dilluns a diumenge i festius" for the exclusivity; the map takes every day.
- Whether the Raval's residents-only spaces are the residents' all day or only 8 AM to 8 PM (BSM's page says both); the map
  follows each section's hours in the data.
- Whether ID_TRAM stays the same between the City's quarterly files (the blocks don't depend on it; nothing saved does).
- The beach zone's seasons in 2027 (BSM announces them each spring and autumn).

## Questions for the City

1. Do the residents-only "8 a 20 h" spaces apply on Saturdays, Sundays and holidays, as BSM's page says?
2. Could the open data carry the beach zone's two seasons, and each section's side of the street?
3. Are the chamfer sections (the corners of the Eixample) on one street or the other, or neither?
4. The amount of a ticket for no ticket at all, and when a car is towed from a residents-only or loading space.
5. Football day dates for the sections around the stadium (H28).
6. Carrer del Torrent d'en Vidalet 45 is residents only with the paid zone's hours (H5, "de Dl a Dv de 08:00 a 20:00"): are its
   residents' hours 8 AM to 8 PM like its street's other sections (H5E)?

## Build and publish (15 December 2026)

- `node scripts/cities/barcelona.mjs` (about 30 MB cached in `private/cache/barcelona/`, gitignored: the datastore's four
  tables, the Overpass answer and the holiday page), then the basemap (`basemap/cities/barcelona.pmtiles`, cut by hand with
  `pmtiles extract` from Protomaps build 20261214, box 2.09, 41.34, 2.235, 41.465, z0 to 13), then the generators in
  [launch-when-approved.md](launch-when-approved.md) step 3, `node scripts/cities/og-city.mjs barcelona` and `npm run
  build:llms`, and `node scripts/check-city.mjs barcelona <site>`.
- Shared code it brought: Spain's Spanish (lib/i18n-es.js dialect, lib/notify-core.js COPY_ES_ES), the paid card's rate and
  longest stay (index.html paidCard, lib/city.js rate keys), the paid head from the side's own days, this season's paid hours,
  a looser street key and Spain's address order in a city in Spain's search, and check-city's European checks.
