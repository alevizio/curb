# Brussels (the Brussels-Capital Region, Belgium)

Built 15 December 2026 (`scripts/cities/brussels.mjs` → `data/brussels/`), **public** since 15 December 2026. In French, Belgium's Dutch and
English: the Region is bilingual, so the page offers both of its languages and English. Every number below is in `data/brussels/report.json`.
No people's names.

## Short version

- **The Region publishes every parking space on its streets**: parking.brussels's "Offre de stationnement en voirie" (259,537 spaces as
  points, from a 2020 field survey kept up to date at least twice a year) and the rule table behind them, "Règles et zones de stationnement
  en voirie" (94 rows: zone, days, hours, longest stay, prices, flat fee), both CC BY 4.0, credit parking.brussels. Each space names its
  street side (si_id): 99.8% of them are the 30,756 street sides of the agency's 2023 demand survey, lines along their own side of the
  street with the street in French and Dutch and its house numbers.
- **18,711 sides on 13,088 blocks**: paid 12,479 (green zone 9,247, grey 2,985, red 185, orange 62), blue zone 3,717 (below), no parking
  at any time 587 (reserved spaces), residents only at any time 15, free 1,913. The paid card says the zone's price an hour, a span from the first hour's to the
  dearest ("€1.80 to €3.70 an hour" in a green zone, "€3.60 to €5.60 an hour · 4½ hours max" in a grey one), the side's hours and the zone.
- **Placed on OpenStreetMap's streets** (ODbL, as Madrid and Barcelona): 96.8% of the spaces sit on a block of their own street, 98.8% on
  the side their street side's line lies on (below).
- **Blue zones** (since 15 December 2026, owner pick "Build it next"): free for 2 hours with the parking disc in the zone's hours, no
  limit outside them, none with a residents' card. 3,717 sides, drawn in Geneva's Blue Zone cerulean: the time limit kind (CLAUDE.md,
  city.json `limit`). Most are Monday to Saturday 9 to 18 (2,034 sides); the two Woluwes' Monday to Friday 9 to 18 (967); Evere's 9 to
  21, Jette's 9 to 20, the City of Brussels's 9 to 19 as its regulation says, where the rule table says 9 to 21 (153); 19 of Auderghem's
  15:30 to 19:30 on weekdays and 8:30 to 19:30 at weekends, holidays too. In its hours a side says the stay from now, "Gratuit pendant 2 heures /
  Jusqu'à 13 h 10" ("2 uur gratis / Tot 13:10", "Free for 2 hours / Until 1:10PM"), or the hours' next start when the stay outlasts
  them ("Jusqu'à jeu. 9 h"); its card "Disque de stationnement · 2 h maximum", the hours and "Zone bleue (sans limite avec une carte de
  riverain)"; the parking timer's first chip is the limit. Outside them, "Gratuit jusqu'à / lun. 9 h".
