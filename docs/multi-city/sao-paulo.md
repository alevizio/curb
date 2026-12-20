# São Paulo, Brazil

Built 18 December 2026 by [city-build.md](city-build.md), in Brazil's Portuguese (lib/i18n-pt.js, `'pt-BR'`), on the Portuguese layer
Lisbon started ([lisbon.md](lisbon.md)). **A preview**: not in `scripts/cities/public.mjs`; its launch commit waits on the owner (branch
`build/sao-paulo-launch`). Build: `node scripts/cities/sao-paulo.mjs [--refresh]` (inputs cached in `private/cache/sao-paulo/`), tests:
`npx vitest run scripts/cities/sao-paulo.test.mjs lib/i18n-pt.test.mjs lib/notify-core-pt.test.mjs sweep-window-words.test.mjs follow-sign.test.mjs`.
Output: `data/sao-paulo/segments.json` (3.0 MB), `city.json`, `report.json`; the build's numbers below are in `report.json`. No people's
names.
Rebuilt on 19 December 2026 (UTC) after Street View's first pass ([What Street View found](#what-street-view-found-and-the-fixes)): each block's odd
side from the City's lots, the lines the City's own data contradicts left out, a side drawn along its lines, and the Theatro
Municipal's night Zona Azul paid 18 to 2 and no parking at every other hour. Its [recheck](#street-view-recheck) found 2 sides agreeing,
5 partly and 1 disagreeing, and the build was redone the same night ([What the recheck found](#what-the-recheck-found-and-the-fixes)):
outside a side's paid hours the map says to follow the plate (the owner's call, "Follow the plate"), a right-hand bus lane's hours are
no parking on its curb, a side is drawn less the crosswalks, taxi ranks and loading bays along it, each line goes on the street its
own name gives, and a line the City's parity contradicts goes on the curb it clearly lies on. Its
[second recheck](#street-view-recheck-2) found 5 agreeing, 8 partly and none disagreeing, and the build was redone once more on 19
December ([What the second recheck found](#what-the-second-recheck-found-and-the-fixes), the owner's "One more pass"): GeoSampa's
bays placed by their address, not their point, motorcycle bays cut out too, OpenStreetMap's bike share stations, a square's lines on
the square's side of the street that fronts it, and a line ending at the door its own place names. Its
[third recheck](#street-view-recheck-3) waits.

## Short version

- **The Zona Azul**, São Paulo's paid street parking, run by CET (Companhia de Engenharia de Tráfego): pay with a **CAD** (Cartão
  Azul Digital) bought in an app, **R$ 6,95** since 20 January 2026; **one CAD is one hour, two at most**; around the Ibirapuera and
  Aclimação parks one CAD is two hours, four at most, and at Praça Charles Miller (the Pacaembu stadium) three, six at most. The
  hours are each face's own, most often Monday to Friday 7 to 19 and Saturday 7 to 13. Without a CAD, or past its time: a serious
  infraction (CTB art. 181, XVII), **R$ 195,23** and 5 points, and the car can be towed. By the Theatro Municipal it runs at night,
  18 to 2 every day, holidays too, a CAD 2 hours, 4 at most, with no parking at every other hour (CTB art. 181, XVIII, **R$ 130,16**
  and 4 points, the car towed). Along a right-hand bus lane, no parking in the lane's hours, the same fine ("Proibido 2ª a 6ª 17-20h").
- **Outside a side's paid hours** (owner pick 19 December 2026, "Follow the plate"): its plate can forbid parking at hours the City's
  data doesn't carry ("Proibido 2ª a 6ª 07-21h" on Avenida República do Líbano, "Proibido 2ª a 6ª 06-09h" on Rua da Mooca), so the
  map never says free nor "Park until" there, but **"Fora do horário pago / Siga a placa"** in gray ("Outside the paid hours / Posted
  sign"), with no alert; its other side's row, the hover card and the line say the same; the street pages "outras horas: siga a
  placa". In the paid hours, the paid card, its hours and its price, as before.
- **The data is the City's** (GeoSampa's `geoportal:zona_azul`, source CET, loaded 12 December 2026, **CC BY-SA 4.0**): 4,595 lines
  along the curb, each a face of a block with its side by house number parity (PAR / IMPAR), its spaces by kind and its hours on
  weekdays, Saturdays, Sundays and holidays; with the bus lanes' (`geoportal:faixa_onibus`, source CET) and the reserved spaces'
  (`geoportal:vaga_especial`) on the same portal, under the same licence. Placed on OpenStreetMap streets (ODbL): `segments.json` is a derived database of both,
  offered under the ODbL and, for the City's content, CC BY-SA 4.0 (its `_meta.license` says so, crediting GeoSampa / Prefeitura de
  São Paulo with CET as the source).
- **3,503 blocks (7,234 with the pieces of cut blocks), 5,110 sides**: 5,029 under the general rule, 71 by the Ibirapuera and
  Aclimação parks, 5 at Praça Charles Miller, 5 of the night Zona Azul by the Theatro Municipal; 2,609 blocks or pieces with both
  sides; 103 sides with Sunday and holiday hours; 203 with a bus lane's hours. 46 of the City's 96 districts (the welcome card's 42).
  2,914 sides are drawn only along their lines (2,307 blocks cut), 2,163 of them less a crosswalk, a taxi rank, a bus stop, a bike
  share station or a loading or motorcycle bay (the bus stops since 20 December 2026: [After the launch](#after-the-launch-the-bus-stops-20-december-2026)).
- **The sides**: each line on the street its own name gives, a square's on the square's side of the street that fronts it (21 lines);
  each block's odd side from the City's lots and their door numbers (GeoSampa's `lote_cidadao`) where they settle it, 2,990 of the
  3,851 blocks with lines; else from its lines or the next blocks of its street. A line the City's parity contradicts goes on the curb
  it lies on, 4 m or more from the street's middle (70 lines, 5.2 km). GeoSampa's bays go where their address puts them (2,576 of
  3,279), not their points, about 20 m off; a line ends at the door its own place names (37 lines).
- **Left out**: 243 lines whose spaces are only for trucks (84, Zona Azul Caminhão, most with no hours in the layer), charter buses
  (9), elderly or disabled permit holders (138), or have no hours at all (12); 16 lines (1.1 km) the City's own data puts on the curb
  of the other numbers, near the street's middle, and 28 (1.2 km) nothing places on a side; 44 lines not placed, their own street
  not near them in OpenStreetMap and no square of their name with its side (Praça Silvio Romero's, most of Praça Charles Miller's);
  703 bays no address places; and 471 placed sides (a few spaces on a long block, less than a space, mostly a kind left out, or cut
  away: 37).
- **Holidays**: the City's own notices settle it (below): on a holiday the Zona Azul runs only where its signs give holiday hours,
  which are this layer's lines with holiday hours, and the bus lanes are released; everywhere else no CAD is needed: follow the plate.
- **Street View**: the 12 sides read on 18 December 2026: 8 agree, 1 partly, 1 disagree, 2 inconclusive (below). The disagreement
  (Rua Baltazar da Veiga) and the partly (Praça Ramos de Azevedo) were fixed at their causes; their recheck of 8 sides: 2 agree, 5
  partly, 1 disagree, each cause fixed or answered (below); the second recheck of 13 sides: 5 agree, 8 partly, 0 disagree, each
  cause fixed or recorded as a known gap (below); 8 sides wait for a [third recheck](#street-view-recheck-3).
- **In Brazil's Portuguese**: the page, the readable pages and the pushes; English on a browser whose first language is English.

## How parking works

Sources, read 18 December 2026:

1. **CET, "Tudo sobre Zona Azul Digital"** (cetsp.com.br): « Use 1 CAD para 1 hora e 2 CADs para 2 horas », « É permitido usar 1 ou
   no máximo 2 CADs para permanecer estacionado na mesma vaga », the car « deve ser retirado da vaga após o término do tempo de
   validade do CAD », « Não é necessário deixar nenhum comprovante » in the car. Without a CAD or past it, « multa grave – 5 pontos »
   and « guinchamento ». A CAD's time « pode ser de 30 minutos, 1 hora, 2 horas ou 3 horas », as the place's sign says; the Bolsão
   Caminhão's is 30 minutes. « Observe sempre a placa de sinalização » for the days and hours.
2. **CET, "Vagas especiais"**: around the Ibirapuera and Aclimação parks (their outside) « 1 CAD vale 2 horas e 2 CADs valem 4 horas »;
   at Praça Charles Miller « 1 CAD vale 3 horas e 2 CADs valem 6 horas »; Rua da Cantareira (the Mercado Municipal) every day, Sundays
   included, 7 to 18. Truck bays (Zona Azul Caminhão) are « reservados para caminhões, caminhonetes e veículos mistos », for loading
   and unloading; charter spaces (Zona Azul Fretamento) for charter buses (Portaria 177/16-DSV.G).
3. **The price**: Portaria SMT.SEMTRA nº 003/2026 (Diário Oficial da Cidade, 14 January 2026, as Diário do Transporte reported it): «
   O valor da tarifa básica, referente à aquisição do Cartão Azul Digital - CAD, passará a vigorar no importe de R$ 6,95 », from 20
   January 2026 (R$ 6,67 before; the concession adjusts it every year by the IPCA). The concession CET links (Estapar's Nova Zona Azul
   SP) says the same: « O valor da tarifa atual para a compra do Cartão Azul Digital (CAD) é de R$6,95 ». A test fails from 25 January
   2027 until it is read again (`PRICE_CHECKED`).
4. **The fine**: Código de Trânsito Brasileiro (Lei 9.503/1997) art. 181, XVII, parking « em desacordo com as condições regulamentadas
   especificamente pela sinalização (placa - Estacionamento Regulamentado) »: « grave » (Lei 13.146/2015), « remoção do veículo »;
   art. 258, II: R$ 195,23 (Lei 13.281/2016); art. 259: five points. city.json `fine` is "R$195.23", `tow: 'sometimes'` (can be).
5. **Holidays**: the City's 2026 calendar (Decreto 64.862/2025): Brazil's national holidays (with 20 November, national since Lei
   14.759/2023), the State's 9 July and the City's 25 January, Good Friday and Corpus Christi; 13 a year. Carnival is a « ponto
   facultativo », no holiday: the Zona Azul runs by its signs. 2027 by the same laws (Good Friday 26 March, Corpus Christi 27 May);
   the City's 2027 decree isn't out yet.

### The holiday reading (settled by the City's notices)

CURB asked CET on 14 December whether the Zona Azul is free on holidays where its signs give no holiday hours; no answer yet. CET's
pages don't say. The City's own holiday notices do: for 12 October 2026 (published 8 October) and for Finados, 2 November 2026
(published 29 October), the Prefeitura de São Paulo wrote that « O estacionamento rotativo pago - Zona Azul -, funcionará de acordo
com a sinalização existente no local » in a list of places: Rua da Cantareira, by the Mercado Municipal; around the Ibirapuera,
Bicicletas, Água Branca, Aclimação and Piqueri parks; Praça Charles Miller; around the Museu do Ipiranga. Those are exactly the places
of this layer's 101 lines with holiday hours (and Sunday hours, always the same), plus the Theatro Municipal's night spaces (18 to 2
every day). So the map reads: **a holiday stops every weekday and Saturday window; a line with holiday hours is paid in them on the
holidays** (a rule on the dates list `hol`, flag 128 | 1). CET's answer would confirm it; nothing waits on it. Had the notices not
existed, the stricter reading (Perth's: a window not marked free stays paid) would have applied.

## What GeoSampa publishes

| Need | Layer | Notes |
|---|---|---|
| The curbs | `geoportal:zona_azul` (WFS, EPSG:31983) | 4,595 lines, all loaded 2026-12-12, source CET: `nm_local` (street, then the stretch: "R DR EDUARDO DE S ARANHA (R B PAULISTA A AV PRES J KUBITSCHEK)"), `tx_lado` (PAR 2,331, IMPAR 2,264), spaces (`qt_vaga_auto` 56,357, `qt_vaga_caminhao` 2,806, `qt_vaga_fretamento` 149, `qt_vaga_idoso` 3,181, `qt_vaga_deficiente` 1,348), hours for weekdays (07:00 to 19:00 on 2,870 lines), Saturdays, Sundays and holidays (101 lines). Lines are drawn along their curb: a block's odd and even lines lie about 10 m apart |
| Which side is odd | `geoportal:lote_cidadao` (WFS 2.0, POSTed: the lots within 40 m of a line, one query per 0.005° cell, 356) | 61,086 lots with their street (`nm_logradouro_completo`, the cadastre's spelling: "R BALTHAZAR DA VEIGA") and door number (`cd_numero_porta`): each block's odd side. Read only for that, never published; the cache is `lotes.json`, 17 MB |
| Districts | `geoportal:distrito_municipal` | 96 polygons, each block's neighborhood (`h`), accents put back (`DISTRICTS`) |
| The bus lanes | `geoportal:faixa_onibus` (WFS, EPSG:31983, source CET; cache `faixa-onibus.json`, 6.4 MB) | 7,378 lines with their street (`nm_logradouro_faixa_corredor`), stretch, hours (`tx_horario_funcionamento`: "2ª a 6ª das 06-09h(C) e das 17-20h(B); Sáb. das 06-14h", "INTEGRAL"), side of the road (`tx_localizacao`: DIREITA 7,051, ESQUERDA 176), type (`nm_tipo_faixa_corredor`: EXCLUSIVA 7,003), direction (`tx_sentido_faixa_corredor`: CENTRO, BAIRRO, a compass point) and whether the road runs one way (`tx_sentido_via_cet`: ÚNICO 5,866). Drawn along the road's middle, not a curb (half within 0.7 m of OpenStreetMap's line), in either direction: the curb comes from the road's one way and the lane's direction. 6,778 right-hand exclusive lanes, every one's hours read |
| Bus corridors | `geoportal:corredor_onibus` (SPTrans) | « Situam-se à esquerda da pista »: median corridors, with no hours nor a side. Not read |
| Reserved spaces | `geoportal:vaga_especial` (cache `vagas-especiais.json`, 3 MB) | 6,734 points, loaded 7 June 2025, with an address ("R TAVARES BASTOS 612 OP", or the number in its complement: "OPOSTO 834"), a type (MO motorcycles 2,451, ID the elderly 1,642, DF the disabled 1,475, CA trucks 816, PK 217, BK bicycles 116, FR charter buses 12, MF couriers 5), the spaces signed and whether inside the Zona Azul (`in_rotativo`). None is a boarding and drop-off space. The points lie about 20 m off their bays: the trucks' loading bays (every one inside the Zona Azul: its Zona Azul Caminhão), the charter buses' and the motorcycles' are cut out of a side where their address puts them (below). The bicycles' are the bike share stations in the parking lane, but their addresses misplace them: OpenStreetMap's stations are cut instead |
| Crosswalks, taxi ranks, bike share stations, bus stops | OpenStreetMap through Overpass, the roads' cells (caches `osm-curb.json`, `osm-bikes.json`, `osm-bus-stops.json`) | 16,962 crosswalks (`highway=crossing`), 189 of them nodes of a Zona Azul block more than 20 m from its ends; 454 taxi ranks (`amenity=taxi`), 446 on a curb (2 m or more off the line); 330 bike share stations (`amenity=bicycle_rental`, read 19 December 2026), 11 also marked disused; 3,442 bus stops (`highway=bus_stop` and the platforms marked `bus=yes`, read 20 December 2026), 3,276 on a curb |
| Taxi ranks of the City's | none | GeoSampa's 491 WFS layers (read 19 December 2026) have no taxi rank, and its WMS is off: OpenStreetMap's ranks only |
| Squares and parks | `geoportal:GEOSAMPA_v_praca_largo` (the Cadastro de Praças e Largos: 3,830 outlines, cache `pracas.json`), `geoportal:GEOSAMPA_cadparcs_parque_unidade_conservacao` (376 parks, `parques.json`; Praça Buenos Aires is its Parque Buenos Aires) | Read only to put a square's lines on the square's side of the street that fronts it |
| Licence | the City's page (SEI process 6066.2020/0003044-4) | GeoSampa's data are not public domain: CC BY-SA 4.0 |

CET's own map download (`shapesZonaAzul.zip`, linked from its Zona Azul map page, no licence stated) carries more: each face's CAD time
(`r1TempoCar`) and the truck bays' second rule. It was read only to check this build (below), never published. It has none of the
Theatro Municipal's night faces.

**The night Zona Azul's fields.** Praça Ramos de Azevedo's night window is in the layer's own hours: `hr_inicio_*` "18:00" and
`hr_termino_*` "02:00" for weekdays, Saturdays, Sundays and holidays alike. Its 4 hour stay and its "Proibido demais horários" are in
no field of the layer (it has none for a stay or for the hours around a window) nor in CET's download: the stay is CET's, as Diário
do Transporte reported the night Zona Azul's start on 19 January 2023 (« Por se tratar de uma Zona Azul especial, um crédito CAD dará
direito a 2h de estacionamento e dois créditos a 4h »), and the plate's (« Rotativo pago, máximo 4h », Street View, January 2024); the
no parking hours are the plate's alone. Seven lines have that window, 18 to 2 every day: Praça Ramos de Azevedo's three, Rua Coronel
Xavier de Toledo's three (from No. 157 to the Viaduto do Chá) and the Viaduto do Chá's, 6 sides on the map. Four more run past
midnight: Rua Vinte e Quatro de Maio's two, 7 to 2 Monday to Saturday (paid by day as well: the general rule, its CAD an hour), and two
with no space for any car (left out). No line in the layer says "no parking at other hours".

## How it was built

- **Lines to sides.** Each line cut into 5 m pieces; each piece on the nearest OSM block of the street its own name gives (nm_local's,
  `lineStreet`: the layer's abbreviated name matched word by word, "R DR EDUARDO DE S ARANHA" being "Rua Doutor Eduardo de Souza
  Aranha", an abbreviation a word's first letter and some of its letters in order; the cadastre's spellings, a Roman numeral or an
  ordinal as its number, "AV IV CENTENARIO" being "Avenida Quarto Centenário"; a letter apart in a word of 4 or more, "CASIMIRO" and
  OSM's "Casemiro"; one word OSM leaves out in a name of 3 or more) within 30 m running within 37° of it, never another street: 86,239
  of 87,498 pieces. Until the recheck a piece with no block of its street within 30 m took any street within 10 m: 78 lines changed
  street (4.8 km of pieces), 24 now wholly on their own (OSM's spelling: "Rua 13 de Maio", "Avenida Quarto Centenário", or a corner's
  pieces off the cross street), 54 left out, their own street not near them in OSM: a square's lines along the streets around it, drawn
  there by a parity the square's numbers give (Praça Buenos Aires on Rua Alagoas, Praça Silvio Romero on Rua Tuiuti), Praça José
  Molina's on a tunnel's curbs, most of Praça Charles Miller's (its spaces are on the plaza, off its roads). **A square's lines** (since
  the second recheck: N5 found Praça Buenos Aires's plate on its own curb of Rua Alagoas): a line whose own street isn't near it, named
  for a square or a park of the City's registers within 40 m (`squareOf`), goes on the nearest named street within 10 m, not in a
  tunnel, on the side the square's outline lies (80% of it: `squareSide`), never by parity, and never a median's; a piece lying 2 m or
  more on the other curb is left out: 21 lines of 13 squares (1.8 km of pieces), Praça Buenos Aires's 5 on Rua Alagoas, Rua Bahia and
  Rua Piauí among them; 44 stay out (33 with no square of their name near them: 13 a square's, a largo's or a median's the registers
  lack (Praça Silvio Romero, Praça Alfredo Weiszflog, Praça Comandante Linneu Gomes), 20 a street's, a vila's or a viaduct's; 8 with no
  named street within 10 m, 6 of them Praça Charles Miller's on its plaza; 2 on the other curb; 1 by a square on both sides of its
  street).
- **Sides by parity.** A street's odd numbers are on one side, and each piece goes on its parity's side of its block. A block's odd
  side (`o`), in this order: its own street's lots (`lote_cidadao`, the cadastre's spelling matched to OSM's: BALTHAZAR / BALTAZAR,
  MORAES / MORAIS, "R TREZE DE MAIO" / "Rua 13 de Maio"), an odd door left of the line or an even one right of it saying odd is left,
  where 3 or more say it and 80% agree (2,992 blocks); else its odd and even lines, where it has both 3 m or more apart, the one further
  left the left curb (192); else the next blocks of its street settled so, a street's numbers running on along it, all agreeing and the
  street turning 45° or less where they meet (422); else its pieces 2 m or more off the line, 80% agreeing (208). On the blocks the lots
  settle, those readings agree with them 99.5%, 99.7% and 97.6% of the time (the first build's figures; the lots now settle 2,978 of
  3,839 blocks, their lines 181). A block none settles (50) keeps each piece on the side it lies, 1 m or more off the line (85% right
  where the lots can tell), and leaves out the pieces nearer it (61%). A median's line (`CANTEIRO CENTRAL`) goes on the side it lies,
  2 m or more off the line (since the recheck: Praça Ramos de Azevedo's, 1.5 m off the theatre's lane, drew its curb, which Street View
  found signed "Proibido estacionar"): its parity names the carriageway, not a curb its lots front. Sides are labelled "Lado par" /
  "Lado ímpar" as CET names them.
- **Lines the City's data contradicts.** GeoSampa's lines lie up to about 5 m off their curb (on the blocks with both lines, the middle
  between them lies 3 m or more off the street's middle on a third, 4 m or more on a quarter, up to 9 m), so a line near the middle
  can't name its curb by its place; the lots and its parity do. Where the lots (or the street's next blocks) settle a block, a line the
  City's own data contradicts (`misplaced`: 6 m or more from another line of its parity, toward the other parity's curb, the two of
  one parity on the street's two curbs, Rua Constantino de Sousa's; the odd and even lines the wrong way round from the lots; on a
  block without both, 5 m or more past the street's middle, between its lots' fronts, Rua Silva Bueno's even lines) goes on the curb it
  lies on where it lies 4 m or more from the street's middle (`trustLines`, since the recheck: Street View found Rua Silva Bueno's east
  curb Zona Azul, 07-19h, where the City's second even line lies, so CET's parity, not its line, was wrong): 70 lines, 5.2 km (36 of
  two of one parity, 29 lone ones past the middle, 5 pairs the wrong way round). Nearer the middle it is left out, never guessed: 15
  lines, 1.1 km (10 of two of one parity, 5 of pairs).
- **A side's rule** is the hours of most of its curb, kept with 5 m of it and a quarter of the block (less 20 m of corners) or 30 m
  (Lisbon's thresholds). **It is drawn along its lines** (`zaSpans`), lines under 10 m apart as one stretch, each stretch run to the
  block's end where it stops within 20 m of it (the cross street's half, the 5 m the CTB keeps clear at a corner, art. 181, I, and a
  space), all the block when that leaves none of it out: GeoSampa's lines end where the Zona Azul does. Lisbon's `sideSpans`, which drew
  a side whole once its lines covered 60% of the block less its corners, drew 1,198 sides further than their lines. **Less what cuts
  it** (since the recheck): OpenStreetMap's crosswalks more than 20 m from a block's ends (a node of its way; 3 m either side, both
  curbs: the CTB forbids parking on one, art. 181, VIII), its taxi ranks and bike share stations on that curb (a way's stretch along the
  block; a node's capacity of 6 m spaces for a rank, 2 without one, of 1 m docks for a station, 15 without one), and GeoSampa's loading,
  charter bus and motorcycle bays on that curb (10, 12 and 1 m a space, 3,15 m at least for motorcycles; since the second recheck where
  their address puts them, `lotFront` and `doorT` below, and before it about their point). A line's end short of the block's (20 m or
  more from it) running less than 30 m past a crosswalk, a taxi rank or a bike station, the rest of it longer, ends there: that is a
  line run past its last bay (Avenida Angélica's even line ran 22 m past a crosswalk into the Ponto de Táxi Novo Horizonte, R7). A line
  whose own place ends its stretch at a door ends there (below). 2,024 sides drawn shorter, 38.3 km: 1,487 by 1,723 motorcycle bays
  (16.6 km), 528 by 577 loading bays (15.7 km), 199 by crosswalks (1.8 km), 168 by 172 taxi ranks (3.4 km), 93 by 95 bike stations (1.8
  km), 11 stopped at a door short of the corner; 32 sides cut away. A stretch never runs over a cut to the corner.
- **The bays by their address** (since the second recheck: R6's and N2's truck bays found about 20 m from their points' cuts). A bay
  (`vaga_especial`) goes where its door's lot fronts the curb, its spaces about the middle of that front, on the lot's curb or across
  the street for "OP" and "OPOSTO" (`vagaAddress`, the number in the complement where the address has none; `lotIndex.at`, the lots of
  its street within 150 m with its number, the cadastre's spelling as loose as the number allows: `doorStreet`). Where no lot carries
  its number, it goes where the number falls among its street's lots of its parity on one curb, between the nearest either side, else 10
  numbers at most past the nearest (`doorT`: São Paulo numbers its doors by metres along a street, the numeração métrica). Where its
  number fronts more than one curb or block, its point decides, within 10 m of one of them on its block; else, and with no number, it is
  left out. Of GeoSampa's 3,279 truck, charter bus and motorcycle bays, 2,576 placed (1,920 by their own lot, 655 between their
  neighbours' numbers, 1 by its point) and 703 left out (208 with no number, 475 whose number no lot of their street near them carries
  nor brackets, 13 whose lot fronts no block of their street, 7 whose number falls on several curbs).
- **A stretch ending at a door** (since the second recheck: R1's even line, "DO N 592 ATE R JACQUES FELIX", ran 18 m past No. 592's lot,
  where the plate "Proibido estacionar … Início" stands). A line whose place ends its stretch at a door (`stretchEnds`) ends at that
  door's lot, its far edge from the stretch's other end (the street the stretch names at one of its block's ends, or the other door's
  lot), where it runs 5 to 20 m past it and less than half its length, the lot along the line and the line from that other end; a
  stretch stops there rather than run on to the corner. Of the 434 lines whose place ends their stretch at a door, 37 end there (0.4
  km); at 46 doors the line already ends within 5 m of the lot's far edge; 28 lines run further past it (20 to 111 m), the line and its
  place disagreeing by more than a few spaces, and are left as drawn (`placement.doorEnds.farPastExamples`); the rest no lot places, or
  the line doesn't run from the stretch's other end.
- **Rules**: paid, flag 128 (a holiday stops them): weekdays, Saturday and Sunday as the line gives them, the holiday hours on the
  holidays' dates (`hol`, flag 128 | 1); "23:59" is midnight. A window past midnight is cut there, as the page reads a weekly rule from
  its own day (lib/sweep-core.js `nextSweep` never finds, at 1 AM, a window begun the evening before): the evening to midnight on its
  day, a holiday stopping it, and its morning from midnight on the next day, flag 128 | 1 (the morning after a holiday reads paid to
  the window's end, the stricter reading); the page runs the evening on into the morning (city-page.mjs, "paid past midnight": "Até às
  2h", "18h–2h"). Hours the same every day and on the holidays, the night Zona Azul's 18 to 2, are the evening and the morning every
  day, flag 128 | 1. The night Zona Azul's other hours are no parking, every day and on the holidays (flag 32 | 1: `nightBan`), the
  page's "paid, then no parking" view (city-page.mjs MIX_BAN), the fine city.json `kindFines.ban` and the line `mixedAfterpass` ("Estacionar
  no horário proibido: multa de R$ 130,16 e 4 pontos, e o carro pode ser guinchado."). The
  paid card's entry (`paid`), the longest stay a line's plates give: `za` "R$6.95 an hour · 2 hours max · Zona Azul"; `parque` (a line
  with Sunday hours whose nearest named park, within 600 m, is Ibirapuera or Aclimação) "4 hours max · Zona Azul by the park: R$6.95 a
  CAD, 2 hours each"; `pacaembu` "6 hours max · Zona Azul at Praça Charles Miller: R$6.95 a CAD, 3 hours each"; `teatro` (a line whose
  every window begins in the evening and ends past midnight: `isNight`) "4 hours max · Night Zona Azul by the Theatro Municipal: R$6.95
  a CAD, 2 hours each".
- **The bus lanes** (since the recheck: Street View found "Proibido 2ª a 6ª 17-20h" on Rua Silva Bueno's west curb, its lane "Só ônibus
  2ª a 6ª 17-20h"). A right-hand exclusive lane (`faixa_onibus` DIREITA, EXCLUSIVA) whose hours the build reads, placed on the blocks of
  its street as the Zona Azul's lines are, along most of a side as it is drawn, gives that side its hours as no parking (flag 32: a
  holiday stops them, « as faixas exclusivas de ônibus também estarão liberadas », the City's notices), on the curb right of its
  traffic: OpenStreetMap's one way where the road has one (a lane whose direction clearly runs against it is left out, the two
  disagreeing), else the lane's direction, toward the Marco Zero (Praça da Sé) for "CENTRO", away for "BAIRRO", a compass point, within
  45° of the block; a window with its own direction ("06-09h(C) e 17-20h(B)") goes on the curb of that direction. Never a window
  meeting the side's own hours: 22 left out, the City's two layers disagreeing (Avenida Jabaquara's 17 to 20 on a side its Zona Azul
  pays to 19; Rua Coronel Xavier de Toledo's 6 to 20 by the Theatro Municipal's night Zona Azul). 204 sides, 263 windows, 28 windows
  with no clear direction, 23 lanes along part of a side only: on every one the lane's hours sit beside the paid ones (on 222 of the
  266 pieces drawn they meet, paid 7 to 17 and the lane 17 to 20; on the rest an hour apart, Rua Silva Bueno's paid 7 to 16 and lane 17
  to 20, as its plates read). The page's "paid, then no parking" view, its fine R$ 130,16 and line; alerts for the lane's hours.
- **Outside a side's rules**, the plate's (owner pick 19 December 2026, "Follow the plate"; city.json `followSign`): the page's
  followSign edits (scripts/cities/city-page.mjs, only on a page with it) read a paid side outside its paid hours, and a side paid,
  then no parking, outside both, as "Outside the paid hours" / "Posted sign" in gray ("Fora do horário pago" / "Siga a placa"), its
  line gray on the street and citywide (the legend's "Siga a placa"), the other side's row and fact and the hover card "Siga a placa",
  no "Grátis até" or "Estacione até", the countdown to a bus lane's next hours in no green; no alert for those hours, which are no
  rule. The street pages: "Pago seg. a sex. 7h–19h; sáb. 7h–13h; outras horas: siga a placa" (city-hoods.mjs).
- **The check against CET's map download**: its 120 minute CADs are the Ibirapuera (41 faces), Museu do Ipiranga (13), Aclimação (9),
  Moema (2), Perdizes (2) and Tatuapé (3) parks' faces, its 180 minute ones Praça Charles Miller's (and five charter bus rules).

## Street View checks

**8 agree, 1 partly, 1 disagree, 2 inconclusive** (the map before the fixes below; the rows keep what it said then).

Read in Google Street View on 18 December 2026 in Claude in Chrome, at each link and along its block to its signs. A side agrees
when a Zona Azul plate stands on it and nothing on it contradicts the map. Today's plates are an "E" over "Rotativo pago, máximo 2h"
and the days and hours (older ones say "Obrigatório cartão azul"), most with "Proibido motocicleta", and many sides share their kerb
with a motorcycle bay ("Na linha branca, motocicletas") or a disabled bay. The disagreement (3) is a side signed no parking whose
Zona Azul, at the map's own hours, is across the street; the partly (7) is the Theatro Municipal's night Zona Azul, whose plate
forbids parking at every other hour, which the map doesn't carry. Links 6, 7 and 8 open a user's photo sphere (2018), not Google's
imagery; their rows link Google's too.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Alameda Franca, even side (Rua Bela Cintra - Rua da Consolação; Jardim Paulista; block 60624648-60624710) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta" | [Nov 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559630,-46.666209&heading=44&pitch=-5&fov=80) | Agree |
| 2 | Rua Sampaio Vidal, even side (Rua Desembargador Joaquim Celidônio - Avenida Brigadeiro Faria Lima; Pinheiros; block 2614771259-167400008) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | "E", a disabled bay ("qualquer hora com credencial"), "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h"; motorcycle bays by No. 1147 | [Jan 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.571589,-46.689617&heading=330&pitch=-5&fov=80) | Agree |
| 3 | Rua Baltazar da Veiga, even side (Rua Jacques Felix - Avenida Santo Amaro; Itaim Bibi; block 303987813-303987724) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 9-18; Sat 9-13 | At mid-block (No. 634) "Proibido estacionar", "2ª a 6ª 07-20h", "Sábado 07-14h", "Início" westward, and no car on that half; the map's own plate ("Rotativo pago, máximo 2h", "2ª a 6ª 09-18h", "Sáb. 09-13h") stands on the odd side at No. 609; cars park on the even side's east half, its sign not seen | [Feb 2024](https://www.google.com/maps/@-23.5939485,-46.6722486,3a,75y,8h,85t/data=!3m4!1e1!3m2!1szHG6bgaENxZ1pfQaa8K9Vg!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593969,-46.672260&heading=8&pitch=-5&fov=80) opens Jul 2023, the same | **Disagree**: the Zona Azul is the odd side's |
| 4 | Alameda Iraé, even side (Avenida Indianópolis; Moema; block 304465087-304465088) | Zona Azul, R$6.95/h, max 2 h; every day and holidays 8-18 (Parque das Bicicletas) | "E", a disabled bay, "Rotativo pago, máximo 2h", "2ª a 6ª 08-18h", "Sáb.-Dom. e Feriado 08-18h", beside a bike share station | [Dec 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.600483,-46.657669&heading=311&pitch=-5&fov=80) | Agree |
| 5 | Rua Ícarai (OSM's spelling), odd side (Rua Antônio de Barros - Rua Cesário Galero; Tatuapé; block 180587024-461142004) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb 07-13h", "Proibido motocicleta"; a motorcycle bay on part of the side | [Jan 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.533750,-46.559969&heading=339&pitch=-5&fov=80) | Agree |
| 6 | Rua Alferes Magalhães, odd side (by Rua Voluntários da Pátria; Santana; block 11208788028-9241288506) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | After a motorcycle bay, "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb 07-13h", "Proibido motocicleta"; a "Proibido estacionar, início" sign toward Avenida Cruzeiro do Sul | [Jan 2024](https://www.google.com/maps/@-23.5052389,-46.6255332,3a,75y,2h,85t/data=!3m4!1e1!3m2!1s-Iw3DPK3kVXg_RXV44TyVA!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.505235,-46.625675&heading=2&pitch=-5&fov=80) opens a 2018 user photo | Agree |
| 7 | Praça Ramos de Azevedo, even side (by the Theatro Municipal; República; block 2453466163-12113811917) | Zona Azul, R$6.95/h, max 2 h; every day and holidays 18-2 | No car by day; at the block's southeast end "E", "Rotativo pago, máximo 4h" (blurred), "18-02h", "Proibido demais horários"; "Proibido estacionar" by the theatre's corner | [Jan 2024](https://www.google.com/maps/@-23.5456959,-46.6390208,3a,75y,36h,85t/data=!3m4!1e1!3m2!1sEtmRQxoqoGLqzHQCfmmvGw!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.545704,-46.639009&heading=36&pitch=-5&fov=80) opens a 2018 user photo | **Partly**: the hours match, but the plate forbids parking at every other hour, which the map doesn't carry, and its longest stay looks like 4 hours |
| 8 | Rua Pedro de Toledo, odd side (Rua Comandante Ismael Guilherme - Avenida Quarto Centenário; Moema; block 304465035-304465015) | Zona Azul by the park: R$6.95 a CAD, 2 hours each, max 4 h; Sat, Sun and holidays 8-18 | On this side no sign and no car (a weekday); the plate is on the east side at Rua Comandante Ismael Guilherme (Jul 2024): "E", "Rotativo pago, máximo 4h" (blurred), "Sáb., Dom. e Feriado 08-18h", "Proibido ..." | [Mar 2022](https://www.google.com/maps/@-23.5936867,-46.6582054,3a,75y,248h,85t/data=!3m4!1e1!3m2!1sleFmqmMe2gS_WtYI1cWw2A!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593645,-46.658243&heading=248&pitch=-5&fov=80) opens a 2018 user photo | Inconclusive: no sign on this side |
| 9 | Rua Muniz de Souza, even side (by the Parque da Aclimação; Liberdade; block 4521171578-2214691548) | Zona Azul by the park: R$6.95 a CAD, 2 hours each, max 4 h; every day and holidays 8-18 | "E", "Rotativo pago, máximo 4h", "2ª a 6ª 08-18h", "Sáb.-Dom. e Feriado 08-18h", "Proibido motocicleta" (read at an angle); a motorcycle bay | [Jan 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.572823,-46.629485&heading=324&pitch=-5&fov=80) | Agree |
| 10 | Praça Charles Miller, even side (the Pacaembu; Consolação; block 1952797697-1952797697) | Zona Azul at Praça Charles Miller: R$6.95 a CAD, 3 hours each, max 6 h; Mon-Fri 7-24; Sat, Sun and holidays 9-18 | Angled bays and disabled bays; "E", "A 30°", "Obrigatório cartão azul", "3h - 1 cartão", "6h - 2 cartões", "2ª a 6ª 07-24h", "Sábado, Domingo e Feriado 09-18h" | [Mar 2021](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546977,-46.665670&heading=270&pitch=-5&fov=80) | Agree |
| 11 | Rua da Cantareira, even side (by the Mercado Municipal; Sé; block 4239743876-248111223) | Zona Azul, R$6.95/h, max 2 h; every day and holidays 7-18 | Cars along the market; by its entrance 2 a taxi rank ("E", "A 90°", "Táxi"); no Zona Azul plate found | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.541213,-46.629829&heading=111&pitch=-5&fov=80) | Inconclusive: no plate |
| 12 | Rua Leôncio de Carvalho, even side (Rua Coronel Oscar Porto - Alameda Santos; Vila Mariana; block 303863328-303863452.3, drawn only along its lines) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | "E", "Rotativo pago, máximo 2h", the hours blurred, "Proibido motocicleta"; motorcycle bays by No. 201 (Feb 2024) | [Feb 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.571503,-46.646745&heading=310&pitch=-5&fov=80) | Agree: Zona Azul, 2 hours (the plate's hours too blurred to read) |

### What Street View found, and the fixes

**Rua Baltazar da Veiga (3): the side was right; the map drew it past the City's line.** The block's lots number it as the map does:
Nos. 589 and 609 on the south curb, 592 and 634 on the north, so the north is the even side, and GeoSampa's even line ("DO N 592 ATE R
JACQUES FELIX") lies on it, its odd line on the south. Neither the layer's `tx_lado` nor CURB's parity was wrong there. The even line
runs 16 to 84 m along the 122 m block, from Rua Jacques Felix to about No. 592, and Lisbon's rule drew a side whole once its lines
covered 60% of the block less 20 m of corners: the map showed the Zona Azul on the 38 m past it, where the plate at No. 634 begins
"Proibido estacionar" westward. The fix is the drawing rule (`zaSpans`, above): a side is drawn along its lines, to a block's end only
within 20 m of it. The block now draws its even side's Zona Azul from Rua Jacques Felix for 84 m, its odd side for 96 m (past No. 609's
plate), and nothing on the last 26 m to Avenida Santo Amaro. Citywide, 1,198 sides (of 5,188) are now drawn only along their lines.

**The sides, checked against the City's numbers.** To find out whether the layer's parity or CURB's reading of it misplaces sides,
each block was read against GeoSampa's lots (first 362 blocks, 8 a district, then all 3,896 placed blocks, 61,086 lots). Of the 2,968
blocks whose lots settle their odd side, the old build put it where the lots do on 2,662 (89.7%), the other way on 66 (2.2%), and on
240 (8.1%) it settled nothing and put each piece on the side it lay. Its errors had two causes. CURB's: a lone line within a couple of
metres of OpenStreetMap's centerline (Rua da Mooca, Rua Pedro de Toledo, Avenida João Simão de Castro), or a line crossing it, drawn on
whichever side it lay (61% right within 1 m), with both curbs sometimes labelled the same parity. The data's: a line on the curb of the
other numbers (two even lines on the two curbs of Rua Constantino de Sousa and of Rua Doutor César Castiglioni Junior; Rua Silva
Bueno's even lines on its odd curb), about 2% of the lines. The pairs' order agrees with the lots on 1,468 blocks of 1,475. Fixes: a
block's odd side from its lots first, then its pairs, its street's next blocks, its lines off the line; and the lines the lots
contradict left out (above).

**The counts** (each block's odd or even side, 5,188 before): 3,802 unchanged, 1,198 kept on their curb and now drawn only along their
lines, 139 moved to the other curb (94, and 45 that sat on both curbs now on one), 49 left out, none added. 5,149 sides on the map
(5,247 before: a label on both curbs counted twice). Lines left out: 91 the City's data contradicts (6.7 km) and 32 nothing places
(1.1 km) of 418 km.

**Praça Ramos de Azevedo (7): the night Zona Azul.** Its window is the layer's (above); its 4 hour stay and its no parking at every
other hour are not, so the map made it a 2 hour Zona Azul, 18 to 2, and free by day. It is now the "paid, then no parking" view, in a
paid card of its own (`teatro`) on the 7 lines with the window, 6 sides: 18 to 2 every day and on the holidays, "Máximo 4 horas ·
Seg. a dom., 18h–2h · Zona Azul noturna do Theatro Municipal: 1 CAD (R$ 6,95) vale 2 horas", the verdict "Estacionamento pago até às
2h", past midnight too; 2 to 18, "Proibido estacionar até às 18h", red, "Multa R$ 130,16" and "Proibido estacionar fora do horário
pago: multa de R$ 130,16 e 4 pontos, e o carro pode ser guinchado." (CTB art. 181, XVIII: parking where a sign forbids it, média, R$
130,16, 4 points, the car towed); its alerts for the no parking hours, "Tire o carro hoje à noite" at 9 PM. The other lines past
midnight, Rua Vinte e Quatro de Maio's 7 to 2, are cut at midnight too, so their 0 to 2 reads paid.

### Street View recheck

**2 agree, 5 partly, 1 disagree, 0 inconclusive** (read on 18 December 2026; imagery January 2024 to January 2025): the moved sides are on
their plates' curbs at their hours; the partlys are no parking hours on the plates (R4, R5, R6) and lines past their plates (R1, R7).

Read on the map as it is now (the links face the side; sides are as GeoSampa's lots number them). A row agrees when the plate stands
where the map draws the Zona Azul, at its hours, and nothing contradicts it.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| R1 | Rua Baltazar da Veiga, even side (Rua Jacques Felix - Avenida Santo Amaro; Itaim Bibi; block 303987813-303987724.1, drawn only along its line) | Zona Azul, R$6.95/h, max 2 h; Mon-Fri 9-18; Sat 9-13, from Rua Jacques Felix to about No. 592 (84 m of 122); nothing past it | On the north curb, from about 8 m off Rua Jacques Felix: a disabled bay and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-18h", "Sáb. 09-13h", then the same plate with "Proibido motocicleta" at about 22 m and 40 m, cars along it; at No. 592's west edge, 67 m from Rua Jacques Felix by the lots, "Proibido estacionar", "2ª a 6ª 07-20h", "Sábado 07-14h", "Início" westward, the curb past it fenced for works | Feb 2024: [the plates](https://www.google.com/maps/@-23.5939963,-46.6718649,3a,60y,288h,87t/data=!3m4!1e1!3m2!1sGExfU16h4DhBlHkLVFei-w!2e0), [the no parking plate](https://www.google.com/maps/@-23.5939485,-46.6722486,3a,75y,285h,88t/data=!3m4!1e1!3m2!1szHG6bgaENxZ1pfQaa8K9Vg!2e0); [the drawn stretch](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593992,-46.672076&heading=8&pitch=-5&fov=80) and [No. 634](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593917,-46.672663&heading=8&pitch=-5&fov=80) open Jul 2023 | **Partly**: the north curb's Zona Azul at the map's hours, but drawn 17 m past the "Proibido estacionar" that begins at 67 m: the City's line runs to 84 m |
| R2 | Praça Ramos de Azevedo, even side (by the Theatro Municipal; República; block 2453466163-12113811917) | Night Zona Azul by the Theatro Municipal: R$6.95 a CAD, 2 hours each, max 4 h; every day and holidays 18-2; no parking 2-18 (R$130.16) | On the drawn (theatre) curb of the lane before the steps, a plain "Proibido estacionar", no hours, mid-facade; no "E" plate and no bay on the lane's curbs or its median. The night plate, "E", "Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários", stands past the block's southeast end, on the theatre's side road (a side of its own on the map, block 2453466171-12106413860) | [Jan 2024](https://www.google.com/maps/@-23.5456395,-46.6390941,3a,60y,118h,90t/data=!3m4!1e1!3m2!1sF_R_P23USA04kCFCsZlmqA!2e0) (the lane); [Apr 2024](https://www.google.com/maps/@-23.5454795,-46.6383477,3a,75y,38h,90t/data=!3m4!1e1!3m2!1sP5H0mWFJGe2pC1_I4pyq-g!2e0) (the side road); [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.545704,-46.639009&heading=39&pitch=-5&fov=80) opens a 2018 user photo | **Disagree**: this curb's only plate is a plain "Proibido estacionar"; the night plate, which now reads as the map does, is the side road's |
| R3 | Rua Coronel Xavier de Toledo, odd side (by Rua Sete de Abril; República; block 60641664-1477493418, drawn in three stretches along its lines) | The night Zona Azul, as R2 | On the odd (east) curb, "E", "Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários" by No. 137, about 20 m from Rua Sete de Abril, and again about 105 m from it, just before the third stretch; bus stops ("Ônibus" on the lane, shelters) fill the two gaps, about 40 to 64 m and 80 to 105 m; no plate of its own on the middle stretch | [Apr 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.547124,-46.639541&heading=118&pitch=-5&fov=80); [the second plate](https://www.google.com/maps/@-23.5464423,-46.6391371,3a,75y,95h,92t/data=!3m4!1e1!3m2!1s9tFAcKjx_CeNS8Ul1wXrgw!2e0) | Agree: the Praça's night plate, on the odd curb along the drawn stretches |
| R4 | Avenida República do Líbano, odd side (Moema; block 8951165181-1393378832.1) | Moved: drawn on both curbs before (its line on OpenStreetMap's centerline), now on the east one only, Nos. 315-725; Zona Azul by the park, max 4 h, Sat, Sun and holidays 8-18 | On the east curb by Nos. 561-577, about 166 m from the block's south end: "E", "Rotativo pago, máximo 4h", "Sáb. - Dom. e Feriado 8h-18h", "Proibido 2ª a 6ª 07-21h" (the last line blurred); no other plate seen along it (a bus stop near its south end); none on the median curb of this one way carriageway (hedges) nor on the west carriageway's curb, Nos. 270-732 | [Apr 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585163,-46.663735&heading=97&pitch=-5&fov=80); [the plate](https://www.google.com/maps/@-23.5857018,-46.6638392,3a,20y,38h,95t/data=!3m4!1e1!3m2!1swOyw6kwp1zIMSRTJWYVqWQ!2e0) | **Partly**: the east curb, the 4 hours and the weekend and holiday hours agree, but the plate also forbids parking Monday to Friday 7 to 21, which the map doesn't carry (it reads the side free on weekdays) |
| R5 | Rua da Mooca, even side (Rua Marina Crespi - Rua João Antônio de Oliveira; Mooca; block 9834337532-458787982) | Moved: drawn on both curbs before, now on the south one only, Nos. 2000-2148; Zona Azul, R$6.95/h, max 2 h; Mon-Fri 9-19; Sat 9-13 | On the even (south) curb by No. 2148, about 17 m from Rua Marina Crespi: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-19h", "Sáb. 09-13h", "Proibido 2ª a 6ª 06-09h", cars along the curb; a taxi rank's plate ("Táxi Comum", "Ponto n.º 1587", "06 vagas", "Término") by No. 2016, another rank's "Início" by No. 2000, and another "E" plate by Rua João Antônio de Oliveira. The north curb: "Proibido estacionar" and "Proibido parar e estacionar" plates, a bus stop by Rua Marina Crespi | [Jan 2025](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.555018,-46.605166&heading=186&pitch=-5&fov=80); [No. 2148's plate](https://www.google.com/maps/@-23.5550989,-46.6043063,3a,60y,250h,90t/data=!3m4!1e1!3m2!1s-G_4Q0htWaKhL_caIHzHCg!2e0) | **Partly**: the south curb and its hours agree; its plate also forbids parking Monday to Friday 6 to 9, and taxi ranks take part of it, neither on the map |
| R6 | Rua Silva Bueno, even side (Rua Labatut - Rua Lima e Silva; Ipiranga; block 409500879-409500906) | Moved: both curbs before, now the west one only, Nos. 1742-1832; Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-16; Sat 7-13. Its second even line, on the odd (east) curb, left out | West (even) curb by No. 1820, about 98 m from Rua Labatut: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-16h", "Sáb. 7-13h", "Proibido 2ª a 6ª 17-20h" (its lane is "Só ônibus 2ª a 6ª 17-20h"); a bus stop by No. 1788. Facing it on the east (odd) curb, by No. 1831: a disabled bay ("Na linha branca qualquer hora") and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", the hours of the even line the City puts there; cars on both curbs | [Jan 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594283,-46.601032&heading=265&pitch=-5&fov=80); [the two plates](https://www.google.com/maps/@-23.5945437,-46.6010203,3a,60y,178h,90t/data=!3m4!1e1!3m2!1sppFy-UpVRRzyF9OTxHFkwQ!2e0) | **Partly**: the west curb's Zona Azul and hours agree, but its plate forbids parking Monday to Friday 17 to 20 (the bus lane), not on the map; and the east curb is a Zona Azul too, 7 to 19, where the left-out line lies: CET's parity is wrong there, not its line |
| R7 | Avenida Angélica, even side (Avenida Paulista - Rua Novo Horizonte; Consolação; block 60609990-924763171.1) | Redrawn: the whole 276 m block before, now only along its line ("DO N 2546 ATE N 2466"), about 160 m from Avenida Paulista; Zona Azul, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | On the even (northwest) curb, marked bays and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta" (about 150 m from Avenida Paulista), a motorcycle bay, bays up to a mid-block crosswalk about 218 m from it; past it the "Ponto de Táxi Novo Horizonte" (its plate about 224 m) to Rua Novo Horizonte; no bay or plate in the first 100 m (a car park's entrance). The line, and the drawn stretch, run 80 to 243 m from Avenida Paulista | [Nov 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.553902,-46.662472&heading=313&pitch=-5&fov=80); [the plate](https://www.google.com/maps/@-23.553933,-46.6625199,3a,75y,225h,90t/data=!3m4!1e1!3m2!1ssy-F9xahD1plsGNi-BeWJA!2e0), [the taxi rank](https://www.google.com/maps/@-23.5533838,-46.6619862,3a,70y,40h,90t/data=!3m4!1e1!3m2!1sZm_YRiugfuR7MTWWngBEDA!2e0) | **Partly**: the plates, bays and hours agree, and nothing is drawn along the rest of the taxi rank, but the stretch's last 25 m are the crosswalk and the rank's start: the City's line runs that far |
| R8 | Rua Tavares Bastos, even side (Avenida Pompeia - Rua Barão do Bananal; Perdizes; block 145214384-461151548) | Unchanged: Zona Azul both sides, R$6.95/h, max 2 h; Mon-Fri 7-19; Sat 7-13 | On the even (northeast) curb by No. 564, about 50 m from Avenida Pompeia: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta", cars in bays along it. (Across, by the Hospital São Camilo, the odd curb has "Proibido estacionar", "Seja breve no embarque e desembarque".) | [Apr 2024](https://www.google.com/maps/@-23.533553,-46.6879144,3a,75y,300h,90t/data=!3m4!1e1!3m2!1swA1GddPuAPPZsIXqddkAvg!2e0); [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.533477,-46.688049&heading=33&pitch=-5&fov=80) opens a 2022 user photo | Agree |

### What the recheck found, and the fixes

**The plates' own no parking hours** (R4, R5, R6: "Proibido 2ª a 6ª 07-21h" on Avenida República do Líbano, "Proibido 2ª a 6ª 06-09h" on
Rua da Mooca, the bus lane's 17-20h on Rua Silva Bueno). No field of the Zona Azul layer carries them; the map read those hours free.
**The owner's call** (19 December 2026, "Follow the plate"): outside a Zona Azul side's paid hours the side never reads free nor "Park
until", but "Fora do horário pago / Siga a placa" in gray, with no alert, its other side's row and hover card the same; in the paid
hours, as before. Built as a city setting, city.json `followSign`, read by city-page.mjs's followSign edits (only on a page with it:
regenerated, every other city's page is byte for byte the same but for São Paulo's line in the list of maps, which moved up with its
block count, and Lisbon's Portuguese layer's hash), lib/i18n-pt.js ("Siga a placa", "Fora do horário pago", "outras horas: siga a
placa") and city-hoods.mjs. Every paid side, all 5,099.

**The bus lanes** (R6, and R5's 06-09h). GeoSampa's `faixa_onibus` carries each lane's hours and its side of the road, not its curb:
its lines run along the road's middle, either way. From OpenStreetMap's one way and the lane's direction, 204 sides get their lane's
hours as no parking, the "paid, then no parking" view (above). Rua Silva Bueno's west curb now reads paid 7 to 16, no parking 17 to
20, as its plates do. Rua da Mooca's lane (Monday to Friday 6 to 9) runs along R5's block on the north curb, right of its westward
traffic, where Street View found "Proibido estacionar"; the south curb's "Proibido 2ª a 6ª 06-09h" is no lane's in the data, so before
9 on weekdays that curb now reads "Siga a placa".

**Lines past their plates** (R1, R7). OpenStreetMap's crosswalks and taxi ranks now cut a side, a line's end run less than 30 m past one
ending there: Avenida Angélica's even side (R7) is drawn 82 to 211 m, to the crosswalk at 214 m, where Street View found the bays end.
Rua Baltazar da Veiga's (R1) "Proibido estacionar" at No. 592 stands by no crosswalk or taxi rank in OpenStreetMap (the curb past it
fenced for works), so its side is still drawn to 84 m, the City's line's end: 17 m past the plate. Citywide: 913 sides drawn shorter,
23.8 km, 31 cut away (crosswalks 199 sides and 1.8 km, taxi ranks 168 and 3.4 km, loading bays below).

**A line on the wrong road** (R2). The line drawn on the theatre's lane is the City's own median line, "PC RAMOS DE AZEVEDO (CANTEIRO
CENTRAL FRENTE AO TEATRO)", 7 spaces, 18 to 2, named for the Praça as OpenStreetMap names the lane: matching each line to the street
its own name gives keeps it there. That rule is now the build's (never the nearest other street: 78 lines changed street, 24 now
wholly on their own, 54 left out). What drew the lane's curb was the median rule, a median's line on the side it lies 1 m or more off
OpenStreetMap's line: it lies 1.5 m off, on the theatre's side. A median's line now says its side only 2 m off the line (as a piece's
vote does), so the lane's curb is no longer drawn (4 median lines, 0.2 km, out); the side road, where the night plate stands, keeps
its night Zona Azul.

**CET's parity** (R6). Rua Silva Bueno's east curb is Zona Azul (07-19h, a disabled bay) where the City's second even line lies, 6 m
off the street's middle; the build had left that line out, its parity contradicted by the lots. A contradicted line lying 4 m or more
from the street's middle now goes on the curb it lies on: 70 lines (5.2 km) kept, among them Silva Bueno's (its east curb 7 to 19,
less a loading bay by No. 1791), Rua Constantino de Sousa's and Rua Doutor César Castiglioni Junior's other curbs; 15 near the middle
(1.1 km) still out.

**Drop-off curbs** (R8). GeoSampa's `vaga_especial` names no boarding and drop-off space: its types are spaces for the disabled, the
elderly, trucks, charter buses, motorcycles, couriers and bicycles, and PK, which its page doesn't name. No layer of GeoSampa's carries
Rua Tavares Bastos's "Seja breve no embarque e desembarque" by the Hospital São Camilo (its reserved spaces there are a disabled bay
and two elderly bays inside the Zona Azul), so R8 is unchanged. The like of it the layer has, spaces a car may only stop in to load or
board, are now cut out of a side: the trucks' loading bays (Zona Azul Caminhão) and the charter buses', 678 of them, 628 sides drawn
shorter, 18.7 km. Motorcycle bays and the disabled's and elderly's are parking for someone, left as the Zona Azul's lines draw them.

**The counts** (each block's odd or even side, 5,149 before): 3,974 unchanged, 882 drawn shorter (22.5 km), 19 longer, 200 with a bus
lane's hours, 3 relabelled, 103 gone (6.2 km: a square's lines off the streets around it, a median's, lines moved to the other curb,
sides cut away), 53 added (4.9 km: lines on the curb they lie on). 5,099 sides on the map.

### Street View recheck 2

**5 agree, 8 partly, 0 disagree, 0 inconclusive** (read on 18 December 2026; imagery March 2023 to March 2025): the moved and cut
lines are on their plates' curbs (R2, N4, R7), "Siga a placa" carries the plates' own no parking hours (R4, R5, N1) and the bus lanes
hold (R3's left out, R6's on the map); the partlys are what the data doesn't place on a drawn stretch: a no parking plate (R1, R3), taxi
ranks (R5, N3), the hospital's drop-off (R8), truck bays cut about 20 m off their painted bays (R6, N2), a bike share station (N2), and
the square's curb now blank (N5). The one motorcycle bay seen inside a drawn stretch is on R1's odd curb ("MOTO", by No. 589).

Read (13 sides: the recheck's 8 and 5 the fixes changed). Links face the side, from the street; sides are as GeoSampa's lots number
them. A row agrees when the plates stand where the map draws the Zona Azul, at its hours, and nothing on the curb contradicts it.

| # | Side (block) | The map now | What to look for | The street | Imagery | |
|---|---|---|---|---|---|---|
| R1 | Rua Baltazar da Veiga, even side (Rua Jacques Felix - Avenida Santo Amaro; block 303987813-303987724) | Unchanged: Zona Azul from Rua Jacques Felix to 84 m (Mon-Fri 9-18, Sat 9-13); outside them "Siga a placa" | The "Proibido estacionar" at No. 592's west edge (67 m): still drawn 17 m past it, nothing in OpenStreetMap there to cut it | As in the first recheck: on the north curb "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-18h", "Sáb. 09-13h", "Proibido motocicleta" (near No. 552), cars along it, then at No. 592's west edge "Proibido estacionar", "2ª a 6ª 07-20h", "Sábado 07-14h", "Início" westward, the curb past it fenced for works; no motorcycle bay on this curb. Across, on the odd curb (drawn 0 to 96 m), a bay painted "MOTO" by No. 589, about 35 to 40 m from Rua Jacques Felix (Jul 2023; motorcycles in it in Feb 2024) | Feb 2024, the latest: [the no parking plate](https://www.google.com/maps/@-23.5939485,-46.6722486,3a,15y,303h,95t/data=!3m4!1e1!3m2!1szHG6bgaENxZ1pfQaa8K9Vg!2e0), [a Zona Azul plate](https://www.google.com/maps/@-23.5939963,-46.6718649,3a,75y,300h,85t/data=!3m4!1e1!3m2!1sGExfU16h4DhBlHkLVFei-w!2e0); Jul 2023: [the "MOTO" bay](https://www.google.com/maps/@-23.5939728,-46.6720454,3a,75y,200h,82t/data=!3m4!1e1!3m2!1s891g1guFXVRXKM_xNDnuNw!2e0); [the plate's stretch](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593952,-46.672394&heading=8&pitch=-5&fov=80) opens Jul 2023 | **Partly**: the side and its paid hours agree, but the stretch still runs about 17 m past the "Proibido estacionar" (Mon-Fri 7-20, Sat 7-14), which the map reads paid in its hours |
| R2 | Praça Ramos de Azevedo, the theatre's side road, even side (block 2453466171-12106413860; the lane before the steps, block 2453466163-12113811917, no longer drawn) | The night Zona Azul on the side road; nothing on the lane's curbs | The night plate on the side road ("18-02h", "Proibido demais horários"), and no Zona Azul on the lane | On the side road's theatre (even) curb, mid-way, "E", "Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários", no car by day; the same plate on its other (odd) curb, by the start of the 38 m the map draws there. On the lane before the steps, the theatre's curb has only its plain "Proibido estacionar", no bay | Apr 2024: [the side road](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.545389,-46.638324&heading=307&pitch=-5&fov=80), [its two plates](https://www.google.com/maps/@-23.5454795,-46.6383477,3a,75y,20h,88t/data=!3m4!1e1!3m2!1sP5H0mWFJGe2pC1_I4pyq-g!2e0); Jan 2024: [the lane](https://www.google.com/maps/@-23.5456395,-46.6390941,3a,75y,118h,88t/data=!3m4!1e1!3m2!1sF_R_P23USA04kCFCsZlmqA!2e0); [the lane's link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.545704,-46.639009&heading=39&pitch=-5&fov=80) opens a 2018 user photo | Agree: the night plate where the map draws it, and the lane, whose only plate is "Proibido estacionar", no longer drawn |
| R3 | Rua Coronel Xavier de Toledo, odd side (by Rua Sete de Abril; block 60641664-1477493418) | Unchanged: the night Zona Azul; GeoSampa's bus lane there (Mon-Fri 6-20, Sat 6-14) left out, as it meets the 18 to 2 | A bus lane plate on this curb, and its hours beside the night plate's | No bus lane plate on this curb; "ÔNIBUS" is painted only at the two bus stops (the gaps). The night plate ("E", "Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários") stands at the corner of Rua Sete de Abril (by the Dia shop), by No. 137 (about 24 m) and about 105 m from the corner; between the first two, on the lamp post by PagueMenos, south of No. 141 (about 15 m), a plain "Proibido estacionar", no hours | Apr 2024: [the curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.547280,-46.639643&heading=121&pitch=-5&fov=80), [the corner](https://www.google.com/maps/@-23.5472664,-46.6397078,3a,45y,95h,90t/data=!3m4!1e1!3m2!1syVBxoSJeL7fvr-qNnU-Kbw!2e0), [the plain plate](https://www.google.com/maps/@-23.5472664,-46.6397078,3a,8y,61h,94t/data=!3m4!1e1!3m2!1syVBxoSJeL7fvr-qNnU-Kbw!2e0), [No. 137](https://www.google.com/maps/@-23.5471192,-46.6395823,3a,60y,95h,92t/data=!3m4!1e1!3m2!1sgjWs1cmJ20JsUilVAfwEDg!2e0), [a stop](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546870,-46.639440&heading=45&pitch=-3&fov=70) | **Partly**: no bus lane on this curb, so leaving it out holds, and the night plates stand along the drawn stretches; but a plain "Proibido estacionar" stands inside the first stretch, about 15 m in |
| R4 | Avenida República do Líbano, odd side (Moema; block 8951165181-1393378832) | By the park: Sat, Sun and holidays 8-18, max 4 h; on weekdays "Siga a placa" (it read free) | "Proibido 2ª a 6ª 07-21h" under the plate, now the map's gray | On the east curb by Nos. 561-577: "E", "Rotativo pago, máximo 4h", "Sáb. - Dom. e Feriado 8h-18h", "Proibido 2ª a 6ª 07-21h"; no car on the east curb (a weekday) | Apr 2024: [the plate](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585640,-46.663796&heading=97&pitch=-5&fov=80), [closer](https://www.google.com/maps/@-23.5857018,-46.6638392,3a,20y,38h,95t/data=!3m4!1e1!3m2!1swOyw6kwp1zIMSRTJWYVqWQ!2e0) | Agree: Saturdays, Sundays and holidays 8 to 18, 4 hours; on weekdays the plate's prohibition is the map's "Siga a placa" |
| R5 | Rua da Mooca, even side (Rua Marina Crespi - Rua João Antônio de Oliveira; block 9834337532-458787982) | Mon-Fri 9-19, Sat 9-13; before 9 on weekdays "Siga a placa" (GeoSampa's bus lane, 6-9, is the north curb's) | "Proibido 2ª a 6ª 06-09h" by No. 2148; the taxi ranks by Nos. 2000 and 2016 (not in OpenStreetMap, still drawn) | By No. 2148, about 17 m from Rua Marina Crespi: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-19h", "Sáb. 09-13h", "Proibido 2ª a 6ª 06-09h", cars along the curb. One taxi rank, not two: "Táxi Comum", "Ponto n.º 1587", "06 vagas", its "Início" by No. 2000 (about 168 m) and its "Término" by No. 2016 (about 142 m); past its start another "E" plate, "Rotativo pago, máximo 2h" (blurred). By No. 2100 a garage's own "Proibido estacionar" on its door | Jan 2025: [No. 2148](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.555092,-46.604378&heading=186&pitch=-5&fov=80), [its plate](https://www.google.com/maps/@-23.5550989,-46.6043063,3a,60y,250h,90t/data=!3m4!1e1!3m2!1s-G_4Q0htWaKhL_caIHzHCg!2e0), [the rank's "Término"](https://www.google.com/maps/@-23.5549911,-46.6053897,3a,15y,261h,91t/data=!3m4!1e1!3m2!1sbJdCnwErkREe_cRn1SDFRg!2e0), [its "Início"](https://www.google.com/maps/@-23.5549585,-46.6057403,3a,70y,210h,90t/data=!3m4!1e1!3m2!1s-ZTvryyVjxnv42x9_iOLIg!2e0) | **Partly**: the paid hours agree and the weekday 6 to 9 is now "Siga a placa"; the taxi rank, 6 spaces, about 142 to 168 m, is still drawn as Zona Azul |
| R6 | Rua Silva Bueno, both sides (Rua Labatut - Rua Lima e Silva; block 409500879-409500906) | West (even): Mon-Fri paid 7-16, no parking 17-20 (its bus lane), Sat 7-13. East (odd): Zona Azul Mon-Fri 7-19, Sat 7-13, less a loading bay by No. 1791 | The west plate's "Proibido 2ª a 6ª 17-20h"; the east plate's 07-19h; the truck bay by No. 1791 | West (even) curb by No. 1830: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-16h", "Sáb. 7-13h", "Proibido 2ª a 6ª 17-20h", and over its lane at Rua Labatut "Só ônibus 2ª a 6ª 17-20h". East (odd) curb by No. 1831: a disabled bay and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h"; south of No. 1781 the same plate with "Proibido motocicleta". The truck bay is painted "CAMINHÃO" in front of Nos. 1785-1791, about 50 to 60 m from Rua Labatut; in front of Nos. 1755-1781, where the map cuts the side (16 to 36 m), marked bays with cars and no truck plate | Jan 2024, the latest: [west](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594631,-46.600999&heading=265&pitch=-5&fov=80); [east](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594631,-46.600999&heading=85&pitch=-5&fov=80); [the two plates](https://www.google.com/maps/@-23.5945437,-46.6010203,3a,60y,178h,90t/data=!3m4!1e1!3m2!1sppFy-UpVRRzyF9OTxHFkwQ!2e0), [the bus lane sign](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593820,-46.601110&heading=150&pitch=0&fov=60), [the truck bay](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,70y,70h,85t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0), [the cut](https://www.google.com/maps/@-23.5939812,-46.601073,3a,50y,95h,92t/data=!3m4!1e1!3m2!1sCQ-rjZBiW0QblZ4m9INWOA!2e0) | **Partly**: both curbs' hours agree, the west curb's 17 to 20 no parking too; but the east curb's cut is about 20 m north of the truck bay: the "CAMINHÃO" bay is drawn as Zona Azul, and the cut falls where cars park |
| R7 | Avenida Angélica, even side (Avenida Paulista - Rua Novo Horizonte; block 60609990-924763171) | Drawn 82 to 211 m, to the crosswalk at 214 m; the taxi rank past it not drawn | The last bay before the crosswalk, and nothing drawn over the crosswalk or the rank | On the even curb, bays with cars up to the mid-block crosswalk by No. 2466, an "E" plate by the last bays; past the crosswalk a bay painted "TÁXI", the rank; at the drawn start (82 m, No. 2600) a car at the curb | Nov 2024: [the crosswalk](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.553557,-46.662127&heading=312&pitch=-5&fov=80), [the last bays](https://www.google.com/maps/@-23.5535225,-46.6621194,3a,80y,235h,85t/data=!3m4!1e1!3m2!1sPCMt_M2t43MalyjNKhN5aA!2e0), [past the crosswalk](https://www.google.com/maps/@-23.5535225,-46.6621194,3a,75y,40h,85t/data=!3m4!1e1!3m2!1sPCMt_M2t43MalyjNKhN5aA!2e0) | Agree: the drawn stretch ends with the bays at the crosswalk; nothing drawn over it or the rank |
| R8 | Rua Tavares Bastos, odd side (Avenida Pompeia - Rua Barão do Bananal; block 145214384-461151548) | Unchanged: Zona Azul Mon-Fri 7-19, Sat 7-13 along the side (no layer has the hospital's drop-off) | Where "Seja breve no embarque e desembarque" begins and ends, to say how much of the side it takes | On the odd (southwest) curb: bays with cars from Avenida Pompeia, past No. 563, to the hospital's gate (about 50 m), where "Proibido estacionar", "Na linha amarela", "Seja breve no embarque e desembarque" begins; the yellow line runs along the Hospital São Camilo's front, no car on it, to its northwest end (about 83 m), where a taxi plate stands ("E", "Na linha branca", "Táxi Comum"); then bays and "E", a disabled bay, "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h" (about 95 m) to Rua Barão do Bananal | Apr 2024: [the hospital's curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.533510,-46.687995&heading=214&pitch=-5&fov=80), [the yellow line](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,60y,150h,88t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0), [the plate past it](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,80y,265h,85t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0) | **Partly**: the Zona Azul and its hours agree at both ends, but the drop-off takes about 33 m of the 113 m side (about 50 to 83 m), drawn as Zona Azul |
| N1 | Avenida Jabaquara, odd side (Rua Professor Aprígio Gonzaga - Rua Ibituruna; block 246651697-467923562) | A bus lane side: no parking Mon-Fri 6-9 (its lane, northwest), then paid 9-19; Sat 7-13 | "Proibido 2ª a 6ª 06-09h" or "Só ônibus 06-09h" on this curb, and the Zona Azul plate's 09-19h | On the east (odd) curb of the northbound carriageway by No. 2207, about 120 m from Rua Professor Aprígio Gonzaga: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-19h", "Sáb. 07-13h", "Proibido 2ª a 6ª 06-09h" (the last line blurred); no car on the curb | Mar 2025: [the plate](https://www.google.com/maps/@-23.6232923,-46.6402049,3a,15y,34.5h,91.5t/data=!3m4!1e1!3m2!1s7m7hUfp-Lo6GOq0ODJCP0g!2e0); [the curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.623447,-46.640234&heading=101&pitch=-5&fov=80) opens a user's photo (Feb 2024) | Agree: no parking 6 to 9 on weekdays, then paid 9 to 19; Saturdays 7 to 13 |
| N2 | Rua Joaquim Floriano, odd side (Rua Manuel Guedes - Rua Clodomiro Amazonas; block 3316840662-3316840661) | A cut side: Zona Azul 0 to 39 m and 59 to 104 m, a loading bay (2 truck spaces, GeoSampa) between | The truck bay's plate, and Zona Azul plates either side of it | On the odd (south) curb from Rua Manuel Guedes: about 20 m in, "E", "Na linha branca", a truck, "Caminhão, caminhonete, veíc. misto", "Rotativo pago, máximo 1h", "2ª a 6ª 07-19h", "Sáb. 07-13h" (a Zona Azul for trucks), its bay painted "CAMINHÃO" in front of Smart Fit (No. 927), about 20 to 40 m; past it cars in bays and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta"; by a building site's fence, a disabled bay's plate (about 63 m), then a bike share station (Bike Itaú) in the parking lane, about 63 to 85 m | Apr 2024, the latest: [the bay](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585805,-46.679103&heading=163&pitch=-5&fov=80), [the truck plate](https://www.google.com/maps/@-23.5856928,-46.6787375,3a,15y,229.3h,92t/data=!3m4!1e1!3m2!1suVR07Na4GiJHxQfwoimtyQ!2e0), [its bay](https://www.google.com/maps/@-23.5857429,-46.6789244,3a,75y,165h,90t/data=!3m4!1e1!3m2!1svhzeH7Aucfy5FwZQWsdpjA!2e0), [the bike station](https://www.google.com/maps/@-23.5858835,-46.6794497,3a,75y,95h,87t/data=!3m4!1e1!3m2!1sEvRGLd3a4TkwX2GCTqrE8w!2e0) | **Partly**: the hours agree; but the cut is about 20 m west of the truck bay, which is drawn as cars' Zona Azul, and the second stretch's 63 to 85 m is a bike share station |
| N3 | Rua Lisboa, even side (Rua Artur de Azevedo - Praça Benedito Calixto; block 315638219-142788284) | A cut side: drawn 45 to 216 m, a taxi rank (OpenStreetMap, 2 spaces) at 216 to 228 m and the line's last 3 m not drawn | The rank's plate, and where the Zona Azul ends before it | On the even (northeast) curb by Praça Benedito Calixto, a taxi rank, its booth ("Fone: 3891-0456") and four or more taxis from about 15 m before the drawn end (216 m) to the corner; its plate hidden by the trees; cars along the rest of the side, no Zona Azul plate read | Mar 2023, the latest: [the rank](https://www.google.com/maps/@-23.5592336,-46.6799055,3a,75y,125h,85t/data=!3m4!1e1!3m2!1scKLgoFBUgBiD0GjuNRcl2A!2e0), [toward the corner](https://www.google.com/maps/@-23.559459,-46.6797459,3a,15y,338h,91t/data=!3m4!1e1!3m2!1sSE6kUOx5z9taNIjfo3AIMg!2e0); [the link](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559190,-46.679955&heading=57&pitch=-5&fov=80) opens a user's photo inside a bar (Dec 2016) | **Partly**: the rank is longer than OpenStreetMap's 2 spaces, so the drawn stretch's last 15 m or so are taxis'; no Zona Azul plate read to check the hours |
| N4 | Rua Constantino de Sousa, odd side (Rua João de Sousa Dias - Rua Vieira de Morais; block 305196259-305196293) | A moved line: Zona Azul Mon-Fri 7-19, Sat 7-13 where the City's second even line lies (before, left out) | A Zona Azul plate on this curb | On the odd (southeast) curb by No. 905, about 56 m from Rua João de Sousa Dias: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta" | Dec 2024: [the curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.619647,-46.675764&heading=130&pitch=-5&fov=80), [the plate](https://www.google.com/maps/@-23.6196659,-46.6757565,3a,80y,130h,85t/data=!3m4!1e1!3m2!1sXwxu33vw_iWssPLTg3JPig!2e0) | Agree: the Zona Azul is on the curb where the City's second even line lies, at the map's hours |
| N5 | Rua Alagoas by Praça Buenos Aires (Avenida Angélica - Rua Bahia; block 4503512770-7288145231) | A moved line: no longer drawn (the City's lines are the square's, "PC BUENOS AIRES (AV ANGELICA ATE R BAHIA)"; before, both curbs by the square's parity) | Which curb holds the Zona Azul, the square's or the houses', to decide whether a square's lines may go on the street that fronts it, on the side they lie | The square's (northeast) curb: "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta" by the square's fence, cars and a taxi along it. The houses' curb (Nos. 487-505): no Zona Azul plate; a bay painted "CAMINHÃO" by the Dia market (No. 487) and bays with corner marks | Dec 2023: [one curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546098,-46.659023&heading=205&pitch=-5&fov=80); [the other](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546098,-46.659023&heading=25&pitch=-5&fov=80); [the square's plate](https://www.google.com/maps/@-23.546112,-46.6589821,3a,50y,345h,90t/data=!3m4!1e1!3m2!1s17L-1A6tks4p_Zy_lGd0_w!2e0), [the houses' curb](https://www.google.com/maps/@-23.546112,-46.6589821,3a,30y,135h,90t/data=!3m4!1e1!3m2!1s17L-1A6tks4p_Zy_lGd0_w!2e0) | **Partly**: the Zona Azul is the square's curb's, so a square's lines may go on the street that fronts it, on the square's side; the houses' curb is rightly blank, but so is the square's |

### What the second recheck found, and the fixes

**The bays, placed by their address** (R6, N2). GeoSampa's points for its reserved spaces (`vaga_especial`) lie about 20 m off their
bays: Rua Silva Bueno's "CAMINHÃO" bay is painted in front of Nos. 1785-1791 (about 50 to 60 m), its point cut the side at 16 to 36 m;
Rua Joaquim Floriano's at about 20 to 40 m, its point's cut at 39 to 59 m. Each bay has an address ("R SILVA BUENO 1791"; in the
complement where the address has none: "OPOSTO 834", "Nº 650"), and GeoSampa's lots carry their door numbers. A bay now goes where its
number's lot fronts the curb (`lotFront`: the stretch of the block its front faces; a building's lots of one number as one), its spaces
about the middle of that front, on the lot's curb, or across the street for "OP" and "OPOSTO". Where no lot carries its number, it goes
where the number falls between its street's lots of its parity (São Paulo numbers its doors by metres along a street, the numeração
métrica; 10 numbers at most past the nearest lot: `doorT`). Where its number fronts more than one curb or block, its point decides,
within 10 m of one of them on its block; else, and where its address has no number ("PROX R ESTADOS UNIDOS") or no lot of its street is
near, it is left out, never guessed: 703 of them. Of the 3,279 bays a car may not park in (trucks', charter buses', motorcycles'), 2,576
are placed (1,920 by their own lot, 655 between their neighbours', 1 by their point). **How far they moved**: of the 669 loading bays
both ways place on a curb, 629 stay on their block, moved a median 10.6 m along it (a quarter 19.1 m or more, a tenth 27.7 m or more;
330 moved 10 m or more, 140 20 m or more), 13 to the other curb; 40 go to another block. The motorcycle bays' points are as far off: a
median 10.4 m (1,889 compared, 421 20 m or more). Rua Silva Bueno's truck bay (No. 1791, 2 spaces) now cuts the east curb at 51 to 71 m,
Rua Joaquim Floriano's (No. 931, between Nos. 929 and 941) at 23 to 43 m, both where Street View found them.

**Motorcycle bays** (R1's "MOTO" by No. 589). GeoSampa lists 2,451, nearly all outside the Zona Azul by its own field (`in_rotativo`)
though many lie along its curbs, as Street View found R1's. They are cut out of a side as the loading bays are, placed by their address,
a metre a motorcycle and CET's shortest motorcycle bay, 3,15 m, at least (MSU vol. 5, Sinalização Horizontal, rev. 04, 5.4.8: « o
comprimento mínimo deve ser de 3,15m; em áreas de estacionamento rotativo pago, o comprimento recomendado é de 5,0m »). R1's (No. 589, 6
spaces, its lot fronting 12 to 65 m) now cuts the odd curb at 35 to 41 m. Citywide 1,723 motorcycle bays cut a drawn stretch, 1,487
sides drawn shorter, 16.6 km.

**Bike share stations and taxi ranks** (N2, R5, N3). OpenStreetMap's bike share stations (`amenity=bicycle_rental`, nodes and ways: 330,
11 of them also marked disused and left out, 279 on a curb, 2 m or more off the line, within 20 m of a Zona Azul block) cut the curb
they sit along as its taxi ranks do: a way's own stretch, a node's docks a metre each (15 without a capacity). N2's Bike Itaú station is
OpenStreetMap's "Clodomiro Amazonas", a node with no capacity, so its cut is 15 m about it, 73 to 88 m; Street View found it at about 63
to 85 m, so its first 10 m stay drawn. GeoSampa's own bike bays (type BK, 116: the stations in the parking lane) were read too, but
their addresses place them a median 13 m from OpenStreetMap's station on the same curb (17 of 39 within 10 m; N2's, "R JOAQUIM FLORIANO
951", 32 m), so they are left out. GeoSampa has no layer of taxi ranks (its 491 WFS layers read on 19 December 2026; its WMS is off):
OpenStreetMap's ranks only, as before. R5's rank ("Ponto n.º 1587", 6 spaces) is in neither, so it is still drawn; N3's is
OpenStreetMap's node with no capacity, 2 spaces, about 15 m shorter than the taxis Street View found.

**A square's lines** (N5). Praça Buenos Aires's Zona Azul plate stands on the square's own curb of Rua Alagoas, so a square's lines go
back on the street that fronts the square, on the square's side only: a line whose own street isn't near it in OpenStreetMap, whose name
is a square's or a park's in the City's registers (GeoSampa's Cadastro de Praças e Largos, 3,830, and its parks, 376: Praça Buenos Aires
is its Parque Buenos Aires) within 40 m, goes on the nearest named street within 10 m (not in a tunnel), on the side its outline lies
(80% of it), never by parity; a piece lying 2 m or more on the other curb is left out, and a median's line. Back on the street that
fronts their square: 21 lines of 13 squares, 1.8 km of pieces (Praça Buenos Aires's on Rua Alagoas, its square's even curb, Rua Bahia
and Rua Piauí; Praça Professor Rossini Tavares de Lima's on Avenida Sagres; Praça Túlio Fontoura's on Rua Abílio Soares); 44 stay out,
as above. Rua Alagoas's square curb (N5) is now drawn 0 to 189 m from Avenida Angélica, Monday to Friday 7 to 19, Saturday 7 to 13; the
houses' curb stays blank.

**A line's stretch ending at a door** (R1). Rua Baltazar da Veiga's even line is "DO N 592 ATE R JACQUES FELIX", and No. 592's lot
fronts the curb from 33 to 67 m, its west edge where the plate "Proibido estacionar … Início" stands; the line ran to 84 m. A line whose
stretch ends at a door now ends at that door's lot, its far edge from the stretch's other end (the street the stretch names at one of
its block's ends, or the other door's lot), where it runs 5 to 20 m past it and less than half its length, the lot along the line, and a
stretch stops there rather than run on to the corner. 37 lines end at their door now, 0.4 km: R1's even side ends at 67 m, No. 592's
west edge. At 46 doors the City's line already ends within 5 m of its lot's far edge. The 28 lines that run further past their door (20
to 111 m: Rua São Vicente de Paulo's two run about 100 m past Nos. 401 and 416) are left as drawn: the line and its own place disagree
by more than a few spaces there, and nothing yet says which is right (a question for CET, below).

**Known gaps** (no layer has them: the plate and "Siga a placa" carry them). R3, Rua Coronel Xavier de Toledo's odd side: a plain
"Proibido estacionar", no hours, on the lamp post south of No. 141, about 15 m into the first stretch. R8, Rua Tavares Bastos's odd
side: the Hospital São Camilo's yellow drop-off line ("Proibido estacionar", "Na linha amarela", "Seja breve no embarque e desembarque")
from about 50 to 83 m: GeoSampa's `vaga_especial` names no boarding and drop-off space. Both stay drawn as Zona Azul in its hours;
outside them the map already says "Siga a placa". With them, R5's taxi rank (above).

**The counts** (each block's odd or even side, 5,099 before): 3,401 unchanged, 1,443 drawn shorter (18.0 km), 234 longer (3.7 km: a
loading bay's cut moved off them, or a bay its address no longer places), 21 gone (0.6 km), 37 added (2.3 km, most of them a square's
curb). 5,115 sides on the map, 3,504 blocks (7,079 with the pieces of cut blocks).

### Street View recheck 3

The 8 partly sides of the second recheck, as the map now draws them (built 19 December 2026), read on 19 December 2026. Links face the side,
from the street, at each drawn stretch's middle; metres from the block's first named end. A row agrees when the plates stand where the
map draws the Zona Azul, at its hours, and what the map cuts out (a bay, a station) is where the stretch breaks.

**0 agree, 4 known gap, 4 partly, 0 disagree, 0 inconclusive** (read on 19 December 2026; imagery March 2023 to January 2025, the latest at each side: R1 Feb 2024, R3 Apr 2024, R5 Jan 2025, R6 Jan 2024, R8 Apr 2024, N2 Apr 2024, N3 Mar 2023, N5 Dec 2023): the four known gaps hold as described (R3, R5, R8, N3) and the moved cuts land on their bays (R1's motorcycle bay, N2's truck bay at its plate, R6's truck bay inside its cut); the partlys are what the data still doesn't place: R1's odd curb opens with No. 589's drop-off forecourt (0 to about 34 m, "Proibido estacionar … Término" at its end), R6's truck cut runs about 10 m past the painted bay and its west curb holds a bus stop (about 60 to 65 m), N2's bike station starts about 10 m before its cut, and N5's square curb has a plain "Proibido estacionar" over its first 21 m and a taxi rank (3 spaces) over its last 15 m.

| # | Side (block) | The map now | What to look for | Links | |
|---|---|---|---|---|---|
| R1 | Rua Baltazar da Veiga, both sides (Rua Jacques Felix - Avenida Santo Amaro; block 303987813-303987724) | Even (north): Zona Azul from Rua Jacques Felix to 67 m, No. 592's west edge, Mon-Fri 9-18, Sat 9-13; nothing past it (it ran to 84 m). Odd (south): 0 to 35 m and 41 to 96 m, the motorcycle bay by No. 589 cut out | The even stretch ending at the "Proibido estacionar … Início" plate; the odd curb's "MOTO" bay in the 35 to 41 m gap | [even](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594004,-46.671991&heading=8&pitch=-5&fov=80), [odd, to the bay](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594023,-46.671838&heading=188&pitch=-5&fov=80), [odd, past it](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593960,-46.672335&heading=188&pitch=-5&fov=80); Feb 2024: [the no parking plate](https://www.google.com/maps/@-23.5939485,-46.6722486,3a,15y,303h,95t/data=!3m4!1e1!3m2!1szHG6bgaENxZ1pfQaa8K9Vg!2e0); Jul 2023: [the "MOTO" bay](https://www.google.com/maps/@-23.5939728,-46.6720454,3a,75y,200h,82t/data=!3m4!1e1!3m2!1s891g1guFXVRXKM_xNDnuNw!2e0) | Even (north) curb: by No. 552, about 32 m, "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-18h", "Sáb. 09-13h", "Proibido motocicleta", cars in bays west of it (a disabled bay's "E" plate, same hours, at the Rua Jacques Felix corner); at No. 592's west edge, about 65 m, "Proibido estacionar", "2ª a 6ª 07-20h", "Sábado 07-14h", "Início ↑", the curb beyond fenced for works to Avenida Santo Amaro. Odd (south) curb: from the corner, No. 589's ("Saint Charles Residence Service") forecourt, a recessed, hatched drop-off with the building's two gates and planters and no curb to park at, to a plain "Proibido estacionar", "Término ↓", at its west end, about 34 m; then motorcycles at the curb, about 34 to 41 m (Jul 2023's "MOTO" paint under them), an "E" plate at the bay's west end; then cars' bays and "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-18h", "Sáb. 09-13h", "Proibido motocicleta" at about 45 m and again by No. 609 (about 67 m), cars to the Santo Amaro corner. Feb 2024, the latest (the three given links open Jul 2023; switched): [the even plate](https://www.google.com/maps/@-23.5939808,-46.6719809,3a,75y,329h,85t/data=!3m4!1e1!3m2!1sQCSfBodp-Y-Ulqc-Flckig!2e0), [the no parking plate](https://www.google.com/maps/@-23.5939485,-46.6722486,3a,15y,303h,95t/data=!3m4!1e1!3m2!1szHG6bgaENxZ1pfQaa8K9Vg!2e0), [the forecourt and its "Término"](https://www.google.com/maps/@-23.5939963,-46.6718649,3a,30y,240h,88t/data=!3m4!1e1!3m2!1sGExfU16h4DhBlHkLVFei-w!2e0), [the forecourt from across](https://www.google.com/maps/@-23.5939808,-46.6719809,3a,40y,205h,85t/data=!3m4!1e1!3m2!1sQCSfBodp-Y-Ulqc-Flckig!2e0), [from the corner](https://www.google.com/maps/@-23.5940153,-46.6717216,3a,20y,241h,88t/data=!3m4!1e1!3m2!1sHqDc9wM_uNjs2Df3NfAyfQ!2e0), [the motorcycles](https://www.google.com/maps/@-23.5939736,-46.6720443,3a,50y,160h,80t/data=!3m4!1e1!3m2!1sR-3X1-OeEMk9CVDbTDMlmg!2e0), [the cars' plate past them](https://www.google.com/maps/@-23.5939736,-46.6720443,3a,30y,222h,88t/data=!3m4!1e1!3m2!1sR-3X1-OeEMk9CVDbTDMlmg!2e0). **Partly**: the even curb agrees (its stretch now ends at the "Início" plate), and the odd curb's bay is cut where the motorcycles stand (about 34 to 41 m against 35 to 41); but the odd curb's first stretch, 0 to 35 m, is No. 589's drop-off forecourt with a plain "Proibido estacionar" ending at about 34 m: about 35 m drawn where no car parks |
| R3 | Rua Coronel Xavier de Toledo, odd side (by Rua Sete de Abril; block 60641664-1477493418) | Unchanged: the night Zona Azul at 20 to 60, 84 to 100 and 131 to 161 m from Rua Sete de Abril | The plain "Proibido estacionar" about 15 m into the first stretch: still drawn, a known gap (no layer has it; outside 18 to 2 the map says no parking anyway) | [first](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.547124,-46.639541&heading=118&pitch=-5&fov=80), [second](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546716,-46.639302&heading=118&pitch=-5&fov=80), [third](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546286,-46.639049&heading=118&pitch=-5&fov=80) | As the second recheck: the night plate ("E", "Rotativo pago, máximo 4h", "18-02h", "Proibido demais horários") by the Dia (No. 137) at the Rua Sete de Abril end and by Dana Bijoux (about 40 m); between them, on PagueMenos's lamp post, the plain "Proibido estacionar", no hours, about 10 to 15 m into the first stretch; the gaps are the bus stops (people queuing at the curb at 60 to 84 m; a bus at the curb and a shelter at 100 to 131 m); the third stretch, 131 to 161 m, a plain curb with no car by day (the Zona Azul is 18 to 2) and no plate read, as before; no bus lane plate on this curb, "ÔNIBUS" painted only in the lanes. Apr 2024, the latest: [first](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.547124,-46.639541&heading=118&pitch=-5&fov=80), [second](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546716,-46.639302&heading=118&pitch=-5&fov=80), [third](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546286,-46.639049&heading=118&pitch=-5&fov=80) (the given links); [the Dia plate](https://www.google.com/maps/@-23.5472664,-46.6397078,3a,45y,95h,90t/data=!3m4!1e1!3m2!1syVBxoSJeL7fvr-qNnU-Kbw!2e0), [the plain plate](https://www.google.com/maps/@-23.5472664,-46.6397078,3a,8y,61h,94t/data=!3m4!1e1!3m2!1syVBxoSJeL7fvr-qNnU-Kbw!2e0), [Dana Bijoux's](https://www.google.com/maps/@-23.5471192,-46.6395823,3a,60y,95h,92t/data=!3m4!1e1!3m2!1sgjWs1cmJ20JsUilVAfwEDg!2e0), [the stop at 60 to 84 m](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546716,-46.639302&heading=200&pitch=-3&fov=60), [the bus at 100 to 131 m](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546716,-46.639302&heading=25&pitch=-3&fov=60), [the third stretch](https://www.google.com/maps/@-23.5462871,-46.6390333,3a,30y,196h,88t/data=!3m4!1e1!3m2!1stc-t-LOaTDU7pwj60I4AIg!2e0). **Known gap**: the night plates stand along the drawn stretches and the stops in the gaps; the plain "Proibido estacionar" is still inside the first stretch, about 10 to 15 m in |
| R5 | Rua da Mooca, even side (Rua Marina Crespi - Rua João Antônio de Oliveira; block 9834337532-458787982) | Unchanged: 0 to 196 m, Mon-Fri 9-19, Sat 9-13, before 9 on weekdays "Siga a placa" | The taxi rank, "Ponto n.º 1587", 6 spaces, about 142 to 168 m: still drawn, a known gap (in neither OpenStreetMap nor GeoSampa) | [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.555018,-46.605166&heading=186&pitch=-5&fov=80); Jan 2025: [the rank's "Término"](https://www.google.com/maps/@-23.5549911,-46.6053897,3a,15y,261h,91t/data=!3m4!1e1!3m2!1sbJdCnwErkREe_cRn1SDFRg!2e0) | As the second recheck: by No. 2148, about 10 to 17 m from Rua Marina Crespi, "E", "Rotativo pago, máximo 2h", "2ª a 6ª 09-19h", "Sáb. 09-13h", "Proibido 2ª a 6ª 06-09h", cars along the curb (a motorcycle among them by Center Mooca, about 100 m, no bay painted); the taxi rank "Táxi Comum", "Ponto n.º 1587", "06 vagas", its "Término" by No. 2047 (about 142 m) and its "Início" by No. 2002 (about 168 m), an "E" Zona Azul plate just past the "Início"; cars to the Rua João Antônio de Oliveira corner (about 190 m); the Marina Crespi corner a crosswalk and a kiosk. Jan 2025, the latest: [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.555018,-46.605166&heading=186&pitch=-5&fov=80), [No. 2148's plate](https://www.google.com/maps/@-23.5550989,-46.6043063,3a,60y,250h,90t/data=!3m4!1e1!3m2!1s-G_4Q0htWaKhL_caIHzHCg!2e0), [the Marina Crespi corner](https://www.google.com/maps/@-23.5550989,-46.6043063,3a,70y,140h,88t/data=!3m4!1e1!3m2!1s-G_4Q0htWaKhL_caIHzHCg!2e0), [the rank's "Término"](https://www.google.com/maps/@-23.5549911,-46.6053897,3a,15y,261h,91t/data=!3m4!1e1!3m2!1sbJdCnwErkREe_cRn1SDFRg!2e0), [its "Início"](https://www.google.com/maps/@-23.5549585,-46.6057403,3a,70y,210h,90t/data=!3m4!1e1!3m2!1s-ZTvryyVjxnv42x9_iOLIg!2e0), [the west end](https://www.google.com/maps/@-23.5549248,-46.6060631,3a,75y,215h,85t/data=!3m4!1e1!3m2!1sPzkQSpjAYvPiTQe37BYxrw!2e0). **Known gap**: the hours agree; the taxi rank, 6 spaces, about 142 to 168 m, is still drawn |
| R6 | Rua Silva Bueno, both sides (Rua Labatut - Rua Lima e Silva; block 409500879-409500906) | East (odd): 0 to 51 m and 71 to 118 m, Mon-Fri 7-19, Sat 7-13, the truck bay (No. 1791, 2 spaces) cut at 51 to 71 m (its point cut 16 to 36 m). West (even): unchanged, all of it, paid 7 to 16, no parking 17 to 20, Sat 7-13 | The "CAMINHÃO" bay, painted at about 50 to 60 m, inside the cut; cars' bays from 60 to 71 m (the cut gives a truck space 10 m) | [east, to the bay](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593981,-46.601059&heading=85&pitch=-5&fov=80), [east, past it](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594601,-46.601002&heading=85&pitch=-5&fov=80), [west](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594283,-46.601033&heading=265&pitch=-5&fov=80); Jan 2024: [the truck bay](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,70y,70h,85t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0) | East (odd) curb: cars in marked bays from Rua Labatut (New Line do Brasil, Decor, Nos. 1755-1781); just north of Dentz (No. 1785), about 50 m, "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta"; "CAMINHÃO" painted in front of Dentz, its bay about 51 to 58 m (a solid line and a motorcycle at its south end), no truck plate seen; south of it marked bays, empty in Jan 2024, past Lara Real (No. 1791) to the cars further on (about 60 m onward); by Alibi (No. 1831), near Rua Lima e Silva, a disabled bay and the "E" plate (07-19, 07-13). West (even) curb: no bay lines and no car parked (Jan 2024); a bus stop post (bus and wheelchair signs, a timetable) with its tactile strip at the curb by GiOlaser, about 60 to 65 m, no stop box painted; by No. 1830 (about 95 m) the "E", "2ª a 6ª 07-16h", "Sáb. 7-13h", "Proibido 2ª a 6ª 17-20h". Jan 2024, the latest: [east, to the bay](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593981,-46.601059&heading=85&pitch=-5&fov=80), [the plate north of the bay](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.593981,-46.601059&heading=147&pitch=2&fov=20), [the truck bay](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,70y,70h,85t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0), [its lines](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,90y,95h,80t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0), [south of it](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,60y,145h,82t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0), [east at 98 m](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594631,-46.600999&heading=85&pitch=-5&fov=80), [the two plates](https://www.google.com/maps/@-23.5945437,-46.6010203,3a,60y,178h,90t/data=!3m4!1e1!3m2!1sppFy-UpVRRzyF9OTxHFkwQ!2e0), [the west curb's bus stop](https://www.google.com/maps/@-23.5942629,-46.6010461,3a,50y,232h,85t/data=!3m4!1e1!3m2!1slt1xkKAx4WpaSPd0O_kYlA!2e0), [west from 88 m](https://www.google.com/maps/@-23.5945437,-46.6010203,3a,60y,322h,88t/data=!3m4!1e1!3m2!1sppFy-UpVRRzyF9OTxHFkwQ!2e0); the given [east, past it](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.594601,-46.601002&heading=85&pitch=-5&fov=80) link opens a user's photo (Nov 2017). **Partly**: both curbs' hours agree and the cut now covers the "CAMINHÃO" bay; but the bay as painted ends at about 58 to 60 m, so the cut runs about 10 m past it over cars' bays (60 to 71 m); and the west curb has a bus stop at about 60 to 65 m, still drawn |
| R8 | Rua Tavares Bastos, odd side (Avenida Pompeia - Rua Barão do Bananal; block 145214384-461151548) | Unchanged: 0 to 113 m, Mon-Fri 7-19, Sat 7-13 | The hospital's yellow line ("Na linha amarela", "Seja breve no embarque e desembarque") at about 50 to 83 m: still drawn, a known gap | [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.533477,-46.688049&heading=213&pitch=-5&fov=80); Apr 2024: [the yellow line](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,60y,150h,88t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0) | As the second recheck: on the odd curb from Avenida Pompeia bays with cars (a newsstand on the sidewalk) and, by No. 547 (about 25 m), "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta"; the yellow curb along the Hospital São Camilo's front from its gate (about 50 m), no car on it, to the planted bed before its exit drive (about 83 m), where the plate "E", "Na linha branca", a car pictogram, two lines unread at this distance (the second recheck: "Táxi Comum") stands by the hospital's post; the exit drive (chains, chevrons) to about 88 m; then a car parked, a disabled bay and the "E", 07-19, 07-13 plate at about 95 m, to Rua Barão do Bananal. Apr 2024, the latest: [No. 547's plate](https://www.google.com/maps/@-23.533606,-46.6878321,3a,80y,213h,85t/data=!3m4!1e1!3m2!1snUt7UOh9kSCb7Ih25xlTKA!2e0), [along the curb to the hospital](https://www.google.com/maps/@-23.533606,-46.6878321,3a,55y,290h,87t/data=!3m4!1e1!3m2!1snUt7UOh9kSCb7Ih25xlTKA!2e0), [the yellow line](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,60y,150h,88t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0), [its end and the plate](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,8y,146h,90t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0), [the exit drive](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,30y,170h,87t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0), [the plate past it](https://www.google.com/maps/@-23.5332935,-46.6883399,3a,45y,262h,88t/data=!3m4!1e1!3m2!1sDBIbRk9pnVHWHmxeH_KcSg!2e0); the given [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.533477,-46.688049&heading=213&pitch=-5&fov=80) link opens a user's photo. **Known gap**: the Zona Azul and its hours agree at both ends; the hospital's drop-off, about 50 to 83 m (its taxi plate at the end, the exit drive to about 88 m), is still drawn |
| N2 | Rua Joaquim Floriano, odd side (Rua Manuel Guedes - Rua Clodomiro Amazonas; block 3316840662-3316840661) | 0 to 23 m, 43 to 73 m and 88 to 104 m, Mon-Fri 7-19, Sat 7-13: the truck bay (No. 931, between Nos. 929 and 941) cut at 23 to 43 m (its point cut 39 to 59 m), the Bike Itaú station (OpenStreetMap's "Clodomiro Amazonas", no capacity) at 73 to 88 m | The "CAMINHÃO" bay, about 20 to 40 m, inside the first cut; the station, about 63 to 85 m: its first 10 m still drawn | [first](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585709,-46.678749&heading=164&pitch=-5&fov=80), [second](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585828,-46.679186&heading=163&pitch=-5&fov=80), [third](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585926,-46.679546&heading=166&pitch=-5&fov=80); Apr 2024: [the bike station](https://www.google.com/maps/@-23.5858835,-46.6794497,3a,75y,95h,87t/data=!3m4!1e1!3m2!1sEvRGLd3a4TkwX2GCTqrE8w!2e0) | From Rua Manuel Guedes: cars in bays (a pickup, an HB20) to about 20 m; the truck plate at about 23 m ("E", "Na linha branca", a truck, "Caminhão, caminhonete, veíc. misto", "Rotativo pago, máximo 1h", "2ª a 6ª 07-19h", "Sáb. 07-13h"), "CAMINHÃO" painted in front of Smart Fit (No. 927), cars parked in it (about 23 to 40 m); past it the cars' "E" plate ("Rotativo pago, máximo 2h", 07-19, 07-13, "Proibido motocicleta") and cars in bays along the building site's fence (about 43 to 62 m); the Bike Itaú station in the parking lane from about 62 m (its east posts seen from 58 m) to about 83 m (its west end seen from 86 m); then a hatched box between two bollards with a scooter in it (about 83 to 86 m) and a disabled bay (about 86 to 91 m); the corner building's curb to Rua Clodomiro Amazonas, no parking plate ("Só atravesse no verde" only). Apr 2024, the latest: [first](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585709,-46.678749&heading=164&pitch=-5&fov=80), [second](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585828,-46.679186&heading=163&pitch=-5&fov=80), [third](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585926,-46.679546&heading=166&pitch=-5&fov=80) (the given links); [the truck plate](https://www.google.com/maps/@-23.5856928,-46.6787375,3a,15y,229.3h,92t/data=!3m4!1e1!3m2!1suVR07Na4GiJHxQfwoimtyQ!2e0), [its bay](https://www.google.com/maps/@-23.5857429,-46.6789244,3a,75y,165h,90t/data=!3m4!1e1!3m2!1svhzeH7Aucfy5FwZQWsdpjA!2e0), [the station's east end](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.585828,-46.679186&heading=222&pitch=-3&fov=60), [the station](https://www.google.com/maps/@-23.5858835,-46.6794497,3a,75y,95h,87t/data=!3m4!1e1!3m2!1sEvRGLd3a4TkwX2GCTqrE8w!2e0), [its west end](https://www.google.com/maps/@-23.5858835,-46.6794497,3a,50y,125h,85t/data=!3m4!1e1!3m2!1sEvRGLd3a4TkwX2GCTqrE8w!2e0), [the corner and the disabled bay](https://www.google.com/maps/@-23.5858835,-46.6794497,3a,70y,215h,85t/data=!3m4!1e1!3m2!1sEvRGLd3a4TkwX2GCTqrE8w!2e0). **Partly**: the hours agree and the truck bay's cut now starts at its plate (23 m) and covers the paint; but the station starts at about 62 m, 10 m before its cut (73 m), so about 10 m of it is still drawn, and the cut runs about 5 m past its end over the bollards' box and the disabled bay |
| N3 | Rua Lisboa, even side (Rua Artur de Azevedo - Praça Benedito Calixto; block 315638219-142788284) | Unchanged: 45 to 216 m, the taxi rank (OpenStreetMap's "Ponto de Táxi 2636", no capacity: 2 spaces) at 216 to 228 m | The taxis from about 201 m: about 15 m of the rank still drawn, a known gap | [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559881,-46.679465&heading=57&pitch=-5&fov=80); Mar 2023: [the rank](https://www.google.com/maps/@-23.5592336,-46.6799055,3a,75y,125h,85t/data=!3m4!1e1!3m2!1scKLgoFBUgBiD0GjuNRcl2A!2e0) | On the even curb cars along the side and two Zona Azul plates (the second recheck read none): at about 50 m, past the Pet Shop's drive ("E", "Rotativo pago, máximo 2h", its hours in shade, unread), and by No. 550 (about 190 m): "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta"; a scooter at the curb among the cars by No. 509 (about 130 m), no bay; the taxi rank by Praça Benedito Calixto: its booth ("Fone: 3891-0456") and taxis from about 200 m to the crosswalk at the corner (about 220 m), a private car between them; the undrawn 0 to 45 m: a house's garage and a car at the curb near Rua Artur de Azevedo, no plate seen. Mar 2023, the latest: [the side](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559881,-46.679465&heading=57&pitch=-5&fov=80) (opens by No. 509), [No. 550's plate](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559433,-46.679783&heading=18&pitch=3&fov=12), [the curb at 190 m](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.559433,-46.679783&heading=20&pitch=-3&fov=70), [the plate at 50 m](https://www.google.com/maps/@-23.5605574,-46.6790012,3a,12y,356h,92t/data=!3m4!1e1!3m2!1s5OK_jN3386jCuTbCOPZUHw!2e0), [the curb at 80 m](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.560262,-46.679195&heading=57&pitch=-5&fov=80), [the rank](https://www.google.com/maps/@-23.5592336,-46.6799055,3a,75y,125h,85t/data=!3m4!1e1!3m2!1scKLgoFBUgBiD0GjuNRcl2A!2e0), [toward the corner](https://www.google.com/maps/@-23.5592336,-46.6799055,3a,70y,320h,85t/data=!3m4!1e1!3m2!1scKLgoFBUgBiD0GjuNRcl2A!2e0), [the undrawn start](https://www.google.com/maps/@-23.5605574,-46.6790012,3a,70y,135h,85t/data=!3m4!1e1!3m2!1s5OK_jN3386jCuTbCOPZUHw!2e0). **Known gap**: Zona Azul plates stand along the drawn stretch, Monday to Friday 7 to 19 and Saturday 7 to 13; the taxis take its last 15 m or so, about 200 to 216 m |
| N5 | Rua Alagoas by Praça Buenos Aires (Avenida Angélica - Rua Bahia; block 4503512770-7288145231) | The square's (northeast, even) curb: Zona Azul 0 to 189 m from Avenida Angélica, Mon-Fri 7-19, Sat 7-13 (Praça Buenos Aires's lines); the houses' curb (Nos. 487-505) blank | The plate by the square's fence along the drawn stretch; nothing on the houses' curb | [the square's curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546139,-46.658930&heading=25&pitch=-5&fov=80); Dec 2023: [its plate](https://www.google.com/maps/@-23.546112,-46.6589821,3a,50y,345h,90t/data=!3m4!1e1!3m2!1s17L-1A6tks4p_Zy_lGd0_w!2e0) | On the square's (northeast) curb: the "E", "Rotativo pago, máximo 2h", "2ª a 6ª 07-19h", "Sáb. 07-13h", "Proibido motocicleta" by the square's fence at about 93 m, cars (and a taxi) along it; but at the Avenida Angélica end a plain "Proibido estacionar", "Término ↓", on the square's curb by the big tree at about 21 m, the stretch behind it to the corner (a fruit stand, the crosswalk) its no-parking, a box truck parked just past it; and at the Rua Bahia end a taxi rank: "TAXI" painted in the lane, a green drivers' booth, a taxi in it, its plate "E", "Na linha branca", "Táxi comum", "Ponto n.º 2743" (read at a distance), "03 vagas", about 174 to 189 m; between them tree pits built out into the parking lane at about 160 to 172 m (two or three, 2 to 3 m each) and an otherwise empty curb; the houses' curb: no Zona Azul plate, as before. Dec 2023, the latest: [the square's curb](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546139,-46.658930&heading=25&pitch=-5&fov=80), [its plate](https://www.google.com/maps/@-23.546112,-46.6589821,3a,50y,345h,90t/data=!3m4!1e1!3m2!1s17L-1A6tks4p_Zy_lGd0_w!2e0), [the "Término" at the Angélica end](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546422,-46.658269&heading=25&pitch=-5&fov=80), [the Angélica corner](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=-23.546422,-46.658269&heading=110&pitch=-3&fov=70), [the curb at 170 m](https://www.google.com/maps/@-23.5458353,-46.6596158,3a,80y,25h,85t/data=!3m4!1e1!3m2!1s1__XQ0Sl0-glnAWphVHs2Q!2e0), [the taxi rank](https://www.google.com/maps/@-23.5458353,-46.6596158,3a,20y,299h,88t/data=!3m4!1e1!3m2!1s1__XQ0Sl0-glnAWphVHs2Q!2e0), [its plate](https://www.google.com/maps/@-23.5458353,-46.6596158,3a,10y,305h,93t/data=!3m4!1e1!3m2!1s1__XQ0Sl0-glnAWphVHs2Q!2e0), [back along the curb](https://www.google.com/maps/@-23.5458353,-46.6596158,3a,60y,105h,86t/data=!3m4!1e1!3m2!1s1__XQ0Sl0-glnAWphVHs2Q!2e0). **Partly**: the square's curb and its hours agree; but a plain "Proibido estacionar" takes its first 21 m from Avenida Angélica and a taxi rank, 3 spaces, its last 15 m or so before Rua Bahia (about 174 to 189 m), both drawn |

### What the third recheck found, and the launch

The hours and the sides agree on all 8, and the moved cuts land on their bays (R1's motorcycle bay, N2's and R6's truck bays). What's
left are short stretches at a drawn stretch's ends that no layer places: a lot's drop-off forecourt behind a plain "Proibido
estacionar" (R1's odd curb, 0 to about 34 m), a plain "Proibido estacionar" at a block's start (N5, its first 21 m), taxi ranks no
layer has (N5's "Ponto n.º 2743", 3 spaces, about 174 to 189 m; R5's; the end of N3's), a bus stop (R6's west curb, about 60 to 65
m), a truck cut about 10 m longer than its paint (R6) and a bike station about 10 m off OpenStreetMap's point (N2). There the map draws
the Zona Azul where a plate forbids parking; outside the paid hours it already says "Siga a placa", and every card says the sign on
the block wins. Next: cut the bus stops (OpenStreetMap's stops, as the taxi ranks are cut) and ask CET for its taxi ranks (Questions
for CET, 8).

**Published on 19 December 2026**, by the standing rule (data + licence + gates + Street View) and the owner's pick of 19 December,
"One more pass", then recheck and launch.

### After the launch: the bus stops (20 December 2026)

The third recheck's bus stop is cut, and every bus stop OpenStreetMap places on a Zona Azul curb with it, as the taxi ranks are. The
rule is the Código de Trânsito Brasileiro's, art. 181, XIII: parking is forbidden « onde houver sinalização horizontal delimitadora
de ponto de embarque ou desembarque de passageiros de transporte coletivo ou, na inexistência desta sinalização, no intervalo
compreendido entre dez metros antes e depois do marco do ponto », a média infraction, the car towed. OpenStreetMap carries the stop's
marker, not its road marking, so a stop node cuts its curb 10 m either side of it (`stopCut`, `STOP_M`), and a platform way its own
stretch, 10 m at least either side of its middle.

- **The stops**: 3,442 in the roads' cells (`highway=bus_stop`, nodes and ways, and the platforms marked `bus=yes`; cache
  `osm-bus-stops.json`, read 20 December 2026), 2,915 with SPTrans's GTFS id. 3,276 lie on a curb (within 20 m of a block, 2 m or
  more off its line), 116 are mapped on the road (no curb: left out, as a taxi rank there), 49 are farther than 20 m from any block,
  and one is left out by its own name: a node on Rua Juruá named « — NÃO HÁ PARADA AÍ! — » ("there is no stop here").
- **What they cut**: 242 stops cut a drawn stretch, every one a node (no platform way lies along a drawn side: the long ones are the
  corridors' median stations and the terminals' platforms); 239 sides drawn shorter by them alone (4.6 km), 5 sides cut away. Of the
  stops 4 m or less off the line, every one is on a one way street or a narrow two way one (two lanes, or a residential street),
  where the curb is that close: none is a median's. Citywide: 2,163 sides drawn shorter (42.7 km), 37 cut away.
- **R6** (Rua Silva Bueno's west curb): SPTrans's stop « Rua Silva Bueno, 1792 » lies 65 m along the block, so the curb is cut from
  55 to 75 m; the block's pieces meet the east curb's truck bay cut (51 to 71 m) within a space (`cutsOf`, 5 m), so both curbs are
  drawn 0 to 51 and 71 to 118 m. Street View put the stop at about 60 to 65 m.
- **R3** (Rua Coronel Xavier de Toledo's odd side): OpenStreetMap's two stops (« Parada 1 - Sete De Abril », « Parada 2 - Viaduto
  Do Chá ») lie at the far ends of the bus bays Street View found (60 to 84 and 100 to 131 m, already gaps between the City's lines),
  so the cuts run on past them: the stretches are now 20 to 60, 93 to 100 and 137 to 161 m, where Street View found the Zona Azul
  at 84 to 100 and 131 to 161 m. Where a stop's marking is longer than 20 m or sits off its marker, the map draws less than the
  street has, never Zona Azul over a stop.

## What the page and the push say, in Brazil's Portuguese

`lib/i18n-pt.js` with `{ dialect: 'pt-BR' }` (city.json `languages: ['pt-BR', 'en']` and `words_pt`; the neighborhoods are "bairros", the
layer's own word). **The register is CET's**: imperatives in the third person, as its Zona Azul pages write them (« Use 1 CAD para 1
hora », « Escolha corretamente o tempo de validade », « Observe sempre a placa »), the same forms as Portugal's, with "você" where a
pronoun is needed ("Avisamos você", "Encontramos você"; Portugal's "Avisamo-lo" reads stiff in Brazil, and "tu" isn't CET's) and a
possessive without its article ("seu carro", "sua vaga"). The words are CET's and the signs': **Zona Azul**, **CAD** (Cartão Azul
Digital), "vaga" for a space, **"quadra"** for a block (CET's own Zona Azul map calls a block face "face de quadra"; "quarteirão" is the
whole block in São Paulo's speech, and Portugal's "troço" isn't Brazil's), "placa" for a sign (in Brazil a "sinal" is a traffic
light), **multa**, **guinchado**, **feriado**, "Tire o carro" for moving it off the street, "estacionamento rotativo" in the city's
sentences, tela, celular, compartilhar, baixar, "o app", "Ajustes" (the iPhone's Settings), "a Prefeitura", "Grátis até", "o CAD
vencido", CET's "1 CAD vale 2 horas". The 24 hour clock as the signs write it ("7h–19h", "até às 19h", "até a 1h", a day's end "até às
24h"), dates day first ("sex. 18 dez.", "1º de janeiro"), counts with a thousands point ("3.578 quadras"), reais as Brazil writes them,
the sign first ("R$ 6,95 por hora", "R$ 195,23"), the districts with their articles ("no Tatuapé", "na Sé", "em Moema": lib/i18n-pt.js
`SP_ART`). A side on a weekday afternoon:

    ESTACIONAMENTO PAGO
    ATÉ ÀS 19H
    Rua da Figueira · entre Avenida do Estado e Rua Coronel Bento Pires
    R$ 6,95 por hora · máximo 2 horas
    Seg. a sex., 7h–19h · sábado, 7h–13h
    Zona Azul
    Pague com um CAD (Cartão Azul Digital) em um aplicativo da Zona Azul; não precisa deixar comprovante no painel
    Sem CAD ou com o CAD vencido: multa de R$ 195,23 e 5 pontos na carteira, e o carro pode ser guinchado.

The same side at 9 PM, outside its paid hours (city.json `followSign`, "Follow the plate"), in gray, the card under it as above:

    FORA DO HORÁRIO PAGO
    SIGA A PLACA

and its street page's line, "Lado ímpar: Pago seg. a sex. 7h–19h; sáb. 7h–13h; outras horas: siga a placa". A bus lane side in the
lane's hours reads as the night Zona Azul by day: "PROIBIDO ESTACIONAR / ATÉ ÀS 20H", "Estacionar no horário proibido: multa de R$
130,16 e 4 pontos, e o carro pode ser guinchado."

The pushes (lib/notify-core.js `COPY_PT['pt-BR']`, by the city's `dialect`): a paid side has no alert, as Lisbon's; the parking timer
says "⏱ Seu tempo está acabando" / "Suas 2 horas na Rua Augusta acabam às 15h40."; "I moved my car" is "Já tirei o carro" on the web
push's button (api/send-notifications.js) and answers "Entendido" / "Tudo certo" / "Vaga liberada". The night Zona Azul's no parking
hours have an alert: one push the evening before, at 9 PM, in its paid hours ("Tire o carro hoje à noite" / "Praça Ramos de Azevedo
(lado par): proibido estacionar das 2h às 18h."; lib/notify-core.test.mjs lists São Paulo in BANS). A sweep, which São Paulo hasn't,
has Brazil's words too ("🧹 Amanhã tem limpeza", "a varrição passa às 7h", "Tire o carro antes. O carro pode ser guinchado.").
Portugal's words never change: none of Brazil's runs on a `'pt-PT'` page or watch. Three Brazilian words came with the night Zona
Azul (lib/i18n-pt.js BR and its rules; Lisbon's pages keep their words, their layer's hash changed): "hoje à noite" for Portugal's
"esta noite", "As proibições continuam valendo" for "continuam a aplicar-se" (the about page's holidays), and a street page's side paid,
then no parking, "Pago todos os dias 18h–2h, também nos feriados; proibido estacionar todos os dias 2h–18h".

Two fixes to the shared layer came with it, and change Lisbon's pages too: a holiday's date in an about page's table ("Thursday,
January 1, 2026", with its no-break spaces) read "Quinta-feira, January 1, 2026" and now reads "quinta-feira, 1 de janeiro de 2026";
and the neighborhood words take the gender of the city's word ("todas as freguesias", "todos os bairros").

### Phrases read again (18 December, a second pass before launch; still no native speaker's read)

Each page and push was read in Brazil's words at 390 px (the page in a browser, the readable pages and pushes as the tests build
them). What changed, and what stayed:

- Kept: "até às 19h" (Brazil writes it so, and CET writes "das 7h às 18h"); "Tire o carro" / "Já tirei o carro" (CET: "o veículo deve
  ser retirado da vaga"); "Temporizador"; "daqui a 3 h"; "Tudo certo", "Desfeito"; "É preciso pagar para estacionar em São Paulo hoje?";
  "a varrição passa às 7h".
- "até à 1h" is "até a 1h" (Portugal's crase); a day's end is "até às 24h", as the card's "7h–24h": "ATÉ À MEIA-NOITE" broke in two
  in the verdict at 390 px (Praça Charles Miller's weekdays).
- "Gratuito até" is "Grátis até", a driver's word, also in "Grátis o dia todo" and the badges.
- "Vaga removida" is "Vaga liberada" (the iPhone app's saved spot, freed once the car left), and its line "O CURB avisa você na
  próxima vez que estacionar" (it read "onde estacionar", where to park); "Conectado de novo" is "Conexão restabelecida".
- The zone lines are CET's phrase: "Zona Azul do parque: 1 CAD (R$ 6,95) vale 2 horas", "... da Praça Charles Miller: 1 CAD (R$ 6,95)
  vale 3 horas"; the card's first line there read "4 hours max" in English and is "Máximo 4 horas".
- "NÃO É TREINAMENTO" (a calque of "not a drill") is "NÃO É SIMULAÇÃO"; "O modo Foco ou o Não Perturbe pode silenciar os alertas".
- "Sem CAD, ou depois do seu tempo" is "Sem CAD ou com o CAD vencido"; the parks are "do Ibirapuera" and "da Aclimação"; the
  holiday places end "na Rua da Cantareira, junto ao Mercado Municipal".
- English left on the readable pages: the about page's "NEXT" mark on the next holiday ("próximo", a stylesheet word the layer now
  replaces, Lisbon's too) and the "Other streets" page's title, heading and lede.
- Fixed width at 390 px: the bottom bar ("Toque na rua e veja as regras", one line with any date) and the ⓘ menu's two lines under
  the city ("Como funciona em São Paulo", "As regras de cada rua, por bairro"), which were cut with an ellipsis.

## What the map can and cannot say

- It can say: this side is Zona Azul until 19h (or 13h on Saturdays), at R$ 6,95 a CAD for two hours at most (four by the Ibirapuera
  and Aclimação parks and at night by the Theatro Municipal, six at Praça Charles Miller); by the Theatro Municipal, paid 18h to 2h and
  no parking from 2h to 18h; along a right-hand bus lane, no parking in its hours; outside those hours, to follow the plate (it never
  says free); along a block whose spaces cover part of it, only where they are, less its crosswalks, taxi ranks, bus stops, bike share
  stations and loading and motorcycle bays; on the curb its house numbers are on, or the one its line clearly lies on, a square's on the square's
  curb of the street that fronts it.
- It cannot say: the truck, charter, elderly and disabled bays (left out; the truck bays' hours aren't in the layer), a face's CAD time
  where it isn't the general hour (the named parks', Praça Charles Miller's and the Theatro Municipal's come from CET), "proibido
  estacionar" plates beyond the night Zona Azul's and the bus lanes' (hence "Siga a placa": R3's plain plate), drop-off spaces (no
  layer has them: R8's yellow line), a bay whose address no lot places (left as the Zona Azul's lines draw it), crosswalks, bus stops, taxi ranks
  and bike share stations OpenStreetMap doesn't map (R5's rank; GeoSampa has no taxi layer), a station OpenStreetMap maps on the
  sidewalk (cut as if in the parking lane), the rodízio (a driving rule by plate), and temporary signs; the 43 lines left out above (near
  the street's middle on the curb of the other numbers, or with nothing to place them) and the 44 not placed (their street
  isn't near them in OpenStreetMap, nor a square of their name with its side). A street the map leaves blank is not in the data, not
  free. An address search finds the street, not the number: the map keeps no house numbers.

## Decisions for the owner

1. **Launched on 19 December 2026**, after the [third recheck](#street-view-recheck-3): hours and sides agree on all 8, and the
   short stretches it found are listed with it.
2. **Taken, 19 December 2026: "Follow the plate"** (above): outside a side's paid hours, "Siga a placa" in gray, never free.
3. **The other park areas** (Água Branca, Piqueri, Bicicletas, Museu do Ipiranga): CET's map download gives their faces 2-hour CADs too,
   but CET's page names only Ibirapuera and Aclimação. The map gives them the general rule (an hour a CAD, 2 hours at most), the
   stricter reading. Recommendation: keep it until a sign read in Street View says 2 hours.
4. **Truck bays (Zona Azul Caminhão)**: 84 lines with only truck spaces, most without hours in the layer, are left out, and the
   loading bays GeoSampa's reserved spaces place on a car's side are cut out of it (10 m a space, where their address puts them since
   the second recheck: no layer gives their length). Perth's loading zone kind could draw them, but CET's map download gives some a
   car's rule at other hours. Recommendation: leave them out of the car's map; they are no car's rule in their hours.
5. **Carnival**: a "ponto facultativo", not a holiday: the map keeps the Zona Azul paid (the stricter reading).
6. **Taken, 19 December 2026 ("One more pass", after N5): a square's lines** go on the street that fronts the square, on the square's
   side only ([below](#what-the-second-recheck-found-and-the-fixes)); those whose square or side can't be told stay out.
7. **Taken, 19 December 2026 ("One more pass", after R1's "MOTO"): motorcycle bays** are cut out of the Zona Azul's stretches, placed
   by their address.
8. **The night Zona Azul's 4 hours** rest on CET's 2023 announcement as Diário do Transporte reported it and a blurred plate; its no
   parking at every other hour on the plate alone, applied to its 7 lines. Recommendation: keep both (the stricter reading for the
   no parking hours), and read R2 and R3.
9. **A stretch ending at a door, far past it**: a line whose own place ends its stretch at a door, running 20 m or more (or half its
   length) past that door's lot: 28 lines, left as drawn (`placement.doorEnds.farPastExamples`). R1's, 18 m past, was the plate's;
   nothing yet says which holds where they disagree by more. Recommendation: read two of them in Street View (Rua São Vicente de Paulo,
   about 100 m past Nos. 401 and 416; Avenida Angélica's start, 34 m before No. 2546), and end them at their door if the plates agree.

## Questions for CET (none sent; the holiday one was asked on 14 December)

1. Is the Zona Azul free on holidays where the sign gives no holiday hours? (The City's notices say it runs only in the parks, the
   Mercado da Cantareira, Praça Charles Miller and the Museu do Ipiranga.)
2. Could GeoSampa's layer carry each face's CAD time and the truck bays' hours, as CET's own map download does?
3. On some faces the layer's side (PAR / IMPAR) and its line disagree: two lines of one parity on a street's two curbs (Rua Constantino
   de Sousa, Rua Doutor César Castiglioni Junior), or an even line on the odd curb (Rua Silva Bueno). Which is right, the side or the
   line? (report.json `placement.leftOut.examples` lists them.)
4. Could the layer say where a face's Zona Azul forbids parking at other hours, as the night Zona Azul's plates do, and the bus lanes'
   plates ("Proibido 2ª a 6ª 17-20h")?
5. On 22 bus lane windows the lane's hours and the Zona Azul's meet (Avenida Jabaquara's lane 17 to 20 on a face paid to 19): which
   holds?
6. Could GeoSampa publish the boarding and drop-off spaces (embarque e desembarque), by hospitals and schools?
7. Where a face's line runs well past the door its own description ends it at (Rua São Vicente de Paulo's lines, "N 401 ATE R BSA DE
   ITU", run about 110 m past No. 401's lot), which holds, the line or the description? (report.json `placement.doorEnds.farPastExamples`.)
8. Could GeoSampa publish the taxi ranks (pontos de táxi) with their spaces, and the reserved spaces' points where their bays are? They
   lie about 20 m off, and the bike bays' addresses (`BK`) a median 13 m from the stations.

## Launch (prepared on 18 December 2026, published on 19 December 2026)

`sao-paulo` joins PUBLIC in `scripts/cities/public.mjs` (its comment says when, and after which Street View check), then the
generators in [launch-when-approved.md](launch-when-approved.md)'s order (configs.mjs, city-page.mjs, boston-page.mjs,
city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node scripts/cities/og-city.mjs sao-paulo` (the share card in Brazil's
Portuguese: "São Paulo: saiba onde estacionar", a ZONA AZUL / SEG A SEX / 7 às 19 H sign in Geneva's cerulean, `og.sign` #0B8FCF
(owner pick 2026-12-18, "Zona Azul blue"), "Pago hoje até às 19h", "com dados do GeoSampa"; the city's name first, as "em São Paulo"
on the last line put its tilde under the line above, which read "ESTAÇIONAR", and "hoje" so the plate's screw sits between two words,
not over the accent of "ATÉ") and `npm run build:llms`, with: /cities's first South America picture (`basemap/south-america.svg`, hub-map.mjs `PICTURES`:
a picture alone, Brazil and Argentina from the equator to Mar del Plata; the maps zoomed out keep the Americas' outlines,
north-america.json, whose window already reaches São Paulo) with São Paulo's pin and its card under Brazil; a first visit in São
Paulo opening it (first-visit.test.mjs, check-first-visit.mjs); Request a city knowing it with or without its accents, as Sampa, by
Brazil or its state (api/_live-cities.js); app events from Brazil (api/client-error.js); Celsius in Brazil (launch.test.mjs); the
README's and /about's 73 cities (71 when the launch was prepared; Vienna and Prague launched first), Brazil among the countries. Two words fixed in its build: the share card's line ("…com o horário e o
preço.", no lone word) and the tagline ("the Zona Azul's paid curbs on every street").

## Build

`node scripts/cities/sao-paulo.mjs` (GeoSampa's two layers, 3.2 MB and 4.9 MB, its lots near the lines, 356 POSTed queries, about 8
minutes, kept as `lotes.json`, 17 MB, its bus lanes and reserved spaces, 6.4 MB and 3 MB, its squares and parks registers, 7.1 MB and
3.1 MB (`pracas.json`, `parques.json`, read 19 December 2026), and Overpass's roads around the lines, 389 cells of 0.005°, their
crosswalks and taxi ranks, their bike share stations (`osm-bikes.json`, read 19 December 2026) and bus stops (`osm-bus-stops.json`,
read 20 December 2026), plus the named parks, cached in
`private/cache/sao-paulo/`; the report's `placement.byName`, `byPlace`, `squares`, `doorEnds`, `cuts` (with `vagasMoved`) and
`rules.busLanes` count what each fix does), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/sao-paulo.pmtiles`,
9.3 MB, cut with `pmtiles extract` from planet 20261217 over basemap-city.mjs's region, z12 tiles around the blocks, to z13; its line
in `basemap/cities/index.json`; the later rebuilds drew the same 29 z12 tiles, so it wasn't cut again), `node
scripts/cities/city-page.mjs sao-paulo`, and `node scripts/check-city.mjs sao-paulo <site>` (its posted sign block reads a side outside
its paid hours in both languages).
