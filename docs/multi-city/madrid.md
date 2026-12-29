# Madrid, Spain

Built 2026-12-15 by [city-build.md](city-build.md), after Barcelona ([barcelona.md](barcelona.md)) and beside Valencia
([valencia.md](valencia.md)). **Public since 15 December 2026** (`scripts/cities/public.mjs`).
Build: `node scripts/cities/madrid.mjs [--refresh]` (inputs cached in `private/cache/madrid/`, about 190 MB with three months of
fines), tests: `npx vitest run scripts/cities/madrid.test.mjs`. Output: `data/madrid/segments.json` (7.3 MB, 0.58 MB gzipped:
twelve rules a side), `city.json`, `report.json`. Every number below is in `report.json`. No people's names.

## Short version

- **The rule is the SER, paid parking by colour.** Inside the SER area every space on the street is paid, Monday to Friday 9 AM
  to 9 PM and Saturday 9 AM to 3 PM; in August Monday to Saturday 9 AM to 3 PM; on 24 and 31 December 9 AM to 3 PM; free on
  Sundays and holidays. **Blue** spaces: anyone, 4 hours at most. **Green** spaces: the barrio's residents first, anyone else
  pays more, 2 hours at most. A few long stay areas (orange and blue dashes, 0.50 € an hour, the whole day) and the hospital
  area by La Paz (4 hours).
- **The price goes by the car's environmental label** (the Ordenanza Fiscal, art. 6.6): ECO 75% less, C the base (10% less until
  31 December 2026), B 20% more, 0 Emisiones don't pay. The paid card says the span from ECO to B for the first hour: blue
  "€0.30 to €1.30 an hour · 4 hours max", green "€0.50 to €2.45 an hour · 2 hours max", and its note says the label sets the
  price and that blue spaces cost more after the first hour (the owner's "Madrid notes its label-based price").
- **The data is the City's, one point per building number** (datos.madrid.es, CC BY 4.0, credit "Ayuntamiento de Madrid"):
  35,172 points, 183,835 spaces. The points are placed on OpenStreetMap's streets (ODbL), so `segments.json` is a derived
  database of OpenStreetMap, offered under the ODbL (`_meta.license`; city.json marks the source `derived`).
- **13,649 sides on 9,179 blocks**: 12,055 green, 1,558 blue, 23 long stay, 13 hospital. High rotation spaces (45 minutes,
  priced by the 45 minutes: no "an hour" for the card) are left out: 384 spaces.
- **The City's own fines back the hours**: every one of the SER's 120,090 fines for no ticket or overstaying in May and June
  2026 and August 2025 was written in the SER's hours, and August's were all written 9 AM to 3 PM, its short hours.
- **In Spain's Spanish** (lib/i18n-es.js 'es-ES', Barcelona's dialect), English on a browser whose first language is English.
- **Street View**: 11 places, 14 sides; 8 sides agree on the colour, 3 more on the side (paint not readable), 3 can't be told,
  none disagree.

## How parking works

Sources, read 15 December 2026 (madrid.es answers 403 to scripts; its pages were read in a browser): the City's SER page
"Horario, delimitación territorial y ámbitos diferenciados", its page "Tarifas y vehículos no sujetos al pago", the Ordenanza
Fiscal Reguladora de la Tasa por Estacionamiento de Vehículos en Determinadas Zonas de la Capital (its text for 2026, art. 6),
the City's 2027 holiday calendar (diario.madrid.es) and the BOE's lists of holidays for 2026 and 2027.

1. **Hours** (madrid.es): "Lunes a viernes, no festivos: de 9 a 21 horas. Sábados: de 9 a 15 horas. Mes de agosto (de lunes a
   sábado, no festivos): de 9 a 15 horas. Los días 24 y 31 de diciembre: de 9 a 15 horas. Domingos y festivos: Sin servicio."
2. **Green spaces**: residents of the barrio park with no limit; "El resto de usuarios pueden estacionar durante un tiempo
   máximo de dos horas", then not again in the same barrio for an hour.
