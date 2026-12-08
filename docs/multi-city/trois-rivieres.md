# Trois-Rivières, Quebec

Built 2026-12-08 by [city-build.md](city-build.md), on Calgary's and Winnipeg's declared model ([calgary.md](calgary.md),
[winnipeg.md](winnipeg.md)) and Montréal's French ([montreal.md](montreal.md)). Build: `node scripts/cities/trois-rivieres.mjs
[--refresh]` (inputs cached in `private/cache/trois-rivieres/`, 6 MB), tests: `npx vitest run scripts/cities/trois-rivieres.test.mjs`.
Output: `data/trois-rivieres/segments.json` (2.1 MB, 0.27 MB gzipped), `city.json`, `report.json`, and `winter.json` (the City's calls by night,
written once as no nights; the 15 minute refresh keeps its own in the store). Public since 2026-12-08 (`scripts/cities/public.mjs`; owner: "All four now"). Every number below is in `report.json`.

## Short version

- One rule, by zone: from **November 15 to April 15**, no parking at the curb from **1 to 7 AM** on the nights the City closes
  your zone (**A, B or C**) for snow removal or de-icing. The City announces closures by 5 PM; parking reopens at 7 AM. Both
  sides. **$60**, **$355** when the car is moved or towed.
- **6,529 blocks, 13,058 sides**: every public, named street of the City's road network (Réseau routier), each with its zone
  from the City's Stationnement de nuit polygons. A: 2,064 blocks (210 km), B: 2,551 (345 km), C: 1,969 (441 km). 55 blocks run
  along a zone line and carry both zones.
- The City decides **zone by zone, night by night**, and so does CURB since 2026-12-08 (city.json `winter.nightly: { default:
  'off', decides: 17, zones: ['A', 'B', 'C'] }`): a closure applies to the blocks of its zones (`z`, two letters on a zone line)
  on its night only, and ends by itself at 7 AM.
- The City's zone status is a map on its page (an ArcGIS dashboard on geo.v3r.net) that answers with a firewall page from here,
  plus a monthly list of past closures on the same page, al3Rte email and text alerts, and a phone line from 5 PM. No feed a
  server can read today (see the watch).
- No tickets are published, and the status map can't be read from here, so there is no outside cross check yet.

## How the rule works

Sources: the City's page (https://www.v3r.net/stationnementdenuit) and its bylaw, the Règlement sur la circulation et le
stationnement (2022, chapitre 100, administrative consolidation of 2026-05-21,
https://www.v3r.net/wp-content/uploads/2024/11/2022-ch-100-Reglement-sur-la-circulation-et-le-stationnement-2026-05-21.pdf),
articles 65 to 71.

- The page: "Du 15 novembre au 15 avril, le stationnement en bordure de rue est interdit de 1 h à 7 h lors des opérations de
  déneigement ou de déglaçage." "Les véhicules en infraction recevront un constat et pourront être déplacés ou remorqués aux
  frais du propriétaire." "La Ville a jusqu'à 17 h chaque jour pour annoncer la fermeture des zones. Suite à une fermeture, la
  réouverture se fait à compter de 7 h le lendemain."
- Article 65: parking at the curb of a public street "est interdit du 15 novembre au 15 avril, de 1 h à 7 h inclusivement,
  sauf : 1° lorsque des travaux de déneigement ou de déglaçage n'ont pas été décrétés ... dans la zone concernée; 2° pour un
  véhicule d'intervention ... d'Hydro-Québec, d'Énergir ou ... de la Ville; 3° en bordure de la partie des rues Houssart ou du
  Charretier délimitée ... à l'annexe XIV." "Quiconque contrevient au présent article est passible d'une amende de 60 $,
  lorsque le véhicule est déplacé ou remorqué, l'amende est de 355 $."
- Article 66: the driver must check first that no snow removal has been decreed in the zone.
- Article 67: three zones. A and B are the public streets inside the bold lines of annex XV (two sheets each); C is every
  public street outside them.
- Article 68: whoever decrees the work names the zones and the time needed, and publishes the decision "par voie de message
  téléphonique ou par tout autre moyen de communication, au moins 8 heures avant le début de ces travaux" (by 5 PM for 1 AM).
- Article 70: a car in the way of snow removal can be towed or moved. Article 71: a separate "urgence neige", declared by
  press release in a storm, allows closing streets and towing; not mapped.
- No holiday exception (flag 1). Holidays listed for the time core: Quebec's statutory holidays, the list Montréal's build
  carries (CNESST; its page answered with a browser challenge from here, so it was not fetched again).

Time: Eastern, with daylight saving (America/Toronto, as Montréal). A night is named by its morning: the closure announced
Tuesday at 5 PM is the night of Tuesday into Wednesday, 1 to 7 AM Wednesday.

## The data

| Need | Dataset | Notes |
|---|---|---|
| Zones | **Stationnement de nuit** (Données Québec, Ville de Trois-Rivières, created and last updated 2026-08-07, "annual") | 3 polygons, one field: `V_DetailZone` ("Zone A", "Zone B", "Zone C"). Zone C's polygon is the rest of the city |
| Block lines | **Réseau routier** (Données Québec, updated weekly, GeoJSON of 2026-12-07) | 7,606 segments: `OBJECTID` (the block id), `TOPONYMIE` ("rue de Châteaudun"), `TYPERUE`, `CLASSEURBANISME`, `PROPRIETAIRE`, `TYPESENSUNIQUE`, `VITESSE`, line. No house numbers |
| Neighbourhood | **Quartier (nom populaire)** (Données Québec, monthly) | 29 polygons; a block's `h` |

License: all three are under **CC BY 4.0** (Données Québec, https://www.donneesquebec.ca/licence/#cc-by), which allows reuse in a
free public app with attribution; `sources` in city.json names each one with its licence.

Which centreline: the City's own **Réseau routier**, over Adresses Québec's AQréseau (66 MB for the province, CC BY 4.0, with house
number ranges per side and its own segment ids) and AQréseau+. Why: it is the City's network, the one its zones are drawn
along, refreshed weekly, small, with the City's names and classes (to leave out lanes, highways and private roads). Its ids are
`OBJECTID`s: the June GeoPackage and the December GeoJSON carry the same 7,606 ids with the same names, so they look stable, but
the City doesn't say they are (a question below). AQréseau stays the option if house numbers are wanted later.

### How it was placed

- **What the rule covers**: every named, public segment, leaving out lanes (130: class or type Ruelle, or named "ruelle"),
  highways, their bridges, tunnels and overpasses (398, including the underpasses of local streets), private roads (216) and
  unnamed pieces (31). Owner unknown (6): kept.
- **Blocks**: segments of the same street and zone are joined where nothing else meets them (the network also breaks a street
  where its class or speed changes): 6,830 segments become 6,529 blocks. `c` is the first segment's `OBJECTID`; a single segment
  keeps its direction. `s` the City's name ("rue des Forges"), `l` the cross streets at each end (followed along the block's own
  street through forks and roundabouts), `h` the neighbourhood of the block's middle.
- **Zone** (`z`): from points every 10 m along the block, the zone holding most of it. A block that runs inside another zone for a
  fifth of its length, or along another zone's edge (within 15 m) for half of it, gets that zone's letter too, after its own:
  55 blocks ("AB" 27, "BA" 19, "BC" 4, "CB" 2, "AC" 2, "CA" 1), mostly boulevard des Récollets, boulevard Gene-H.-Kruger, rue De
  Grandmont and boulevard Thibeau. The bylaw draws each zone as the streets inside a bold line, so a street on that line could be
  in either; showing both is the safe reading (it closes with either). 4 segments of rue Courteau lie just outside every polygon
  (13 to 58 m) and take the nearest zone, C; 1 (voie de Desserte, at the city's edge) is left out.
- **Sides**: both sides of every block, named by compass (a closure closes both). No `n` or `o`: the network has no house
  numbers, so the address search finds the street, not the number.
- **Rule**: `[-1, 1, 7, 0, 0, 15, "nuits1"|"nuits2"]` on both sides: 1 to 7 AM on the mornings of November 15, 2026 to April 15,
  2027 (two lists of 76 dates), flags 1 (holidays too), 2 (towable), 4 (the switch) and 8 (both sides). city.json
  `winter: { from: "2026-11-15", to: "2027-04-15", start: 1, end: 7, declared: true, name: "Night Parking Closure", ends: "the
  closure", while: "the City closes your zone for snow removal" }`.
- **Rues Houssart and du Charretier**: annex XIV draws 41.5 m of rue Houssart and 63 m of rue du Charretier at their corner, one
  side each, where parking stays allowed. Too short to place from the drawing: their 6 blocks keep the rule (listed in
  `report.json` `exemptions`).
- **Words**: French first, in the City's own terms (`words_fr`: "fermeture des zones", "déneigement ou de déglaçage",
  "réouverture ... à 7 h"), English from them (`words`); `languages: ["fr", "en"]` as Montréal. `words_fr.winter` holds the French
  for the declared view's three phrases, for when lib/winter-ui.js speaks French (nothing reads it yet).

