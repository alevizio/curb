# Rennes, France

Built 15 December 2026 by [city-build.md](city-build.md), with France's French (lib/i18n-fr.js, `'fr-FR'`). **Public since 15
December 2026** (`scripts/cities/public.mjs`). Build: `node scripts/cities/rennes.mjs [--refresh]` (inputs cached in `private/cache/rennes/`),
tests: `npx vitest run scripts/cities/rennes.test.mjs scripts/cities/france.test.mjs`. Output: `data/rennes/segments.json`
(0.6 MB), `city.json`, `report.json`. Every number below is in `report.json`. No people's names.

## Short version

- **Paid parking in two zones**, red in the center (4 hours at most) and green around it (8 hours), Monday to Saturday 9 AM to
  noon and 2 PM to 7 PM, free from noon to 2 PM, on Sundays and public holidays. Residents of a sector pay their own rate on the
  same curbs (no curb is residents only). The paid area grew again on 16 November 2026 (Thabor, Saint-Martin).
- **The data is Rennes Métropole's** (data.rennesmetropole.fr, ODbL): the paid streets (429 lines, 26 November 2026) and the paid
  bays' outlines (3,127, December 2024), placed on OpenStreetMap streets; `segments.json` is a derived database under the ODbL.
- **1,143 sides on 780 blocks, only those a 2024 paid bay backs** (owner, 15 December 2026): 980 green, 163 red. A street made
  paid since the bays file (383 blocks, the 2025 and 2026 extensions mostly) stays blank until the City's bays or the lines'
  side counts catch up.
- **The City's 893 meters agree**: 784 have a drawn side within 25 m, every one of them paid (770 on the paid side itself); the
  109 others stand on the streets left blank.
- **Street View: 1 of 8 conclusive checks disagrees**, within the one in six: Rennes launched with Strasbourg and Paris. The first round (2 of 6, both
  from drawing both sides of a paid line) is below, with the fix it led to.
- **The paid card**: "€2.40 to €14.40 an hour · 4 hours max" (red), "€1.33 to €4.29 an hour · 8 hours max" (green), the hours
  "Mon to Sat, 9AM to 12PM, 2PM to 7PM", the zone. The City charges by the slice; the span runs from the first slice's rate to
  the dearest.

## How parking works

Sources, read 15 December 2026: Rennes Métropole's pages (payer son stationnement, le stationnement à Rennes), Ici Rennes news
(15 July and 12 November 2026), council deliberations DCM 2023-0193, 2024-081, 2024-082, 2025-084, service-public.fr.

1. **Hours**: « payant du lundi au samedi, de 9h à 12h et de 14h à 19h », « il est gratuit les dimanches et jours fériés », in
   both zones. Paid in August (no exception in any City text).
2. **Rates** (« en vigueur à partir du 15/07/2026 »): red « 0,20 € par tranche de 5 minutes, pour une durée de 0 à 1 h 20 », then
   « 1,20 € par tranche de 5 minutes » to 4 hours; green 0,20 € a 9 minute slice to 2h15, 0,20 € a 5 minute slice to 3 hours,
   then 1 € a 14 minute slice to 8 hours. No free minutes. Pay at the meter with the plate, or with EasyPark.
3. **FPS**: « 41,60 € en zone rouge ; 26,20 € en zone verte », « réduit du montant de la redevance de stationnement déjà réglée »;
   no reduced FPS. (`paidAfterpass`.)
4. **Residents**: sectors 1 to 8, both colours of their own sector, at their rate; no residents-only curb.
5. **Orange zone**: in the data's field descriptions only; no line, meter or City page has one today.

## What the City publishes

| Need | Dataset | Notes |
|---|---|---|
| Paid streets | Stationnement payant sur Rennes Métropole (stationnement_payant_rennes) | 429 lines along the street axis (`zone_tarif` Rouge 66, Verte 363; 36 tagged 16/11/2026); places by side filled on 16 lines only |
| Paid bays | Emprises de stationnement sur le secteur payant de Rennes (emprise_stationnement_rennes) | 4,235 outlines (16 December 2024): `type` Payant zone verte 2,857, Payant zone rouge 271, Livraison 145, GIG/GIC, …; `nom_voie`, `longueur` |
| Meters | Horodateurs sur Rennes (horodateur-rennes) | 893, with zone: the cross-check |
| Streets | OpenStreetMap (Overpass) | 11,046 ways |

## How it was built

- The lines are cut into pieces of about 10 m and put on the nearest block running their way within 12 m: a block is paid when
  the lines cover half of it (or 30 m), in the line's zone.
- Its sides: only those its paid bays lie on (each bay on its street's block within 25 m, by which side of the line it lies;
  3,072 of 3,127 placed; 5 m of bays at least), in the line's zone where a line covers the block (1,103 sides), else the bays'
  (40). A line with no bay beside it draws nothing: a line says a street is paid, not which side has parking.
- Rules: Monday to Saturday 9 to 12 and 14 to 19, flag 128, naming the zone's rate. Sides are named by the compass.

## Result (15 December 2026)

780 blocks, 1,143 sides (363 blocks with both). `scripts/check-city.mjs rennes` passes, French included. Meters: 784 of the
893 have a drawn side within 25 m, every one of them paid.

