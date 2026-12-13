# Mendoza

Built 13 December 2026 as a LOCAL preview from the City of Mendoza's (Ciudad de Mendoza, Argentina) open data, its own
pages, the provincial traffic law and the Boletín Oficial. Nothing is pushed or public: the City has not said what license
its map server's layers carry. Anything marked "unverified" could not be confirmed that day. No people's names.

## Short version

- **There is no curb rule layer.** The City publishes paid parking ("estacionamiento medido") as block lines, and road
  signs as points. CURB can show the paid side of every paid block downtown, with today's hours and an alert before paying
  starts. It cannot say a side is free.
- **The 2024 paid layer's hours are out of date.** Its "8:30 - 13:30 / 16:30 - 21:00" is copied from the 2020 file. The
  City's 2026 card instructions say Monday to Friday 8 to 20 and Saturday 8 to 13, and the digital zones have their own
  hours (below). The build uses the City's current hours and reports what the layer says.
- **The left side rule is real but is not drawn.** Ley 9024 art. 53 forbids parking on the left side of the roadway unless
  a sign allows it. Against OpenStreetMap's directions, a third of the City's own one-sided paid blocks are on the left, so
  the signed exceptions are common downtown and not published. The build can draw it (`--left-side`), but doesn't.
- **Sign points become a side only when two or more no parking signs span most of it** (25 sides). A single sign is
  left out: the points sit anywhere along a block, as often mid-block as near its start, so one sign can't be told from a
  sign for one doorway.

## How parking works

Sources: the City's page "Sistema de Estacionamiento Digital" (updated July 2026), its "Instrucciones tarjeta
Estacionamiento Medido 2026" (a Word file, September 2026), Decreto 959/25 (Boletín Oficial 32424, 1 September 2025), and
the provincial traffic law, Ley 9024, in the copy the City hosts.

1. **Paid parking, card ("tarjeta").** Most of the microcentro. Monday to Friday 8 to 20, Saturday 8 to 13. Two hours at most
   in the same place. Cards from sellers on the street ("tarjeteros"). Penalties under Ordinanza 3207/14582/94 and
   Resolución 8648 (not read).