3. **Blue spaces**: "Cualquier usuario puede estacionar un tiempo máximo de cuatro horas", the same hour's wait after it;
   residents may park in them 8 to 9 PM.
4. **High rotation spaces** (blue and white rectangles): 45 minutes at most, a label required, 2.05 € base for the 45 minutes.
5. **Long stay areas** (Ámbito Diferenciado Disuasorio: Paseo del Rey, Parque del Oeste, Cuesta de la Vega; orange and blue
   dashes): 0.50 € an hour, one ticket for the whole 12 hours, an hour at least.
6. **Hospital area** (Ámbito Diferenciado Hospitalario, by La Paz; red and white rectangles): 0.05 € for 5 minutes to 2.75 € for
   4 hours, 4 hours at most.
7. **Rates** (art. 6.1, base for one hour): blue 1.10 €, green 2.05 €, long stay 0.50 €, hospital 0.60 €; blue rises after the
   first hour (2.75 € for two, 8.20 € for four). By label (art. 6.6, rounded to the cent, then to five cents, art. 6.7.c): ECO
   0.30 / 0.50 / 0.15 / 0.15 €, B 1.30 / 2.45 / 0.60 / 0.70 €. A car the DGT doesn't know pays the base. A nitrogen dioxide
   episode adds 60% or 100% (art. 6.9). From 1 January 2027 the C label loses its 10% (the City, November 2026; El Español, 8
   December 2026): the card's span, ECO to B, doesn't change.
8. **Fines** (the City's fines file): 90 € for no ticket, 30 € for overstaying, 60 € for a ticket not valid there; half if paid
   within 20 days (DESCUENTO "SI"). Up to an hour past the ticket can be paid at the meter for 4 € (art. 6.8). city.json `fine`
   is "€90", the rest in `fineNote`; `tow` is null (no source says when).
9. **Holidays**: Spain's and the Comunidad de Madrid's from the BOE (Com. de Madrid column; 2026: 2 May, 2 November and 7
   December among them; 2027: 19 March, 25 March, 16 August), and the City's two (San Isidro, 15 May; La Almudena, 9 November;
   2027 approved by the Pleno on 29 September 2026), 14 a year. The 2027 list matches the City's own calendar day for day.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Every SER stretch | SER. Calles y número de plazas (218228-0-ser-calles), calles-ser-2026-11-30.csv | 35,172 rows: gis_x, gis_y (ETRS89 UTM 30N, "approximately the middle of the stretch the meter serves"), distrito, barrio, calle ("BRAVO MURILLO, CALLE, DE"), numero_finca, color (Verde, Azul, Naranja, Rojo, Alta Rotación), bateria_linea, numero_plazas. Quarterly |
| Each street's SER zone by odd and even ranges | Zonas del SER (200077-0-zona-ser) | 6,720 ranges: street, impar or par, first and last number, zone (the barrio's code) |
| Fines, with hour and address | Multas de circulación: detalle (210104) | Monthly, about 50 MB; the SER's own fines carry the street and number (LUGAR), not X/Y (only cameras and some agents fill those) |
| Street centerlines | OpenStreetMap (Overpass API), ODbL | Roads cut at junctions, as Barcelona's |

## How it was built

- **Points to blocks.** Each point goes to the nearest block of its own street (OSM `name`, `name:es`, `alt_name`, `old_name`,
  `official_name`, without the street words and articles) within 40 m: 34,370 of 35,172 points (97.7%; 97.3% of the spaces).
  The 802 left are streets OSM names otherwise, motorway lanes (A-2, A-42) and 50 "(Sin Asignar)".
