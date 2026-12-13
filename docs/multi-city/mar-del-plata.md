# Mar del Plata

A LOCAL PREVIEW built 13 December 2026 (`scripts/cities/mar-del-plata.mjs` → `data/mar-del-plata/`), following
[city-build.md](city-build.md) and the Argentine pattern of [buenos-aires.md](buenos-aires.md). Not in
`scripts/cities/public.mjs`, not pushed, no page generated yet. Every number below is in `data/mar-del-plata/report.json`.
The city is the Municipio (Partido) de General Pueyrredon; its time zone is `America/Argentina/Buenos_Aires` (UTC-3, no
daylight saving).

## Short version

- **Paid parking is the main rule, and the Municipio publishes it only in words.** Ordinance 23.457 (2017) and the
  Municipio's own pages say the zone is bounded by Av. Colón, España, 25 de Mayo (with its continuation, Diagonal
  Alberdi's north roadway) and Buenos Aires; Monday to Saturday, 8 to 20 from 16 March to 15 December and 8 to 23 from
  16 December to 15 March; free on Sundays, holidays and "asuetos". The build traces that zone on the Municipio's street
  index and calls every block inside it paid, on both sides.
- **The no parking rules are a legal list, and the Concejo keeps it current.** Ordinance 21.260's article 1, in the
  Concejo Deliberante's updated text through Ordinance 26.943 (April 2026), lists 48 street stretches where parking is
  banned 7 to 24 or all day, on both sides or on one side in the direction of traffic. 32 of the 56 entries the build
  reads (with articles 5, 6, 8, 9 and 10) are drawn; the rest are explained in the report.
- **The tickets agree.** Of 231,177 paid parking tickets from 2014 to 2018 placed on a block, 98.1% fall inside the traced
  zone; none before 8:00, none after 20:00 in winter, 9.5% between 20:00 and 23:00 in summer, none on a Sunday.
- **Outside downtown the map says nothing**, except on the ordinance's banned streets.

## How parking works

1. **Paid parking (estacionamiento medido)**. Ordinance 23.457 (sanctioned 16 November 2017), article 2: "las áreas
   geográficas delimitadas por las siguientes calles: Buenos Aires, España, Avenida Colón y 25 de Mayo, y su continuación
   Diagonal Juan Bautista Alberdi, arteria norte". Article 4: Monday to Saturday, summer (16 December to 15 March) 8 to 23,
   winter (16 March to 15 December) 8 to 20; "Los días domingos, feriados y asuetos serán de libre estacionamiento".
   The Municipio's pages say the same today ([zones](https://www.mardelplata.gob.ar/estacionamientodigital/zonas): "Av.
   Colón a 25 de Mayo, de España a Buenos Aires", with a map image; [hours](https://www.mardelplata.gob.ar/horariosdeestacionamiento)).
   The 2023 concession tender's Annex I repeats the zone ("Zona Centro") with 3,818 spaces. Payment is by plate, in the
   SEM Mobile app (web: mdq.estacionar.ar) or at shops, since 13 July 2026 (press). The press calls the boundary streets
   "inclusive"; the ordinance does not say.
2. **Fines for paid parking** (Ord. 23.457 arts. 12 and 14): the price of 30 hours of parking if paid within 24 hours of
   the next business day, else 100 to 150 hours at the Juzgado Municipal de Faltas (half the minimum if paid there
   voluntarily). Hourly prices follow premium petrol, revised every four months (press). Not paying is not listed as
   towable; article 7 allows removing a car "cuando ello fuere necesario".
3. **No parking streets** (Ordinance 21.260, article 1, as rewritten by Ordinance 26.803 of November 2025 and amended by
   26.943 of April 2026): "en el horario de 7 a 24" on 26 stretches, and "durante las 24 horas" on 22, each on both sides,
   on the left side or on the right side "en el sentido de circulación". No days are given, so every day. Article 5 keeps
   two stretches for official vehicles (Hipólito Yrigoyen from San Martín to Luro, the even side of Luro from La Rioja to
   Yrigoyen), article 9 bans the even side of Pehuajó, article 6 closes Rivadavia to cars from Buenos Aires to San Luis
   from 19 to 2 in summer (15 December to the end of February), article 8 bans Av. Independencia's south to north roadway
   9 to 22, and article 10 one roadway of Colón at Plaza Colón in summer. The 2013 text had more downtown bans (the right
   side of Mitre, Santa Fe and Belgrano, more of Luro); Ordinance 26.803 lifted them, and the 2018 tickets still show them.
4. **Fine for parking where it is banned**: set by provincial traffic law and the municipal court; not found as an amount.
   `city.json` leaves `fine` out. **Towing**: the Municipio's tow service has been tendered for abandoned cars; towing of
   parked cars was not found on an official page (`tow: 'sometimes'`).
5. **Not in any data**: corners, garage entrances, bus stops, loading zones, taxi stands, reserved spaces, signs. The
   traffic tickets show they matter (in 2018, 8,033 loading zone tickets against 13,277 for "lugar prohibido").

## The data

