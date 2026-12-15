# Geneva (République et canton de Genève, Switzerland)

Built 15 December 2026 (`scripts/cities/geneva.mjs` → `data/geneva/`), following [city-build.md](city-build.md) and the European
groundwork of [europe.md](europe.md). **Public since 15 December 2026** (`scripts/cities/public.mjs`). In Switzerland's French (lib/i18n-fr.js
`'fr-CH'`) and English. Build: `node scripts/cities/geneva.mjs [--refresh]` (inputs cached in `private/cache/geneva/`), tests: `npx vitest run
scripts/cities/geneva.test.mjs lib/i18n-fr-ch.test.mjs`. Every number below is in `data/geneva/report.json`. No people's names.

## Short version

- **The Canton maps every run of marked spaces on the public road**: "Stationnement sur la voie publique" (SITG
  OTC_STATIONNEMENT_V_PUBLIQUE, Office cantonal des transports), 13,651 lines along the curb, each with its type ("Gratuit 60 min",
  "Payant 90 min", "Gratuit jaune", "Cases 2 roues" …), its spaces and its street, updated daily. Its terms allow a free public map with
  the source credited (below).
- **4,241 sides on 2,965 blocks**: Blue Zone 2,953 (one hour with the parking disc, Monday to Saturday 8 to 19), paid 651 (CHF 2.80 an
  hour in the Ville de Genève, CHF 1.50 elsewhere, up to the posted stay: 90 minutes on 578 of them), free 287, yellow spaces 350 (no
  parking at any time for a car).