## Cross check

None from outside yet. Trois-Rivières publishes no parking tickets, and the zone status map on its page (the City's own map of the
zones) could not be read: geo.v3r.net answers with a Check Point firewall page (HTTP 403), as on 2026-11-30. What the build does
check: the three polygons cover the city's streets (all but 5 of the segments on the map lie inside one, and 4 of those within 58 m), and
"Dernières fermetures" on the City's page reads "Novembre 2026: Aucune fermeture" (last updated November 19), so no closure has
been called this season as of 2026-12-08.

## Per night, by zone (2026-12-08)

The shared code follows the City night by night and zone by zone (CLAUDE.md, the winter paragraph):

- **data/trois-rivieres/winter.json** lists the City's closures as `nights`, each named by its morning (1 to 7 AM: the closure
  announced Tuesday by 5 PM is `<Wednesday's date>`), with its zones: `{ "nights": { "2026-12-09": { "state": "on", "zones": ["A",
  "C"], "words": "<the City's line>", "at": "…" } } }`. No entry: no closure. A closure that names no zone closes them all (the
  safe reading).
- **The map and the sheet**: a block whose zone is closed tonight is amber before 1 AM and red from 1 to 7 AM; every other block
  is dashed, "OK to park", and its sheet says which zones the City closed and which this street is in. Each side's card names its
  zone ("Zone A : fermée cette nuit, de 1 h à 7 h").
