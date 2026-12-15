# Lisbon (Lisboa), Portugal

Built 15 December 2026 by [city-build.md](city-build.md), on the European groundwork of [europe.md](europe.md), with CURB's first
Portuguese (lib/i18n-pt.js, Portugal's `'pt-PT'`). **Public since 15 December 2026** (`scripts/cities/public.mjs`).
Build: `node scripts/cities/lisbon.mjs [--refresh]` (inputs cached in `private/cache/lisbon/`), tests: `npx vitest run
scripts/cities/lisbon.test.mjs lib/i18n-pt.test.mjs lib/notify-core-pt.test.mjs`. Output: `data/lisbon/segments.json` (3.0 MB),
`city.json`, `report.json`. The build's numbers below are in `report.json`. No people's names.

## Short version

- **Paid parking by tariff zone, run by EMEL** (the City's parking company): weekdays 9 AM to 7 PM, on some streets to 1 AM and on
  Saturday mornings, free at night, on weekends and on holidays. Four tariffs by colour, EMEL's prices since 4 August 2026: **green
  €0.85, yellow €1.25 an hour (4 hours at most), red €1.70, brown €2.10 (2 hours)**; some green and yellow zones sell only a daily
  ticket (€2.15, €3.15). Some curbs are **for the zone's residents at every hour** ("Exclusivo a residentes com dístico da zona").
- **The data is EMEL's own** (dados.emel.pt, CC BY-SA): 11,979 rows, 8,320 lines drawn along the curb with type, hours, zone and
  tariff, placed on OpenStreetMap streets (ODbL). `segments.json` is a derived database of both, its `_meta.license` says so.
- **4,687 blocks, 6,934 sides**: 5,606 paid (green 2,684, yellow 1,537, red 1,085, brown 184, daily ticket 116), 912 residents
  only and 416 paid by day and residents' at night (236 yellow, 118 red, 62 green; 13 of them paid to 1 AM). 21 of the City's 24
  parishes; Ajuda, Alcântara and Marvila have no line in the data.
- **A side is drawn only along EMEL's lines when they cover under 60% of its curb**: 1,242 sides (1,012 paid, 185 residents, 45
  paid by day), their 1,100 blocks cut into pieces (6,071 blocks and pieces in all), so the map never draws a rule far past the
  end of EMEL's lines. Where a piece carries one side, the page draws it on the centerline, as it draws any block with one side.
- **The curbs paid by day and residents' at night** ("Tarifado + Residente noturno", 717 rows) are in the page's "paid, then
  residents only" view, built 15 December 2026 with Valencia's orange zone: paid in their hours, then the zone's residents' every
  night to 9 AM, weekends and holidays included, as their signs read ("EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA DAS 19.00H ÀS
  9.00H", no days); free by day on weekends and holidays. **Left out**: the historic quarters' restricted access zones (ZAAC, 119
  rows). Loading bays aren't in EMEL's data (only counted).
- **Street View: 16 sides, 7 agree, 1 disagreed in part, 8 can't be told** (below), in imagery from 2024 to 2026: pay stations'
  tariff bands and zones, a paid sign's hours and a residents' sign read. Rua Garcia da Orta's north side is paid along EMEL's
  40 m line and no stopping past it, where the map drew all 120 m: it is now drawn along the 40 m, and a second round over six
  sides drawn only along their lines found 4 agree, 2 can't be told, none past the end of the parking.
- **In Portugal's Portuguese**: the page, the readable pages and the pushes; English on a browser whose first language is English.

## How parking works

Sources, read 15 December 2026: EMEL's tariffs page (its chart, `imagem_tarifario_low.png`, the file last changed 4 August
2026), the Regulamento Geral de Estacionamento e Paragem na Via Pública (RGEPVP, Boletim Municipal 1402, 30 December 2020, on
EMEL's law page), EMEL's 2026 table of clamping, towing and pound fees, the Código da Estrada (EMEL's copy), EMEL's zone lookup,
loading and news pages, and the news of the July 2026 price rise (Observador, RTP and DN on 17 July, Renascença with Lusa on 22
July).

1. **Hours** (RGEPVP art. 8): « de segunda-feira a sexta-feira, exceto feriados, das 9h00 às 19h00 », outside them « gratuito e
   não está condicionado aos limites máximos de permanência ». Annex V lists the streets paid to 1 AM (Chiado, Bairro Azul,
   Príncipe Real, São Paulo, Parque das Nações' avenues) and on Saturdays 9 to 13. EMEL's data carries each line's hours, and
   where Annex V (2020) and the data differ the data and the signs win: Avenida Duque de Ávila, on Annex V's Saturday list, is
   weekdays only in the data and on its sign ("PAGO DE SEGUNDA A SEXTA FEIRA DAS 9H ÀS 19H", Street View June 2026).
2. **Tariffs** (art. 16; the prices in Annex VI, the tables in Annexes VII to XI): green and yellow 4 hours at most, red and
   brown 2. Black (€3.00 in 2020, €3.15 in this year's rise) is in the regulation and used in no zone (Renascença, 22 July 2026).
   The Câmara approved the first rise in 15 years on 22 July 2026; EMEL's chart, its file last changed 4 August 2026, has the new
   prices. The data's `tarifa` text still has the old ones (0,80, 1,20, 1,60 and 2,00 € an hour, the daily ticket 2,00 and
   3,00 €): the build uses the chart (`TARIFFS`, `DAILY`). The 2020 regulation (Annex VI) priced electronic payment 5% below the
   meter's; the 2026 chart shows one price, the card's. EMEL's 2027 to 2030 plan, as reported, updates prices every year by
   inflation: a test fails from 1 February 2027 until they are read again.
3. **Daily ticket** (EMEL's tariffs page): zones with no residents, many spaces and, ideally, transport near, « um valor fixo de
   2,15€ ou 3,15€ », weekdays 9 to 19.
4. **Residents' curbs**: theirs « sem limite de tempo » with the zone's dístico (art. 26), at every hour, holidays included.
5. **Fines** (Código da Estrada): not paying or overstaying in a paid zone, art. 71 n.º 1 d) (and 50 n.º 1 h): **€30 to
   €150**; a space reserved by its signs for certain vehicles, a residents' space among them, art. 50 n.º 1 f): **€60 to €300**.
   Unpaid or two hours past the time paid (art. 163 n.º 1 c) or in a reserved space (art. 164 n.º 2 g) the car can be clamped and
   towed: EMEL's 2026 fees for a car €87 clamping, €111 towing, €32 for each day or part of one at the pound. city.json `fine` is €60 (a residents' side's fact; Paris's precedent: the
   fine of the sides that aren't paid), the paid sides say theirs in `paidAfterpass`, `fineNote` lists all.
6. **Holidays**: Portugal's thirteen (Código do Trabalho art. 234, the four restored in 2016 included) and Lisbon's own, 13 June
   (Santo António); Carnival is no holiday. `holidayRule: all`: they stop every paid rule; residents' curbs keep theirs.

## What EMEL publishes

| Need | Dataset | Notes |
|---|---|---|
| The curbs | regulatedandresidentsparkingspaces (CKAN datastore, `e7c83496…`) | 11,979 rows: localizacao, coordenadas (a line along the curb, a few metres off OSM's centerline), tipologia (Tarifado 9,299, Residente 1,963, Tarifado + Residente noturno 717), horario (8 kinds), freguesia, zonaNr (139 zones), zonaTipo (ZEDL, ZAAC, CGEST), tarifa, produto, lugarQTD (102,164 spaces), cadastradoEm (last 8 October 2026). A stretch is often one row per group of spaces, each with the stretch's whole line (Rua Rodrigues Sampaio: 47 rows on one line): the build counts a line and its rule once |
| Zones | parkingregulatedzonespaces, parkingzone (polygons) | not needed: every line names its zone |
| Loading, disabled, large family and charging bays | statisticsplacesbytypologyandparish | counts by parish only (1,517 loading spaces), no geometry |
| Streets | OpenStreetMap (Overpass), ODbL | 28,351 ways, 28,876 blocks |

EMEL's datasets are CC BY-SA (dados.emel.pt's metadata: "Creative Commons Attribution Share-Alike", no version given).

## How it was built

- **Lines to sides.** Each line cut into 5 m pieces; each piece on the nearest OSM block of its street (the name less its street
  words and articles) within 30 m, running within 37° of it, else any street within 10 m; its side by which side of the block's
  line it lies. 90,163 of 95,346 pieces placed (82,141 on their own street); 706 lines found no block, among them parking
  pockets set back from the street (Olivais) and names OSM writes otherwise.
- **A side's rule** is the use with the most curb (paid, residents, paid by day and residents' at night, or one left out), kept
  with 5 m of it and a quarter of the block's curb less 20 m of corners, or 30 m; a side mostly ZAAC is left out (76 sides). A paid
  side takes its tariff by length, then that tariff's hours and zone (where a side mixes tariffs, the longer wins); a side paid by
  day and residents' at night the same from its own lines.
- **Where a side is drawn** (`sideSpans`, `cutsOf`): along all its block when its own lines cover 60% or more of its curb (the
  block less 20 m of corners, at least half of it), else only along them, lines under 10 m apart as one stretch, a stretch never
  shorter than a space (5 m) and reaching the block's end when it stops within a space of it. Such a block is cut where its sides
  begin and end, no two cuts within 5 m: each piece, `<block>.1`, `.2`..., carries the sides whose stretches cover half of it (two
  short sides go on the piece they overlap most), with the block's name, cross streets and parish.
- **Rules**: paid, one rule a day and window, flag 128, the rate named at rule[7] (`paid`: 221 entries by tariff and zone; the
  card reads "€0.85 an hour · 4 hours max", the hours, "Green tariff · zone 23G", and a daily ticket zone "Green tariff, daily
  ticket: €2.15 a day · zone 23H"); a window to 1 AM crosses midnight. Residents: seven all-day rules, flag 1 | 32 | 256, the permit kind ("Permit holders
  only / Any time", in Portuguese "Só residentes / Sempre"). Paid by day and residents' at night (`nightRules`): its paid rules,
  then permit rules (flag 1 | 32 | 256) every night from the paid hours' end to 9 AM, cut at midnight (7 PM to midnight, midnight
  to 9 AM; a curb paid to 1 AM: 1 to 9 AM), weekends and holidays included; nothing by day on a weekend or a holiday (free).
  EMEL's data says "2ª A 6ª 9-19H E RESIDENTES 19-9H": its signs, read on Street View (below), put no days on the residents'
  plate, so their nights are every night and a weekend's day is nobody's.
- Sides are labelled by compass (EMEL gives no house numbers); `h` is the parish (freguesia), the welcome card's 21.

## Street View checks (15 December 2026)

What the curb and its signs show against what the map shows, the imagery's date as Google gives it. EMEL's pay stations carry a P
sign with the zone in a circle and a band in the tariff's colour ("P 001", "TARIFA CASTANHA"). Sides are block sides as the map
draws them, between the two cross streets.

| # | Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|---|
| 1 | Avenida Duque de Ávila, north (Av. da República to Av. Defensores de Chaves) | Jun 2026 | P sign, its plate "PAGO DE SEGUNDA A SEXTA FEIRA DAS 9H ÀS 19H"; a pay station | red, weekdays 9 to 19, zone 017 | agrees (hours) |
| 2 | Avenida de Berna, north (Av. da República to Av. 5 de Outubro) | Jun 2026 | pay station, its sign "P 001", band "TARIFA CASTANHA"; a disabled bay for one permit | brown, zone 001, weekdays 9 to 19, Saturday 9 to 13 | agrees (tariff and zone) |
| 3 | Rua Carlos Mardel, east (Rua Lucinda do Carmo to Rua Augusto Machado) | Apr 2026 (corner), Jun 2024 | at the block's start, facing its traffic, P sign "EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA"; cars along it; at its end one bay "DÍSTICO 9D114" | residents only, any time | agrees |
| 4 | Rua Tomás da Anunciação, west (Rua Pereira e Sousa to Rua Correia Teles) | Aug 2024 | pay station, its sign "P 10A" (faint), band "TARIFA VERDE" | green, zone 10A | agrees (tariff and zone) |
| 5 | Avenida Almirante Reis, east (Praça do Chile to Rua Eduardo Brazão) | Jul 2026 | no stopping except in the bays; pay station, its sign "P 008", band "TARIFA VERMELHA"; cars in the bays | red, zone 008 | agrees (tariff and zone) |
| 6 | Rua Tomás Ribeiro, northeast (Rua Pedro Nunes to Rua Viriato) | Jul 2024 | pay station sign with a red band; cars along the curb | red, zone 010 | agrees (tariff colour) |
| 7 | Avenida de Roma, southwest (89, Alvalade) | Apr 2026 | pay station sign with a red band; cars in bays along the curb | red, zone 03N | agrees (tariff colour) |
| 8 | Rua Garcia da Orta, north (Travessa Nova de Santos to Rua das Trinas) | Sep 2024 | cars along the wall at the west end, then a no stopping sign where the street narrows | yellow, the whole 120 m side | disagreed in part (EMEL's line is 40 m); now drawn along its 40 m: agrees |
| 9 | Rua Pascoal de Melo, south (Rua Rebelo da Silva to Rua da Ilha do Pico) | Jun 2026 | P sign with a car and a three line plate, seen edge on; cars along the curb | yellow, weekdays 9 to 19 | can't tell |
| 10 | Rua Morais Soares, south (Rua Carrilho Videira to Calçada do Poço dos Mouros) | Apr 2026 | bays marked along the curb, cars; no sign or pay station in view | red, zone 19C | can't tell |
| 11 | Passeio do Báltico, east (Rua dos Argonautas to Avenida de Ulisses) | Aug 2024 | angled bays all along, full; no pay station in view | green daily ticket, zone 18E | can't tell |
| 12 | Rua Rodrigues Sampaio, southwest (Rua Barata Salgueiro to Rua Alexandre Herculano) | Jul 2024 | parallel parking along it, angled across the street; no sign in view | residents only | can't tell |
| 13 | Rua de São Bento, southwest (Rua Nova da Piedade to Rua de Santo Amaro) | Aug 2024 | cars along it; no pay station in view | red, to 1 AM | can't tell |
| 14 | Rua de Artilharia 1, northeast (Rua Padre António Vieira to Rua Dom Francisco Manuel de Melo) | Jul 2026 | P signs for a disabled bay (one plate) and a bay for one dístico; cars | red, to 1 AM, Saturday | can't tell (reserved bays aren't in the data) |
| 15 | Avenida São João de Deus, south (Avenida de Madrid to Avenida de Roma) | Apr 2026 | cars along it; a sign seen from behind | residents only | can't tell |
| 16 | Rua Ferreira Borges, southeast (36 m by Amoreiras) | Aug 2024 | angled parking | green, zone 10C | can't tell |

7 agreed and 1 disagreed in part, of the 8 the imagery could tell: one in eight, under the one in six that would stop the city.
Its cause, a side taking its rule when EMEL's spaces cover a quarter of its curb and drawn along all of it, is fixed: a side whose
lines cover under 60% of its curb is drawn only along them (above).

The second round, on sides drawn only along their lines (the drawn stretch, then the rest of the block):

| Side | Imagery | Drawn stretch | The rest | Verdict |
|---|---|---|---|---|
| Rua Garcia da Orta, north (120 m, drawn 0 to 39 m) | Sep 2024 | cars along the wall | a no stopping sign, then a narrow street with no space | agrees |
| Rua das Amoreiras, northeast (Travessa das Águas Livres to Rua Silva de Carvalho, 184 m, drawn 80 to 147 m) | Jun 2026 | bays with cars, a pay station "P 018", band "TARIFA VERMELHA" | tram rails by a narrow pavement, no parking | agrees |
| Rua da Guiné, both sides (Rua do Zaire to Rua de Angola, 89 m, drawn 28 to 65 m) | Apr 2026 | cars along both curbs | the corner by Rua de Angola, a crossing | agrees |
| Rua do Forno do Tijolo, northeast (Rua da Guiné to Rua Palmira, 92 m, drawn 23 to 63 m) | Jun 2024 | cars along the curb by the shops | the corner by Rua Palmira, a crossing and bins | agrees |
| Rua de São Bento, southwest (151 m, drawn 96 to 141 m) | Aug 2024 | a garage door, a skip, a van further on | shops, no parking | can't tell (the drawn stretch) |
| Avenida da República, east (by Avenida João Crisóstomo, 96 m, drawn 20 to 60 m) | Oct 2024 | angled bays with cars | the crossing by Saldanha, which curb not clear | can't tell |

### The curbs paid by day and residents' at night (15 December 2026)

Their signs: a P sign with a car plate, a plate with the paid hours, then one for the residents' hours.

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Rua Luciano Cordeiro, southwest (Rua Nogueira e Sousa to Alameda de Santo António dos Capuchos) | Jun 2026 | P sign: "PAGO DE SEGUNDA A SEXTA FEIRA DAS 9.00H ÀS 19.00H", "EXCLUSIVO A RESIDENTES COM DÍSTICO DE ZONA DAS 19.00H ÀS 9.00H" | yellow, weekdays 9 to 19, the residents' every night 19 to 9 | agrees |
| Rua Carlos Ribeiro, west (by Rua Cesário Verde) | Apr 2026 | At its entrance a "ZONA P" sign with the same two plates ("...DA ZONA DAS 19.00H ÀS 9.00H"); cars along the west curb | green, weekdays 9 to 19, then the residents' | agrees |
| Rua do Arco a São Mamede, northwest (Rua do Noronha to Rua Gustavo de Matos Sequeira) | Aug 2024 | P sign: "PAGO DE SEGUNDA A SEXTA FEIRA DAS 9.00H À 1.00H DO DIA SEGUINTE", "EXCLUSIVO A RESIDENTES COM DÍSTICO DA ZONA DA 1.00H ÀS 9.00H" | red, weekdays 9 to 1 AM, the residents' 1 to 9 | agrees |
| Rua Padre Francisco, north (by Parada dos Prazeres) | Aug 2024 | P sign at the corner, "PAGO DE SEGUNDA A SEXTA FEIRA DAS 9.00H ÀS 19.00H"; a parked car hides the pole under it | green, weekdays 9 to 19, then the residents' | can't tell |
| Rua Gonçalves Crespo, southwest | Aug 2024 | P sign, its plates behind a traffic light | yellow, then the residents' | can't tell |
| Rua do Quelhas, northeast | Feb 2015 | too old | yellow, then the residents' | can't tell |
| Avenida Sacadura Cabral, southeast | May 2026 | bays, no sign in view | yellow, then the residents' | can't tell |
| Rua Ângela Pinto, north | Jul 2024 | cars, a sign too far to read | red, then the residents' | can't tell |
| Rua Azedo Gneco, west | Jun 2026 | cars along both curbs, no sign in view | green, then the residents' | can't tell |
| Rua do Prior, south | Sep 2024 | a narrow street, cars, no sign in view | yellow, then the residents' | can't tell |
| Rua Brito Aranha, south | Jun 2024 | cars along it, no P sign in view | yellow, then the residents' | can't tell |

Three signs read, three agree, none disagree. They also settled what EMEL's data left open: the build had first made these curbs
the residents' at every hour outside the paid ones (weekend days too); no plate names days for the residents, so their nights are
every night and a weekend's or a holiday's day is free (the build now says so: `nightRules`).

## What the page and the push say, in Portugal's Portuguese

`lib/i18n-pt.js` (city.json `languages: ['pt-PT', 'en']` and `words_pt`; city-page.mjs starts the layer with `{ dialect: 'pt-PT',
hood: 'freguesia' }`). **The register: the third person, never "tu" nor a spelled out "você"** ("Toque", "Mude o carro", "o seu
carro", "Avisamo-lo"): EMEL writes to drivers so ("Utilize preferencialmente o ePark" on its tariffs page, "pode solicitar o seu
dístico" and "Adira ao ePark" in its news), and so do the phones' own Portuguese words the page points at ("Adicionar ao ecrã
principal"); "tu" is a young brand's register a parking ticket doesn't suit, and "você" spelled out reads curt in Portugal.
Brazil's Portuguese uses the same third person with "você", so its dialect is mostly words (`BR` in the layer). A brown side on a
Tuesday afternoon (the screenshot):

    ESTACIONAMENTO PAGO
    ATÉ ÀS 19H
    Avenida de Berna · entre Avenida 5 de Outubro e Avenida da República
    2,10 €/hora · máximo 2 horas
    Seg. a sex., 9h–19h · sábado, 9h–13h
    Tarifa castanha · zona 001
    Pague no parquímetro ou nas apps ePark, Via Verde, EasyPark, MAKSU ou PaySimplex
    Não pagar, ou ficar além do tempo pago: coima de 30 € a 150 €. Duas horas depois, a viatura pode ser bloqueada ou rebocada.

A residents' side: "SÓ RESIDENTES / SEMPRE", "COIMA 60 €", "Só residentes, a qualquer hora: um carro sem o dístico de residente da
zona, da EMEL, leva uma coima de 60 € a 300 € e pode ser rebocado." A curb paid by day and residents' at night is a paid side in
its hours (the card, "Estacionamento pago / até às 19h"); on a Wednesday at 9 PM "SÓ RESIDENTES ATÉ / QUI. 9H" in red, the card
under it, "COIMA 60 €" and its line ("Todas as noites, do fim do horário pago às 9h, fins de semana e feriados incluídos, só os
residentes da zona podem estacionar: ... De dia, aos fins de semana e feriados, é gratuito."); on a Saturday at 11 AM "ESTACIONE
ATÉ / SÁB. 19H" (the screenshots `lisbon-night-residents-wed-9pm.png`, `lisbon-weekend-free-sat-11am.png`). Dates day
first ("ter. 15 dez."), the 24 hour clock as the signs write it ("9h–19h", "até à 1h"), euros after the amount ("0,85 €/hora").
The readable pages (/lisbon/about, /lisbon/n) load the same layer with a "Em português" / "In English" link by the breadcrumb,
their title and description read too; the ⓘ menu's item says "Português" / "English", the choice kept as `curbLang`.

A watch, a test push, the parking timer and "I moved my car" saved from the Portuguese page carry `lang: 'pt'`, and
lib/notify-core.js words them from COPY_PT by the city's `dialect` (configs.mjs). A paid curb's or a residents' curb at every
hour has no window to warn of, so their pushes are the parking timer's: "⏱ O seu tempo está a acabar" / "As suas 2 horas na
Avenida de Berna acabam às 15h40." A curb paid by day and residents' at night alerts before its nights: "Só residentes amanhã a partir das 19h" / "Rua João
da Silva (lado norte): só residentes das 19h às 9h. Sem o dístico de residente da zona? Mude o carro antes. O carro pode ser
rebocado." (its rules cut at midnight, the night said as one); the push's button
"Já mudei o carro". No native read (the owner's decision of 14 December 2026).

## What the map can and cannot say

- It can say: this side is paid until 7 PM (or 1 AM) at its tariff's price for 2 or 4 hours, in its EMEL zone; free until Monday
  9 AM; a daily ticket zone's price; residents only at every hour; paid until 7 PM, then residents only until 9 AM, and free by day
  on a weekend; along a block whose spaces cover only part of it, where they are (within a space).
- It cannot say: the ZAAC, the restricted car access zones (art. 17: Bairro Alto, Alfama, Santa Catarina / Bica,
  Castelo, Madragoa, Oceanos; entering and parking paid by their own tariff, art. 18), loading, disabled and other reserved bays
  (not in the data), the gaps along a side whose lines cover 60% or more of its curb (drawn whole), which side of a one-sided
  piece the curb is on (the sheet names it), a resident's own zone.

## Unverified

- The app price after the August 2026 rise (the 2020 regulation charged 5% less in the app than at the meter).
- Whether a daily ticket zone sells hours too (EMEL's page names only the day's fixed price).
- Annex V's Saturday streets the data doesn't mark (Rua Pascoal de Melo, Avenida Duque de Ávila): the data and one sign win.
- The eight Street View sides above that the imagery can't tell, Rua Pascoal de Melo and Rua Morais Soares among them, and eight
  of the eleven paid by day and residents' at night.
- That every curb paid by day and residents' at night is the residents' every night and free by day on weekends: three signs say
  so (two kinds of hours), EMEL's data names no days.

## Questions for EMEL

Contact through dados.emel.pt (no role address found).

1. Could the dataset carry the August 2026 prices, and say which daily ticket zones also sell hours?
2. Loading bays (cargas e descargas) with their lines, as the residents' and paid ones are?
3. Are the "Tarifado + Residente noturno" curbs residents only every night, weekends included, from 19h (or 1h) to 9h, and free
   by day on weekends (the signs read so)? Could the data say the days?

## Launch (15 December 2026)

`lisbon` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s
order (configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node
scripts/cities/og-city.mjs lisbon` (the share card in Portuguese: "Saiba onde estacionar em Lisboa", an "ESTACIONAMENTO TARIFADO /
2.ª A 6.ª / 9–19 H" sign) and `npm run build:llms`, with: Portugal drawn as one of CURB's countries on /cities' Europe picture
(hub-map.mjs), Request a city's names (Lisboa, Lissabon, Lisbonne, Lisbona, by Lisbon district or Portugal, never for an
American Lisbon: api/_live-cities.js), app events from Portugal (api/client-error.js), the first visit checks' fourteenth map in
Europe, and the README's and /about's 60 cities. The curbs paid by day and residents' at night (717 rows) joined the same day in
the "paid, then residents only" view, with Valencia's orange zone (`node scripts/cities/lisbon.mjs`, configs.mjs, `city-page.mjs
valencia lisbon`, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`, `npm run build:llms`).

## Build

`node scripts/cities/lisbon.mjs` (the EMEL API's 9.8 MB and the Overpass answer, 25 MB, cached in `private/cache/lisbon/`), then
`node scripts/cities/configs.mjs`, the basemap (`basemap/cities/lisbon.pmtiles`, 3.4 MB, cut with `pmtiles extract` from
Protomaps build 20261214, box -9.235, 38.685, -9.075, 38.805, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs lisbon`, and `node scripts/check-city.mjs lisbon <site>` (its Portuguese checks included).
