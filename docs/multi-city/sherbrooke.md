# Sherbrooke, Quebec

Built 2026-12-08 by [city-build.md](city-build.md), on Calgary's and Winnipeg's declared model ([calgary.md](calgary.md),
[winnipeg.md](winnipeg.md)) and Montréal's French ([montreal.md](montreal.md)). Build: `node scripts/cities/sherbrooke.mjs
[--refresh]` (inputs cached in `private/cache/sherbrooke/`, about 30 MB), tests: `npx vitest run scripts/cities/sherbrooke.test.mjs`.
Output: `data/sherbrooke/segments.json` (2.4 MB, 0.38 MB gzipped), `city.json`, `report.json`, and `winter.json` (the City's calls by night,
written once as no nights; the 15 minute refresh keeps its own in the store) Public since 2026-12-08 (`scripts/cities/public.mjs`; owner: "All four now"). Every number below is in `report.json`.

## Short version

- One rule, citywide: from **November 15 to March 31**, no parking on any public street from **midnight to 7 AM**, every night,
  **unless the City lifts the ban for that night** ("levée d'interdiction") with a notice on its site by **4 PM**. Both sides. A
  ticket of **$130** at least (up to $1,000), and the police can tow.
- The ban is the default, not a declaration. The research note and the brief read it as "during snow removal operations"; the
  bylaw (article 5.2.25) bans every night of the season and article 5.2.26 lifts it night by night. The City: "Vous n'êtes pas
  en mesure de valider s'il y a une levée de l'interdiction? Ne vous stationnez pas de nuit dans la rue." Last two winters the
  ban stayed in effect on **52 of 137 nights** each; this season, 1 of the first 24 (November 27).
- **6,304 blocks, 12,608 sides**: every public, named street of the City's Segments de rue. House numbers on 5,309 blocks
  (the odd side on 5,145), and the address points agree with those sides 99.8% of the time. 98.7% of the blocks lie along the
  City's own snow clearing network.
- The City publishes each night's state as **JSON**, the same answer its page's widget reads: lifted, in effect, or pending until
  about 4 PM. A watch can follow it exactly (below).
- **Per night, on by default** (shared code of 2026-12-08, city.json `winter.nightly: { default: 'on', decides: 16 }`): every
  night shows the ban unless the City lifts it; the City's state for the coming night is read every 15 minutes, a lifted night
  shows as lifted, and a street's alert comes once a night the City keeps the ban, after its 4 PM notice.

## How the rule works

Sources: the City's page (https://www.sherbrooke.ca/fr/services-a-la-population/stationnement/stationnement-hivernal-de-nuit, and
its English page "Overnight street parking"), its history of past nights
(https://www.sherbrooke.ca/fr/services-a-la-population/stationnement/stationnement-hivernal-de-nuit/historique-stationnement-hivernal-de-nuit)
and Règlement no 1300 (consolidated text, last modified 2026-11-04,
https://contenu.maruche.ca/Fichiers/3337a882-4a53-e611-80ea-00155d09650f/Sites/333dd3d3-915d-e611-80ea-00155d09650f/Documents/Reglements%20municipaux/reglement-1300-texte.pdf).

- The page: "À Sherbrooke, du 15 novembre au 31 mars, le stationnement de nuit dans les rues est interdit (de minuit à 7 h).
  Toutefois, certaines nuits de l'hiver pourront faire l'objet d'une levée d'interdiction." "Dès 16 h, chaque jour, vérifiez sur
  notre site Web si une levée de l'interdiction de stationner de nuit est en vigueur pour la nuit à venir." "Les levées
  d'interdiction ne s'appliquent pas aux endroits où le stationnement est interdit par la signalisation." "Votre voiture est
  remorquée? Contactez le 819 821-5858."
- Article 5.2.25: "Il est défendu de stationner un véhicule sur un chemin public de la Ville pendant la période de neige, soit du
  15 novembre au 31 mars, de 0 h à 7 h, sauf aux endroits suivants si une signalisation temporaire n'interdit pas le
  stationnement": a list of 21 downtown street stretches (Aberdeen, Ball, Brooks, de l'Esplanade, Gillespie, Gordon, High, Island,
  LaRocque, Laurier, de la Magog, Olivier, Sanborn, Winter, Adélard-Collette), reserved to "Q" permit holders on the streets of
  article 5.2.98 (Aberdeen, Ball, Brooks, Gillespie, Gordon, Laurier, Sanborn).
- Article 5.2.26: the ban "est levée lorsqu'un avis est publié à cet effet sur la page d'accueil du site internet de la Ville",
  "Un avis est nécessaire pour chaque nuit", "publié au plus tard à 16 h 00 précédent la nuit", and only when no more than 5 cm of
  snow is forecast and no winter maintenance is under way or planned for the night.
- Article 5.2.97: street parking permit holders too, except "Q - résident", "Q - visiteur", "X" and "Y" permits where they are
  valid. Article 5.2.60: Communauto spaces. Article 5.2.27: buses on 105 m of rue de la Rand. Not mapped.
- Article 5.2.244: "une amende minimale de 130,00 $ et d'au plus 1 000,00 $" (a person). Article 5.2.16: the police may move a
  car parked against the chapter "aux frais du propriétaire". city.json: fine `$130`, tow `sometimes`.
- No holiday exception (flag 1). Holidays listed for the time core: Quebec's statutory holidays, the list Montréal's build carries
  (CNESST; its page answered with a browser challenge from here, so it was not fetched again).

Time: Eastern, with daylight saving (America/Toronto, as Montréal). A night is named by its morning, as the City does: "La date du
15 novembre fait référence à la nuit du 14 novembre au 15 novembre. Donc de minuit à 7 h, le 15 novembre."

## The data

| Need | Dataset | Notes |
|---|---|---|
| Block lines, house numbers | **Segments de rue** (donneesouvertes-sherbrooke, SegmentRue FeatureServer, edited 2026-12-07) | 7,773 segments, each served twice (15,546 rows, the repeats identical): `ID` (the block id), `TOPONYMIE` ("Rue King Ouest"), `TYPERUE`, `TYPESEGMENTRUE` (Locale, Artère, Collectrice, Chemin privé, Autoroute), house numbers at each end of each side "selon le sens de numérisation", line (741 MultiLineStrings, parts joined end to end) |
| Check | **Priorités de déneigement des rues** (PrioriteDeneigement) | 14,304 rows (each line twice): `ID` (its own, not the segments'), `PRIORITE` 1, 2, 3 or "Juridiction provinciale (MTQ)" |
| Check | **Adresses** (Adresse) | 70,977 address points: `NO_CIVIQUE`, `RUE` ("RUE KING O"), point. Only those fields are read; no names of people |
| Borough | **Arrondissements** (Arrondissement) | 4 boroughs (each twice); a block's `h` (Fleurimont, Lennoxville, Les Nations, and Brompton, Rock Forest, Saint-Élie and Deauville's borough under its official name) |

License: all four are under **CC BY 4.0** (each item's licence on the portal: "Attribution 4.0 International", owner "Ville de
Sherbrooke"), which allows reuse in a free public app with attribution; `sources` in city.json names each one. The Districts
électoraux layer was not used: it carries councillors' names.

### How it was placed

- **What the ban covers**: every named public street, leaving out highways and their ramps, exits and interchanges (220), private
  roads (81, "Chemin privé"), lanes (5) and unnamed pieces (783, most of them entrances and ramps). Provincial (MTQ) roads that
  are not highways are kept: the bylaw says "chemin public de la Ville", and showing the ban is the safe reading (224 blocks).
- **Blocks**: segments of the same street joined where nothing else meets them: 6,684 segments become 6,304 blocks. `c` is the
  first segment's `ID`; a single segment keeps its direction. `s` the City's name with its generic in lower case, as Montréal and
  Trois-Rivières write it ("rue King Ouest"), `l` the cross streets at each end (followed along the block's own street through
  forks and roundabouts; 23 blocks have none), `h` the borough of its middle.
- **Sides and numbers**: both sides of every block, named by compass (the ban closes both). `n` from the City's ranges on 5,309
  blocks, `o` (the odd side) on 5,145: the ranges are left (gauche) and right (droite) of the way each segment was drawn, swapped
  for a piece drawn against the block. Check: 63,764 address points placed beside the nearest block of their street within 50 m;
  where the block's odd side is known, the point's parity agrees with its side for 62,031 of 62,163 (99.8%), and 98.1% fall within
  the block's range.
- **Rule**: `[-1, 0, 7, 0, 0, 15, "nuits1"|"nuits2"]` on both sides: midnight to 7 AM on the mornings of November 15, 2026 to March
  31, 2027 (two lists of 69 and 68 dates), flags 1 (holidays too), 2 (towable), 4 (the switch) and 8 (both sides). city.json
  `winter: { from: "2026-11-15", to: "2027-03-31", start: 0, end: 7, declared: true, name: "Night Parking Ban", ends: "the night
  parking ban", while: "the night parking ban is in effect" }`.
- **The bylaw's exempt streets** keep the ban on the map (the safe reading; on half of them, only Q permit holders may park). The
  build matches article 5.2.25's list to 29 blocks with the sides it names (`report.json` `exemptStreets`); they could carry no
  rule instead, once checked.
- **Words**: French first, in the City's own terms (`words_fr`: "le stationnement de nuit dans les rues est interdit", "levée
  d'interdiction", "au plus tard à 16 h"), English from them (`words`); `languages: ["fr", "en"]` as Montréal. `words_fr.winter`
  holds the French for the declared view's phrases, for when lib/winter-ui.js speaks French (nothing reads it yet).

## Cross checks

- **The City's snow clearing network**: 6,221 of 6,304 blocks (98.7%) lie half or more along a line of the Priorités de déneigement
  layer (within 8 m, the same way): priority 1 on 1,561, 2 on 1,501, 3 on 2,935, MTQ on 224. The 83 others include rue du 24-Juin,
  place de la Cité and chemin Bowers; still public streets the ban covers.
- **House numbers**: 99.8% agreement with the address points (above).
- **The nights**: the City's history table, parsed by `readHistory()`: 2024-25 and 2025-26, the ban in effect on 52 of 137 nights
  each (mostly December to February); 2026-27 so far, in effect on November 27 only. The table lists "29 février 2026", a date that
  doesn't exist (left out). Weekend nights are added on Mondays.
- **Tickets**: Sherbrooke publishes none.

## Per night (2026-12-08)

The shared code follows the City night by night (CLAUDE.md, the winter paragraph):

- **data/sherbrooke/winter.json** lists the City's calls as `nights`, each named by its morning (the window's start, midnight:
  the night of December 8 into 9 is `2026-12-09`, as the City's JSON names it). `{ "nights": { "2026-12-09": { "state":
  "lifted", "at": "…" } } }`. `on` = in effect ("EN VIGUEUR"), `lifted` ("LEVÉE"), `pending` ("MISE À JOUR VERS 16 h"). A night
  with no entry takes the default, the bylaw's ban.
- **The map and the sheet**: a night that is on, pending or not yet decided shows the ban (the safe reading, as the City says:
  "Vous n'êtes pas en mesure de valider s'il y a une levée de l'interdiction? Ne vous stationnez pas de nuit dans la rue."):
  amber from the afternoon, red from 9 PM and during it. A lifted night is dashed, "OK to park".
- **The plate** (in French or English): "Cette nuit · mar. 8 déc. au mer. 9 déc.", then "Interdiction en vigueur" once the City
  keeps it, "Mise à jour vers 16 h" before its call ("Sauf levée par la Ville, stationnement interdit de 0 h à 7 h"), "Levée cette
  nuit" when lifted, with tomorrow night's state.
- **The push**: one each night the City keeps the ban (its state 1), on the first sender run after its notice: "Move your car by
  midnight tonight" / "The overnight street parking ban is maintained tonight. rue King Ouest: no parking midnight to 7 AM."
  Nothing while pending or for a lifted night. (Pushes are in English for now, like Montréal's.)
- **By hand**: `node scripts/cities/winter.mjs sherbrooke night 2026-12-09 lifted` (or `on`, `pending`, `clear`), then commit and
  push; `paused` / `resume` for the whole season.

## How the City says it, and how CURB can follow it

**Where the City says it** (checked 2026-12-08):

1. **The state, as JSON**: `GET https://www.sherbrooke.ca/api/content/get-night-parking-state`, the request its own page's widget
   ("night-parking-widget") makes. Today at 9:42 AM local: `{"success":true,"response":{"date":"2026-12-09T05:00:00Z","state":2}}`.
   `date` is midnight local of the morning the night ends on (the night of December 8 into 9); `state` 0 = lifted (the widget:
   "LEVÉE", English "LIFTED"), 1 = in effect ("EN VIGUEUR", "IN EFFECT"), 2 = pending ("EN ATTENTE", "MISE À JOUR VERS 16 h").
   Once decided, the widget reads "INTERDICTION DE STATIONNER, Nuit du 8 au 9 décembre, 0 h à 7 h" over LEVÉE or EN VIGUEUR, and
   swaps its icon for the "interdit" one when the ban is in effect (the green or red dot). `readState(json)` in `sherbrooke.mjs` reads it (`report.json` `state`).
