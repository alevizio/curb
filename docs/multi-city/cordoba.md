# Córdoba

Researched and built on 13 December 2026 from the City's own sources (the Traffic Code and its regulation in the
municipal digest, Ordenanza 13645, the City's parking page and the map on it, the City's GIS server) and OpenStreetMap.
Anything marked "unverified" could not be confirmed that day. Prices change with the price of petrol, so this page names
where each one is set instead of repeating it.

## Short version

- **Córdoba publishes no curb rule layer, but its Traffic Code has a general rule that covers every street:** park on
  the right side of the roadway, as traffic flows; the left flank is no parking unless a sign allows it. On a one way
  street that is the left curb; on a two way street each curb is the right side of its own lane. With the direction of
  traffic per block, CURB can draw it everywhere.
- **The City's street layer has no direction of traffic.** OpenStreetMap's `oneway` does (ODbL, credited).
- **Paid parking is published as lines per curb side, on the City's own parking page.** Its map (a City geoportal)
  draws 1,343 paid curb lines in the central zone and the cooperatives' zones, plus the event only zones and a set of
  downtown "arterias de estacionamiento prohibido". It is not on the open data portal and states no license.
- The preview covers the central districts only (about 7 by 7 km, 10,245 blocks). The whole city is about 48,000 street
  segments.

## How parking works

