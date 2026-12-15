# Paris, France

Built 15 December 2026 by [city-build.md](city-build.md), with France's French (lib/i18n-fr.js, `'fr-FR'`). **Public since 15
December 2026** (`scripts/cities/public.mjs`). Build: `node scripts/cities/paris.mjs [--refresh]` (inputs cached in `private/cache/paris/`),
tests: `npx vitest run scripts/cities/paris.test.mjs scripts/cities/france.test.mjs`. Output: `data/paris/segments.json` (3.7 MB),
`city.json`, `report.json`. Every number below is in `report.json`. No people's names.

## Short version

- **Paid parking everywhere on street**, Monday to Saturday 9 AM to 8 PM, August included, 6 hours at most, free on Sundays and
  public holidays: zone 1 (the Centre and the 5th to 11th) €6 to €18 an hour, zone 2 (12th to 20th) €4 to €12, three times as
  much for cars over 1.6 t (2 t electric). Residents pay their rate on "mixed" curbs only, never on "rotation" ones.
- **The data is the City's own, placement by placement** (opendata.paris.fr "emplacements", ODbL): each bay's rule, length,
  street and side by house numbers, placed on OpenStreetMap streets; `segments.json` is a derived database under the ODbL.
- **10,947 sides on 7,986 blocks**: 9,186 paid (zone 1 mixed 2,359, rotation 312; zone 2 mixed 6,116, rotation 399), 695
  periodic delivery (no parking Mon to Sat 7 to 20), 875 permanent delivery (never), 191 free.
- **The City's 3,668 meters agree**: of those with a drawn side within 25 m, 91.7% stand beside a paid side.
- **Street View**: 8 of 9 sides agree (meters, "PAYANT" and "LIVRAISON" painted on the side shown); 1 paid side is mostly delivery
  and motorbike bays.
- **In France's French**, its pushes too (a delivery side's hours).

## How parking works

Sources, read 15 December 2026: paris.fr (payer son stationnement, le FPS, stationnement résidentiel, livraisons, the FAQ, SUV
tariffs), deliberation 2024 DVD 43-1 (the grid), service-public.gouv.fr (fines, holidays).

1. **Hours**: « payant du lundi au samedi de 9h à 20h, hors dimanches et jours fériés, y compris au mois d'août »; « limité à 6
   heures consécutives sur le même emplacement ». Billed by the quarter hour.
2. **Grid** (cars up to 1.6 t): zone 1 €6, 12, 24, 39, 57, 75 for 1 to 6 hours; zone 2 €4, 8, 16, 26, 38, 50. Heavier cars ×3
   (since 1 October 2024): « Ce tarif concerne les véhicules thermiques de plus de 1,6 tonnes et les véhicules basse émission
   et électriques de plus de 2 tonnes. » The card's span: the first hour's price to the dearest hour's. Electric cars park free
   only with a subscription: « Gratuit pour le titulaire d’un abonnement de stationnement basse émission ou 2-roues électrique,
   pour un véhicule peu ou pas polluant éligible, immatriculé à Paris ou ailleurs » (paris.fr, payer son stationnement, « Mise à
   jour le 11/12/2026 »). The card doesn't say "électrique jusqu’à 2 t : gratuit" (owner, 15 December 2026: quote it or drop it):
   without the subscription an electric car pays.
3. **FPS**: « Le montant du FPS correspond au tarif de la redevance pour 6 heures »: €75 in zone 1, €50 in zone 2 (€225 and €150
   for heavy cars), 30% less if paid within 9 days.
4. **Residents**: €1.50 a day on « voies mixtes » in the 4 zones around their home; rotation streets are those « dans lesquelles
   le stationnement résidentiel est interdit ». A visitor may use both.
5. **Delivery bays**: a periodic one may be used for parking « entre 20h et 7h » and on Sundays and holidays; a permanent one
   (« double ligne jaune ») never. Parking there: €35 (gênant) and towing.
6. **Holidays**: France's 11, `holidayRule: all`.
7. **Pending**: deliberation 2026 DVD 114 (Conseil de Paris, 15 to 18 December 2026) would bring a 4 hour limit and a new grid
   from 5 April 2027 and paid hours from 8 AM from 1 July 2027. Not built in: city.json `rulesChecked.dvd114` stays null until
   someone reads the vote into the build, and a test (paris.test.mjs) fails from 1 March 2027 while it is.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Every placement | Stationnement sur voie publique - emplacements | 65,844 points: `regpri`/`regpar` (PAYANT MIXTE 21,263, PAYANT ROTATIF 2,018, ZL périodique 5,582, ZL permanente 3,711, GRATUIT 740, markets 601, 2 ROUES, GIG/GIC, …), `lon` (length), `nomvoie`, `numvoie`, `parite`, `locsta`, `arrond` |
| Meters | Horodateurs - Mobiliers | 3,668: the cross-check |
| Streets | OpenStreetMap (Overpass) | 50,777 ways, 56,043 blocks |

## How it was built

- Each placement goes to the nearest block of its street within 35 m (8 m for another street), on the side it lies; one near the
  middle (2 m) takes the side its house number's parity is on in that block (156). Central medians (Lincoln, terre-plein: 10,375)
  are no curb side.