- **The plate** (in French or English): "Cette nuit · mar. 8 déc. au mer. 9 déc.", "Zones A et C sont fermées", "Stationnement
  interdit de 1 h à 7 h", "Ouverte : zone B"; with none, "Aucune fermeture pour l'instant" before 5 PM, "Aucune fermeture
  affichée" after, and on weekend and holiday evenings the City's own warning that its page isn't updated then, with its phone
  line.
- **The push**: one for each night the City closes the street's zone (a saved alert keeps its zone: api/_spot.js), on the first
  sender run after the closure is read: "Move your car by 1 AM tonight" / "Trois-Rivières closed zones A and C for the night. rue
  des Forges (zone A): no parking 1 to 7 AM." (Pushes are in English for now.)
- **By hand**: `node scripts/cities/winter.mjs trois-rivieres night 2026-12-09 on --zones A,C [--words "…"]` (or `clear`), then
  commit and push. On weekends this is the only way in today (below).

## How the City says it, and how CURB can follow it

**Where the City says it** (checked 2026-12-08):

1. **The zone status map** on https://www.v3r.net/stationnementdenuit, under "État des zones": an iframe of
   https://geo.v3r.net/portal/apps/dashboards/ab6112f83e2f470295702dc1bd7d28b7. "La Ville a jusqu'à 17 h chaque jour pour annoncer
   la fermeture des zones." It answers HTTP 403 with a Check Point firewall page from here (2026-11-30 and 2026-12-08), so its
   layer and its words are unknown. Likely an ArcGIS feature layer with a status per zone: the best feed if the City confirms a
   server may read it.