Sources: Ordenanza 9981 (Código de Tránsito, texto actualizado in the City's digest, through Ordenanza 13528), its
regulation Decreto 511/99 (texto actualizado, with Decreto 111/13), Ordenanza 10425 as changed by Ordenanza 13645
(14 May 2026), Ordenanza 12468 (Código de Convivencia, the fines), and the City's "Guía básica de circulación".

1. **The left side rule.** Art. 75: parking in the urban area "debe efectuarse ... sobre el costado derecho de la
   calzada"; parking on the left side, and at 45 degrees, must be set expressly by the authority and only where the
   roadway is wider than 9 m. Art. 76 f: no parking "en el flanco izquierdo de la calzada, atento el sentido de
   circulación, excepto señalización in situ en contrario". It is general: the code does not limit it to one way
   streets or to avenues. The regulation (Decreto 511/99, art. 75, as changed by Decreto 111/13) repeats it for parking
   ("Solo mediante señalización in situ se permitirá el estacionamiento sobre el costado izquierdo") and goes further for
   stopping: "quedando prohibida la detención en borde izquierdo de calzada", except where the right lane is a bus only
   lane, where stopping moves to the left. The City's driving manual and its 2026 paid parking leaflet teach the same.
2. **Places that are never legal** (art. 76): sidewalks; green spaces, roundabouts, squares; within 5 m of a crosswalk
   or bike crossing; within 10 m of a bus stop; in front of garages and filling stations; pedestrian areas and medians;
   within 10 m either side of the entrance of hospitals, schools, fire and police stations; and anywhere signed or
   painted. Art. 77: trucks, buses over 30 seats, vehicles for sale, campers, unless signed. None of this is in any
   dataset.
3. **Paid parking** (Sistema de Estacionamiento Medido y Controlado). Ordenanza 13645 art. 3: Monday to Friday 8 to 20,
   Saturday 8 to 14, free on Sundays and holidays; mass events have their own zones and hours set by the City. Payment
   is digital only (the SEMM Cba app, or a QR code on the block's sign); cash is banned. The new system started on
   26 May 2026: the central zone run by the City, and zones outside the center run by eight registered cooperatives
   (beige on the City's map), with exemptions for residents within 300 m of home, people with a disability certificate,
   over 70s and some workers, and since 10 June 2026 a free 30 minutes once a day in the cooperatives' corridors. The
   hourly price is 60% of a liter of YPF's top grade petrol in Córdoba (100% at events). The zones are set by regulation
   (art. 2), not in the ordinance, and the City says it still adjusts their edges.
4. **Towing** (Ordenanza 9981 art. 80): a car "estacionado en lugar prohibido" can be towed, and so can one parked more
   than 5 hours in a paid zone without paying (art. 80 k).
5. **Fines** (Ordenanza 12468, in UEM: one UEM is the price of 8 liters of YPF's lowest grade petrol in Córdoba):
   prohibited parking 5 to 15 UEM (art. 121); 20 to 50 at bus stops, bus lanes, bike lanes, medians, reserved spaces;
   40 to 100 blocking a ramp; breaking the paid parking rules 2 to 4 UEM (art. 123).
6. **Time.** UTC-3 all year (America/Argentina/Cordoba). "Feriados" make paid parking free; days the national list calls
   "no laborable" (the tourist ones included) are not feriados and stay paid. Municipal days off (the City's anniversary
   on 6 July, San Jerónimo on 30 September) are not in the national list: whether paid parking runs on them is unverified.

## What the City publishes

| Need | Source | Notes |
|---|---|---|
| **Paid curb sides** | The map on cordoba.gob.ar/constatadores-urbanos (geoportal map `efectores_municipales_trazas_eventos`), layer `TRANSPORTE_MOVILIDAD:vt_efectores_municipales_zonas_scem`, read through the geoportal's public WFS proxy the way the page does (no key) | 1,963 lines: 485 central zone (`tipo` SEMM), 858 cooperatives, 620 event only. Each is one curb side, drawn about 4.5 m off the City's centerline, with street, `lado_tramo` (relative to the numbering, not to traffic), parity, house number range, a stable `codigo_scem` (the payment reference) and `tipo_zona` (parallel, 45 degrees, motorcycles). **No license stated, not on the open data portal** |
| Downtown no parking streets | The same map, `vt_zonas_prohibido_estacionar` | One multipolygon of 25 parts, "ARTERIAS DE ESTACIONAMIENTO PROHIBIDO": corridors along the main downtown streets (Marcelo T. de Alvear, Bv. San Juan, Vélez Sarsfield, 27 de Abril, Rosario de Santa Fe, Belgrano, Caseros...). It does not say hours or sides; read here as both sides, all day (unverified) |
| Zones and signs | The same map: `vt_efectores_zonas_cluster_scem` (82 zone polygons), `vt_efectores_zonas_carteles_scem` (1,212 sign points with address and QR) | Not used; the signs could locate the paid blocks' QR codes |
| Street centerlines | gis.cordoba.gob.ar, `Catastro/Catastro_capas_v3` layer 43 "Calles" (48,207 segments) | Names, odd and even house number ranges, a width (12 m on a typical street: the whole street, not the roadway). **No direction of traffic.** Used only to tell which side of the street each paid trace is on |
| Barrios | The same service, layer 52 | 260 in the build area, names in capitals without accents |
| The 2021 paid zone | Open data portal, "Mapa del estacionamiento en Córdoba" (id 237), a Google My Maps polygon "ZONA SEMM 2021" | Out of date (the portal says so); not used |
| Direction of traffic | Not published by the City (the `Semaforos` and `STUP` folders on the GIS server need a token) | OpenStreetMap `oneway` instead |
| Tickets and tows | Not published | One 2019 table of five totals (`Hosted/Infracciones_2019`, per the research report; not rechecked) |
| Holidays | argentina.gob.ar's national file (as Buenos Aires) | 2027 derived by Ley 27.399 until its file is out |

## How Córdoba maps onto CURB

- **Blocks** are OpenStreetMap street ways (primary, secondary, tertiary, residential, unclassified) cut at every
  intersection; ramps, the ring road, living streets, roundabouts (no parking by art. 76 b), bridges, tunnels, private
  and unnamed ways are left out. A block's id is its way id and first node id. A one way block is drawn in the direction
  of traffic, so its sides are "Left side" and "Right side" in the code's own terms; a two way block's sides are named by
  compass.
- **Sides** (city.json `kinds`, the Buenos Aires look): one way, left never and right free; two way, both free. A block
  at least 60% inside the downtown no parking corridors is never on both sides. A paid trace placed on a side makes it
  paid, whatever the rule under it: a paid trace on the left of a one way street is the signed exception art. 76 f allows.
- **Paid traces → sides.** Every 5 m of trace goes to the nearest block within 15 m running the same way. The side comes
  from the City's centerline, which the traces are offset from: OpenStreetMap's centerline is often 1 to 3 m off the
  City's, and about one trace in ten runs within 2 m of it. Of 305 pairs of an even and an odd trace on the same block,
  the City's centerline puts 302 on opposite sides; OpenStreetMap's alone, 293.
- **Rules.** Never: seven all-day rules flagged 1|2|32 (holidays too, towable, no parking). Paid: Monday to Friday 8 to
  20 and Saturday 8 to 14, flagged 128, off on holidays.
- **Time.** America/Argentina/Cordoba, holidayRule `all`.

## Local preview (13 December 2026)

`scripts/cities/cordoba.mjs` writes `data/cordoba/`; not public, not pushed, and the data files are not committed (the
City's map layers state no license).

- **Area:** BOX = west -64.225, south -31.445, east -64.150, north -31.380: Centro, Nueva Córdoba, Güemes, Alberdi,
  Alto Alberdi, Alta Córdoba, General Paz, San Vicente, General Pueyrredón, General Bustos, San Martín, Villa Cabrera and
  the barrios between them.
- **Size:** 10,245 blocks, 20,490 sides, segments.json 3.2 MB.
- **Kinds:** 12,904 free, 1,199 paid, 6,387 never (5,681 by the left side rule, 706 in the downtown corridors).
- **Direction:** 598 km of one way blocks, 90 km two way by an explicit `oneway=no`, 253 km two way only because the
  way has no `oneway` tag (OpenStreetMap's default). Within 2 km of the center untagged ways are rare (158 of about
  2,180 blocks); further out they are many (Alta Córdoba, Alto Alberdi, Parque Capital). A one way street missing its tag
  shows its left side free: the riskiest error in the build.
- **Paid:** 1,286 traces kept (57 motorcycle bays and 620 event only traces left out), 113 of 130 km placed, 147 traces
  outside the area. 1,199 paid sides: 299 on the left of a one way street (256 of them with the right side paid too),
  122 on two way streets. 43 one way blocks are paid on the left and not on the right; most are wide avenues
  (Bv. Chacabuco, Av. Maipú, Humberto Primo, Bv. Mitre, Nicolás Avellaneda), where the right lane may be a bus lane.
- **Holidays:** 34 kept (2026 national, Córdoba's 10 November, 2027 derived).

## What the map can't say

- That a spot is legal: corners, bus stops, garages, schools, loading zones, reserved spaces and painted curbs.
- Signed exceptions to the left side rule outside the paid zones, and signed bans on the right side (bus lanes, avenues
  outside the downtown corridors, "prohibido estacionar" signs). Av. Colón in the center, for one, shows its right side
  free.
- Event parking (2 hours before and after mass events around the stadiums and venues), exemptions and the 30 free
  minutes.
- Ticket or tow risk by place and hour.

## What to ask the City for

1. Permission to use the parking map's layers (paid traces, no parking corridors) in a free public app, or their
   publication on the open data portal with a license and a refresh date.
2. The direction of traffic per block, if Tránsito keeps it as data.
3. The signed exceptions: where parking on the left is authorized (art. 75), and the bus only lanes and other signed
   bans; what the "arterias de estacionamiento prohibido" polygons mean (both sides, all hours).
4. Whether municipal days off make paid parking free.
5. Through an access to information request: parking fines and tows with date, time and place, anonymized.

## Street View checks (13 December 2026)

Read in Google Street View, imagery dated on each line.

- Av. Colón between Jujuy and Sucre (January 2024): traffic runs east. Cars park along the left (north) curb; the right
  curb is painted yellow and empty, the bus side. The left side rule got both sides wrong here, so avenues and boulevards
  (`AVENUE`: Avenida, Bulevar, Boulevard) are left out of it: 2,437 sides no longer drawn from the rule. Their paid traces
  and the corridors still are.
- 27 de Abril between Belgrano and Ayacucho (March 2026): a no parking sign on the north curb at the start of the block and
  a red curb along the plaza on the south side. The corridor reading (both sides, all day) holds here.
- Nicolás Avellaneda between Isabel la Católica and Emilio Castelar (August 2026): two way traffic, cars on both curbs. The
  build's untagged way (both sides free) is right here.
- Untagged blocks on one way streets (13 December): OpenStreetMap tags most of a street one way but leaves some blocks
  untagged, and an untagged block read two way, so its left side showed free. 1,116 such blocks (not avenues) are now left
  out, 2,209 sides, until the City sends directions. Checked in Street View: 12 de Octubre between Juan Lavalleja and
  Eusebio Marcilla (June 2024) has both curbs painted yellow and no cars, so "free on both sides" was wrong; Diagonal
  Eugenio Garzón at Belgrano (April 2018) has a no entry sign at the corner, so it is one way; Rivera Indarte near
  Ulasdislao Eguía (July 2026) is unclear. Painted curbs are in no data the build reads.
