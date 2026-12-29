# Copenhagen (København)

Built 15 December 2026 (`scripts/cities/copenhagen.mjs` → `data/copenhagen/`), following [city-build.md](city-build.md), the bays to
sides method of the Dutch builds ([amsterdam.md](amsterdam.md), `scripts/cities/dutch-curbs.mjs`) and the European groundwork of
[europe.md](europe.md). CURB's first city in Danish (`lib/i18n-da.js`), **public since 15 December 2026** (`scripts/cities/public.mjs`). Every number
below is in `data/copenhagen/report.json`. No people's names.

## Short version

- **The Kommune publishes every stretch of legal street parking by side of the street** (Parkeringspladser, `p_pladser`: 29,665
  stretches, 122,800 spaces, refreshed daily, CC BY 4.0): its street and street code, its side ("Lige husnr." / "Ulige husnr."),
  its scheme (one of the four paid zones, a 3 hour zone, a bay for disabled drivers, car sharing, electric cars, taxis, motorcycles,
  embassies, a private scheme, or none) and a restriction, the sign's hours as Danish signs write them ("7-9 15-18", "1 time 8-17
  (8-17)", "2 timer 07-24 (07-24) (07-24 søndag)").
- **The hours text parses for 8,419 of 8,572 restricted stretches (98.2%)**; the 72 it can't read and 81 car share bays whose signs
  are still bagged are left out, never guessed (report.json `hoursText`, every unread text listed).
- **The paid zones charge every hour of every day**, holidays too: red and green DKK 47 an hour by day (8 to 18), blue 27, yellow 17 (2027);
  every zone DKK 18 in the evening (18 to 23) and DKK 6 at night (23 to 8). The paid card shows the span ("6–47 kr. i timen"), "Alle
  dage, hele døgnet", and the zone line with its rates and the residents' licence that parks there for free ("Grøn zone: 47 kr. kl.
  8–18, 18 kr. til 23, 6 kr. om natten · gratis med beboerlicens til Indre By (IB)"), the 60 prikgader sides with their weekday 10
  to 17 exception.
- **The map**: 5,172 blocks, 7,441 sides: paid 2,814, time limit 2,132 (the 3 hour zones, below), free 2,003 (no scheme, outside the
  zones), never 456 (bays kept for others), no parking at set hours 36; segments.json 2.3 MB; the basemap 5.3 MB (planet 20261214, z0
  to 13).
