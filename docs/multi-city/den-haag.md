# Den Haag (The Hague)

Built 15 December 2026 (`scripts/cities/den-haag.mjs` → `data/den-haag/`), the same way as [amsterdam.md](amsterdam.md) (the shared
`scripts/cities/dutch-curbs.mjs`), in Dutch (`lib/i18n-nl.js`). **Public since 15 December 2026** (`scripts/cities/public.mjs`). Every number
below is in `data/den-haag/report.json`. No people's names.

## Short version

- **The City publishes its parking spots** (Parkeerplekken, 58,789 records, CC0, "niet geschikt voor juridisch advies"), each with its
  outline, type (an ordinary spot, loading, no parking, no stopping, disabled drivers, electric cars, car sharing, doctors, embassies...),
  days and hours; one spot is often several records, one per regime (an electric car's spot 10 to 22, an ordinary one the rest of the
  day), which the build joins by outline. **The paid areas** are the City's Parkeertariefgebieden (93, with its own words for their
  hours and price) with RDW's hours for the same codes; the **permit areas** (Parkeervergunninggebieden, 106) give the hours a permit is
  needed.
- 7,027 blocks, 10,486 sides: paid 7,267, never 476, loading or no parking at set hours 4, free 2,739. The paid card says each side's
  rate (2027: €2.85 an hour in most areas, €5.15 and €7.40 in the centre and on the boulevard) and the area by the City's name.
- **Holidays are ordinary days** in Den Haag: no holiday text in the 2026 decree, the ordinance or the datasets, no special day for
  Den Haag in RDW's register, and "Op 31 december 2026 (oudjaarsdag) en 1 januari 2027 (nieuwjaarsdag) gelden dezelfde regels als
  normaal voor betaald parkeren." city.json lists no holidays.
- **Left out, never drawn as free**: 1,615 sides where a permit is needed at hours a visitor can't pay (Bomenbuurt: permit Monday to
  Saturday 9 to 24, paid parking 18 to 24 only), and 1,698 sides whose spots cover under 40% of their kerb.