## Street View checks, second round (15 December 2026): the bays' sides only

Eight sides drawn from the bays, each at one of the City's meters, in Google Street View. **7 agree, 1 disagrees: within the
one in six.**

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Place Honoré Commeurec, northeast side | Apr 2025 | Painted bays, cars nose in along the bank's frontage, a "P" sign; a meter 13 m away at the square's corner | paid, red | agrees |
| Rue Vaneau, west side | Sep 2026 | A meter with a "P" at no. 19, a short lay-by with a car | paid, green | agrees |
| Boulevard de la Liberté, northeast side | Aug 2026 | A meter at no. 32 in use, painted bays with cars | paid, red | agrees |
| Rue Capitaine Maignan, south side | Apr 2025 | A marked parking lane with a van and a car, a meter near the corner | paid, green | agrees |
| Rue Ginguené, north side | Apr 2025 | Painted bays and a disabled bay, barriers in one; no meter on that curb in any capture (2010 to 2025) | paid, green | **disagrees** |
| Avenue Sergent Maginot, north side | Aug 2026 | A solar meter in the median, a car in a marked lane | paid, green | agrees |
| Rue Pierre Martin, north side | Apr 2025 | A solar meter on the north sidewalk, a cobbled lane with cars | paid, green | agrees |
| Place du Parlement de Bretagne, east side | Apr 2025 | Cars along the garden's balustrade, a meter 10 m across | paid, red | agrees |

Rue Ginguené's bays are paid in the City's file; with no meter in sight Street View can't confirm it, so it counts against.

## Street View checks, first round (15 December 2026): both sides of a paid line

Eleven sides (sides 1 to 6 at one of the City's meters). **2 of 6 conclusive checks disagreed, over the one in six.**

| Side | Imagery | What the street shows | Map | Verdict |
|---|---|---|---|---|
| Rue Pierre Martin, north side | Apr 2025 | A solar meter and bays on the north side; none on the south | paid, green | agrees |
| Rue d'Antrain (nos. 80 to 90), southeast side | Apr 2025 | Cars along the curb, no meter yet | paid, green | can't tell |
| Rue Guy Ropartz, east side | Apr 2025 | Paved bays, no meter yet | paid, green | can't tell |
| Rue Carnot, east side | Apr 2025 | Marked bays both sides, no meter yet | paid, green | can't tell |
| Rue Général Margueritte, west side | Feb 2025 | A meter, marked bays, cars | paid, green | agrees |
| Rue d'Échange, south side | Sep 2026 | A solar meter, cars along the curb | paid, green | agrees |
| Contour de la Motte, west side | Apr 2025 | A meter by the Tribunal administratif, cars | paid, green | agrees |
| Quai Duguay Trouin, south side | Sep 2026 | The river side: a railing, no parking; the parking is on the north side | paid, red | **disagrees** |
| Rue de la Palestine, south side | Aug 2026 | A 13 m block at the Thabor garden gate: bins, one disabled bay; paid bays start 30 m east | paid, green | **disagrees** |
| Rue Edmond Rostand, northeast side | May 2022 | Bays both sides, no meter (before the extension) | paid, green | can't tell |
| Rue d'Antrain (by no. 128), southeast side | Apr 2025 | A shop's car park aisle (OSM), no meter | paid, green | can't tell |

Both disagreements were blocks drawn on **both sides from a paid line** with no 2024 bay on them (766 of the 1,915 sides then):
the line says the street is paid, not which side has parking. The owner's call: draw only the bays' sides, which the second
round checked.

## What the page says, in France's French

A red zone side at 1:30 PM on a Wednesday:

    GRATUIT JUSQU’À
    MER. 14 H
    Place du Calvaire · entre Rue Beaumanoir et Rue Saint-Yves
    De 2,40 à 14,40 €/h · 4 h maximum
    Du lun. au sam., 9 h–12 h, 14 h–19 h
    Zone rouge
    Payez à l’horodateur avec votre plaque d’immatriculation ou avec l’app EasyPark · gratuit de 12 h à 14 h
    Sans paiement : forfait post-stationnement (FPS) de 41,60 € en zone rouge, 26,20 € en zone verte, moins ce que vous avez payé.

Paid sides have no alerts; Rennes has no delivery or residents-only side on the map.

## What the map can and cannot say

- It can say: this side is paid until noon, free until 2 PM, at about this rate, for at most 4 or 8 hours.
- It cannot say: delivery bays (no citywide hours: each bay's sign), blue zones and stop-minute bays, disabled and car sharing
  spaces; a street made paid after December 2024 (no bay in the file: blank); the 16 lines' side counts are not used.

## Questions for the City

1. Could the paid lines carry their side (the field exists, filled on 16 lines), and the bays file be updated past 2024?
2. The arrêté setting the maximum stays, and the June 2026 deliberations (not online).
3. Delivery bays' hours in the reserved places data.

## Build

`node scripts/cities/rennes.mjs` (about 12 MB cached), then `node scripts/cities/configs.mjs`, the basemap
(`basemap/cities/rennes.pmtiles`, Protomaps build 20261214, z0 to 13, 6.2 MB), `node scripts/cities/city-page.mjs rennes`,
`node scripts/cities/og-city.mjs rennes`, and `node scripts/check-city.mjs rennes <site>`.