2. **"Dernières fermetures"** on the same page, HTML: one heading per month (`<h4>Novembre 2026</h4>`) over a list (`<li>Aucune
   fermeture</li>`, closures otherwise, format unknown until the first one), then `<div class="last-update-date">Dernière mise à
   jour : 19 novembre 2026</div>`. "Aucune mise à jour n'est faite les fins de semaine et les jours fériés": a record after the
   fact, not a live signal. `statusPage(html)` in `trois-rivieres.mjs` reads it (`report.json` `status`). The banner across the
   site's header, "Règlementation sur le stationnement de nuit en vigueur.", is the season, not a closure. The page's
   Last-Modified header changes on every visit, and the WordPress JSON for the page needs a login.
3. **al3Rte** (https://alerte.v3r.net/, an app that needs JavaScript): "Le service d'alertes citoyennes permet de recevoir les avis
   d'interdiction par courriel ou message texte." An email to a mailbox CURB reads is the most dependable signal today.
4. **Phone**: 819 377-5308, "dès 17 h". The site's RSS (https://www.v3r.net/feed) is empty.

**The refresh (built 2026-12-08)**: api/winter-refresh.js, Vercel Cron every 15 minutes, November to April, reads the page once
a run (user agent "CURB night parking refresh (+https://curb.guide)"; never geo.v3r.net) and reads the "Dernières fermetures" box
(`statusPage()` and `closureLine()`, lib/winter-sources.js). The City hasn't posted a closure there yet this season, so the reader
takes the likely wording loosely: "Nuit du 8 au 9 décembre : zones A et C" is the night of the 9th; a single date, "8 décembre :
zone A", is the night that begins that evening (read the other way it would already be over); "toutes les zones" is A, B and C. A
closure is never turned off by the box (it is a record). A line that names a closure but no date it can place is kept in the
refresh's status for the owner (curb:cron `winter`, `unread`), and nothing is invented from it. A page without the box, or one
that can't be fetched, keeps the last good nights and counts a failure in a row. Check the reader against the City's first real
line and adjust `closureLine()` if needed.

## Gaps

1. **Per zone, per night**: built (above). Left: the box is the only source a server can read, it is a record more than a
   signal, its wording is a guess until the first closure, and it isn't updated on weekends and holidays (gap 7). The City's zone
   layer (question 1) or al3Rte emails to a mailbox CURB reads would be live.
2. **Zone lines.** 55 blocks along a zone line carry two zones (they close with either). The City's annex XV maps could settle them.
3. **Houssart and du Charretier.** About 100 m where parking stays allowed at night are shown with the rule.
4. **No house numbers.** The address search finds the street, not the block. AQréseau has ranges per side (CC BY 4.0).
5. **Ids.** `c` is the network's `OBJECTID`, stable between June and December 2026, but not promised.
6. **Urgence neige** (article 71) is not mapped; nor are temporary signs.
7. **Weekends.** The past closures list isn't updated on weekends and holidays; closures happen then too.

## Questions for the City (Ville de Trois-Rivières, 311@v3r.net; Données Québec dataset page)

1. Could the zone status (open or closed tonight, by zone) be published as open data or a public layer a server may read, as the
   map on the stationnementdenuit page shows? geo.v3r.net answers with a firewall page from outside.
2. How are closures written in "Dernières fermetures" (the date, the zones), and is the list updated the same evening?
3. Is a closure always one night, 1 to 7 AM, for whole zones, or can it cover several nights or part of a zone?
4. A street on the line between two zones (boulevard des Récollets, rue De Grandmont, boulevard Thibeau): which zone is it in?
5. Are the Réseau routier `OBJECTID`s permanent from one weekly update to the next?
6. Could the part of rues Houssart and du Charretier where night parking stays allowed be published with the zones?
7. Does al3Rte send one message per closure, and could its wording be shared?