- The spots carry no street name; each goes on the street it lies along (its NWB segment where the record names one, 7,931 do).
- **Street View**: 9 sides read; one disagrees (Loosduinse Hoofdstraat's loading bay), under city-build.md's 1 in 6.

## How parking works

Sources: the Aanwijzingsbesluit betaald parkeren 2026 (gmb-2025-575489: every street's hours, price and maximum stay), the Parkeerverordening
(CVDR668677), the 2026 tariff decree (gmb-2025-554901), denhaag.nl (towing, the new year), the OM's Feitenboekje 2026; read 15 December 2026.

1. **Paid parking** by area: in the centre mostly "ma-za 9-24h, zo 13-24h" (nightlife streets until 2 on Friday and Saturday nights),
   in many neighbourhoods only the evening, "ma-zo 18-24h" (Bomenbuurt, Laak, Moerwijk, Vogelwijk), Geuzen- and Statenkwartier "ma-zo
   13-24h", Benoordenhout "ma-vr 9-17h". Prices in 2027 (gmb-2026-546505, and RDW's rows from 1 January): €2.85 an hour in most areas, €5.15 and €7.40 in the centre and Scheveningen (2026: €2.75, €4.95, €7.15), rising
   rates in parts of the old centre and Scheveningen (€7 for the first 20 minutes). Maximum stays where set ("120 minuten").
   Licence plate parking: "The parking meters operate on the basis of number plate parking."
2. **Permit areas**: the decree designates the same street sections for paid parking and for permit holders; at hours a permit is
   needed and no paying is possible, a car without a permit can't park.
3. **Scheveningen-Duindorp's summer hours** (1 April to 30 September, mostly "ma-zo 10-24h") differ from its winter hours (mostly "ma-zo
   13-24h"); the build reads the hours in force on its day, so this preview shows the winter hours. A test fails from 1 March 2027
   until the data carries the summer hours (open question 2 below).
4. **Fines**: a loading spot, a no parking or no stopping spot, a reserved spot €130 plus €9 costs, a disabled spot €400; not paying, a
   naheffingsaanslag of €84.30 (2027; €82 in 2026) plus the hour's rate. **Towing**: "Staat een voertuig fout geparkeerd? Dan kan de gemeente het voertuig
   wegslepen", €306 the first 24 hours.

## What the City and RDW publish

| Need | Dataset | Notes |
|---|---|---|
| Every spot | Parkeerplekken ([data.overheid.nl](https://data.overheid.nl/dataset/parkeerplekken), den-haag-opendata.opendatasoft.com) | CC0, updated 23 November 2026. Fields undocumented; `van`/`tot` typed by hand ("10.00", "2200"); 454 ended records left out |
| Paid areas | Parkeertariefgebieden | CC0. 93 outlines, code (T01 ... T50), name, `werkingstijden` (the City's words: hours, price, maximum stay) |
| Permit areas | Parkeervergunninggebieden | CC0. 106 outlines with the hours a permit is needed (the City's words, read by `parseDutchHours`) |
| Paid hours and prices | RDW Open Data Parkeren, area manager 518 | CC0. The same area codes; 0 special days |
| Streets | NWB Wegen, gmeNaam 's-Gravenhage, through PDOK | CC0, 19,625 segments |

## How it was built

- **Spots**: records joined by outline into 54,966 spots; 8,981 aren't curb parking (driveways "In/Uitrit", private ground, waste
  containers "Orac", kerb markings) and are left out of the kerb count. An ordinary spot is paid in its paid area's hours, permit holders
  only in its permit area's other hours, free otherwise; another type is no parking in its days and hours.
- **Spots to sides**: the NWB segment a record names, else the nearest block within 25 m the spot lies along, lying as it does (a spot
  along the kerb, "File", along the block; one at a right angle, "Haaks", across it), so a spot near a corner stays on its own street.
  41,262 placed, 4,596 not.
- **Rules**: as Amsterdam's, but paid rules run on holidays too (flag 129: the City names none); they carry their price at rule[7]
  (segments.json `paid`: the rate, a span where it varies, the longest stay where set, the area's name). A rising rate has no one price an hour, so those areas' rules carry none and their card keeps its
  hours.

## Result (15 December 2026)

7,027 blocks, 10,486 sides (3,459 blocks with both): paid 7,267 (503.1 km), never 476, timed 4, free 2,739. 52,268 rules;
`segments.json` 3.7 MB. `scripts/check-city.mjs den-haag` passes, with the Dutch checks.

## Street View checks

Nine sides read in Google Street View on 15 December 2026, against what the map shows (city-build.md: stop when more than 1 in 6
disagree). Paid parking is signed where an area begins and at its meters, not on each block.

| | Side | Street View | The map | |
|---|---|---|---|---|
| D1 | Steijnlaan (Paul Krugerplein to Engelenburgstraat), northwest | [May 2026](https://www.google.com/maps/@52.0689414,4.2910587,3a,90y,45h,90t/data=!3m4!1e1!3m2!1s9YOSoAfb1oZ9UrROTVtj5Q!2e0): cars, no sign (a no parking sign on the other side, by container units) | Paid every day 18 to 24, €2.75 (permit holders' hours are the same) | Agrees |
| D2 | Gortmolen (Slijpmolen to Oranjeplein), southwest | [Sep 2020](https://www.google.com/maps/@52.0715377,4.3136223,3a,15y,351h,86t/data=!3m4!1e1!3m2!1saG9O7kT2rVNTN1dHF-ZuZQ!2e0): a parking meter on the block's corner | Paid Mon to Sat 9 to 24, Sun 13 to 24, €2.75 | Agrees |
| D3 | Frankenslag (Prins Mauritslaan to Johan van Oldenbarneveltlaan), southeast | [May 2026](https://www.google.com/maps/@52.0970355,4.2770858,3a,15y,96.6h,89t/data=!3m4!1e1!3m2!1sJbImioPQv4Behoo1TxOrng!2e0): one charging bay (E4, 10.00 to 22.00 h) | Paid every day 13 to 24, €2.75 | Agrees |
| D4 | Schoutenstraat (Van Hogenhoucklaan to Van Stienhovenstraat), southeast | [Apr 2023](https://www.google.com/maps/@52.0984597,4.319347,3a,15y,71.5h,90.5t/data=!3m4!1e1!3m2!1sRP_0Mdgpncdos0Z2nHD4ew!2e0): the paid zone's sign, "maandag t/m vrijdag 09.00-17.00 h" | Paid Mon to Fri 9 to 17, €2.75 (Benoordenhout) | Agrees to the hour |
| D5 | Cremerweg (Nieuwe Parklaan to Wagenaarweg), east | [May 2026](https://www.google.com/maps/@52.1036629,4.2949256,3a,90y,180h,90t/data=!3m4!1e1!3m2!1sNs9FGzgu_LZEUZDZAKGNMA!2e0): a park road, grass and shrubs, no cars | No parking at any time | Agrees |
| D6 | Spaarwaterstraat (Spaarwaterhof to Cornelis Houtmanstraat), northwest | [Mar 2023](https://www.google.com/maps/@52.0894426,4.340854,3a,15y,261.5h,90.5t/data=!3m4!1e1!3m2!1sFvB2X1mnVACfkj-GTHEZsQ!2e0): a car share charging bay, a Greenwheels bay | Paid Mon to Fri 9 to 14, 2 hours max, €2.75 | Agrees; the hours weren't seen |
| D7 | Delftselaan (De Lierstraat to Van der Neerstraat), northwest | [May 2026](https://www.google.com/maps/@52.0699094,4.2987175,3a,90y,225h,90t/data=!3m4!1e1!3m2!1sFSbmcOoROjmHt9QPYuADXg!2e0): cars, no sign | Paid Mon, Wed, Fri, Sat 9 to 24 (market days), Tue, Thu, Sun 18 to 24 | Agrees |
| D8 | Theresiastraat (Emmastraat to Wilhelminastraat), northwest | [Jul 2017](https://www.google.com/maps/@52.0843498,4.3328445,3a,90y,225h,90t/data=!3m4!1e1!3m2!1s6_lBxwEd6wX2U17iDRk3Mg!2e0), the latest: cars in front of shops | Paid Mon to Sat 9 to 17, 2 hours max | Agrees; the other side, drawn paid, had no parking in 2017 |
| D9 | Loosduinse Hoofdstraat (Loosduinse Uitleg to Ouverturestraat), southeast | [Sep 2024](https://www.google.com/maps/@52.0529184,4.2327229,3a,90y,225h,90t/data=!3m4!1e1!3m2!1s9-eAf1GFla8Ze2CPZUCT2Q!2e0): a parking lane with cars and vans, no sign seen from one panorama | No parking every day 7 to 17: the City's data has a loading bay for 4 cars there | Disagrees |

One of nine disagrees, under 1 in 6. D9 and D8's other side are questions for the City below.

## What the page and the push say in Dutch

As Amsterdam's: "Betaald parkeren · Tot 24:00", the card "€ 2,75 per uur · max. 2 uur", "ma t/m vr, 9:00–14:00", "Bezuidenhout"
(Spaarwaterstraat, D6); "Parkeerverbod · Tot 18:00" on Theresiastraat's loading side (Johannes Camphuijsstraat to Hendrik
Zwaardecroonstraat), and its push "Parkeerverbod vanaf 8:00 morgen" / "Theresiastraat (zuidoostkant): parkeerverbod 8:00–18:00. Zet je
auto daarvoor weg."

## Open questions

For the owner:
1. **The 1,615 sides left out** where a permit is needed by day and paying is possible only in the evening: worth a way to draw them?
2. **Scheveningen's summer hours** from 1 April: the City's own words for each Scheveningen area already carry them ("(1-4 t/m 30-9
   dagelijks van 10.00 tot 24.00 uur)"). A test in `scripts/cities/den-haag.test.mjs` ("Scheveningen's summer hours") fails from 1 March
   2027 until `segments.json` carries them: read those words into paid rules with months April to September beside the winter hours'
   October to March (rule[4]), then rebuild. Until then the map shows the winter hours all year.

For the City (datashop@denhaag.nl):
1. The fields of Parkeerplekken (is "Parkeergelegenheid" 00:00 to 24:00 on every day an ordinary spot?) and how often it is refreshed.
2. Whether a visitor may pay on a "belanghebbendenplaats" outside the paid hours (the rising rate), or not at all.
3. Loosduinse Hoofdstraat's loading bay (7 to 17 every day, 4 places) and the Albert Heijn side of Theresiastraat (Emmastraat to
   Wilhelminastraat): Street View shows parked cars at the one and no parking at the other.

## Build

`node scripts/cities/den-haag.mjs` (`--refresh` to fetch again; inputs cached in `private/cache/den-haag/`), then `node
scripts/cities/configs.mjs`, the basemap (`basemap/cities/den-haag.pmtiles`, planet 20261214), `node scripts/cities/city-page.mjs den-haag`
and `node scripts/check-city.mjs den-haag <site>`. Tests: `scripts/cities/den-haag.test.mjs`.