- **The side, and how well the odd/even ranges fit.** A point lies on the stretch its meter serves: median 3.8 m off the
  centerline. The 82% that lie 2 m or more off it take the side they lie on. Of the 7,791 blocks those points cover, 6,146
  (79%) have one odd side for at least 80% of their spaces, and 86.2% of their spaces lie on the side their number's parity has
  there: the parity fits most blocks, not all, because the City numbers some spaces by the nearest building across the street
  (a park or a wall on one side: Cerro de la Plata, Paseo de la Chopera) and those ranges would put them on the wrong curb. So
  position wins, and only the 6,062 points within 2 m of the line take their number's side, where the block's odd side is
  clear (848 points moved). The zone table agrees with the points: 31,837 points' numbers fall in a range of their street and
  parity, and for 31,043 of them (97.5%) that range's zone is the point's own barrio.
- **A side's colour** is the colour of most of its spaces (176 sides mix two colours), when it has two spaces at least; 404
  sides with one space (corners, mostly) are left out.
- **Rules**: twelve a side, the same hours for every colour, the rate named at rule[7] (`paid`: azul, verde, disuasorio,
  hospital): Monday to Friday 9 to 21 in every month but August, flagged 16 so city.json `cityHolidays` (24 and 31 December)
  stop it; Monday to Friday 9 to 15 in August; Saturday 9 to 15; and 9 to 15 on the listed `short` dates (24 and 31 December of
  2026 and 2027, all weekdays). Holidays stop them all (`holidayRule` all).
- **Labels and numbers**: a block's `o` is the side whose numbers are odd (2,825 blocks have no clear parity: compass labels);
  `n` its lowest and highest number; `h` the barrio of most of its points (66).

## The City's fines against the map

`report.json` `fines`: the SER's fines (denunciante SER) for no ticket (90 €) and overstaying (30 €).