- **The Blue Zone is a kind of its own** (rule flag 512, Basel's, built on build/basel and brought here): "PARKING DISC / UNTIL 7PM"
  while the disc is needed, "FREE UNTIL / MON 8AM" otherwise, its card "1 hour max · Mon to Sat, 8AM to 7PM", and the macaron zone the
  side lies in (SITG OTC_MACARON: 2,775 of the 2,953 sides, 45 zones): "Blue Zone, macaron zone I (Jonction): no time limit with that
  macaron". A cerulean apart from the paid curbs' blue, on the map and on the share card's sign
  (owner pick 2026-12-15, "Launch with blue"). Since 15 December 2026 the kind is shared as the time limit kind (CLAUDE.md):
  Copenhagen's 3 hour zones and Brussels's blue zones, whose city.json `limit` has their sides say the stay ("Free for 3 hours / Until
  2PM"). Geneva's has no `limit`, so its page is byte for byte as launched.
- **Left out**: 664 sides of free white zones whose disc limit (30 minutes to 15 hours) holds at any hour of any day (OSR art. 48a al. 2
  b): the page has no view for a limit around the clock. The time limit kind could draw them with a `limit` in Geneva's city.json, the
  owner's call: its Blue Zone sides would then say the stay too. Also reserved spaces (two wheels, bikes, coaches, police, car sharing, charging,
  residents at night).
- **In Switzerland's French**: France's words ("voiture", "stationnement payant"), written as the Canton writes them: "8h–19h",
  "11h30", no space before ":" or "?", "CHF 2.80 l’heure · 90 minutes maximum", "Zone bleue", "Disque de stationnement", "amende
  d’ordre".
- **Street View**: Google showed no imagery on any Geneva street tried (25 points; user photo spheres only, mostly indoors), so the
  checks use Panoramax, the open street imagery (2023 to 2025): 13 sides read, **13 agree, 0 disagree** (8 Blue Zone on their blue
  lines, 2 paid on white bays, 3 free), 13 more inconclusive. Below.

## The licence

The dataset's own sheet (SITG, "Informations sur la fiche", metadata of 7 December 2026) reads « NIVEAU DE DIFFUSION Accès libre »,
« NIVEAU DE DIFFUSION FÉDÉRAL A - Accès libre », « RESTRICTION D'UTILISATION non renseigné ». opendata.swiss lists the same resources
under its "Open use" terms (`terms_open`). The communes layer (CAD_COMMUNE) is level A too.

The terms, « Conditions d’utilisation des données du Portail SITG », version adopted and published on 19 May 2026 (the PDF in every
extract, the same file as https://sitg.ge.ch/ressources/conditions-utilisation-donnees links):

> 4.1.1. Dans une perspective d’ouverture des données publiques, la Direction met à disposition des Utilisatrices ou des Utilisateurs,
> en libre accès, les Données de Niveau A, qu’elles soient destinées à un Usage privé ou à une Utilisation à des fins commerciales. Ainsi,
> les Utilisatrices et Utilisateurs sont encouragés à utiliser ces données dans le cadre de leurs propres projets, dans le respect des
> présentes CU.

> 5.3.1. Lorsque l’Utilisatrice ou l’Utilisateur publie une Donnée du Portail SITG, l’Utilisatrice ou l’Utilisateur doit mentionner, de
> manière clairement visible, la source de la Donnée concernée, la date ou la fréquence de mise à jour de la Donnée, à tout le moins
> sous la forme suivante : « Source : Portail des données SITG (État de Genève), téléchargé et/ou extrait en date du […]. ».

> 5.3.2. Lorsque l’Utilisatrice ou l’Utilisateur modifie une Donnée du Portail SITG, en fait une utilisation dérivée ou l’intègre dans
> une compilation, l’Utilisatrice ou l’Utilisateur doit mentionner, de manière clairement visible, la source ainsi que la modification,
> l’utilisation dérivée ou la compilation, au moyen par exemple de la formulation suivante : « services, applications, cartographie,
> images ou vidéos générées avec l’intelligence artificielle ou un logiciel l’utilisant, réalisé sur la base de Données du Portail SITG,
> imprimé et/ou extrait en date du […]. ».

The terms page sums level A up as: « Vous pouvez utiliser ce jeu de données à des fins privées. Vous pouvez utiliser ce jeu de données à
des fins commerciales. Vous devez obligatoirement indiquer la source (ex : « Données SITG », date/fréquence d’extraction) et, le cas
échéant, les traitements effectués sur le jeu de données. » and « vous pouvez reproduire, copier, transmettre, diffuser, publier, adapter,
modifier, transformer, combiner le jeu de données notamment pour la création d’informations dérivées, de votre propre produit ou
d’application, y compris pour une utilisation commerciale. »

No agreement to sign, no fee, derived data allowed. (Level A* data would need a request before any use other than private, and level B an
agreement: neither applies.) Also in the terms: the data is « en l’état », without warranty (4.4.1); no re-identifying people (5.4.2, the
layer holds no personal data); third parties shown the data are told of the terms (5.5.1).

What CURB does for 5.3: city.json `credit` (the menu and the welcome card) says "Map made from data of the Portail des données SITG (État
de Genève), extracted on <date>. Streets: © OpenStreetMap contributors (ODbL)", in French « Carte réalisée sur la base de données du
Portail des données SITG (État de Genève), extraites le <date>. », linking the terms; segments.json's `_meta.license` and the sources on
the about page carry the same source and date. The date is the build's extraction, rewritten by each build. segments.json is also a
derived database of OpenStreetMap (its blocks), offered under the ODbL and marked so.

Contact for the data, if ever needed (not written to): the Office cantonal des transports, through the dataset's sheet on sitg.ge.ch.

## How parking works

Sources, read 15 December 2026: the Fondation des Parkings' "Zones blanches et zones bleues" (geneve-parking.ch), the Ville de Genève's
"Stationnement et places de parking à Genève" (geneve.ch), the Canton's "Stationner à Genève" (ge.ch), the RaLCR (rsGE H 1 05.01, art. 5,
7A to 7G), the federal OSR (RS 741.21, art. 48a, 48b, état le 1er octobre 2026), the fixed fines list (OAO, RS 314.11, annex 1,
état le 1er août 2026), the Canton's holidays (ge.ch).

1. **Blue Zone** (« Gratuit 60 min », 5,113 lines, 27,197 spaces): « La durée de stationnement avec le disque est limitée à 1 heure, du
   lundi au samedi de 08h00 à 19h00 » (Fondation des Parkings); OSR art. 48a al. 2 a: « les jours ouvrables, la durée du stationnement
   est limitée pour les véhicules entre 8 et 19 heures ». The Ville: « En arrivant entre 11h30 et 13h30, le stationnement est autorisé
   jusqu’à 14h30 », « Dès 19h et jusqu'à 8h il n’est pas nécessaire d'apposer le disque de stationnement, pour autant que le véhicule
   soit de nouveau engagé dans la circulation avant 8h du matin », « Les jours fériés sont considérés comme des dimanches dans les zones
   bleues ». A macaron (CHF 200 a year for residents, 400 for businesses, RaLCR art. 7E) parks « sur les zones bleues de leur secteur sans
   limite de temps »; day macarons « tout public » cover every Blue Zone.