2. **The history table** (HTML; the content sits in the page's embedded `TRANSFER_CACHE` JSON, accents as entities): one row per
   night, "8 décembre 2026 | Levée", "27 novembre 2026 | En vigueur". `readHistory()` reads it.
3. The Mon Sherbrooke portal (monsherbrooke.ca): "pour recevoir une notification lorsque l'interdiction est levée". No RSS. (The
   page's source still holds, commented out, an automated phone line and an app category for nights the ban is maintained.)

**The refresh (built 2026-12-08)**: api/winter-refresh.js, Vercel Cron every 15 minutes, November to April (the day before the
first night through March 31), reads the JSON once a run (user agent "CURB night parking refresh (+https://curb.guide)"), reads
it with `readState()` (lib/winter-sources.js) and keeps the night's state in the store (curb:winter), with the time it was first
learned. An answer that can't be fetched or read keeps the last good nights and counts a failure in a row (curb:cron `winter`,
in /api/send-notifications?status=1). The history table is not read by the refresh (a check for later).

## Rebuild

Before November 15 each year: the nights are listed for one season (city.json `winter.from` to `winter.to`; scripts/cities/winter.test.mjs
fails in time). Set `WINTER` in `sherbrooke.mjs`, run the build, then configs.mjs, basemap-city.mjs sherbrooke, city-page.mjs
sherbrooke, og-city.mjs sherbrooke and check-city.mjs sherbrooke. Until configs.mjs and city-page.mjs run,
`scripts/cities/launch.test.mjs` fails its checks for sherbrooke.

## Gaps

1. **A ban on by default, lifted night by night**: built (per night, above). Left: the history table as a second source, and
   French pushes.
2. **Exempt streets.** 29 downtown blocks where the bylaw allows overnight parking (for Q permit holders on half of them) show the
   ban. Dropping their rule needs a sign check or the City's confirmation of the matched sides.
3. **Permits.** Q, X and Y permit holders, Communauto spaces and buses on rue de la Rand are exempt; CURB can't tell who holds one.
4. **Temporary signs** (article 5.2.28) and signs forbidding parking stay the word on a lifted night.
5. **MTQ roads** (224 blocks) are shown with the ban; whether "chemin public de la Ville" covers them is a question.

## Questions for the City (Ville de Sherbrooke, through the Mon Sherbrooke portal; the open data portal lists no contact)

1. May a server read `/api/content/get-night-parking-state` every 15 minutes in the afternoon, and is it a stable address? Could the
   state be published as open data (a dataset of nights, as the history table)?
2. Is `date` always the morning the night ends on, and does the answer turn from pending to lifted or in effect by 4 PM every day,
   weekends and holidays included?
3. Does the ban apply on provincial (MTQ) roads inside the city?
4. The streets of article 5.2.25's list: could they be published as data (the stretches and sides)?
5. Are the Segments de rue `ID`s permanent? The layers serve every feature twice: is that known?