| Month | Fines | In the SER's hours | No ticket fines at an address CURB draws |
|---|---|---|---|
| May 2026 | 38,771 | 38,771 (9:00 to 20:59) | 27,746 of 30,022 (92.4%) |
| June 2026 | 46,768 | 46,768 (9:00 to 20:59) | 32,986 of 35,917 (91.8%) |
| August 2025 | 34,551 | 34,551 (9:00 to 14:59: August's hours) | 27,250 of 29,382 (92.7%) |

The file has the month and the hour, not the day, so Saturday's 3 to 9 PM can't be told from a weekday's, and 24 and 31 December
aren't in these months. An address is "drawn" when the nearest point of its street and parity, 10 numbers at most, lies on a
side CURB draws; the 8% left are streets placed under another name, numbers with no point near them, and the sides left out.

## Street View checks (15 December 2026)

The paint tells the colour: blue or green dashes along the bays, orange and blue alternating for the long stay areas. Sides read
from a pano at the block, imagery dates as Google gives them.

| Place | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Calle de Cartagena (Londres to Av. de los Toreros), Guindalera | Apr 2024 | Blue dashed bay lines along the east curb | Blue, both sides | East agrees; the west side's view is a bus stop and motorcycles (Dec 2023): can't tell |
| Calle de Santa Irene (San Lamberto), Ventas | Nov 2025 | Green bay marks along the northeast curb, by a fence | Northeast side green | Agrees |
| Calle de Celeste (Arturo Soria to Alejandro Chacón), Colina | Sep 2025 | Green bay marks along the south curb | Even (south) side green | Agrees |
| Calle de Espronceda (Ponzano to Alonso Cano), Ríos Rosas | Apr 2024 | Green dashes along both curbs | Green, both sides | Agrees (both) |
| Calle de Narváez (Menorca to Doctor Castelo), Ibiza | Apr 2024 | Blue dashed bay lines along the west curb, a loading zigzag at the corner | Even (west) side blue | Agrees |
| Calle del General Díaz Porlier (Goya to Hermosilla), Goya | Nov 2025 | Green dashes along the west curb; the east curb is a works site | West green, east blue | West agrees; east can't tell |
| Cuesta de la Vega, Palacio | Jul 2024 | Orange and blue alternating dashes, cars along the south curb by the railing | South side long stay | Agrees |
| Calle de las Almortas (Andrea Puech to Voluntarios Catalanes), Valdeacederas | Sep 2025 | Cars along the west curb only; the paint isn't readable | West side green, no east side | The side agrees |
| Calle de Hermosilla (Serrano to Claudio Coello), Recoletos | Apr 2024 | Cars along the north curb, motorcycles along the south; a works container over the paint | Odd (north) side green only | The side agrees |
| Calle de López de Hoyos (Nieremberg to Pantoja), Prosperidad | Apr 2024 | Cars in a paved bay along the even curb (no paint on the paving) | Even side blue | The side agrees |
| Calle de Ponzano (Espronceda to Bretón de los Herreros) | Mar 2022 | Restaurant terraces in the parking lane | Even side green | Can't tell (old imagery) |

No disagreement in eleven sides that could be read, under the one in six that would stop the build.

## What the page says, in Spain's Spanish

The page translates as it renders (`languages: ['es-ES', 'en']`). Calle de Narváez, Tuesday 15 December, 11 AM:

    APARCAMIENTO DE PAGO
    HASTA LAS 21 H
    40 a 48 Calle de Narváez · entre Menorca y Doctor Castelo
    De 0,30 a 1,30 €/h · máximo 4 horas
    Lun. a vie., de 9 a 21 h · Sábado, de 9 a 15 h
    Plaza azul (visitantes)
    Paga en el parquímetro o con una app con tu matrícula · el precio depende de la etiqueta ambiental del coche (los 0 Emisiones
    no pagan) y en las plazas azules sube después de la primera hora
    La señal y el parquímetro mandan.

A green side reads "De 0,50 a 2,45 €/h · máximo 2 horas" and "Plaza verde (prioridad para residentes)". In August the hours
read "Lun. a sáb., de 9 a 15 h". On a fake clock: Thursday 24 December at 10:30 "Paid parking / Until 3PM", at 4 PM "Free until
/ Sat 9AM" (Christmas Day between); Monday 16 August 2027 (a holiday) "Free until / Tue 9AM". Paid sides have no alerts.

## What the map can and cannot say

- It can say: this side is a blue (or green) SER space, paid until 9 PM, about this much an hour by your car's label, for at most
  4 (or 2) hours; free until Monday 9 AM.
- It cannot say: a resident's own barrio and permit; the hour's wait before parking again in the same barrio; the pollution
  surcharge; high rotation, loading, motorcycle and reduced mobility spaces; a space whose point CURB couldn't place; the
  second hour's price in a blue space (the card gives the first hour's).
- Barrios the City adds to the SER (the 2026 ordinance plans about 52,000 spaces by 2035) come with the City's next quarterly file.

## Unverified

- Whether any barrio has night or weekend SER hours yet: the reformed Ordenanza de Movilidad (2/2026) allows them; the City's
  hours page names none.
- The new labels' rates after 1 January 2027 beyond the C label (the 2027 fiscal ordinances are approved; their text wasn't read).
- The sides where the City numbers spaces across the street: placed by where the point lies, which the Street View checks back.

## Questions for the City

Contact: dgtransparenciayc@madrid.es (the datasets' maintainer). Not written to.

1. Could "SER. Calles y número de plazas" carry each stretch's side of the street (or its start and end), not only its middle?
2. Which spaces does a number stand for when the stretch is across the street from it (a park, a wall)?
3. The 2027 rates by label, and whether any barrio has extended hours.
4. When is a car in the SER towed?

## Build and preview (15 December 2026)

- `node scripts/cities/madrid.mjs`, then the basemap (`basemap/cities/madrid.pmtiles`, cut with `pmtiles extract` from
  Protomaps build 20261214, box -3.78, 40.355, -3.6, 40.51, z0 to 13), `node scripts/cities/configs.mjs`, `node
  scripts/cities/city-page.mjs madrid`, and `node scripts/check-city.mjs madrid <site>`.
- Public on 15 December 2026 by the steps of [launch-when-approved.md](launch-when-approved.md) (public.mjs, the generators,
  og-city, llms).
