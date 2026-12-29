# Rotterdam

Built 18 December 2026 (`scripts/cities/rotterdam.mjs` → `data/rotterdam/`), following [city-build.md](city-build.md), in Dutch
(`lib/i18n-nl.js`) like [amsterdam.md](amsterdam.md) and [den-haag.md](den-haag.md), but as a **zone fill**: the City publishes no
parking bays with their rules, so each kerb takes the rule of the paid area it lies in (`scripts/cities/dutch-zones.mjs`, shared with
[utrecht.md](utrecht.md)). **Public since 1 January 2027**, the owner's pick of 18 December 2026 ("Yes, on January 1", parking kerbs
only; `scripts/cities/public.mjs`): the launch commit was prepared that day on build/rotterdam-utrecht-launch, and the branch rebased
onto main and rebuilt from the register of 29 December for the launch. Every number below is in `data/rotterdam/report.json`. No
people's names.

## Short version

- **No bay data.** Rotterdam's open data portal (data.rotterdam.nl) has no parking dataset, data.overheid.nl lists none for the City,
  and PDOK has none of its bays. The City's own parking map (kaartlaag.rotterdam.nl/parkeren) draws the same paid zones as the national
  register, with disabled bays as points and no licence stated.
- **So: the national parking register's paid areas** (RDW Open Data Parkeren, area manager 599, public domain: CC0), 128 areas with
  their outlines, hours and prices, **drawn only where a street has parking along it**: Rijkswaterstaat's road features database
  (Wegkenmerkendatabase, WKD, CC0) lists the parking surfaces of the national topography (BGT, which the City keeps) along each side
  of every national road file (NWB) segment. Each side with parking shows the hours and price of the area it lies in.
- **5,806 blocks, 8,693 paid sides, 500 km of kerb.** No loading, permit holders', disabled or car sharing bays (not in the data):
  the map says so, and leaves a kerb outside every paid area blank, never free.
- **Built as of 1 January 2027** (`--as-of 2027-01-01`), the day it went public: the 2027 prices (€7.32 an hour in the centre, €5.08 in
  the ring, €3.04 elsewhere, from €7.20, €5.00 and €3.00) and the 2027 holiday list.
- **The stretch of a weekly market is left out** (below): parking is banned there around the market, hours the register prices as paid.
- **Holidays**: Christmas Day 2026 is free, Boxing Day 2026 charges as a Sunday; in 2027 only New Year's Day and Christmas Day are on
  the City's list, both as a Sunday. Every other holiday is an ordinary day.
- **Street View**: the 10 sides read on 18 December 2026: 7 agree, 1 partly, 0 disagree, 2 inconclusive (below).

## How parking works