2. **Paid white zones** (« Payant 30/60/90/120 min », « illimité », « 15 heures »): « limitées à 30 minutes: à proximité des commerces et
   des offices de poste; limitées à 90 minutes: dans le quartier des banques et le centre-ville » (the Ville). The rate, RaLCR art. 5:
   « 2,80 francs à l’intérieur de la zone délimitée par les rues et places de la Ville de Genève », « 1,50 franc en dehors de la zone […]
   et dans tout le reste du canton »; the Fondation des Parkings: « un tarif horaire de CHF 2.80 en Ville de Genève et de CHF 1.50 en
   dehors de cette zone ». Pay at the meter by plate (francs, euros, card) or by phone (« code unique 1200 » in the Ville). **The paid
   hours are not on any page read**: the Fondation des Parkings' 2021 directive on white zones (its server down on 15 December) gave
   working days, Monday to Saturday 8:00 to 19:00, in the Ville de Genève, as a search engine's summary of it says; the build uses Monday
   to Saturday 8 to 19, holidays off, and the Street View checks look for the hours on a meter (below).
3. **Free white zones with a disc** (« Gratuit 30/120/180/240 min », « 8 heures », « 15 heures »): « Zones blanches gratuites limitées à 2
   heures, 3 heures ou 15 heures. Avec utilisation du disque de stationnement bleu à une seule fenêtre. Même si la place est gratuite,
   l'absence de disque entraînera une verbalisation. » OSR art. 48a al. 2 b: « les véhicules peuvent être garés au maximum durant le temps
   indiqué sur la plaque complémentaire », at any hour (the Ville: holidays are not Sundays when « le panneau indique "disque 3h" ou
   "disque 15h" sans complément »). Left out (above).
4. **Yellow spaces** (« Gratuit jaune », « Stationnement interdit »): « Les cases jaunes, dites "de livraison" avec deux diagonales qui
   se croisent et les lignes jaunes interrompues par des "X" sont des emplacements interdits au parcage, de jour comme de nuit. […] elles
   permettent l’arrêt de véhicules pour charger et/ou décharger des marchandises ou laisser monter et descendre des passagers. Il n’est
   par contre pas permis d’y stationner (art. 79a Ordonnance sur la signalisation routière) » (ge.ch). The layer's « Gratuit jaune » also
   holds yellow bays reserved to the users a sign names (OSR art. 79 al. 4: a disabled bay, "Max 3h00", on Rue de la Coulouvrenière in
   the Street View checks below). For a car without that right both are no parking: drawn as no parking at any time, holidays too, the
   line under the facts saying which is which.
5. **Fines** (amende d’ordre, OAO RS 314.11, annex 1, état le 1er août 2026, read on Fedlex): overstaying 200 a to c, CHF 40 up to 2 hours over, 60 up to 4, 100 up to 10; no disc 202.1,
   CHF 40; the meter not paid 203.3, CHF 40; a box or line closed to parking 255 and 256, CHF 40 up to 2 hours. `tow` is "sometimes": the
   RaLCR (art. 8) tows for works and events after 3 days' notice; no page says when a car in a yellow space is towed.
6. **Holidays**: the Canton's nine (ge.ch « Jours fériés officiels »): Nouvel An, Vendredi-Saint, Lundi de Pâques, Jeudi de l'Ascension,
   Lundi de Pentecôte, Fête nationale, Jeûne genevois (the Thursday after the first Sunday of September), Noël, Restauration de la
   République (31 December). `holidayRule: 'all'`: the Blue Zone and the paid hours stop; yellow spaces hold (flag 1).

## What the Canton publishes

