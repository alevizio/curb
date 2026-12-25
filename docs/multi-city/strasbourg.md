# Strasbourg, France

Built 15 December 2026 by [city-build.md](city-build.md), with France's French (lib/i18n-fr.js, `'fr-FR'`; the groundwork is in
[europe.md](europe.md)). **Public since 15 December 2026** (`scripts/cities/public.mjs`). Build: `node scripts/cities/strasbourg.mjs
[--refresh]` (inputs cached in `private/cache/strasbourg/`), tests: `npx vitest run scripts/cities/strasbourg.test.mjs
scripts/cities/france.test.mjs`. Output: `data/strasbourg/segments.json` (1.1 MB), `city.json`, `report.json`. Every number below is
in `report.json`. No people's names.

## Short version

- **Paid parking in three zones**, red (3 hours at most), orange (4) and green (5), Monday to Saturday 9 AM to 7 PM, free on
  Sundays and public holidays; residents of a zone pay their own rate on the same curbs (no curb is residents only). Outside the
  paid zones most marked spaces are free. Delivery bays are for deliveries on working days, 7 AM to 7 PM.
- **The data is the City's own, row by row** (data.strasbourg.eu, Licence Ouverte 2.0): a line along each row of marked parking
  with its use, placed on the side of the OpenStreetMap street it runs along (ODbL, so `segments.json` is marked).
- **4,220 sides on 2,880 blocks** (rebuilt 25 December 2026, after the Christmas market): 1,992 paid (362 red, 453 orange,
  1,177 green), 2,114 free, 114 delivery. From the launch through 24 December, 93 Grande-Île sides read no parking instead, for
  the market (below).