Sources, read 18 December 2026: the Nadere regels parkeerregulering en parkeerbelastingen 2027 (gmb-2026-567243, in force 1 January
2027: art. 20 the prices, art. 21 the holidays, its annex every street's hours and price), the Tarievenoverzicht straatparkeren
Rotterdam 2026 (CVDR749974, the version of 1 December 2026: art. 7 the 2026 holidays), the Verordening parkeerregulering en
parkeerbelastingen 2027 (gmb-2026-548635: the parking ticket), rotterdam.nl/betaald-parkeren.

1. **Paid parking ("betaald parkeren")** by street: "In Rotterdam geldt betaald parkeren tot 11 uur in de avond", in most streets
   "ma t/m za: 09:00 - 23:00, zo: 12:00 - 23:00", in the centre "ma t/m do: 09:00 - 23:00, vrij & za: 09:00 - 01:00, zo: 12:00 -
   23:00", some areas Monday to Saturday only, Monday to Friday 9 to 18 (Lilian Ngoyiweg) or 9 to 18 with Friday to 21 (Oosterflank).
   Pay in an app or at the meter, which "geeft geen parkeerkaartje": "Wij controleren uw kenteken met een scanauto."
2. **Prices in 2027** (art. 20): "€ 7,32 per uur in het centrumgebied; € 5,08 per uur in de centrumring; € 3,04 per uur in de
   overige gebieden"; a **Stop & Shop** zone "€ 0,20 voor het eerste half uur en hierna" the area's rate, a **Stop & Sport** zone €2.52
   or €1.52 an hour the first three hours (on weekdays from 15:00, at weekends all day), then the area's rate.
3. **Holidays**: 2026 (art. 7): free ("geen parkeerbelasting verschuldigd") on New Year's Day, Easter Sunday, Whit Sunday and
   Christmas Day; charged "die op een zondag verschuldigd is" on fourteen days: Chinese New Year (17 February), Holi Phagwa (4
   March), Eid al-Fitr (20 March), Easter Monday, King's Day, Liberation Day, Ascension Day, Rotterdam's Reconstruction Day (18 May),
   Whit Monday, Eid al-Adha (27 May), Summer Carnival (26 July), the World Port Days (5 September), Rosh Hashanah (12 September) and
   Boxing Day. 2027 (art. 21): New Year's Day and Christmas Day as a Sunday, nothing else.
4. **The ticket**: not paying is a naheffingsaanslag of "€ 84,30 te verhogen met één uur op locatie geldend tarief" (2027). city.json
   `fine` is €84.30, `tow` no (paid parking isn't towed; the signed bays the map leaves out can be).

## What the City and RDW publish

| Need | Dataset | Notes |
|---|---|---|
| Paid areas, hours, prices | RDW Open Data Parkeren: GEBIED REGELING, GEOMETRIE GEBIED, REGELING, TIJDVAK, TARIEFDEEL, SPECIALE DAG; area manager 599 | Public domain (CC0), daily. 252 outlines; 128 paid areas in force on 1 January 2027. Day types for holidays, football matches at De Kuip and Ahoy events ("FEEST ZOND", "VOETBAL1430", "AHOY_ZATERDAG") with their own prices: left out (the City's holiday list is read instead; event days are noted below) |
| Where streets have parking | Wegkenmerkendatabase parkeervlakken (Rijkswaterstaat, [data.overheid.nl](https://data.overheid.nl/dataset/73736-wegkenmerkendatabase-voor-parkeervlakken)) | CC0, NWB edition of 1 January 2026. 1.32 million stretches nationwide: an NWB segment, its side, the metres along it ("van", "tot") and the parking surface's area. Read again on 29 December 2026: 102,475 in Rotterdam's box, 55 fewer than on 18 December, none of them along a Rotterdam block |
| Streets | NWB Wegen, gmeNaam Rotterdam, through PDOK | CC0, 29,973 segments |
| Neighbourhoods | CBS Wijken en Buurten 2025, through PDOK | CC0, 91 buurten |

## How it was built

- **Streets**: NWB carriageways joined end to end into blocks, as Amsterdam's (`blocksOf`): 22,523 blocks; a block's id is "n" + its
  first wegvak id.
- **Parking kerb**: each WKD stretch is cut out of its segment's line (from its "van" to its "tot" metre) and put on the block whose
  line passes within 4 m of its middle in the same direction (by place, not by segment id: the WKD follows the NWB of 1 January 2026,
  and in a sample about one stretch in eight named a segment redrawn since), its side turned where the block runs the other way. 42,037 placed; 11,604 left out as car parks reaching
  the street (over 15 m² of surface a metre of kerb); 48,834 lie along no Rotterdam block (the box takes in Schiedam, Capelle and the
  rest, and cycle paths).
- **A side's rule**: each stretch is paid in the hours of the paid area it lies in (a point 5 m off the centreline on its side),
  free outside them; a side takes the rule of most of its parking kerb, quarter hour by quarter hour (`dutch-curbs.mjs sideWeek`),
  and is drawn where that kerb covers 40% of it. Left out: 2,842 sides with less parking along them, 5,225 outside every paid area, 3
  mostly outside, 25 on the stretch of a weekly market (below).
- **Rules**: paid runs flagged 128 (stopped by the holidays), with the price at rule[7]; on the days charged as a Sunday each side's
  Sunday hours as rules on those dates (flag 129, segments.json `dates.sundays`). A day or evening card is a product, not hours, and
  is left out. A Stop & Shop zone's card says its first half hour ("Stop & Shop: €0.20 the first half hour"); a Stop & Sport zone's
  first three hours apply only at some of its hours, so its card shows the area's rate alone, the most a stay costs an hour.

## Weekly markets

Parking is banned on a market's stretch around the market (in Utrecht, Breedstraat's sign: Friday 7 PM to Saturday 4 PM, with towing,
[utrecht.md](utrecht.md) U2), hours the register prices as paid, so since 29 December 2026 the build leaves such sides out, never drawn
(Amsterdam's rule for its market streets): a side that would be drawn, on a block named after the market's square or street within the
market's radius, or one of the kerbs of its square that bear another street's name, typed by hand from its signs (`kerbs`:
`scripts/cities/rotterdam.mjs` MARKETS, `dutch-zones.mjs` marketOf; the list in `report.json` `markets`). The markets
are the Marktreglement Rotterdam 2025's (gmb-2025-268851, art. 2, read 29 December 2026), each placed by the address rotterdam.nl/markten
gives it, through PDOK's Locatieserver (CC0). No decree or page read gives the hours of the parking ban itself, and the register and the
City's parking pages don't mention the markets: only the Visserijplein's are known, from its signs. The City's page gives shorter hours than the
reglement for Noordplein (10 to 17), Overschie (8 to 16), Hoek van Holland (8 to 15) and Rozenburg (9 to 15:30).

| Market | Days and hours (the reglement) | Paid sides left out |
|---|---|---|
| Binnenrotte, the Centrummarkt | Tue 8-17:30, Fri 12-18, Sat 8-17; Sun 12-17 from 15 April to 30 September | 2: the square's north end (Galerij to Sint-Jacobsplaats, block n185275035, both sides), the only block named Binnenrotte with parking along it |
| Eendrachtsplein (the organic market) | Tue 8:30-17:30 | 2 (blocks n600727712 and n600909856) |
| Afrikaanderplein | Wed 8-17:30, Sat 8-17 | 2 (block n188270056, both sides) |
| Noordplein, the Oogstmarkt | Sat 7-19 | 13, on the 9 blocks named Noordplein around the square |
| IJsselmonde, Herenwaard | Thu 8-17:30 | 3, on the 3 blocks named Herenwaard by the shopping centre |
| Visserijplein | Thu 8-17:30, Sat 8-17; its signs: no parking on both days, 5:00 to 19:00 | 3: no block named Visserijplein has parking along it, but the square's own kerbs, where the stalls stand, bear its neighbours' names: Gijsingstraat's north side (n600226898), Jan Kobellstraat's west side (n600226932) and Grote Visserijstraat's east side (n179272086). Across the street they stay paid |
| Prins Alexander (Samuel Esmeijerplein, Fri), Zuidwijk (Asterlo, Fri), Hoogvliet (Middenbaan, Thu), Ommoord (Hesseplaats, Wed), Schiebroek (Peppelweg, Fri), Overschie (Duyvesteynstraat, Fri), Hoek van Holland (Brinkplein and Rietdijkstraat, Tue), Rozenburg (Raadhuisplein, Wed) | 8-17:30 but for the last three | 0: no paid side on any of them (outside every paid area, or no parking surfaces along them); the list keeps them so a paid area that reaches one later leaves it out by itself |

Every market in the reglement has a place on the City's page; none was left unplaced.

Read in Google Street View on 29 December 2026, the paid kerbs around each square that bear another street's name:

- **Visserijplein**: no parking signs at its corners, "op marktdagen donderdag en zaterdag van 5.00 tot 19.00, behalve marktkooplieden", by
  Gijsingstraat and Jan Kobellstraat ([Sep 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.911400,4.442190&heading=312&pitch=-1&fov=12)), at Jan Kobellstraat's north end
  ([Oct 2024](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.912450,4.442760&heading=202&pitch=0&fov=12)) and by Grote Visserijstraat
  ([Mar 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.911700,4.440830&heading=84&pitch=0&fov=14)). Left out (above). Gijsingstraat's south side has the ordinary paid
  sign, 9:00 to 23:00 and Sunday 12:00 to 23:00.
- **No market sign, so they stay paid**: Paul Krugerstraat's bays along the Afrikaanderplein (their sign: paid, 9:00 to 23:00, Sunday
  12:00 to 23:00, Mar 2025), Lombardkade by the Binnenrotte (a paid sign, Mar 2023), Bagijnenstraat (Nov 2020), Westblaak, Westersingel
  and Mauritsweg by the Eendrachtsplein (2024 to 2026), Harkulo by Asterlo (Mar 2025).

## Result (29 December 2026, as of 1 January 2027)

5,806 blocks, 8,693 sides (2,887 blocks with both), all paid, 499.8 km of kerb. 69,070 rules; `segments.json` 3.64 MB. Prices on the
card: €3.04 (5,720 sides), €5.08 (2,441), €7.32 (528), 4 with both; 314 of them Stop & Shop. 60 neighbourhoods. `scripts/check-city.mjs
rotterdam` passes, with the Dutch checks.

Rebuilt 29 December 2026 from fresh inputs (`--refresh --as-of 2027-01-01`) for the launch: the register's 128 paid areas, their
hours, prices and special days are the ones read on 18 December (not one area, regulation or fare changed), so the prices and ticket
below weren't read again; the WKD gave 55 fewer stretches, none placed. The 25 sides that went are the market ones (above): 18
December's build had 5,823 blocks, 8,718 sides, 501.1 km, 69,270 rules.

Checked against the 2027 annex by hand: Witte de Withstraat, Eendrachtsstraat (centre hours, €7.32), Nieuwe Binnenweg 2 and
Stadhoudersweg 1 (Stop & Shop, €5.08), Kleiweg 1 and Freericksplaats (Stop & Shop, €3.04, no Sunday; Freericksplaats to 18), Van
Aerssenlaan (every day 9 to 23), Kreeftstraat (Friday to 21, Sunday 12 to 18), Lilian Ngoyiweg (Monday to Friday 9 to 18), Voorhaven
(€5.08 on the harbour's east side, €3.04 on its west: the annex's "oostzijde" and "westzijde"), Sportlaan, Zweedsestraat,
Nieuw-Mathenesserstraat, Gustoweg (€3.04). One disagrees: **Franselaan**, where the register's Stop & Shop area covers Hogenbanweg to
Boeierstraat and the annex names "FRANSELAAN 2 tussen Boeierstraat en Tjalklaan" (R3 below). The register agrees with the City's
holiday list but for Summer Carnival 2026 (RDW 25 July, the decree 26 July).

## Street View checks

**7 agree, 1 partly, 0 disagree, 2 inconclusive.**

Read in Google Street View on 18 December 2026 in Claude in Chrome, at each link and along its block. Paid parking is signed where an
area begins and at its meters (or a "betaald parkeren" sign with the hours), not on every block; a side agrees when nothing on it
contradicts the map (a loading bay, a permit sign, a parking ban over most of it). A sign older than the 2027 hours (R4), or imagery
from 2020 with no sign on the side (R8), is inconclusive. Franselaan (R3) bears out the register, not the annex: by Boeierstraat an
"einde zone" Stop en Shop sign faces drivers heading east, so the Stop & Shop area ends at Boeierstraat and lies west of it, on this
block, as the map draws it. The partly (R2) is a taxi rank for permit holders on part of Nieuwe Binnenweg's north side.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| R1 | Witte de Withstraat, north side (Witte de Withhof - Hartmansstraat; Cool; block n600360933) | €7.32 an hour; Mon-Thu 9-23; Fri, Sat 9-1; Sun 12-23 | Marked bays with cars parked along it, one hatched at No. 23; no meter or sign in view | [Aug 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.916034,4.478812&heading=338&pitch=-5&fov=80) | Agree |
| R2 | Nieuwe Binnenweg, north side (Heemraadsplein - Heemraadssingel; Nieuwe Westen; block n181272044) | €5.08 an hour, Stop & Shop: €0.20 the first half hour; Mon-Sat 9-23; Sun 12-23 | By Heemraadsplein a taxi rank: "P", "vergunninghouders", "RTX keurmerktaxi"; angled bays with cars along the rest; no Stop & Shop sign seen (across the street a loading bay, "ma t/m vr 08.00-18.00 h") | [Mar 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.912185,4.454742&heading=342&pitch=-5&fov=80) | **Partly**: the taxi rank, permit holders only, takes part of the side |
| R3 | Franselaan, south side (Deensestraat - Boeierstraat; Oud Mathenesse; block n176274027) | €3.04 an hour, Stop & Shop: €0.20 the first half hour; Mon-Sat 9-23; Sun 12-23. The annex: Stop & Shop from Boeierstraat to Tjalklaan instead | At Nos. 262 to 266, by Boeierstraat, the end of zone sign: "Zone", "P" (meter), "Stop en Shop", crossed out, facing drivers heading east; the meter at Pinkstraat, on the north side, "P", "zone …571", "Parkeerautomaat", nothing on it about Stop & Shop | [Mar 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.917491,4.418393&heading=188&pitch=-5&fov=80); the sign read on [Mar 2023](https://www.google.com/maps/@51.9174438,4.4187303,3a,60y,125h,86t/data=!3m4!1e1!3m2!1sLE9df7Y8Vc0jNKnhCgX-FA!2e0), still there in Mar 2026 | Agree: Stop & Shop on this block, as the register has it; the sign contradicts the annex's Boeierstraat to Tjalklaan |
| R4 | Van Aerssenlaan, east side (Statensingel - Bentincklaan; Blijdorp; block n181275004) | €5.08 an hour; every day 9-23 | A zone sign: "P", "zone 740", "09:00 - 18:00" | [Oct 2022](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.926138,4.454990&heading=80&pitch=-5&fov=80), the newest | Inconclusive: the sign is older than the 2027 hours |
| R5 | Kleiweg, north side (Statenlaan - Graaf Adolf van Nassaustraat; Hillegersberg Zuid; block n184280031) | €3.04 an hour, Stop & Shop: €0.20 the first half hour; Mon-Sat 9-23, no Sunday | Parking strips with cars; only a P route sign in view | [Mar 2023](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.945332,4.478595&heading=10&pitch=-5&fov=80) | Agree |
| R6 | Kreeftstraat, north side (Voermanweg - Grote Beer; Oosterflank; block n195280039) | €3.04 an hour; Mon-Thu, Sat 9-18; Fri 9-21; Sun 12-18 | Angled bays with cars along the shopping centre | [Sep 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.946838,4.555618&heading=345&pitch=-5&fov=80) | Agree |
| R7 | Lilian Ngoyiweg, north side (Andrej Sacharovstraat - Salvador Allendestraat; 's-Gravenland; block n195274028) | €3.04 an hour; Mon-Fri 9-18 | Bays with cars; a short white zigzag (no stopping) by No. 86 | [Sep 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.922091,4.558416&heading=355&pitch=-5&fov=80) | Agree |
| R8 | Spaanseweg, east side (Horváthweg - Laanslootseweg; Oud Mathenesse; block n600890352) | €3.04 an hour (a Stop & Sport zone: €1.52 the first 3 hours at its set times); Mon-Sat 9-23; Sun 12-23 | The road's east kerb is a cycle path; cars park along the service road and in the sports centre's car park ("P"); no Stop & Sport sign | [Nov 2020](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.919260,4.428675&heading=98&pitch=-5&fov=80), the newest | Inconclusive: 2020 imagery, no sign |
| R9 | Voorhaven, west side (Mouterbrug - Tussenwater; Delfshaven; block n180271045, the street on the harbour's east bank) | €5.08 an hour; Mon-Sat 9-23; Sun 12-23 | Cars along the harbour quay | [Mar 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.906807,4.448693&heading=273&pitch=-5&fov=80) | Agree |
| R10 | Zweedsestraat, north side (Deensestraat - Belgischestraat; Oud Mathenesse; block n176273004) | €3.04 an hour; Mon-Sat 9-23; Sun 12-23 | Cars along it; a works sign, "Werkzaamheden", "P", "Verboden te parkeren van 16-03/07h t/m 05-06/16h" (temporary) | [Mar 2026](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=51.916897,4.417951&heading=8&pitch=-5&fov=80) | Agree |

## What the page and the push say in Dutch

`lib/i18n-nl.js`, as Amsterdam's: "Betaald parkeren · Tot 23:00", "Gratis tot ma 9:00", the card "€ 3,04 per uur" and "ma t/m za,
9:00–23:00 · zondag, 12:00–23:00", the Stop & Shop line "Stop & Shop: € 0,20 het eerste half uur" (city.json `words_nl.zones`), dates
day first, the 24 hour clock; the neighbourhoods are "buurten" (`words_nl.hood`). Paid sides have no alerts, so there is no push to
word; the parking timer's push is Dutch from a Dutch page. The readable pages (`/rotterdam/about`, `/rotterdam/n`) come with the
launch; their holiday table needs the 2026 days' Dutch names (Chinees Nieuwjaar, Wederopbouwdag Rotterdam...), added to
`lib/i18n-nl.js` in the launch commit.

## Open questions

For the owner:
1. **A zone fill.** The map says where and when you pay and how much, on streets with parking along them, from the register the apps
   charge by; it can't say where a loading bay, a disabled bay or a permit holders' bay is. Is that enough to launch, with the words
   saying so (`words.dataNotes`, `cardNote`)?
2. **Only kerb with parking along it** (the WKD), not "every kerb in the area": a street without parking surfaces (a main road, a
   bus street) stays blank instead of reading paid. Every kerb in a paid area would be 22,829 sides, 14,111 more than drawn, many of
   them no place to park, but some parked on the carriageway with no surface of their own; every side with any parking along it (no
   40% rule) would be 11,560.
3. **Built as of 1 January 2027.** Settled 18 December: "Yes, on January 1", so the 2027 prices never showed early.
4. **Stop & Sport** shows the area's rate alone (its lower first three hours hold only at some hours); and event days at De Kuip and
   Ahoy, when the register charges more nearby, aren't drawn.
5. **The about page's holiday line** is the shared one for a city whose holidays are priced as Sundays (Amsterdam's reads the same):
   "Most paid curbs are free on the City's holidays", and on a holiday "Today is Boxing Day: most paid curbs are free." Most
   Rotterdam sides charge their Sunday hours then. Its own question, "Is parking free on holidays?", says it right (city.json
   `words.holidays`); fixing the shared line is one change in `scripts/cities/city-pages.mjs` (`kindsOf`, `kindsHolidays`) and
   `lib/i18n-nl.js`, for Amsterdam too.

For the City (via data.overheid.nl, no role address found):
1. Are the parking bays (the "parkeervak-statussen" a 2018 request was pointed to) still published, with their signs?
2. Franselaan's Stop & Shop zone: Boeierstraat to Tjalklaan (the annex) or Hogenbanweg to Boeierstraat (the register)?

## Build

`node scripts/cities/rotterdam.mjs --as-of 2027-01-01` (`--refresh` to fetch again; about 60 MB cached in `private/cache/rotterdam/`,
gitignored), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/rotterdam.pmtiles`, cut with `pmtiles extract` from
Protomaps build 20261217 over the region `basemap-city.mjs` would use, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs rotterdam`, and `node scripts/check-city.mjs rotterdam <site>`. Tests: `scripts/cities/rotterdam.test.mjs`,
`scripts/cities/dutch-zones.test.mjs`.