- A side takes the use with the most curb: paid (mixed and rotation together; the key by the larger), free, periodic delivery
  (Mon to Sat 7 to 20, flag 32), permanent delivery (never), with 5 m of it and half as much as its reserved spaces or 20 m.
  Left out: 182 sides of market bays (no parking on market days, which this file doesn't give), 561 of reserved spaces, 4,014 with
  no space a car may use, 118 paid outside the 20 arrondissements' zones.
- Sides are "Odd side" or "Even side" (the house numbers of 7,247 blocks), else the compass; `h` is the arrondissement.

## Result (15 December 2026)

7,986 blocks, 10,947 sides (2,961 blocks with both). `scripts/check-city.mjs paris` passes, French included. Meters: 3,250 of 3,668
have a drawn side within 25 m; 2,980 of them (91.7%) a paid one, 94 a delivery side, 148 a permanent delivery side, 28 a free one.

## Street View checks (15 December 2026)

Nine sides, in Google Street View (the paid ones at one of the City's meters): what the curb shows on that side against what
the map shows.

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Rue de Tolbiac, odd side (77 to 87) | Oct 2025 | Bays with white dashed lines, "PAYANT" painted | paid, zone 2 | agrees |
| Avenue d'Iéna, even side (9 to 46) | Apr 2026 | Bays along the curb, "PAYANT" at no. 40 | paid, zone 1 | agrees |
| Quai Saint-Michel, odd side (9 to 11) | May 2025 | A meter at the curb, vans parked all along | paid, zone 1 | agrees |
| Avenue René Coty, even side | May 2025 | Bays with white dashed lines, a meter by the stairs | paid, zone 2 | agrees |
| Rue du Moulin des Prés, odd side | Oct 2025 | A meter and bays on that side; bollards on the other | paid, zone 2 | agrees |
| Rue de Gribeauval, even side | May 2023 | A meter and cars along the curb | paid, zone 1 | agrees |
| Rue Croix des Petits Champs (Rue Coquillière end) | Mar 2026 | Delivery bays (one permanent), bikes, motorbike bays; car bays only south of no. 34; the other side no parking | paid, zone 1, "Odd side" | **disagrees** (and the side carries even numbers: the City's `parite` reads odd there) |
| Rue Saint-Philippe, west side | Mar 2023 | A long delivery bay, yellow markings; a disabled bay; no paid bays | delivery 7 to 20 | agrees |
| Rue de Bercy, odd side (213) | Oct 2026 | A bay marked "LIVRAISON" in yellow | delivery 7 to 20 | agrees |

8 of 9 agree; 1 disagrees, under the one in six that would stop the city. Not checked: the permanent delivery and free sides
(Rue de Liège, Rue de Belfort, Boulevard Exelmans, Avenue Daumesnil).

## What the page and the push say, in France's French

A zone 1 mixed side at 11 AM on a Wednesday:

    STATIONNEMENT PAYANT
    JUSQU’À 20 H
    1 à 6 Rue de l'Oratoire · entre Rue Saint-Honoré et Rue de Rivoli
    De 6,00 à 18,00 €/h · 6 h maximum
    Du lun. au sam., 9 h–20 h
    Zone 1, mixte : tarif résidentiel aussi
    Payez à l’horodateur ou avec PayByPhone, EasyPark ou Indigo Neo · plus de 1,6 t (2 t en électrique) : tarif triple
    Sans paiement : forfait post-stationnement (FPS) de 75 € dans les arrondissements 1 à 11, 50 € dans les 12 à 20, 30 % de moins s’il est payé sous 9 jours.

A permanent delivery side: "STATIONNEMENT INTERDIT / EN PERMANENCE", "AMENDE 35 €". A periodic one's push the evening before:

    Stationnement interdit demain dès 7 h
    Rue Saint-Honoré (côté impair) : stationnement interdit 7 h–20 h. Déplacez votre voiture avant 7 h. Mise en fourrière possible.

## What the map can and cannot say

- It can say: this side is paid until 8 PM at about this rate for a car up to 1.6 t, mixed or rotation; a delivery bay's hours;
  a permanent delivery bay; free.
- It cannot say: market days (182 sides left out; the markets file has no key to the placements), the heavy car rate on the
  card (in its note), the low emission subscription's free parking, a mixed side's minority (a delivery bay on a paid side), motorbike and reserved spaces, the
  periodic delivery bays whose own windows the file gives (141 on main axes, 9:30 to 16:30 and 19:30 to 7:30, undocumented: they
  read as the usual 7 to 20).

## Questions for the City

1. The plage_hor windows of some delivery bays (9:30 to 16:30 with 19:30 to 7:30): what they mean.
2. A key from the market bays to the markets file, for their days and hours.
3. The outcome of 2026 DVD 114 (from April 2027).

## Build

`node --max-old-space-size=4096 scripts/cities/paris.mjs` (about 140 MB cached), then `node scripts/cities/configs.mjs`, the
basemap (`basemap/cities/paris.pmtiles`, Protomaps build 20261214, z0 to 13, 12.4 MB), `node scripts/cities/city-page.mjs paris`,
`node scripts/cities/og-city.mjs paris`, and `node scripts/check-city.mjs paris <site>`.