- **The 3 hour zones** (since 15 December 2026, owner pick "Build it next"): free for up to 3 hours with a P-skive in the zone's weekday
  hours (8 to 19 or 8 to 22), no limit outside them, at weekends or on holidays, and none with the zone's residents' licence. 2,132
  sides in 18 zones, drawn in Geneva's Blue Zone cerulean: the time limit kind (CLAUDE.md, city.json `limit`). In its hours a side says
  the stay from now, "Free for 3 hours / Until 2PM" ("Gratis i 3 timer / Til kl. 14"), or the hours' next start when the stay outlasts
  them ("Until Thu 8AM"); its card "Parking disc · 3 hours max", the hours and the zone ("Zone Sundbyvester (SV): no time limit with the
  zone's residents' licence"); the parking timer's first chip is the limit. Outside them, "Free until / Mon 8AM".
- **Left out, never drawn as free**: private schemes (676 sides); sides paid at some hours and restricted at others (158); a time limit
  beside paid or restricted hours (33) or posted outside the 3 hour zones (59: the data gives it no stay); sides only partly time
  limited or a private scheme (87); sides whose stretches cover under 40% of their kerb (1,328).
- **The fine**: a parkeringsafgift of DKK 510 (2026), DKK 1,020 in a disabled bay or before a driveway; the police, and the Kommune
  after three fines for the same offence, can have a car removed (tow "sometimes").
- **Street View**: 10 sides read in Google's imagery (2024 to 2026), 9 agree with the map. One didn't: Hessensgade's sign reads
  "6-18 (6-12)" where the data says "Standsningsforbud 8-22", a 3 hour zone's hours typed into a ban; the 3 such stretches are now left
  out. Table below. Six 3 hour zone sides, read for the time limit kind: all 6 agree (their own table).
- **Danish**: the interface, the readable pages and the push alerts (lib/i18n-da.js, lib/notify-core.js COPY_DA and BAN_COPY_DA),
  with the other layers' rule: the ⓘ menu switches, Danish unless the browser's first language is English; pages save `lang: 'da'`.

## What the Kommune publishes

| Need | Source | Notes |
|---|---|---|
| Parking stretches | [Parkeringspladser](https://www.opendata.dk/city-of-copenhagen/parkeringspladser) (WFS `k101:p_pladser`) | 29,665 MultiLineStrings drawn on the side they hold, last edited the day before the build. "Lovlige parkeringspladser i dagtimerne (7-18) på gadeplan … samt parkeringspladser uden parkeringsordning". CC BY 4.0; the dataset's terms ("Vilkår for brug af danske offentlige data"): free use, "Indeholder data fra data.kk.dk", no endorsement implied |
| Paid zones and prices | Betalingszone (WFS `k101:betalingszone`, in [Parkeringszoner information](https://www.opendata.dk/city-of-copenhagen/parkeringszoner-information)) | 9 outlines, each with `ptakst_dag`, `ptakst_aften`, `ptakst_nat`: the same as [kk.dk's price table](https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/priser-og-parkeringszoner) for 2026 |
| Residents' licence zones | Beboerzone (`k101:beboerzone`) and prikgader (`k101:beboerlicens_gader`) | 28 outlines (AN, IB, IØ, …); 123 street outlines where a licence doesn't park on weekdays 10 to 17 |
| Streets | [Vejmidter](https://www.opendata.dk/city-of-copenhagen/vejmidter) (`k101:vejmidte_geodk_labels`) | 18,378 lines with the same street codes as the stretches (CC BY 4.0), drawn for map labels: 2,476 of 15,222 street ends stop 10 m short of the street they meet |
| The rules in words | kk.dk: [prices and zones](https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/priser-og-parkeringszoner), [3 hour zones](https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/priser-og-parkeringszoner/tidsbegraensede-parkeringszoner), [residents' licence](https://www.kk.dk/borger/parkering-trafik-og-veje/parkering/her-maa-du-parkere-med-din-beboerlicens) | Read 15 December 2026 |
| Fines | [borger.dk, Parkering](https://www.borger.dk/transport-trafik-rejser/biler-og-koerekort/biler/parkering) | "En parkeringsafgift udgør som udgangspunkt 510 kr. (2026)"; 1.020 kr. in a disabled bay, before a driveway; 2.040 kr. over 3,500 kg |
| Removal | [Bekendtgørelse om vejmyndighedens fjernelse af køretøjer](https://www.retsinformation.dk/eli/lta/2020/2142) (færdselsloven § 123) | The Kommune may remove a vehicle after three parking fines for the same offence; the police may remove vehicles |

Contact for the data: bydata@kk.dk (not written to).

## How parking works

1. **Paid zones** (betalingszoner: rød, grøn, blå, gul): "Du skal betale for parkering alle ugens dage i byens fire betalingszoner",
   every hour, holidays too, by app, meter or phone, even for a few minutes. "Første time af den første registrerede parkering er
   gratis fra lørdag kl. 17.00 til mandag kl. 8.00", and on public holidays (and Grundlovsdag and 24 December, which aren't). A
   residents' licence (beboerlicens) parks free in its own zone, except on the prikgader, weekdays 10 to 17.
2. **3 hour zones** (tidsbegrænsede zoner): "Op til tre-timers parkering på hverdage. Det er gratis at parkere." With a parking disc
   (P-skive), weekdays 8 to 19 or 8 to 22 by zone; weekends and holidays free; a free residents' licence exempts. The disc is set to
   the quarter hour after arriving (FDM). CURB draws them as time limit sides (above), the stay counted from now: never later than the
   disc allows.
3. **The sign's hours** (bekendtgørelse om færdselstavler; FDM's guide): plain hours are Monday to Friday, hours in brackets Saturdays,
   red hours Sundays and public holidays (the data writes them "(07-24 søndag)" or "[søndag: 7-19]"). A sign with no hours holds at
   every hour. So a weekday or Saturday rule stops on a holiday, and a rule's red hours hold on Sundays and holidays.
4. **Public holidays** (helligdage), kk.dk's list: Nytårsdag, Skærtorsdag, Langfredag, Påskedag, 2. påskedag, Kristi himmelfartsdag,
   Pinsedag, 2. pinsedag, Juledag, 2. juledag. Store bededag is no holiday since 2024; Grundlovsdag (5 June) and 24 December are
   ordinary days on the signs.

## How it was built

- **Streets**: the Kommune's centerlines, paths left out, cut wherever another street crosses or meets them. A line that stops short
  of the street it meets (the label lines' 10 m), its last stretch pointing at it within 10.6 m, is drawn on to it, so both share the
  junction. Then joined into blocks (dutch-curbs.mjs `blocksOf`): 34,882 street pieces, 14,656 Copenhagen blocks; cross streets from
  the junctions' other names (Frederiksberg's and the neighbours' streets name them at the border).
- **A stretch's week** (672 quarter hours, for a car without a residents' licence, a disabled card, a car share or an electric car):
  a paid zone paid at every hour, priced by the quarter hour from its zone's day, evening and night rates; a 3 hour zone a time limit
  in its weekday hours, free otherwise; no scheme free (no scheme inside a paid zone is left to the sign); a bay for disabled drivers
  (and the Kommune's "besøgsplads", any disabled card), car sharing, electric cars, motorcycles, taxis, embassies or coaches no
  parking at any hour; a private scheme unknown. The restriction's hours over that: no parking, no stopping and "reserveret til
  erhvervskøretøjer på gule nummerplader" are no parking in their hours; a time limit is the paid card's longest stay in a paid zone,
  the zone's own in a 3 hour zone (three hours unless the stretch's text gives another, Den Hvide Kødby's "1 time 8-17 (8-17)"; the
  shorter where two meet, "1 time 9-18, 3 timer 8-22"), and no stay the data gives elsewhere (`lim`, the zone from the Kommune's 18
  outlines in `p_zoner_kbh`). In a 3 hour zone the zone's limit holds outside a ban's hours; a ban there written with the zone's own hours ("8-22") is left out:
  Hessensgade's sign reads "6-18 (6-12)" (3 stretches, with Moselgade's and Nyrnberggade's).
- **Stretches to sides**: each stretch, a point every 4 m, on the block of its own street (the same street code) nearest to it within
  25 m and along it; its side is where most of its points lie. 28,702 placed, 256 not (a lido, car parks), 1,041 not used (in the
  middle of the street 521, parking areas 204, no side 202, no line 67, temporarily closed 47).
- **A side's rule** (dutch-curbs.mjs `sideWeek`, with `limited`): restricted where more than half its stretches' kerb is, else time
  limited, paid or free as most of it is; drawn when its stretches cover 40% of its kerb; left out where an unknown rule holds half of
  it, where a time limit (on a free side, a time limit or a private scheme) holds 15% of it at any hour, where it is time limited at
  some hours and paid or restricted at others, where a time limited side has a quarter hour with no zone stay (a limit posted outside
  the zones) or a private scheme on 15% of its kerb, or where it is paid at some hours and restricted at others. So a side is drawn as one rule along its kerb: Amagerbrogade's 3 hour zone begins at Funkiavej, mid-street.
- **Rules**: paid sides seven all-day rules flagged 128 | 1 (paid on holidays too), each priced at rule[7]; no parking hours flagged 32
  Monday to Saturday (stopped by a holiday), 33 on Sundays and again on each holiday from `dates.holidays` (the red hours); never sides
  seven all-day rules flagged 1 | 32; time limit sides a rule a weekday window flagged 512 (a Saturday where the stretch's text says
  so), cut where the longest stay changes and stopped by a holiday, each naming its entry in segments.json `paid`, { max, disc: true,
  zone } (dutch-curbs.mjs `limitRules`, `limitAt`: the stay most of the kerb has, the shorter on a tie).
- **Sides**: "Odd side" and "Even side", as the Kommune's data names them (lige / ulige husnumre), the odd one stored as `o`; the 103
  blocks whose two sides read the same parity take compass labels. No house numbers: an address search shows the street.
- **Neighbourhoods**: the data's own bydele (10).

## What the page and the push say in Danish

`lib/i18n-da.js` (loaded on a city whose city.json lists `languages: ['da', 'en']` and `words_da`) rewrites the page as it renders, as
lib/i18n-sv.js does Swedish: "Betalingsparkering / Hele døgnet" on a paid side, the paid card "6–45 kr. i timen", "Alle dage, hele
døgnet" and its zone line, "Parkér til / ons. kl. 7" and "Parkering forbudt / Til kl. 9" on a side with no parking hours, "Parkering
altid forbudt" on a never side, "Gratis hele døgnet" on a free one, the 24 hour clock as the signs write it ("7–9", "7.30–8.30", "kl.
21"), dates day first ("tirs. 15. dec.", "16/12"), "Ulige side", "Lige side", "Nordsiden", kroner after the amount ("510 kr.",
"1.020 kr."), "Bydele", "Påmindelser", the parking timer ("Parkeringsur"), the share text and the calendar event. The ⓘ menu's language
item says "English" / "Dansk"; the choice is localStorage `curbLang`, else Danish unless the browser's first language is English. The
readable pages (/copenhagen/about, /copenhagen/n, written at launch) load the same layer, with an "In English" / "På dansk" link by the
breadcrumb; their neighbourhood slugs spell æ and ø out ("oesterbro", "noerrebro"). A paid side's head says "Paid parking / Any time"
in English: a city whose paid sides all charge around the clock gets that edit (city-page.mjs), so it doesn't read "Until 12AM".

A watch saved from the Danish page carries `lang: 'da'` (api/_spot.js), and its pushes come from COPY_DA and BAN_COPY_DA in every voice,
with the whole window: "Parkering forbudt fra kl. 15 i morgen" / "Islevhusvej (ulige side): parkering forbudt kl. 15–18. Flyt bilen
inden da." the evening before; "🚗 Flyt bilen · ~30 min." before the window; the button "Jeg har flyttet bilen"; its answer "Modtaget" /
"Ikke flere påmindelser for Islevhusvej (ulige side) denne gang. Næste forbud: tors. 17/12 kl. 7."; the timer "Dine 2 timer på
Gothersgade udløber kl. 15.40."; the test push "Test · Aftenen før (tirs. kl. 20)". Paid and free sides have no alerts, as in Austin.

A time limit side in Danish: "Gratis i 3 timer / Til kl. 14" ("Til tors. kl. 8" when the stay outlasts the hours), "P-skive · maks. 3
timer", "man.–fre., 8–22", "Zone Sundbyvester (SV): ingen tidsbegrænsning med zonens beboerlicens", the legend's "Tidsbegrænset", the
parking timer's first chip "Til kl. 14 · tidsgrænse 3 t.", and outside the hours "Gratis til / man. kl. 8". No alerts, as paid sides.

## What the map can and cannot say

- It can say: a side's paid zone, its price by day, evening and night, the licence that parks there free, a 3 hour zone's hours, stay
  and zone, the no parking and no stopping hours on its sign, a bay kept for others, a free side, and what a holiday changes.
- It cannot say (yet): a time limit posted outside the 3 hour zones (59 sides), private schemes on private roads, rules by season ("Maj-september"),
  parking in the middle of the street, temporary signs. A side the map leaves blank is not a side where parking is free.

## Street View

Read in Google Street View on 15 December 2026, at the middle of each side or at its sign; the crops are in the shots folder the report
names (`copenhagen-sv/`). A side counts when its sign, or the street with no sign, can be read.

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Islevhusvej, odd side (k5722683-0-8) | No parking Mon to Fri 7–9 and 15–18 | "Standsning forbudt", 7–9, 15–18 | Apr 2026 | Agrees |
| 2 | Gerbrandsvej, odd side (k5728105-0-2) | No parking Mon to Fri 8.30–9.30 and 14.30–15.30 | "Standsning forbudt", 8.30–9.30, 14.30–15.30 | Apr 2026 | Agrees |
| 3 | Broagergade, odd side (k5730021-0-1) | No parking, any time | "P", "Elbiler": bays for electric cars | Sep 2024 | Agrees, for an ordinary car |
| 4 | Kongens Nytorv, even side (k5722987-0-5) | Paid, red zone, 15 min max | "P 15 min" in the paid zone | Jul 2026 | Agrees |
| 5 | Kanslergade, odd side (k5725294-0-2) | No parking, any time | "P", "Kun opladning af elkøretøjer 3 timer 8-19", "Betaling i Betalingszone" | Sep 2024 | Agrees, for an ordinary car |
| 6 | Amagerbrogade, odd side, Funkiavej to Kentiavej (k5739990-0-54) | Free | No sign on the block; "Zone P 3 timer 8-22" at Funkiavej, for the zone north of it | Apr 2026 | Agrees |
| 7 | Hessensgade, odd side (k5728884-0-1) | No parking Mon to Fri 8–22 | "Standsning forbudt", "6-18 (6-12)", "Af- og pålæsning tilladt 9-12" | Apr 2026 | **Disagreed**: now left out |
| 8 | Jægersborggade, odd side (k5726566-0-1) | Paid, yellow zone | "P-betaling påkrævet, Gul zone" | Sep 2024 | Agrees |
| 9 | Gyldenrisvej, odd side (k5725001-0-1) | Free | No sign; a short yellow kerb (no stopping) at a gate, where the Kommune has no stretch | Apr 2026 | Agrees |
| 10 | Vesterbrogade, even side, Sundevedsgade to Amerikavej (k5739986-0-19) | Paid, blue zone | "P-betaling påkrævet, Blå zone" | May 2026 | Agrees |

Not counted, where the imagery couldn't tell: Bellahøjvej (no imagery at its sign), Lygten, Helsinkigade and Kongshøjgade (no sign
readable in view), Istedgade (imagery from 2009), Holmbladsgade and Ryesgade (the camera at a crossing and in a car park), Englandsvej
(Google names the building "213" on the side the data calls even; the house numbers weren't readable). Like every city's map, a side
is drawn whole: its driveways and painted kerbs (Gyldenrisvej's) aren't on it, and the sign wins.

### The 3 hour zones (15 December 2026)

Read for the time limit kind, in Claude in Chrome (Google's imagery shows nothing headless); the crops are in the shots folder's
`timelimit-sv/`. A zone is signed where it begins ("Zone P", "3 timer", the hours), not on every block, so a side inside it reads by
its parked cars and the absence of any other sign. 6 sides, 6 agree, none disagrees (the stop was more than 1 in 6).

| # | Side (block) | The map | The street | Imagery | |
|---|---|---|---|---|---|
| 1 | Amagerbrogade, both sides, Amsterdamvej to Funkiavej (k5739990-0-53) | Time limit, Mon to Fri 8–22, 3 hours, zone SV | "Zone P", "3 timer", "8-22" at Funkiavej, where the zone begins | Apr 2026 | Agrees |
| 2 | Tingvej, odd side, Sundholmsvej to Skotlandsgade (k5726727-0-1) | Time limit, Mon to Fri 8–22, 3 hours, zone SV | The zone's sign, "3 timer 8-22" | Oct 2024 | Agrees |
| 3 | Skellet, Vibeholmen to Carl Th. Dreyers Vej (k5726396-0-5) | Time limit, Mon to Fri 8–22, 3 hours, zone ÅH | The zone's sign, "3 timer 8-22" | Apr 2026 | Agrees |
| 4 | Hejrevej, odd side, at Glentevej (k5728728-0-2) | Time limit, Mon to Fri 8–19, 3 hours, zone NV | Cars along the kerb, no other sign | Aug 2024 | Agrees |
| 5 | Krumtappen, odd side, Trekronergade to Ottiliavej (k5730999-0-1) | Time limit, Mon to Fri 8–19, 3 hours, zone VS | Bays with cars, no other sign | Jun 2022 | Agrees |
| 6 | Lyngbyvej, even side (k5722921-0-1) | Time limit, Mon to Fri 8–22, 3 hours, zone RP | A coach and a van parked, no other sign | Oct 2024 | Agrees |

Screenshots of Tingvej's sheet at 11 AM on a Wednesday, in Danish and English: the shots folder's
`timelimit-copenhagen-tingvej-3-hour-zone-da-wed-11am.png` and `-en-`.

## Open questions

For the owner:
1. **The 3 hour zones' stay** is counted from now (11:05 plus 3 hours, 14:05), while the disc set to the next quarter hour allows 14:15:
   never later than the sign allows, up to a quarter hour early. Counting from the disc's quarter hour would say the later time.
2. **Bays for electric cars and car sharing** read "No parking, any time" for an ordinary car, as Amsterdam's E8 bays do.
3. **The first free hour** (Saturday 5 PM to Monday 8 AM, holidays) is in the paid card's note, not in its price.
4. **Paid around the clock**: the English head says "Any time" on a city whose paid sides all charge around the clock (Copenhagen).
   Amsterdam's 716 around the clock sides still say "Until 12AM": the same edit would fix them if the owner wants it there too.

For the Kommune (bydata@kk.dk, none sent):
1. 81 car share bays are marked "El-delebilspladser med pose": are their signs bagged, and the zone's rule in force until then?
2. The centerlines stop 10 m short of a junction (label lines): is there a junction-noded street network with the same codes?
3. Three no stopping stretches in 3 hour zones read "8-22", the zone's own hours (Hessensgade, Moselgade, Nyrnberggade): Hessensgade's
   sign reads "6-18 (6-12)". Are the others' hours the zone's too?

## Launch (15 December 2026)

`copenhagen` joined PUBLIC in `scripts/cities/public.mjs`, then the generators in [launch-when-approved.md](launch-when-approved.md)'s
order (configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`), `node
scripts/cities/og-city.mjs copenhagen` (the share card in Danish: "Ved hvor du må parkere i København", a "BETALINGSPARKERING /
ALLE DAGE / 0–24" sign) and `npm run build:llms`, with: Denmark on /cities' Europe picture (already one of CURB's countries in
hub-map.mjs `main`), Request a city's names (København, Kobenhavn, Kopenhagen, Copenhague, Copenaghen, by Denmark or the Capital
Region, never for Copenhagen, New York: api/_live-cities.js), app events from Denmark (api/client-error.js), the first visit checks'
fifteenth map in Europe, and the README's and /about's 61 cities. Before it, the rebase onto Lisbon's launch: Lisbon's readable pages
join a block whose id ends in ".N" to the one before it (public.mjs `wholeBlocks`), so Copenhagen's block ids join their numbers
with dashes ("k5722683-0-8").

**2027's prices** (rebuilt 29 December 2026 with `--as-of 2027-01-01`, live from 1 January): kk.dk's table raises the day rate of red and
green from DKK 45 to 47 and of blue from 26 to 27; yellow, the evenings and the nights stay. The map layer still carried 2026's rates that
day, so the build takes kk.dk's by year (`PRICES` in copenhagen.mjs). Built from the inputs of 15 December: nothing else changed. A test
fails from 1 January 2028 until the next year's are typed in.

## Build

`node scripts/cities/copenhagen.mjs` (add `--refresh` to fetch again; the WFS layers, 39 MB, cached in `private/cache/copenhagen/`,
gitignored), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/copenhagen.pmtiles`, cut with `pmtiles extract`
from planet 20261214 over the region basemap-city.mjs uses, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs copenhagen`, and `node scripts/check-city.mjs copenhagen <site>`. Tests: `scripts/cities/copenhagen.test.mjs`,
`lib/i18n-da.test.mjs`, `lib/notify-core-da.test.mjs`, `time-limit.test.mjs` (the 3 hour zones, with Brussels's and Geneva's).