- **The paid card** (the owner's pick, "Hours + price"): "€3.50 to €9 an hour · 3 hours max", "Mon to Sat, 9AM to 7PM", "Red
  zone"; the grid goes by the duration, so the span runs from the first hour's price to the dearest hour's.
- **Street View**: 8 of 9 conclusive checks agree (pay machines banded in the zone's colour, a delivery sign "les jours
  ouvrables de 7 à 19 h"); 1 delivery side shows ordinary bays.
- **In France's French**: the page and its pushes, vous, "voiture", "stationnement payant", "aire de livraison", "forfait
  post-stationnement (FPS)", "9 h–19 h".

## How parking works

Sources, read 15 December 2026: strasbourg.eu (stationnement visiteur, stationnement résident, zones bleues, aires de livraison),
arrêté P2024-106 (stationnement payant, tous secteurs) with the 2026 prices of the council's 22 June 2026 deliberation,
service-public.fr (fines, holidays).

1. **Paid zones.** « Le barème tarifaire est applicable tous les jours, sauf les dimanches et jours fériés, de 9h à 19h », the same
   in every colour, paid in August, no midday break. 19 visitor zones (data: stationnement-payant), each red, orange or green; « Le
   paiement est valable uniquement dans la zone choisie ». Pay at the meter (coins, card, phone) or with EasyPark or Indigo Neo.
2. **Tariffs** (1 September 2026, the data's `tarif` exactly): red 1 h €3.50, 2 h €8, 3 h €17; orange 1 h €2.50, 2 h €3.50, 3 h
   €10, 4 h €17; green 1 h €1, 2 h €2, 3 h €4.50, 4 h €10, 5 h €17. The longest stay costs €17 everywhere.
3. **FPS** (forfait post-stationnement): « 17 € si le paiement est effectué dans le délai précisé sur l'avis de paiement … ou de
   35 € au-delà de ce délai », every zone (city.json `paidAfterpass`).
4. **Residents**: « Le régime du stationnement Résidant est instauré dans toutes les zones payantes »: their permit is valid in
   their own zone, on the same curbs. No residents-only curb.
5. **Delivery bays**: « réservées à l'arrêt de tout véhicule, les jours ouvrables entre 7h00 et 19h00 », and « En-dehors des
   horaires ci-dessus, elles peuvent être utilisées comme aires de stationnement ». Parking there in its hours is « gênant »
   (R417-10): a €35 fine, the car can be towed (city.json `fine`, `tow`).
6. **Holidays**: France's 11 and Alsace-Moselle's two (Good Friday, 26 December), computed (`frenchHolidays`), `holidayRule: all`.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Every row of marked parking | Le stationnement des véhicules (vo_st_stationmnt_vehi) | 27,211 rows in the Eurométropole, 16,466 in Strasbourg; a MultiLineString along the row, `occupation` (payant 5,164, gratuit 6,777, livraison 530, zone bleue 301, PMR, velo-moto, auto-partage …), `rue`, `commune` |
| Paid zones | Zones de stationnement payant (stationnement-payant) | 19 polygons, `couleur`, `tarif`, `numero_zone_resident` |
| Streets | OpenStreetMap (Overpass) | 19,847 ways, 16,954 blocks |

## How it was built

- Each row is cut into pieces of about 10 m; a piece goes to the block whose line runs beside it (within 25 m on its own street,
  8 m on another, within 32° of it), on the side it lies: 26,496 of 28,612 pieces, 25,887 on their own street.
- A side takes the use with the most curb among paid, free and delivery (blue zone counted too), with 5 m of it and half as much
  as its reserved spaces or 20 m: paid Monday to Saturday 9 to 19 (flag 128, the zone's rate by colour), free (no rules),
  delivery Monday to Saturday 7 to 19 (no parking, flag 32). Left out: 95 blue zone sides (the time limit is on each sign), 624
  with no space a car may use, 27 of reserved spaces, and 24 Grande-Île delivery sides (below).
- **The Christmas market** (strasbourg.eu, FAQ marché de Noël 2026): « Du vendredi 27 novembre au jeudi 24 décembre 2026 »,
  parking « Interdit en voirie sur l'ensemble de la Grande-Île 24h/24 et 7j/7 », « Tout véhicule présent sur la voie publique
  sans autorisation dans le périmètre de la Grande-Île pourra être mis en fourrière ». The Grande-Île is visitor zones 14 and 17
  (residents' zones 3 and 2, the ones the FAQ's measures name). A build on or before 24 December gives every side whose curb
  lies mostly in them (93: 69 red, and the 24 delivery sides otherwise left out) one rule instead of its own: no parking all day
  on each of the 28 days, holidays too, towable (flags 1, 2 and 32), the days stored once in segments.json `dates.market`. Under
  its facts the side reads the City's words (city.json `datedAfterpass`, shown on a side whose rules list dates): « Marché de
  Noël : stationnement interdit en voirie sur l’ensemble de la Grande-Île, 24 h/24 et 7 j/7, jusqu’au jeudi 24 décembre. Tout
  véhicule présent pourra être mis en fourrière. » After the 24th those sides have no rule left; a test
  (strasbourg.test.mjs) fails from 25 December until Strasbourg is rebuilt, which gives them their own rules back. Rebuilt 25
  December 2026 from the launch's inputs (fetched 15 December): the 69 red sides have their paid rules back, the 24 delivery
  sides are left out again, and every other side is unchanged.
- Sides are named by the compass (the rows carry no house numbers).

## Result (rebuilt 25 December 2026)

2,880 blocks, 4,220 sides (1,340 with both): paid 1,992 (green 1,177, orange 453, red 362), free 2,114, delivery 114. At the
launch (15 December), during the market: 2,902 blocks, 4,244 sides, the Christmas market's 93 among them.
`scripts/check-city.mjs strasbourg` passes, French included.

## Street View checks (15 December 2026)

Eleven sides, in Google Street View: what the curb shows on that side against what the map shows. Each pay machine seen has
a coloured top band, the same colour as the map's zone each time.

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Rue du Renard Prêchant, east side | Mar 2026 | Parked cars along a white bay line; bollards on the other side; no machine in view (Krutenau) | paid, red | agrees (no machine in view) |
| Rue Louis Apffel, southeast side | Jul 2022 | Marked bays full of cars; no machine in view (Contades) | paid, orange | agrees (no machine in view) |
| Rue de Geispolsheim, south side | Sep 2024 | A marked lane with "PAYANT" painted in the bay, 40 m east of the middle | paid, green | agrees |
| Boulevard de Nancy, southeast side | Sep 2024 | A pay machine with an orange band, cars along that edge | paid, orange | agrees |
| Rue de Lucerne, south side | Mar 2026 | A pay machine with a red band at no. 14, a dashed parking lane | paid, red | agrees |
| Rue de Wissembourg, northwest side | Jun 2026 | Marked bays, a pay machine with a red band near no. 13 | paid, red | agrees |
| Boulevard de Metz, northwest side | Sep 2024 | A lay-by with a no parking, tow-away sign, no hours and no "LIVRAISON" | delivery 7 to 19 | can't tell |
| Route du Polygone, west side | Jun 2026 | A bay with yellow dashed lines under a sign "les jours ouvrables de 7 à 19 h", tow-away | delivery 7 to 19 | agrees |
| Avenue de Colmar, east side | Sep 2023 | Ordinary bays, hatched bays at gates, no delivery marking or sign | delivery 7 to 19 | **disagrees** |
| Quai Saint-Nicolas, southeast side | Jun 2026 | Covered by a works fence | delivery 7 to 19 | can't tell |
| Rue du Doernel, southwest side | Mar 2026 | Cars in bays, "interdit hors cases", no machine or paid sign | free | agrees |

8 of 9 conclusive checks agree; 1 disagrees, under the one in six that would stop the city. The delivery sign read on Route du
Polygone is the City's rule word for word.

## What the page and the push say, in France's French

A red zone side at 11 AM on a Wednesday:

    STATIONNEMENT PAYANT
    JUSQU’À 19 H
    Place du Temple Neuf · Rue de l'Outre
    De 3,50 à 9,00 €/h · 3 h maximum
    Du lun. au sam., 9 h–19 h
    Zone rouge
    Payez à l’horodateur ou avec l’app EasyPark ou Indigo Neo · la durée maximale coûte 17 € dans toutes les zones
    Sans paiement : forfait post-stationnement (FPS) de 35 €, ou 17 € s’il est payé dans le délai indiqué sur l’avis.

A delivery side (Rue Finkmatt, northeast side, by Rue Graumann): "STATIONNEMENT INTERDIT / JUSQU’À 19 H", "INTERDIT mer.
7 h–19 h", "AMENDE 35 €", "Aire de livraison : réservée aux livraisons les jours ouvrables, 7 h–19 h ; en dehors, toute voiture
peut s’y garer. S’y garer pendant ces heures : amende de 35 € (stationnement gênant) et mise en fourrière possible." Its push the
evening before: "Stationnement interdit demain dès 7 h" / "Rue Finkmatt (côté nord-est) : stationnement interdit 7 h–19 h.
Déplacez votre voiture avant 7 h. Mise en fourrière possible."

## What the map can and cannot say

- It can say: this side is paid until 7 PM at about this rate, for at most 3 hours; free until Monday 9 AM; free parking; a
  delivery bay until 7 PM, with an alert before.
- It cannot say: blue zones, disabled, motorbike, car sharing and other reserved spaces, a mixed side's minority, house numbers.
- **The Grande-Île** (visitor zones 14 and 17): its delivery bays are for deliveries 6 to 11:30, then paid parking 11:30 to 19
  (strasbourg.eu): a side paid at some hours and closed at others, which CURB's sides can't show yet. Those 24 sides are left out.
- **The Christmas market** ended on 24 December, and Strasbourg was rebuilt on the 25th (above). Next year's market needs its
  dates in `MARKET` (strasbourg.mjs) and a build while it runs.
- **4 January 2027**: the first 30 minutes become free once a day per car (council, 2 November 2026); the grid isn't published.
  A test fails from that day until the paid entries carry them (`free: 30` on each, and the City's new grid in `GRIDS`).

## Questions for the City

1. The new grid from 4 January 2027 (the free first half hour), and whether the open data will carry it.
2. The delivery bays' hours in the data (the Grande-Île's 6 to 11:30 among them), and a side field on the rows.
3. The blue zones' durations by street.

## Build

`node scripts/cities/strasbourg.mjs` (about 27 MB cached), then `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/strasbourg.pmtiles`, cut with `pmtiles extract` from Protomaps build 20261214 over basemap-city.mjs's region,
z0 to 13, 7.4 MB), `node scripts/cities/city-page.mjs strasbourg`, `node scripts/cities/og-city.mjs strasbourg`, and
`node scripts/check-city.mjs strasbourg <site>`.