2. **Paid parking, digital (SEM Mendoza app, run on CeSPI's SEM platform).** The page lists two zones:
   - Zona Centro: Monday to Thursday 8 to 24, Friday and Saturday 8 to 2 the next morning. Decreto 361/25 (from 1 April
     2025) named Arístides Villanueva and Juan B. Justo (whole, both sides), Belgrano from Juan B. Justo to Pedro Molina,
     Sarmiento from Belgrano to 25 de Mayo, and Tiburcio Benegas from Arístides Villanueva to Rufino Ortega, both sides.
     **The decree's own text was not found**; the list is the press's quote of it.
   - Zona Parque Cívico: Monday to Friday 8 to 14. Decreto 959/25 names each street and margin (Peltier south and north,
     Virgen del Carmen de Cuyo south and north, Pedro Molina south, La Pampa west, Belgrano east, Perú west, Vuelta de
     Obligado east, south and north). Read in the Boletín.
   - 15 minutes' grace.
3. **Holidays.** "Los feriados nacionales, provinciales y municipales son de libre estacionamiento" (the digital page). The
   card's instructions don't say; assumed the same. Paid parking runs "los días hábiles": whether "no laborable" and tourist
   days count is unverified, so they are kept as business days (as in Buenos Aires). Provincial: 25 July (Santiago Apóstol),
   from the press every year, the law itself not read. No municipal holiday found.
4. **The left side.** Ley 9024 art. 53: "En la zona urbana se estacionará sobre el costado derecho de la calzada, quedando
   prohibido efectuarlo sobre el izquierdo, salvo señalamiento en contrario." Art. 54 adds no parking in the first and last
   5 m of each block, 5 m either side of hospital, school, bank and public office entrances, 10 m either side of a bus stop
   post, and in front of garages. Streets under 6 m wide: one side only, either side.
5. **Towing and fines.** Art. 54 b: any wrong parking "autoriza a la autoridad de aplicación a retirarlo del lugar". Wrong
   parking is not listed among the serious faults, so it is a minor one: 70 to 100 UF (art. 79 and 86), one UF being the
   price of a liter of premium petrol. Whether the Ciudad tows in practice is unverified (city.json says "sometimes").
6. **Signs.** The national sign standard (Decreto 779/95, Anexo L, R.8 and R.9): a no parking sign "within the first 30 m"
   of a block covers the whole side; two signs ("entre discos") cover the stretch between them.
7. **Time.** America/Argentina/Mendoza, UTC-3 all year.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Paid blocks, 2024 | ArcGIS `Uso_público_Movilidad_Urbana_y_Transporte/FeatureServer/26` | 214 lines drawn on the centerlines (232 blocks), days, hours, spaces, spaces on the north and south sides only. Surveyed June to August 2024; all "MEDIDO MANUAL" (card). No license stated |
| Paid blocks, 2020 | CKAN "Estacionamiento Medido" (KMZ) | 248 lines, spaces per compass side. CC BY 4.0. Agrees with the 2024 layer on 85 of 86 blocks where both name a side |
| Road signs | ArcGIS `Infraestructura/FeatureServer/23` | 6,038 points, 1,536 about parking. Geocoded from a house number (3 m off the centerline, parity = side). No extent, no dates, no extra plates. 97% of points land on the side their number says |
| Street centerlines | ArcGIS `Servicio_Calles/FeatureServer/0` | 3,302 blocks with left and right address ranges (the "from" number at the first point: 98% of sign points agree). No direction of traffic |
| Secciones | ArcGIS `Demarcación_y_Divisiones/FeatureServer/6` | 13 polygons, for the neighborhood name |
| Direction of traffic | Not published | OpenStreetMap (ODbL), used only for the report unless `--left-side` |
| Tickets | Not published | 2019 court indicators only |

## The build (`scripts/cities/mendoza.mjs`)

- Blocks are the City's centerlines; a block's id is the layer's `objectid` (stability unverified: ask).
- Paid blocks: the 2024 lines go on blocks by geometry (all 214 placed). Hours: the City's current ones by what the row
  says (card, card weekdays only, Parque Cívico 8 to 14). The 5 rows on calle Buenos Aires with "16:30 - 04:00" are left
  out until their current hours are known; 6 rows with no spaces are left out. The decrees' streets come first, with
  their own hours and sides.
- The paid side, in this order: the decree's margin; the one numbered side of a divided avenue's carriageway; the 2024
  layer's north or south count; the 2020 file's count on any compass side. 3 blocks are left with no side.
- Kinds as in Buenos Aires (`kinds: true`): a paid side is weekly rules flagged 128 (off on holidays); never is seven
  all-day rules flagged 1|2|32, +64 for no stopping. No side is written as free. A side not in the file is unknown.
- Out (13 Dec 2026): 274 blocks, 326 sides. Paid 301 (card 226, digital Zona Centro 57, Parque Cívico 18), about 37 km
  of curb. Never 16 and no stopping 9, from signs. `segments.json` is 0.09 MB.
- Not used: OpenStreetMap for anything drawn; the CeSPI SEM public map (linked from the City's page; not open data).

## Signs to sides

The three options and why the build takes the third, narrowed:

- **Drop them.** Honest, and the map loses the few places where the City's signs clearly close a whole side.
- **One sign makes the side never.** The national standard reads it so, but the City's points don't sit where that
  standard puts a whole-side sign. By tenths of the block's house numbers, single ban signs fall 25, 34, 29, 27, 36, 29,
  26, 19, 16, 38: flat. Street name plates, by contrast, fall 530 and 737 in the end tenths, so the positions mean
  something. Most single signs mark one entrance. This would over-claim on 280 sides.
- **Two or more agree.** By the standard, two signs mark a stretch between them, so two signs close together are a short
  stretch, not a side (106 sides). The build makes a side never only when two or more ban signs span at least 70% of its
  house numbers and no sign on it allows or charges for parking: 25 sides (16 never, 9 no stopping). The weekday sign
  ("de lunes a viernes de 7 a 21") follows the same rule and gives none.

Four of those 25 are on Avenida San Martín's west side between Rivadavia and Las Heras (numbers 1001 to 1500), inside the
stretch where the press reported card paid parking from 1 June 2026 (Las Heras to Montevideo, Monday to Friday 14 to 20,
Saturday 8 to 13); a fifth is just north of it. The signs may be older than that, or may be the morning's ban: they are a
Street View check.

## The left side rule

Verified in the law, not drawn. With `--left-side` the build marks the left side of every one way block (OpenStreetMap)
as never, unless the side is paid or carries a sign allowing or charging for parking: 1,534 more sides. Why it's off:

- Of the City's one-sided paid blocks on one way streets, 99 are on the right of OSM's traffic and 46 on the left
  (España, 9 de Julio, Perú, San Juan, Montecaseros, Primitivo de la Reta). Perú's left side is in Decreto 959/25 itself.
- "Estacionamiento medido" signs: 138 on right sides, 53 on left sides. No parking signs: 206 right, 77 left.
- The City's "contramano" signs agree with OSM's direction on 72 blocks and disagree on 18.

So downtown the exception is common and unpublished, and on some streets OSM may be wrong. Outside the center it may hold.
Two Street View checks on residential one way blocks decide whether to draw it outside the paid zone.

## What it cannot do

- Say a side is free, or that a spot is legal: no free sides, no yellow curbs, garages, bus stops or 5 m corners in data.
- Paid parking added since August 2024 outside the decrees (San Martín west, June 2026, press only).
- Ticket or tow risk by block: no ticket data.

## What to ask the City for

1. The license of the ArcGIS layers (26, 23, Servicio_Calles), or their republication on the CKAN portal under CC BY 4.0
   like the 2020 file, with a refresh date. Whether `objectid` is stable.
2. The current paid blocks with the side, the system (card or digital) and the hours, including San Martín west and the
   blocks the 2024 layer gives "16:30 - 04:00" (calle Buenos Aires).
3. The text of Decreto 361/25, or the digital Zona Centro's street list.
4. Whether the sign layer is kept up to date, its extra plates (hours, "entre discos", arrows), and its dates.
5. Where the left side is allowed by sign, and the direction of traffic per block if the City has it.
6. Whether "no laborable" days count as business days, and any municipal holiday.
7. Under the provincial access to information law: parking tickets and tows with date, time and place, anonymized.

## Local preview (13 December 2026)

`node scripts/cities/mendoza.mjs` writes `data/mendoza/` (not committed). Raw downloads stay in `private/cache/mendoza/`.
Not in `scripts/cities/public.mjs`. The page needs shared changes before it reads well (the paid card's hours and
payment line are Buenos Aires's in index.html); they are listed in the build's handoff, not made here.

## Street View checks (13 December 2026)

Read in Google Street View, imagery dated on each line.

- España between Sarmiento and Espejo (June 2024): traffic runs north, and cars park only on the west side, the left of
  traffic. The build's paid west side is right, and the left side rule can't be drawn by default downtown. No medido sign
  in view to read the hours; one no parking sign on the west side further north stands alone (a doorway, as signNever assumes).
- San Martín between Lavalle and Buenos Aires, west side (July 2026): cars parked along the whole block, and along the
  west curb toward Las Heras and toward Espejo. The sign layer's points had made five west sides of San Martín no parking
  or no stopping. The press says that side became paid in June 2026, after the layer. Those five sides are left out
  (`STALE_SIGN_STREETS`); they are not drawn as paid either, since only the press gives the hours.
- Santa Cruz between 9 de Julio and España, north side (July 2026): the canal side, a yellow curb along the whole block and
  no cars; the south side has parked cars. The build's never side (9 signs) is right.
