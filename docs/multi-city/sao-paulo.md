# São Paulo, Brazil

Built 18 December 2026 by [city-build.md](city-build.md), in Brazil's Portuguese (lib/i18n-pt.js, `'pt-BR'`), on the Portuguese layer
Lisbon started ([lisbon.md](lisbon.md)). **A preview**: not in `scripts/cities/public.mjs`; its launch commit waits on the owner (branch
`build/sao-paulo-launch`). Build: `node scripts/cities/sao-paulo.mjs [--refresh]` (inputs cached in `private/cache/sao-paulo/`), tests:
`npx vitest run scripts/cities/sao-paulo.test.mjs lib/i18n-pt.test.mjs lib/notify-core-pt.test.mjs sweep-window-words.test.mjs`. Output:
`data/sao-paulo/segments.json` (1.9 MB), `city.json`, `report.json`; the build's numbers below are in `report.json`. No people's names.

## Short version

- **The Zona Azul**, São Paulo's paid street parking, run by CET (Companhia de Engenharia de Tráfego): pay with a **CAD** (Cartão
  Azul Digital) bought in an app, **R$ 6,95** since 20 January 2026; **one CAD is one hour, two at most**; around the Ibirapuera and
  Aclimação parks one CAD is two hours, four at most, and at Praça Charles Miller (the Pacaembu stadium) three, six at most. The
  hours are each face's own, most often Monday to Friday 7 to 19 and Saturday 7 to 13. Without a CAD, or past its time: a serious
  infraction (CTB art. 181, XVII), **R$ 195,23** and 5 points, and the car can be towed.
- **The data is the City's** (GeoSampa's `geoportal:zona_azul`, source CET, loaded 12 December 2026, **CC BY-SA 4.0**): 4,595 lines
  along the curb, each a face of a block with its side by house number parity (PAR / IMPAR), its spaces by kind and its hours on
  weekdays, Saturdays, Sundays and holidays. Placed on OpenStreetMap streets (ODbL): `segments.json` is a derived database of both,
  offered under the ODbL and, for the City's content, CC BY-SA 4.0 (its `_meta.license` says so, crediting GeoSampa / Prefeitura de
  São Paulo with CET as the source).