| Need | Layer (SITG, level A) | Notes |
|---|---|---|
| Every run of marked spaces | OTC_STATIONNEMENT_V_PUBLIQUE (FeatureServer, read in WGS84) | 13,651 lines, NOM_RUES (family names in capitals: "Rue Philippe-PLANTAMOUR"), TYPE_STATIONNEMENT (29 values), NOMBRE_PLACES; drawn along the curb, 2 to 6 m off the street's centerline (97.5% of pieces over 1.5 m off it) |
| Communes | CAD_COMMUNE | 44 communes and the Ville de Genève's four sections: the tariff area and a block's `h` |
| Macaron zones | OTC_MACARON | 53 zones (ZONE_MACARON "K", NOM_SECTEUR "Grand-Pré"), « les habitants et entreprises peuvent acquérir des macarons qui leur permettent de stationner sans limite de temps dans les zones bleues de leur secteur »: named on a Blue Zone side's card |
| Streets | OpenStreetMap (Overpass, the canton's area) | 15,634 ways (no motorways, no unnamed service ways); ODbL |

## How it was built

- Each line is cut into pieces of about 10 m; a piece goes to the block whose line runs beside it (within 25 m on its own street, 8 m on
  another, within 32° of it), on the side it lies; a piece within 1 m of the centerline has no side and is dropped. 24,657 of 26,131
  pieces placed, 24,396 on their own street.
- A side takes the use with the most curb among the Blue Zone, paid, free, free white zone with a disc and yellow space, with 5 m of it and
  half as much as its reserved spaces or 20 m. A paid side takes the posted stay of most of its paid curb and the tariff of the area most
  of it lies in (CHF 2.80 in the Ville de Genève's sections, CHF 1.50 elsewhere): GE90 485 sides, CT90 93, GE30 24, CTU 20, CT30 11, CT900 9,
  GE60 4, CT120 4, CT60 1.
- A Blue Zone side's card names the macaron zone its block's middle lies in ("ZBK" in segments.json `paid`; "ZB", plain "Blue Zone",
  for the 178 sides outside every zone).
- Sides are named by the compass (the lines carry no house numbers); a block's `h` is its commune, the Ville de Genève's by section.

## Result (15 December 2026)

2,965 blocks, 4,241 sides (1,276 blocks with both): Blue Zone 2,953 (2,775 in a macaron zone), paid 651, free 287, yellow spaces 350.
Skipped: 664 free white zones with a disc limit, 927 sides with no space a car may use (two wheels, bikes), 53 mostly reserved.
segments.json 1.45 MB; basemap `basemap/cities/geneva.pmtiles` 13.1 MB (planet 20261214, z0 to 13).

## Street View checks (15 December 2026)

Google Street View first: in headless Chrome its lookup found no imagery at any of 25 Geneva points (Rue de Carouge, Rue de Lausanne,
Boulevard Carl-Vogt, Rue de la Servette, the quays), only people's photo spheres, mostly indoors (an office, a clinic). So the checks use
[Panoramax](https://api.panoramax.xyz), the open street imagery (CC BY-SA 4.0): 34,818 pictures over the canton, 2023 to 2026. A picture
counts for a side when it was taken 4 to 22 m from that side's own lines of its kind and looks at them (scratch script, not committed).
26 sides were looked at; 13 could be read:

| # | Side (block) | Map | Picture (Panoramax) | What the curb shows | Verdict |
|---|---|---|---|---|---|
| 1 | Avenue Alice-et-William-Favre, northeast (by Avenue Ernest-Hentsch) | Blue Zone | 1ad53dac, 16 May 2025 | cars along a blue line | agrees |
| 2 | Rue Richard-Wagner, north (Rue de Montbrillant to Rue du Valais) | Blue Zone | 3cf08976, 16 May 2025 | cars along a bright blue line | agrees |
| 3 | Rue Richard-Wagner, south (same block) | Blue Zone | 627572cd, 16 May 2025 | cars along a blue line, past a works fence | agrees |
| 4 | La Voie-Creuse, west (by Rue Thomas-Masaryk) | Blue Zone | f786fde8, 16 May 2025 | cars along a blue line | agrees |
| 5 | Rue de la Coulouvrenière, south (by Rue du Tir) | Blue Zone | 8d9d6a69, 6 Sep 2023 | cars on blue lines; a yellow disabled bay ("Max 3h00") at the end | agrees |
| 6 | Chemin De-La-Montagne (Chêne-Bougeries), southeast | Blue Zone | de3e89b0, 16 May 2025 | a blue lane line, works materials on its first metres, cars beyond | agrees |
| 7 | Chemin De-La-Montagne, northwest | Blue Zone | 60e8fee3, 16 May 2025 | angled bays with blue lines | agrees |
| 8 | Chemin Pontverre (Confignon), southeast | Blue Zone | 8067866e, 6 Sep 2023 | cars on a blue line | agrees |
| 9 | Rue François-Diday, west (Rue de Hesse to Rue Bovy-Lysberg) | paid, CHF 2.80, 90 min | 13679958, 15 Sep 2025 | a car in a white bay, an empty one beside it | agrees (no meter in view) |
| 10 | Quai Turrettini, south | paid, CHF 2.80, 90 min | 600a09d7, 6 Sep 2023 | cars in white bays along the river walk | agrees (no meter in view) |
| 11 | Rue du Vieux-Four (Aire-la-Ville), southeast | free | be871353, 6 Sep 2023 | cars along the curb, no marking, sign or meter | agrees |
| 12 | Chemin de Saule (Bernex), north | free | ba7b412a, 6 Sep 2023 | cars in white bays, a yellow box at the corner | agrees |
| 13 | Chemin des Chaumets (Collex-Bossy), west | free | a6ed1c15, 29 Sep 2024 | cars in white-cornered bays, no sign or meter | agrees |

13 of 13 agree, none disagrees: the one in six that would stop the city is not reached. Could not be read (13): Avenue
Alice-et-William-Favre southwest (blurred), Rue Thomas-Masaryk north (too far), Rue du Valais southeast (works), Rampe de la Treille,
Rue de Montbrillant west and Promenade du Pin (the run out of view), Chemin Gustave-Rochette (the bay color unreadable), Rue Hoffmann
southeast, Chemin des Olliquettes (behind a railing), Rue François-Diday west's yellow block (a van in a white bay at its end), Quai du
Mont-Blanc northwest (traffic lanes), and two Google photo spheres. Pictures 1 to 8 settle that « Gratuit 60 min » is the Blue Zone, in the
city and in Chêne-Bougeries and Confignon. The two paid sides show white bays but no meter, so the paid hours stay unchecked (below).

Two more, from the Canton's March 2024 aerial photo (SITG, about 5 cm): Rue de la Servette, southwest, by Rue Henri-Veyrassat (yellow
space): a truck loading in a yellow box, agrees; Rue Alexandre-Calame, southeast (yellow spaces): the 2023 and 2024 photos show three
white bays with cars where the 2026 data has « Gratuit jaune » (3 spaces) and bikes, so the marking may have changed since: can't tell.

## What the page says

Built in English; the page shows French (Switzerland's) unless the browser's first language is English. A Blue Zone side at 11 AM on
a Wednesday (Rue de la Coulouvrenière, south):

    DISQUE DE STATIONNEMENT
    JUSQU’À 19H
    Rue de la Coulouvrenière · Rue du Tir
    1 heure maximum
    Du lun. au sam., 8h–19h
    Zone bleue, zone macaron I (Jonction): sans limite de temps avec ce macaron
    Zone bleue, du lundi au samedi de 8h à 19h: placez la flèche du disque sur le trait qui suit l’heure d’arrivée, puis vous avez une
    heure; en arrivant entre 11h30 et 13h30, vous pouvez rester jusqu’à 14h30. Dès 19h, pas de disque si vous repartez avant 8h. Sans
    disque ou durée dépassée: amende d’ordre de CHF 40.

In English: "PARKING DISC / UNTIL 7PM", "1 hour max", "Mon to Sat, 8AM to 7PM", "Blue Zone, macaron zone I (Jonction): no time limit with
that macaron". At night, on a Sunday or a holiday: "Gratuit jusqu’à / lun. 8h" ("FREE UNTIL / MON 8AM"). A paid side (Rue François-Diday,
west): "STATIONNEMENT PAYANT / JUSQU’À 19H", "CHF 2.80 l’heure · 90 minutes maximum", "Du lun. au sam., 8h–19h", "Ville de Genève", "Payez à
l’horodateur avec votre numéro de plaque (francs, euros ou carte), ou par mobile (code 1200 en Ville de Genève)", "Sans paiement: amende
d’ordre de CHF 40. …". A yellow space: "STATIONNEMENT INTERDIT / EN PERMANENCE", "AMENDE CHF 40" and the line on reserved spaces. A free
side: "STATIONNEMENT GRATUIT / TOUTE LA JOURNÉE" and its own line (city.json freeAfterpass).

What the page shows of the Blue Zone, honestly: the disc's hours, its one hour and the macaron zone; the hour runs out on the driver's own
disc, so no side counts it down (Copenhagen's and Brussels's pages, with city.json `limit`, count it from now), and the lunch rule (until 14:30) and the night rule are in the line under the card, not in the headline.
None of these sides has alerts (as Basel's and Austin's paid sides); the parking timer is there for the disc or the ticket, its push in
France's French (configs.mjs dialect 'fr-FR'). Screenshots: ~/Documents/curb-next-cities/shots/geneva-bluezone-fr.png, geneva-bluezone-en.png,
geneva-paid-fr.png, geneva-paid-en.png.

## What the map can and cannot say

- It can say: this side is Blue Zone (one hour with the disc, Monday to Saturday 8 to 19, free on holidays, no limit with its macaron
  zone's macaron), paid at its area's rate up to its posted stay, free, or a yellow space (no parking at any time for a car); the fines.
- It cannot say: the free white zones whose disc limit holds at any hour (664 sides left out), a mixed side's minority (a yellow box or
  a disabled bay on a Blue Zone side), reserved spaces, temporary bans for works or markets, house numbers.
- A blank street is not in the data, or is a left out kind: not free.

## Questions for the Canton

1. The paid white zones' hours (Monday to Saturday 8 to 19?) and whether holidays stop them, in the data or on a page.
2. Whether "Stationnement interdit" lines are yellow lines with crosses (OSR art. 79a) or something else, and what "Gratuit jaune spécial"
   and "Habitant / nuit" mean.
3. Whether a "Gratuit 60 min" line can be a white zone with a 1 hour disc limit (around the clock) rather than the Blue Zone.

## The launch (15 December 2026)

- curb.guide/geneva is indexed, with the French share card ("Sachez où vous parquer à Genève", a "ZONE BLEUE, LUNDI AU SAMEDI, 8–19 H"
  sign, "avec les données du Canton (SITG)"); its description, menu link and manifest say "the Canton of Geneva's open data (SITG)"
  (city.json words.source), its readable pages the Canton's holidays and parking page (words.owner, agency "État de Genève"), and the
  SITG's source line, on /geneva/about, /cities and in llms-full.txt, "map made from data of the Portail des données SITG (État de
  Genève), extracted on <date>" (terms 5.3.1 and 5.3.2).
- Switzerland on Europe's picture (`scripts/cities/hub-map.mjs` CONTINENTS Europe `main`) and its own group on /cities, Request a city's
  names (Genève, Genf, Ginevra, Ginebra, by Switzerland, Suisse, Schweiz, Svizzera or the canton, never for an American Geneva:
  api/_live-cities.js), app events from Switzerland (api/client-error.js), the About page, the README and llms.txt.
- The readable pages (/geneva/about, /geneva/n) are English, as France's; /geneva/about names the Blue Zone (city-pages.mjs counts its
  sides).
- Still open: the free white zones with a disc limit around the clock (664 sides; the time limit kind exists since 15 December 2026,
  so they wait on the owner's call above), the paid
  hours read on a meter (Questions for the Canton, 1), and a native reader's pass over the Swiss French.

## Build

`node scripts/cities/geneva.mjs` (about 30 MB cached), `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/geneva.pmtiles`,
cut with `pmtiles extract` from Protomaps build 20261214 over basemap-city.mjs's region, z0 to 13), `node scripts/cities/city-page.mjs
geneva`, `node scripts/cities/og-city.mjs geneva`, and `node scripts/check-city.mjs geneva <site>`.