- **Left out, never drawn as free**: the 30 and 60 minute and shop & go spaces (time limits whose hours the data doesn't give), event
  days around the stadiums, sides whose spaces cover under 40% of their kerb (3,754), and 225 sides of spaces the data doesn't explain
  ("Zone E1", "Autre", a zone paid around the clock, the short stay spaces).
- **Street View**: 15 sides looked at; 12 agree, 3 can't be told, none disagrees (the zone's colour couldn't be read on any). Six blue
  zone sides, read for the time limit kind: 5 agree, 1 can't be told, none disagrees (below).

## How parking works

Sources: parking.brussels's "Zones de stationnement" page (the zones, prices and flat fees), the pages of the 13 communes the agency
manages, the City of Brussels's parking regulation (coordinated version voted on 14 December 2026), BX1's note of 19 December 2025 on the
year-end afternoons; read 15 December 2026.

1. **Zones** (each commune draws its own; the Region sets them): **red** (2 hours, everyone pays: €0.90 the first half hour, €2.70 the
   second, €5.60 the second hour), **orange** (2 hours: €1.80 the first hour, €3.70 the second), **grey** (4 h 30: as red, then €5.60 an
   hour), **green** (no limit: €1.80 the first hour, €3.70 the second, €2.70 each after), **blue** (free with a parking disc, 2 hours),
   **residents reserved** (a residents' card only). A residents' card (and the other "cartes de dérogation") parks free in grey, green
   and blue zones, never in red or orange. The first 15 minutes are free with a ticket in most zones (20 in the City of Brussels).
2. **Hours**: Monday to Saturday from 9 AM, until 6, 7, 8 or 9 PM by commune and zone (Brussels City's red zone 10 AM to 6 PM); some zones
   every day (Anderlecht's Cureghem, Schaerbeek's 7/7 zone, Brussels City's grey zone at Heysel-Verregat and on the Boulevard du Midi, Uccle's
   orange zone). Schaerbeek's red streets turn green at 6 PM (the page shows two windows, each with its own price).
3. **Holidays**: the City of Brussels's regulation stops its Monday to Saturday zones "à l'exception des dimanches et des jours fériés
   légaux" and keeps its 7/7 zone "y compris les dimanches et jours fériés légaux". The build does the same for every commune (holidayRule
   `all`; a side whose zone is paid every day is flagged 1): Belgium's ten legal holidays, 2026 and 2027. The other communes' pages don't
   say; unverified there.
4. **Not paying**: a flat fee, the "redevance forfaitaire" (a commune's or the agency's, not a fine): €37 a period of 4 h 30 in a green or
   blue zone, €47 in a grey zone, €42 a period of 2 hours in a red or orange zone; a residents' space without the card €25 or €50 a half day;
   a delivery zone €100. city.json has no single `fine` (fineNote says it), so a side's card names no one amount.

## What the Region publishes

| Need | Layer (ows.parking.brussels, WFS) | Notes |
|---|---|---|
| Every space | `on_street` | 259,537 points (EPSG:31370; served in WGS84, checked against EPSG:31370's own transformation to 4 mm): orientation, situation, evp (car lengths, 1 = 5 m), typres (reserved for deliveries, disabled drivers, taxis, diplomats, police, buses, charging, car sharing, ...), si_id, typreg, code_metier, muniscode |
| The rules | `regulation_surfaces` | 94 rows of 80 codes (dominant, secondary and event rows); the build reads its attributes only |
| Street sides | `demand_by_street_side_2023` | 30,756 lines, street_fr, street_nl (some written through the wrong code page three times over: undone in the build), start_nr, end_nr |

## How it was built

- **Streets**: OpenStreetMap roads cut at their junctions (scripts/cities/barcelona.mjs blocksOf; Overpass in four boxes, the public servers
  being full), with their French and Dutch names.
- **Spaces to blocks**: each space on the nearest block of its street side's street (French or Dutch name) within 30 m, along it; a street
  side whose name finds none ("Nom inconnu", "av du stade") by the street its line runs along (every 10 m, the nearest parallel block):
  251,140 of 259,537 spaces placed (12,840 that way), 8,397 not (parks' car parks, squares, streets OpenStreetMap doesn't have).
- **The side, and how well the points fit**: a space lies a median 3.5 m off the centerline (10% under 2.2 m, 10% over 5.8 m). Each takes
  the side its own street side's line lies on along the block: 98.8% of the spaces lie on that side themselves. Where a block has house
  numbers on both sides, 3,437 of 3,521 (97.6%) have one side odd and the other even (36 have the same parity on both): the odd side, `o`.
- **A side's rule**: the rule of most of its spaces' kerb, quarter hour by quarter hour, for a car without a residents' card
  (scripts/cities/dutch-curbs.mjs sideWeek, Gent's, with `limited`): paid (flag 128; 129 where its zone is paid every day), blue zone (flag
  512 in its hours and free outside them; 513 where its zone holds on Sundays, so on holidays too; each rule naming its entry in
  segments.json `paid`, { max: 120, disc: true, zone }: dutch-curbs.mjs `limitRules`), no parking at any time (a side of reserved spaces:
  1 | 32), residents only at any time (1 | 32 | 256), free. Paid hours are cut where the price changes. A side time limited at some hours
  and paid or restricted at others is left out; a space with a time limit and no hours (30 and 60 minutes, shop & go) is unknown, and so
  is a side most of whose kerb is one.
- **Names**: the block's street as the Region writes it, French above Dutch ("Rue de la Loi / Wetstraat"), else OpenStreetMap's; the
  commune (the welcome card's 19 "communes") from the spaces.

## Street View checks (15 December 2026)

Zones in Brussels are signed where they begin, not on every block, and no meter or zone sign was in frame on these sides, so the zone's
colour wasn't read; what was: that the side has parking where the map draws a paid or free side, and reserved kerb where it draws none.

| | Side | Street View | The map | |
|---|---|---|---|---|
| B1 | Rue Rogier (Rue d'Aerschot to Rue de Brabant), Schaerbeek, odd side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.862389,4.364193&heading=110&pitch=0&fov=100): bollards at no. 133, cars along the odd kerb further on | Green zone, every day 9 to 21 | Agrees; zone not read |
| B2 | Avenue Charbo (Avenue Léon Mahillon to Rue Marcel Mariën), Schaerbeek, even side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.849937,4.390100&heading=43&pitch=0&fov=100): paved bays, cars | Green zone, Mon to Sat 9 to 21 | Agrees; zone not read |
| B3 | Chaussée de Gand (by Avenue du Karreveld), Molenbeek, odd side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.857952,4.317978&heading=320&pitch=-5&fov=110): shops, cars along the kerb | Red zone, Mon to Sat 9 to 21, 2 hours | Agrees; zone not read |
| B4 | Chaussée de Wavre (Rue Joseph Buedts to Rue Général Fivé), Etterbeek, even side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.828626,4.393088&heading=313&pitch=-3&fov=90): shops, cars along the even kerb (a 6 m disabled bay across the street) | Red zone, Mon to Sat 9 to 19, €2.20 an hour | Agrees; zone not read |
| B5 | Rue de l'Eglise (by Place Dumon), Woluwe-Saint-Pierre, odd side | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.840419,4.465113&heading=283&pitch=-3&fov=110): Stockel's shopping street, cars along both kerbs | Orange zone, Mon to Sat 9 to 18 | Agrees; zone not read |
| B6 | Rue au Bois (Avenue van der Meerschen to Clos des Chasseurs), Woluwe-Saint-Pierre, odd side | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.825535,4.456811&heading=255&pitch=-3&fov=110): houses, cars, no meter or sign | Free | Agrees |
| B7 | Rue de Cortenbach (Rue de Flodorp to Rue de Verdun), Haren, even side | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.892173,4.417796&heading=330&pitch=0&fov=70): the police station; "P Police Politie" along the kerb | No parking at any time (reserved) | Agrees |
| B8 | Rue d'Aerschot (Rue Allard to Rue de Brabant), odd side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.858952,4.361863&heading=284&pitch=-3&fov=100): a wide pavement, bikes, no parking lane | No parking at any time (reserved) | Agrees |
| B9, B10 | Rue Antoine Dansaert (Rue de la Clé to Rue du Rempart des Moines), Brussels, both sides | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.852068,4.343743&heading=316&pitch=-3&fov=90): cars and a delivery van along both kerbs | Grey zone, Mon to Sat 9 to 21, 4½ hours | Agrees (both); zone not read |
| B11 | Chaussée d'Ixelles (Rue Maes to Rue Jean Van Volsem), Ixelles, even side | [May 2017](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.830578,4.369033&heading=61&pitch=-5&fov=110), the newest: cars along the kerb | Grey zone, Mon to Sat 9 to 21 | Agrees; zone not read |
| B12, B13 | Rue d'Aerschot (Rue de Quatrecht to Rue Allard), both sides | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.860963,4.362768&heading=196&pitch=-3&fov=100): cars along the railway wall; the shops' kerb empty there | Green zone, every day, all day (the data's PB15A32) | The wall side agrees; the shop side can't tell. Left out since: no page names a zone paid around the clock (question 2) |
| B14 | Rue Sombre (by Rue François Gay), Woluwe-Saint-Pierre, even side | [May 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.838488,4.430919&heading=13&pitch=0&fov=100): cars along both kerbs; a P sign with a sub-sign at the end, unreadable | Residents only, at any time | Can't tell |
| B15 | Rue Verwée, Schaerbeek, odd side | [Jul 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=50.866885,4.374040&heading=228&pitch=-3&fov=110): parking.brussels's office sign, one car by the building | No parking at any time | Can't tell |

None of the 12 sides read disagrees, under the one in six that would stop the build.

### Blue zones (15 December 2026)

Read for the time limit kind, in Claude in Chrome (Google's imagery shows nothing headless); the crops are in the shots folder's
`timelimit-sv/`. A blue zone is signed where it begins ("ZONE", a P and the disc), not on every block, so a side inside it reads by its
parked cars and the absence of a meter.

| | Side | Street View | The map | |
|---|---|---|---|---|
| Z1 | Avenue de l'Escrime (Avenue Orban to Rue Henrotte), Woluwe-Saint-Pierre, odd side (266518748-250057127) | May 2024: a "ZONE" sign, P with the disc | Blue zone, Mon to Sat 9 to 18, 2 hours | Agrees |
| Z2 | Avenue Louis Gribaumont (Avenue des Ombrages to Rue de la Cambre), Woluwe-Saint-Lambert, odd side (9675099-141833098) | May 2024: cars, no meter; at the end where the map's paid block begins, an end of zone sign and a "ZONE" P sign | Blue zone, Mon to Fri 9 to 18, 2 hours | Agrees |
| Z3 | Avenue Emile Van Ermengem, Jette, odd side (2333430775-9661093645) | Apr 2025: a "ZONE" sign, P with the disc, its hours unreadable | Blue zone, Mon to Sat 9 to 20, 2 hours | Can't tell the hours |
| Z4 | Avenue Isidore Geyskens (Chaussée de Wavre to Rue Valduc), Auderghem, even side (141787798-141793030) | Jun 2024: cars along the kerb, no meter | Blue zone, Mon to Sat 9 to 18, 2 hours | Agrees |
| Z5 | Avenue Winston Churchill (Rue Dodonée to Rue Gabrielle), Uccle, even side (145369-145370) | Apr 2024: cars along the kerb, no meter | Blue zone, Mon to Sat 9 to 18, 2 hours | Agrees |
| Z6 | Avenue Léopold Wiener (Rue Théophile Vander Elst to Rue du Loutrier), Watermael-Boitsfort, odd side (142079437-1609440211) | Jun 2024: a car, no meter | Blue zone, Mon to Sat 9 to 18, 2 hours | Agrees |

None disagrees (the stop was more than 1 in 6). Screenshots of Avenue de l'Escrime's sheet at 11 AM on a Wednesday, in French and English:
the shots folder's `timelimit-brussels-escrime-blue-zone-fr-wed-11am.png` and `-en-`.

## The page's languages

- **Three, one switch**: city.json `languages: ['fr-BE', 'nl-BE', 'en']`. The page picks its language before it draws (the stored choice,
  localStorage `curbLang`, else the browser's first language when it is Dutch or English, else French, the French pages' rule; never the
  IP), starts only that language's layer (lib/i18n-fr.js or lib/i18n-nl.js; each layer's own pick agrees with the page's), and the ⓘ menu
  lists Français, Nederlands and English, its own hidden. The menu's heading names the city in the page's language (Bruxelles, Brussel).
- **Pushes in the page's language**: a watch, its test, the parking timer and "I moved my car" save `lang: 'fr'` or `'nl'` from the page
  (`'nl-BE'` on the page is saved as `'nl'`); a French watch reads France's French (lib/city-configs.js `dialect` fr-FR).
- **Every other city's page is unchanged**: with main's lib/city-configs.js, `node scripts/cities/city-page.mjs` writes every other city's
  page and manifest byte for byte as they are on main (15 December 2026). Adding Brussels to lib/city-configs.js changes only the
  `city-configs.js?v=` of the other pages, as every city build does, so they are not regenerated here.
- **French**: France's French (lib/i18n-fr.js 'fr-FR', on main since 15 December), with Brussels's words where its signs and pages say it
  otherwise, as the city's own phrases (scripts/cities/brussels-words.mjs → city.json `words_fr.phrases`): "réservé aux riverains", "carte de
  riverain", "redevance forfaitaire", the zones by colour, "communes", Belgium's holidays, the city's name. **Dutch**: Gent's Belgian Dutch
  (`be`), with parking.brussels's words ("bewonerskaart", "forfaitaire retributie", "gemeenten").

A paid side in French, Tuesday 15 December at 11 AM, and the same side in Dutch:

    STATIONNEMENT PAYANT · JUSQU'À 18 H
    De 1,80 à 3,70 €/h · Du lun. au dim., 9 h–18 h · Zone verte (gratuit avec une carte de riverain)
    BETALEND PARKEREN · TOT 18:00
    € 1,80 tot € 3,70 per uur · ma t.e.m. zo, 9:00–18:00 · Groene zone (gratis met een bewonerskaart)

### What should move to the shared layers

- lib/i18n-fr.js: the permit kind's words (flag 256: "Permit holders only", "PERMIT HOLDERS", "Permit only"), which no French table has; France
  would say "résidents", Brussels "riverains": a shared entry with a Belgian variant. English holiday names in French ("Easter Monday" →
  "Lundi de Pâques"; Paris writes its own in French). "4½ hours max" (below). The French name of a city in its sentences.
- lib/i18n-nl.js: "No matching <city> street. Try an address like ..." (no Dutch rule yet), "4½ hours max".
- scripts/cities/city-page.mjs: `words_fr.name` / `words_nl.name` in the hard-wired French and Dutch sentences (Brussels's phrases override
  them now); a city's word for its neighborhoods in French (`words.hood` gives English and Dutch theirs).
- index.html paidCard: "4½ hours max" for a stay of hours and a half (a city-page edit for Brussels alone now, so no other page changes).
- lib/notify-core.js reads one `dialect` a city: Brussels's is fr-FR, so a Dutch watch there would get the Netherlands' words for a no
  parking push ("auto", not "wagen"). Brussels has no timed sides today, so no such push goes out.

## Open questions

For the owner:
1. **The 30 and 60 minute and shop & go spaces**: time limits whose hours the data doesn't give, left out (unknown). The blue zones
   are drawn since 15 December 2026, their stay counted from now: the disc set to the next half hour mark allows a little more (up
   to half an hour), never less.
2. **24 and 31 December**: the agency's 13 communes made parking free from 1 PM in 2025 (BX1); not announced for 2026, so not drawn.
3. The Dutch pages of Amsterdam, Den Haag and Gent save no `lang` (`<html lang>` is "nl" or "nl-BE", and the save keeps only 'fr' and 'es'),
   so their pushes are English. Brussels's page saves its Dutch; the same edit would fix theirs (it changes their pages).

For the Region (data@parking.brussels; not written to):
1. Which holidays stop each commune's zones (the City of Brussels's regulation says so; the other communes' pages don't)?
2. Is Rue d'Aerschot's green zone (PB15A32, Monday to Sunday 00:00 to 23:59) paid around the clock?
3. The hours of delivery zones and of the spaces typed "Zone E1" and "Autre".
4. The City of Brussels's blue zone: the data says 9 to 21, its regulation 9 to 19 (CURB draws 9 to 19: brussels.mjs `OWN_HOURS`).
5. Is demand_by_street_side_2023 the reference for si_id (99.8% of the spaces' street sides are in it)?

## Build

`node scripts/cities/brussels.mjs [--refresh]` (inputs cached in `private/cache/brussels/`: the three WFS layers as CSV and the Overpass
answer), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/brussels.pmtiles`, cut with `pmtiles extract` from Protomaps
build 20261214, box 4.245, 50.762, 4.485, 50.918, z0 to 13), `node scripts/cities/city-page.mjs brussels` and `node scripts/check-city.mjs
brussels <site>`. Tests: `scripts/cities/brussels.test.mjs`, `time-limit.test.mjs` (the blue zones in French, Dutch and English). Words:
`scripts/cities/brussels-words.mjs`.