| Need | Source | Notes |
|---|---|---|
| Blocks | [Callejero](https://datos.mardelplata.gob.ar/?q=dataset/callejero) (Municipio, ODbL), GeoJSON of February 2019 | 30,007 centerlines (MultiLineString), street code and name, odd (left) and even (right) address ranges. A block is one line; its `cartodb_id` is the block id |
| Paid zone, hours | Ordinance 23.457 ([Concejo](https://www.concejomdp.gov.ar/biblioteca/docs/o23457.pdf)), the Municipio's zone and hours pages | Words only. The build checks the ordinance's and both pages' sentences on every run |
| No parking list | Ordinance 21.260, updated text ([o21260a.pdf](https://www.concejomdp.gov.ar/biblioteca/docs/o21260a.pdf)) | "A título informativo": the Boletín Municipal is the legal text. The build checks every entry's words and the list of amendments, and stops when either changes |
| Direction of traffic, pedestrian streets | OpenStreetMap (ODbL), one Overpass query of named streets, 13 December 2026 | Only for which side "left" and "right in the direction of traffic" is, and to leave out pedestrian blocks |
| Check: paid parking tickets | [Estacionamiento Medido - Infracciones](https://datos.mardelplata.gob.ar/?q=dataset/estacionamiento-medido-infracciones) (ODbL), 2014 to 2018 | 231,538 rows: street and hundred, date, time (none in 2015), status. No side |
| Check: traffic tickets | [Actas de Constatación - Tránsito](https://datos.mardelplata.gob.ar/?q=dataset/actas-de-constataci%C3%B3n-tr%C3%A1nsito) (ODbL), 2018 (full year) and January to April 2021 | 89,960 rows: date, hour, place (address or corner, free text), reason. 17,920 for "ESTACIONAR LUGAR PROHIBIDO" or "LUGAR RESERVADO/ PROHIBIDO". Later years are counts only |
| Holidays | argentina.gob.ar's 2026 file; 2027 derived (buenos-aires.mjs) | National holidays and the list's holidays for the Province of Buenos Aires |

## How it was built

- **The zone.** Corners from the Callejero (Colón × Buenos Aires, Colón × España, España × 25 de Mayo, 25 de Mayo ×
  Diagonal Alberdi), then each boundary street walked block by block between them. Diagonal Alberdi's north roadway is
  the one OpenStreetMap names "Norte". Buenos Aires ends at San Martín, so between San Martín and the diagonal the zone is
  closed along Av. Patricio Peralta Ramos (the coast road, not itself paid). A block is in the zone when its middle is
  inside that line by more than 8 m, or it is one of the boundary blocks. 250 blocks, 38 of them on the boundary.
- **Pedestrian blocks** (OpenStreetMap: Peatonal San Martín, part of Diagonal Pueyrredón, Hipólito Yrigoyen 1750 to 1799)
  are left out: 13 blocks. Some of them had hundreds of paid tickets in 2014 to 2018, so they closed to cars since.
- **No parking entries → sides.** Each entry names the street and its two cross streets as the Callejero writes them; the
  house numbers where the cross streets meet it give the stretch (a fixed range where a cross street meets it twice:
  Corrientes and the diagonal, Luro at Mitre). "Both sides" is both; "odd" or "even" comes from the address ranges;
  "left" and "right in the direction of traffic" come from OpenStreetMap's `oneway` on the matching street. On a two way
  street, or where two one way roadways run side by side, the side is unknown and the block is not drawn (inside the
  zone it is left off rather than drawn paid: three pieces of Av. Luro between San Luis and Yrigoyen). When two entries
  cover one side, the stricter wins.
- **Rules.** Paid: weekly Monday to Saturday rules 8 to 20 with `months` April to November (2040), 8 to 23 with `months`
  January and February (3), and two date lists stored once in `segments.json` (`dates.verano`: 1 to 15 March and 16 to 31
  December; `dates.invierno`: 16 to 31 March and 1 to 15 December; 2026 to 2028), all flagged 128 and stopped by
  holidays. Banned all day: seven rules 0 to 24 flagged 1|2|32 (never). Banned 7 to 24: seven rules 7 to 24 flagged 1|32
  (every day, holidays too; no tow flag, since towing is not verified).
- **Result.** 282 blocks, 541 sides: 442 paid, 70 never, 29 banned 7 to 24. 247 blocks inside the zone (52 of their sides
  banned), 35 outside (only their banned sides). Side length: 42.2 km paid, 7.1 km never, 2.5 km banned 7 to 24.
  `segments.json` is 0.2 MB.

## What the checks say

- **The zone is right.** 98.1% of the placed paid tickets (226,823 of 231,177) are on blocks inside the traced zone. Most
  of the rest are on the first hundred just outside Colón ("MITRE 2200", "SAN LUIS 2200") or 25 de Mayo ("ESPAÑA 1400"),
  a few hundred tickets each in five years: likely the outer side of the boundary street written with the cross street's
  number.
- **The hours are right.** No paid ticket before 8:00; none after 20:00 in winter (114,545 timed winter tickets); 4,544
  of 47,669 summer tickets (9.5%) between 20:00 and 23:00, none at 23:00 or later. No Sunday tickets at all; Saturday has
  the most. Tickets dip at 14:00 in winter and from 14:00 to 17:00 in summer.
- **No parking tickets** (2018 and early 2021): 14,398 of 17,920 placed; 49% (7,083) land on a block the build bans.
  Most of the busiest places the build doesn't ban are explained: by history (Belgrano 2200 to 2600: the 2013 list banned
  its right side from Yrigoyen to Buenos Aires all day, and Ordinance 26.803 lifted it in 2025), or by entries not drawn
  (Av. Independencia 1000 and 1100: article 8; Patricio Peralta Ramos 1900 and 2200: a two way stretch, and probably
  article 5's official vehicle space from Moreno along the Casino). Bolívar 2300 and 2400 (746) and Belgrano 3200 (499) are not explained: a sign the data
  doesn't have, or a ban lifted before 2013.
- 7% of the no parking tickets on blocks banned 7 to 24 fall between midnight and 7:00, when the ordinance allows
  parking there: other bans on the same block (bus stops, garages, corners) or a stricter sign. Unverified.
- About 1,500 paid tickets in 2014 to 2018 land on blocks banned on both sides today (Buenos Aires 1700 to 2199, La Rioja
  1800, Bolívar 2100, Corrientes 1500): the ticket's hundred also covers the next block, or the inspectors ticketed
  cars that were parked there anyway.

## What the map can and cannot say

- It can say: this side of this downtown block is paid now, until 20:00 (23:00 in summer); free until Monday 8:00; this
  street is no parking from 7 to 24, or never.
- It cannot say: that a spot is legal (garages, bus stops, loading zones, taxi stands, corners and signed exceptions are
  not published); anything outside downtown except the ordinance's streets; the paid side of a boundary street's outer
  curb for sure; Rivadavia's summer night closure; whether a "día no laborable" or a municipal "asueto" stops paid
  parking.

## Unverified

- Both sides of the boundary streets paid (press: "inclusive"; the ordinance doesn't say).
- Days the national list calls "no laborable" (tourist bridge days included) and municipal "asuetos" are kept as paid
  days: showing paid on a free day costs a driver a little money, hiding it costs a fine.
- Whether the 2025 rewrite of the no parking list is on the street everywhere (signs changed in 2024 and 2025).
- The direction of traffic comes from OpenStreetMap, not from the Municipio.
- Towing of parked cars, and the fine for parking where it is banned.
- The 3,818 spaces over 42.2 km of paid side length is one space per 11 m: about half of each side's length is corners,
  garages, loading zones, bus stops and taxi stands the data doesn't have.
- Diagonal Alberdi: the build draws the right side of each roadway as never and the other side as paid; whether people
  park along the central median is not known.

## Questions for the Municipio

1. The paid zone as a file (block sides, or the zone polygon the SEM app draws), and whether both sides of Colón,
   España, 25 de Mayo and the diagonal are paid.
2. Permission to use the Callejero (ODbL, credited) and the ordinances in a free public map, and whether a newer
   Callejero exists (the file is from 2019).
3. The direction of traffic per block, or a sentido de circulación layer.
4. Whether "días no laborables" and which "asuetos" stop paid parking.
5. Paid parking and no parking tickets after 2018 with date, time and block, like the 2014 to 2018 files.
6. Loading zones, bus stops and taxi stands with side and length.

No published email address was found for the open data team (the catalog's contact is "InformacionEstrategica", with no
address) or for the paid parking office; the Municipio's zone page links a "Consultas" form on mdq.estacionar.ar.

## Local preview (13 December 2026)

- Run `node scripts/cities/mar-del-plata.mjs` (add `--refresh` to fetch again; about 30 MB cached in
  `private/cache/mar-del-plata/`, gitignored). Tests: `npx vitest run scripts/cities/mar-del-plata.test.mjs`.
- `city.json`: `kinds: true`, `languages: ['es', 'en']`, `words` and `words_es` (rioplatense, voseo), an `og` block for a
  Spanish share card (the paid sign, "ESTACIONAMIENTO MEDIDO", "LUNES A SÁBADOS", 8 a 20), a `credit` line for the
  Municipio and OpenStreetMap (ODbL asks for both).
- The page needs two shared changes before it shows Mar del Plata right: the paid card's hours and payment line are
  written for Buenos Aires in index.html, and lib/i18n-es.js has no words for the new lines. See the build report.
- `data/` is not committed: the Callejero and OpenStreetMap are ODbL, and the owner decides when a derived database
  is published.

## Street View checks (13 December 2026)

- España between Rivadavia and Belgrano (January 2025): no medido sign in view on either curb. The northwest (outer) curb
  in front of 1850 is painted yellow with bollards along a work site; the southeast curb has parked cars and a garage's P
  sign. Inconclusive for the boundary question; it waits on the Municipio.
- San Martín between Mitre and Hipólito Yrigoyen: Google has no drive-by imagery there (only photos inside the
  Cathedral), which fits a pedestrian street. Kept out of the map.