- **3,578 blocks (4,014 with the pieces of cut blocks), 5,247 sides**: 5,163 under the general rule, 79 by the Ibirapuera and
  Aclimação parks, 5 at Praça Charles Miller; 1,679 blocks with both sides; 126 sides with Sunday and holiday hours. 46 of the City's
  96 districts (the welcome card's 42). 530 sides are drawn only along their lines (482 blocks cut), Lisbon's rule.
- **Left out**: 243 lines whose spaces are only for trucks (84, Zona Azul Caminhão, most with no hours in the layer), charter buses
  (9), elderly or disabled permit holders (138), or have no hours at all (12); and 475 placed sides (a few spaces on a long block, less
  than a space, or mostly a kind left out).
- **Holidays**: the City's own notices settle it (below): on a holiday the Zona Azul runs only where its signs give holiday hours,
  which are this layer's lines with holiday hours; everywhere else it is free.
- **Street View**: the 12 sides read on 18 December 2026: 8 agree, 1 partly, 1 disagree, 2 inconclusive (below).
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
| Districts | `geoportal:distrito_municipal` | 96 polygons, each block's neighborhood (`h`), accents put back (`DISTRICTS`) |
| Licence | the City's page (SEI process 6066.2020/0003044-4) | GeoSampa's data are not public domain: CC BY-SA 4.0 |

CET's own map download (`shapesZonaAzul.zip`, linked from its Zona Azul map page, no licence stated) carries more: each face's CAD time
(`r1TempoCar`) and the truck bays' second rule. It was read only to check this build (below), never published.

## How it was built

- **Lines to sides.** Each line cut into 5 m pieces; each piece on the nearest OSM block of its street within 30 m running within 37°
  of it (the layer's abbreviated name matched word by word: "R DR EDUARDO DE S ARANHA" is "Rua Doutor Eduardo de Souza Aranha", an
  abbreviation being a word's first letter and some of its letters in order), else any street within 10 m: 87,152 of 87,498 pieces
  (84,738 on their own street); 11 lines not placed, most of Praça Charles Miller's (its spaces are on the plaza, off its roads).
- **Sides by parity.** A street's odd numbers are on one side: each block's odd side is the one its odd line lies on (where the
  block has both, odd and even, the one further left is the left curb, even when OSM's centerline is off the middle of the street;
  with one, its pieces 2 m or more off the line, 80% agreeing), and each piece goes on its parity's side. 3,537 pieces moved by it;
  of the 349 km clearly off the line, 0.7% lay across from their parity's side. Sides are labelled "Lado par" / "Lado ímpar" as CET
  names them, `o` the odd side.
- **A side's rule** is the hours of most of its curb, kept with 5 m of it and a quarter of the block (less 20 m of corners) or 30 m
  (Lisbon's thresholds); drawn only along its lines where they cover under 60% of the curb (Lisbon's `sideSpans`).
- **Rules**: paid, flag 128 (a holiday stops them): weekdays, Saturday and Sunday as the line gives them, the holiday hours on the
  holidays' dates (`hol`, flag 128 | 1); "23:59" is midnight, "18:00" to "02:00" crosses it. The paid card's entry (`paid`): `za`
  "R$6.95 an hour · 2 hours max · Zona Azul"; `parque` (a line with Sunday hours whose nearest named park, within 600 m, is Ibirapuera
  or Aclimação) "4 hours max · Zona Azul by the park: R$6.95 a CAD, 2 hours each"; `pacaembu` "6 hours max · Zona Azul at Praça
  Charles Miller: R$6.95 a CAD, 3 hours each".
- **The check against CET's map download**: its 120 minute CADs are the Ibirapuera (41 faces), Museu do Ipiranga (13), Aclimação (9),
  Moema (2), Perdizes (2) and Tatuapé (3) parks' faces, its 180 minute ones Praça Charles Miller's (and five charter bus rules).

## Street View checks

**8 agree, 1 partly, 1 disagree, 2 inconclusive.**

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

The pushes (lib/notify-core.js `COPY_PT['pt-BR']`, by the city's `dialect`): a paid side has no alert, as Lisbon's; the parking timer
says "⏱ Seu tempo está acabando" / "Suas 2 horas na Rua Augusta acabam às 15h40."; "I moved my car" is "Já tirei o carro" on the web
push's button (api/send-notifications.js) and answers "Entendido" / "Tudo certo" / "Vaga liberada". A sweep or no parking rule, which
São Paulo hasn't, has Brazil's words too ("🧹 Amanhã tem limpeza", "a varrição passa às 7h", "Tire o carro antes. O carro pode ser
guinchado."). Portugal's words never change: none of Brazil's runs on a `'pt-PT'` page or watch.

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

- It can say: this side is Zona Azul until 19h (or 13h on Saturdays, or at night by the Theatro Municipal), at R$ 6,95 a CAD for two
  hours at most (four by the Ibirapuera and Aclimação parks, six at Praça Charles Miller); free on Sundays and holidays, except on the
  sides whose signs give Sunday and holiday hours; along a block whose spaces cover part of it, where they are.
- It cannot say: the truck, charter, elderly and disabled bays (left out; the truck bays' hours aren't in the layer), a face's CAD time
  where it isn't the general hour (only the named parks and Praça Charles Miller's come from CET's page), "proibido estacionar" signs,
  loading zones outside the Zona Azul, the rodízio (a driving rule by plate), and temporary signs. A street the map leaves blank is not
  in the data, not free. An address search finds the street, not the number: the layer gives no house numbers.

## Decisions for the owner

1. **Launch** (branch `build/sao-paulo-launch`, not pushed): data + licence + gates are done; Street View isn't. Recommendation: read
   the 12 sides above in Chrome first (your standing rule), then launch.
2. **The other park areas** (Água Branca, Piqueri, Bicicletas, Museu do Ipiranga): CET's map download gives their faces 2-hour CADs too,
   but CET's page names only Ibirapuera and Aclimação. The map gives them the general rule (an hour a CAD, 2 hours at most), the
   stricter reading. Recommendation: keep it until a sign read in Street View says 2 hours.
3. **Truck bays (Zona Azul Caminhão)**: 84 lines with only truck spaces, most without hours in the layer, are left out. Perth's loading
   zone kind could draw the few with hours. Recommendation: leave them out; they are no car's rule.
4. **Carnival**: a "ponto facultativo", not a holiday: the map keeps the Zona Azul paid (the stricter reading).

## Questions for CET (none sent; the holiday one was asked on 14 December)

1. Is the Zona Azul free on holidays where the sign gives no holiday hours? (The City's notices say it runs only in the parks, the
   Mercado da Cantareira, Praça Charles Miller and the Museu do Ipiranga.)
2. Could GeoSampa's layer carry each face's CAD time and the truck bays' hours, as CET's own map download does?

## Launch (prepared on 18 December 2026, branch `build/sao-paulo-launch`, not pushed)

`sao-paulo` joins PUBLIC in `scripts/cities/public.mjs` (its comment's date and Street View result are the owner's to fill), then the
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
README's and /about's 71 cities, Brazil among the countries. Two words fixed in its build: the share card's line ("…com o horário e o
preço.", no lone word) and the tagline ("the Zona Azul's paid curbs on every street").

## Build

`node scripts/cities/sao-paulo.mjs` (GeoSampa's two layers, 3.2 MB and 4.9 MB, and Overpass's roads around the lines, 389 cells of
0.005°, plus the named parks, cached in `private/cache/sao-paulo/`), then `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/sao-paulo.pmtiles`, 9.3 MB, cut with `pmtiles extract` from planet 20261217 over basemap-city.mjs's region, z12 tiles
around the blocks, to z13; its line in `basemap/cities/index.json`), `node scripts/cities/city-page.mjs sao-paulo`, and `node
scripts/check-city.mjs sao-paulo <site>`.
