# Vienna (Wien, Austria)

Built 18 December 2026 (`scripts/cities/vienna.mjs` → `data/vienna/`), following [city-build.md](city-build.md), in Austria's German
(`lib/i18n-de.js`'s `'de-AT'` dialect). A **zone fill** like [rotterdam.md](rotterdam.md)'s on branch build/rotterdam-utrecht: the City
publishes no bays with their rules, but it publishes where its streets have parking along them, so each such kerb takes the rule of the
short-stay zone it lies in, and the City's own lines for shopping streets, loading zones and residents' spots cut it where they apply.
**Public with the launch commit** prepared on branch build/vienna-launch for the owner's go: its readable pages
(/vienna/about, /vienna/n), its share card in Austria's German (og-vienna.png, the zone's sign), /cities and the sitemaps. Every
number below is in `data/vienna/report.json`. No people's names.

## Short version

- **All of Vienna is a short-stay zone (Kurzparkzone)**, Monday to Friday (werktags) 9 AM to 10 PM, a Parkschein or HANDYPARKEN for 2
  hours at most, €3.40 an hour since 1 January 2026 (15 minutes free). A Parkpickerl for the district parks free and unlimited.
- **Parking kerbs only** (the owner's pick for Rotterdam): a side counts where the City's multi-purpose map (Flächen-Mehrzweckkarte,
  class "Ruhender Verkehr", 64,081 parking surfaces) shows parking along 40% of it, so a main road with no parking along it never reads
  as paid, and **one whose surfaces cover under 60% of it is drawn only along them** (Lisbon's `sideSpans`, since 18 December: Street
  View found motorbike parking and a hotel's front on sides drawn whole). That's 20,341 sides, 2,410 of the 5,203 km of kerb inside the
  zones (46%), **drawn along 2,209 km (42%)**: 2,660 of them are drawn only along their surfaces, 191 of their 392 km. By district, 56
  to 78% of the zone's kerb in the dense districts (4th to 9th, 15th, 20th), 21 to 37% in Donaustadt, Penzing, Liesing and Floridsdorf,
  where cars park on the carriageway's edge with no surface of their own (`report.json` sides.byDistrict, sides.alongSurfacesOnly).
- **13,173 blocks, cut into 25,361 blocks and pieces, 39,663 sides** (a side counts once on each piece it is drawn along): 33,285 paid in
  the zone, 1,425 in a shopping street's own hours, 3,037 a loading zone with paid hours around it, 159 a loading zone alone, 95 a loading
  zone at all times, 1,662 residents' spots. Before the 60% rule: 21,329 blocks and pieces, 35,572 sides, 2,312 km paid.
- **Licence**: CC BY 4.0 on every dataset's record on data.gv.at (below), credited as the City asks, "Datenquelle: Stadt Wien –
  data.wien.gv.at" ([OGD terms](https://digitales.wien.gv.at/ogd-nutzungsbedingungen/)). No OpenStreetMap: the streets are the City's
  street graph, so segments.json is CC BY 4.0 too.
- **Holidays**: "werktags" leaves out Austria's 13 public holidays, so the zone and the shopping streets stop on them; each loading
  zone's window follows its own flags (below).
- **Street View: 12 sides read** (13 verdicts, Zieglergasse's in two): 7 agree, 1 partly, 1 disagrees, 4 inconclusive (below). The miss
  and the partly were a side drawn whole along a stretch without parking; with the 60% rule both now read right by the data.
- **In Austria's German**: the page, the readable pages and the pushes, in "Sie" as the City's pages and apps ("Kurzparkzone",
  "Parkschein", "Parkpickerl", "Anrainerparkplätze", "Ladezone", "Halte- und Parkverbot", "Strafe", "Organstrafverfügung", "Jänner",
  "Christtag", ß, „…“, "18.30 Uhr", "€ 3,40"); each word settled with its source below.

## How parking works

The City's pages, read 18 December 2026 (their text CC BY 4.0, Stadt Wien):

1. [Flächendeckende Kurzparkzone](https://www.wien.gv.at/verkehr/kurzparkzonen): « Gilt von Montag bis Freitag (werktags) von 9 bis 22
   Uhr »; with a Parkschein or HANDYPARKEN « maximal 2 Stunden », « Mit Parkpickerl im eigenen Bezirk: unbegrenzt ». A few outskirts
   are out of the zone or keep other hours (the 22nd's Raffineriestraße 8 to 11, a part of the 19th 8 to 11, a part of the 13th): the
   zones layer draws them, and the City's map has no parking kerb in them, so none is drawn.
2. [Parken in Geschäftsstraßen](https://www.wien.gv.at/verkehr/kurzparkzonen-geschaeftsstrassen): shopping streets « sind aus der
   flächendeckenden Kurzparkzone ausgenommen »: 1.5 hours « mit für den jeweiligen Bezirk gültigem Parkpickerl (Parkuhr einlegen) oder
   Parkschein », Monday to Friday 8 to 18 and Saturday 8 to 12 (werktags) unless a street posts its own, and « Nach Ende der
   Gültigkeitsdauer ist das Parken ohne Parkpickerl oder Parkschein erlaubt ». So on their stretches their hours replace the zone's.
3. [Parkgebühren](https://www.wien.gv.at/verkehr/parkgebuehren), « gültig seit 1. Jänner 2026 »: 15 minutes free (violet Parkschein),
   30 minutes €1.70, an hour €3.40, 1.5 hours €5.10, 2 hours €6.80. The card shows "€3.40 an hour". A test fails from 2 January 2027
   until the page is read again (`PRICE_CHECKED`).
4. [Anwohner*innen-Parken](https://www.wien.gv.at/verkehr/anwohnerparkplaetze): spots in 15 districts kept for residents with that
   district's Parkpickerl, signed « Halte- und Parkverbotsschilder mit Zusatztafeln "Anwohnerparken … Bezirk lt. Amtsblatt …" »; drivers
   with a disabled parking permit may use them too, businesses some hours with a permit. On the map: permit holders only, every hour.
5. Loading zones (Ladezonen): « Halten und Parken verboten » with « ausgen. Ladetätigkeit » (2,774 of 3,198 « mit Lastfahrzeugen »),
   in their windows. A car there can be [towed](https://www.wien.gv.at/verkehr/auto-abgeschleppt).
6. The fine: an [Organstrafverfügung](https://www.wien.gv.at/verkehr/organstrafverfuegung) (the ticket on the car) « Wie viel: 50 Euro »,
   14 days to pay; unpaid, an [Anonymverfügung](https://www.wien.gv.at/verkehr/anonymverfuegung) or a Strafverfügung follows by post,
   for more. city.json `fine` is "€50", `tow: 'sometimes'`. The Anonymverfügung's 2026 amount isn't on the City's pages: the
   Magistrate's ordinance of 2018 (RIS GEMRE_WI_90101_W500_290_2018) says €48 without a valid Parkschein and €58 in a loading zone, and
   a tax court case shows €48 for a September 2025 offence; the ticket went from €36 to €50 in January 2026, so the page names no
   Anonymverfügung amount.

### The holiday reading

- **The zone and the shopping streets**: their hours are « werktags » (Monday to Friday, Saturday for the shopping streets), so a public
  holiday stops them (no flag 1, `holidayRule: 'all'`). The holidays are Austria's thirteen (Arbeitsruhegesetz § 7 Abs. 2, on
  [RIS](https://www.ris.bka.gv.at/NormDokument.wxe?Abfrage=Bundesnormen&Gesetzesnummer=10008541&Paragraf=7)): 1 and 6 January, Easter
  Monday, 1 May, Ascension Day, Whit Monday, Corpus Christi, 15 August, 26 October, 1 November, 8, 25 and 26 December, listed for 2026
  and 2027 (a test fails from 1 November 2027 until 2028 is added). 24 and 31 December are workdays.
- **Loading zones**: each window carries a weekday mask and two flags, read as Austria's signs read: a window « werktags »
  (LZ_nWORKDAY -1) stops on holidays and never holds on a Sunday (4,142 windows); one without it (« Mo. - Fr. v. 8-16h », « v. 7-19h »)
  holds on a holiday that falls on its days (135, flag 1); « u. Feiertag » (LZ_nHOLIDAY -1) holds on every holiday whatever its
  weekday (238: flag 1, plus rules on the other weekdays' holidays, segments.json `dates` "hol…"). The flags disagree with their own
  text on a few (14 windows « werktags » and « Feiertag » both, every day: read as every day, holidays included).

## What the City publishes

All on [data.wien.gv.at](https://data.wien.gv.at/daten/geo) (WFS), each one's record on data.gv.at giving
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de), read 18 December 2026:

| Need | Dataset (record) | Notes |
|---|---|---|
| Streets | [Straßengraph Wien (GIP.at)](https://www.data.gv.at/katalog/dataset/1039ed7e-97fb-435f-b6cc-f6a105ba5e09), STRASSENGRAPHOGD | 29,660 edges, names, nodes, road class, district. 26,051 car roads (no footpaths, stairs, pedestrian zones, motorways, bridges or tunnels) joined into 22,853 blocks |
| Where parking is | [Flächen-Mehrzweckkarte Vektordaten](https://www.data.gv.at/katalog/dataset/7cf0da04-1f77-4321-929e-78172c74aa0b), FMZKVERKEHR1OGD class 33 "Ruhender Verkehr" | 64,081 polygons of parking surface |
| The zones | [Kurzparkzonen Wien](https://www.data.gv.at/katalog/dataset/6858b208-62bc-424e-9d7b-c89b74d3d3e3), KURZPARKZONEOGD | 81 polygons: 78 "Mo.-Fr. (werkt.) v. 9-22 Uhr" 2 h, two 8 to 11, one 8 to 18 and Saturday 8 to 12 (1.5 h) |
| Shopping streets | [Kurzparkstreifen Wien](https://www.data.gv.at/katalog/dataset/aa8876c7-9711-4969-b428-34400f2d0dbe), KURZPARKSTREIFENOGD | 800 kerb lines with their street, house numbers, hours and stay (mostly "Mo.-Fr. (w.) v. 8-18h, Sa. (w.) v. 8-12h", 1.5 h) |
| Loading zones | [Ladezonen Standorte (Linienbestand)](https://www.data.gv.at/katalog/dataset/2ed7403c-5acc-499f-a317-a911da03d9da), LADEZONENOGD | 3,198 kerb lines, up to five windows each |
| Residents' spots | [AnrainerInnenparkplätze Standorte](https://www.data.gv.at/katalog/dataset/6d92970a-d698-418b-8576-f3b03dc1a59a), PARKENANRAINEROGD | 1,360 kerb lines, the districts on their sign |
| Parkpickerl areas | [Parkpickerl Geltungsbereiche](https://www.data.gv.at/katalog/dataset/71a6ca86-228a-4b57-b1bc-c3b887dd009e), PARKENGELTUNGOGD | 232 areas, each district's and its overlaps: the card's Parkpickerl line |

Not used: disabled bays (BEHINDERTENPARKPLATZOGD, 3,880 points with a count of spaces but no length or side: placing them would guess
their kerb), bus zones (23, coach parking), parking ticket data (none found).

## How it was built

- **Blocks**: the graph's car road edges joined end to end where two edges of one street meet (dutch-curbs.mjs `blocksOf`); a block's id
  is its lowest GIP edge id (`GIP_OBJECTID`, stable while that edge is). Its district (Bezirk) is its neighborhood.
- **Parking kerb**: each surface goes on the block side it lies along (within 25 m, most of its outline beside the block, not past its
  ends): 62,540 placed; 345 deeper than 10 m² a metre of kerb are car parks, 448 lie on both sides of the centreline (a middle parking
  strip), 281 too short, 467 by no block. A side is a parking kerb where its surfaces cover 40% of it (the block less 10 m at each end,
  at least half: Camden's measure). 2,465 sides with less are left out, and 648 parking kerbs outside every zone.
- **Where it is drawn** (18 December, after Street View): a parking kerb whose surfaces cover 60% of it or more is drawn whole; one
  under 60% only along them (lisbon.mjs `sideSpans`: surfaces within 10 m of each other as one stretch, a stretch ending within 5 m of a
  corner run to it), its block cut where its stretches begin and end (`onSpans`: a piece takes the zone's rule where the stretches cover
  half of it). 2,660 of the 20,341 parking kerbs, drawn along 191 of their 392 km. The City's lines below are drawn where they are either
  way.
- **The zone's rule**: a parking kerb takes the zone its middle lies in (6 m off the centreline), paid in its hours (flag 128, the card's
  entry at rule[7]: "€3.40", its longest stay, and the Parkpickerl line for the districts whose areas hold that point: "Parkpickerl for
  districts 16 or 17: free, no time limit"; 71 entries).
- **The City's lines cut a block where they begin and end** (as Lisbon's are, ids "<block>.1", ".2"; 3,605 blocks cut; no cut within
  4 m): on a shopping street's stretch its own hours and 1.5 hours (its district's Parkpickerl line says it needs the parking disc there);
  on a loading zone its windows (flag 32 | 1024, Perth's loading words) and the zone's paid hours around them, quarter hour by quarter
  hour; on residents' spots permit holders only at every hour (flags 1 | 32 | 256, Gent's permit kind). These lines are drawn where they
  are, parking surface or not: they are signs. 790 of 800 stretches placed, 3,153 of 3,198 loading zones, 1,345 of 1,360 residents' lines.
- **Size**: segments.json is 10.8 MB, over the 6 MB guide (New York's is 10.6, Chicago's 19.7): a paid side's five rules repeat on
  33,285 sides, and the 60% rule's pieces added 1.2 MB. It compresses about tenfold on the wire (1.12 MB gzipped, 1.06 before).

## Street View checks (18 December 2026)

Read in Google Street View (Google's own imagery, dated; Austria's is mostly 2026), at each side's middle turned toward it. The zone is
signed where a district begins, not on every block: a paid side agrees when cars park along it and nothing on it contradicts the map.

| # | Side (block) | The map | Imagery | What the kerb shows | Verdict |
|---|---|---|---|---|---|
| 1 | Zieglergasse, west side, at No. 2 (Mariahilfer Straße - Apollogasse; Neubau; piece 10046615.2) | residents only, every hour | Apr 2026 | « Anwohnerparken 7. Bezirk lt. Amtsblatt Wien 41/2018 · Anfang » under a Halten und Parken verboten sign, where the piece begins | agrees |
| 2 | Zieglergasse, west side, at the corner (piece 10046615.1) | paid, Mon-Fri 9-22, 2 h | Apr 2026 | motorbike and bike parking, no car parking | disagrees |
| 3 | Abelegasse, southwest side (Friedrich-Kaiser-Gasse - Lindauergasse; Ottakring; block 10023267) | paid, Mon-Fri 9-22, 2 h, Parkpickerl 16 or 17 | Apr 2026 | cars parked along it; a no dogs sign for the park | agrees |
| 4 | Schulerstraße, south side (Strobelgasse - Grünangergasse; Innere Stadt; piece 10042083.1) | paid, Mon-Fri 9-22, 2 h | Jun 2022 | vans parked along its east half; no parking lane along its west half (No. 10) | partly |
| 5 | Afritschgasse, northwest side (Steigenteschgasse - Melnitzkygasse; Donaustadt; block 10023391) | paid, Mon-Fri 9-22, 2 h | Aug 2026 | cars parked along it | agrees |
| 6 | Achengasse, northeast side (Gerasdorfer Straße - Hartwig-Balzen-Gasse; Floridsdorf; block 10023294) | paid, Mon-Fri 9-22, 2 h | Jul 2021 | paved bays between trees, a car in one | agrees |
| 7 | Alser Straße, south side (Schlösselgasse - Spitalgasse; Josefstadt; piece 10023603.1) | shopping street, Mon-Fri 9-18, Sat 8-12, 1.5 h | Apr 2026 | cars parked along it (its sign not in view) | agrees |
| 8 | Thaliastraße, north side (Feßtgasse - Kreitnergasse; Ottakring; piece 10044089.1) | shopping street, Mon-Fri 8-18, Sat 8-12, 1.5 h | Apr 2026 | cars parked along it (its sign not in view) | agrees |
| 9 | Aegidigasse, northeast side (Liniengasse - Strohmayergasse; Mariahilf; piece 10023382.2) | loading zone Mon-Fri 7-14, paid 14-22 | Apr 2026 | an empty kerb between two signs, « Halten und Parken verboten · Mo.-Fr. (werkt.) 7-1… · ausgen. Ladetätigkeit mit Lastfahrzeugen · Ende » | agrees |
| 10 | Canovagasse, west side (Bösendorferstraße - Karlsplatz; Innere Stadt; piece 10026386.2) | loading zone every day 6-23, holidays too | Apr 2026 | an empty kerb and a van; no sign readable | inconclusive |
| 11 | Althanstraße, east side (Julius-Tandler-Platz - Fechtergasse; Alsergrund; piece 10023652.4) | loading zone Mon-Sat 6-11, Mon-Fri 16-22, Sun and holidays 18-22; paid Mon-Fri 11-16 | Apr 2026 | cars in angled bays; both signs bagged | inconclusive |
| 12 | Franzensgasse, southwest side (Grüngasse - Rechte Wienzeile; Margareten; piece 10028851.2) | residents only, every hour | Aug 2018 | an empty kerb; the imagery is older than its Amtsblatt 41/2018 sign | inconclusive |
| 13 | Große Mohrengasse, northwest side (Praterstraße - Komödiengasse; Leopoldstadt; piece 10030244.2) | paid, Mon-Fri 9-22, 2 h | none | no Street View imagery there | inconclusive |

The links, to read again: [1](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.197300,16.345750&heading=251&pitch=-5&fov=80)
· [2](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.197300,16.345750&heading=200&pitch=-5&fov=80)
· [3](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.211125,16.330298&heading=211&pitch=-5&fov=80)
· [4](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.208295,16.375201&heading=200&pitch=-5&fov=80)
· [5](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.243425,16.448715&heading=297&pitch=-5&fov=80)
· [6](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.285826,16.443134&heading=67&pitch=-5&fov=80)
· [7](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.214914,16.352028&heading=186&pitch=-5&fov=80)
· [8](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.210696,16.324610&heading=13&pitch=-5&fov=80)
· [9](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.192185,16.341844&heading=62&pitch=-5&fov=80)
· [10](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.200559,16.373252&heading=288&pitch=-5&fov=80)
· [11](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.226640,16.360270&heading=80&pitch=-5&fov=80)
· [12](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.195511,16.359077&heading=244&pitch=-5&fov=80)
· [13](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.213123,16.380602&heading=299&pitch=-5&fov=80)

7 agree, 1 partly, 1 disagrees, 4 inconclusive. The two misses are the side rule's: a side is drawn whole where parking covers 40% of
it, so a corner of motorbike parking (2) or a hotel front (4) on a side mostly parked reads paid too.

**After the 60% rule (18 December, read from the data, not a new look):** both now read right.
- (2) Zieglergasse's west side, 173 m: its parking surfaces lie 33 to 64 m and 86 to 162 m from Mariahilfer Straße (four of them, joined
  across gaps under 10 m), 59.6% of the side, so it is drawn only along them. The corner where Street View saw motorbike and bike parking
  is in its first 33 m, which hold no parking surface: blank now, on both sides (the east side's first surface begins at 33 m too). The
  residents' line (33 to 48 m, verdict 1) is unchanged, piece 10046615.1 now. 59.6% is close to the line: this side keeps its blank
  corner by 0.4 points.
- (4) Schulerstraße's south side, 93 m: one surface, 57 to 87 m from Strobelgasse (41%), drawn there only (piece 10042083.1 is now 57
  to 68 m); the west half, the hotel's front at No. 10, is blank. The loading zone at No. 14 (68 to 83 m) is unchanged.
- The other eleven verdicts read as before (their sides are drawn whole, or along the viewpoint's stretch); Achengasse (6) is cut into
  five pieces now and still paid where Street View looked.

To look at again:
- Schulerstraße's south side 34 to 57 m from Strobelgasse, now blank: Street View saw vans along "the east half" of the old piece, which
  began at 34 m, but the City's surface begins at 57 m
  ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.208271,16.375347&heading=202&pitch=-5&fov=80)).
- Zieglergasse's east side, its first 33 m from Mariahilfer Straße, now blank (verdict 2 looked at the west side)
  ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.197231,16.345902&heading=71&pitch=-5&fov=80)).
- Kerb the rule left blank on sides drawn whole before, a corner each in the inner districts: Albrechtskreithgasse
  north, 0 to 37 m from Rückertgasse ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.219497,16.319433&heading=19&pitch=-5&fov=80));
  Alserbachstraße north, 0 to 35 m from Liechtensteinstraße ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.224894,16.357248&heading=4&pitch=-5&fov=80));
  Am Heumarkt southeast, 0 to 36 m from Am Stadtpark ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.204344,16.383104&heading=110&pitch=-5&fov=80));
  Argentinierstraße northeast, 0 to 21 m from Karlsgasse ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.198186,16.371318&heading=69&pitch=-5&fov=80));
  and the longest, outer: Laaer-Berg-Straße east, 0 to 171 m from Czeikestraße ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.161231,16.393144&heading=60&pitch=-5&fov=80)),
  Donaustadtstraße east, 425 to 646 m from Deinleingasse ([look](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=48.226374,16.444767&heading=83&pitch=-5&fov=80)).
  A blank stretch with cars parked along it is kerb the City's map has no surface for: blank is safe (a blank street isn't free), a
  wrong colour isn't.

**Looked at again in Street View (18 December), the first four above:** 3 agree, 0 partly, 1 disagrees, 0 inconclusive. Blank is
right where the kerb has no parking, a driveway, motorbikes or a hotel front, and wrong where cars park legally along a marked bay.
- Schulerstraße's south side, 34 to 57 m from Strobelgasse: **agrees** (Jun 2022, the newest). The east end of the hotel's front (No.
  10), the zebra crossing at its corner, then No. 12's wide pavement with a bollard and a « Halten und Parken verboten » sign with an
  « Ende » plate; no parking lane. The vans stand from No. 14 on, past 57 m, along the City's surface
  ([No. 12](https://www.google.com/maps/@48.2082134,16.3755872,3a,75y,265h,84t/data=!3m4!1e1!3m2!1sBINCfDRNFYr2KlW_DeVLGA!2e0),
  [No. 14](https://www.google.com/maps/@48.2082134,16.3755872,3a,75y,112h,86t/data=!3m4!1e1!3m2!1sBINCfDRNFYr2KlW_DeVLGA!2e0)).
- Zieglergasse's east side, its first 33 m from Mariahilfer Straße: **agrees** (Apr 2026). The kiosk on the corner, then bike stands
  in the roadway (green P signs with a bicycle) with scooters parked in them. Cars begin at 33 m, where the drawn piece does; in April
  a portable « Halten und Parken verboten » sign with « Anfang » and a paper notice stood there
  ([look](https://www.google.com/maps/@48.1973527,16.3458384,3a,75y,60h,86t/data=!3m4!1e1!3m2!1sKZ6Mz1ciFrHFa4tOxyt7EA!2e0)).
- Am Heumarkt's southeast side, 0 to 36 m from Am Stadtpark: **agrees** (Apr 2026). The junction's crossings, then a hedge island with
  traffic lanes on both sides of it and traffic islands with bollards. Cars park from about 36 m on, along both kerbs of the side
  carriageway, where the City's surface begins
  ([the island](https://www.google.com/maps/@48.2042027,16.3832559,3a,75y,240h,86t/data=!3m4!1e1!3m2!1sKm5sfbyj4UZqp5Dp1dTY9g!2e0),
  [where parking begins](https://www.google.com/maps/@48.2041402,16.3831573,3a,75y,225h,86t/data=!3m4!1e1!3m2!1sUmzhR1cx4uiDZR98W6H-gw!2e0)).
- Albrechtskreithgasse's north side, 0 to 37 m from Rückertgasse: **disagrees** (Apr 2026). Rückertgasse meets it from the south only,
  so this kerb runs on across its mouth: cars parked in the marked lane along its first 20 m or so, then bike stands with a scooter
  and a tree's kerb build-out, then a parked van; no sign. The City's map has no surface for it, so it stays blank, the safe way to
  be wrong ([the cars](https://www.google.com/maps/@48.2194856,16.319518,3a,75y,75h,84t/data=!3m4!1e1!3m2!1sggTS3eAsRvvK4WZyYw2WtQ!2e0),
  [the build-out](https://www.google.com/maps/@48.2195137,16.3193904,3a,75y,19h,85t/data=!3m4!1e1!3m2!1snyj-7rwC6z3JYFX0fDn13A!2e0)).

## What the page and the push say in Austria's German

`lib/i18n-de.js` with `'de-AT'` (city.json `languages: ['de-AT', 'en']` and `words_de`, the name "Wien"): Germany's spelling, then
Vienna's words, all in the layer's AT tables so Switzerland's and Germany's words never change (a test pins them). A paid side out of
its hours, as check-city read it (18 December):

    GRATIS BIS
    MO 9 UHR
    Abelegasse · zwischen Friedrich-Kaiser-Gasse und Lindauergasse
    € 3,40 pro Stunde · max. 2 Std.
    Mo–Fr, 9–22 Uhr
    Parkpickerl für den 16. oder 17. Bezirk: gratis und unbegrenzt
    Bezahlen mit Parkschein oder HANDYPARKEN: 15 Minuten gratis, dann € 1,70 pro halbe Stunde
    Kurzparkzone: Parkschein oder HANDYPARKEN in ihren Zeiten, bis zur Höchstparkdauer; was ein Parkpickerl hier erlaubt, steht oben
    (welches Auto eines hat, weiß CURB nicht). Ohne gültigen Parkschein: Organstrafverfügung über € 50.

In its hours "KURZPARKZONE / BIS 22 UHR". A loading zone: "LADEZONE / BIS 17 UHR", "Ladezone 7–17 Uhr, ausgenommen Ladetätigkeit",
"Strafe € 50", then "Ladezone: Halte- und Parkverbot in ihren Zeiten, ausgenommen Ladetätigkeit (mit Lastfahrzeugen, wo das Schild es
sagt). Ein Auto dort bekommt eine Organstrafverfügung und kann abgeschleppt werden." Residents' spots: "NUR MIT PARKPICKERL /
JEDERZEIT", "Anrainerparkplätze (auf der Zusatztafel „Anwohnerparken“): Halte- und Parkverbot für jedes Auto ohne Parkpickerl für den
Bezirk, den die Tafel nennt." The welcome card: "Sie sind auf der Karte von Wien. Ganz Wien ist Kurzparkzone: Montag bis Freitag
(werktags) von 9 bis 22 Uhr zahlen Sie mit Parkschein oder HANDYPARKEN …", "Tippen Sie, wo Sie geparkt haben, für die Regeln." Dates
"Mi 6. Jän.", "1. Jänner 2026"; the holidays as the City lists them. Pushes (lib/notify-core.js, the city's `dialect` 'de-AT'):
"Ladezone morgen ab 7 Uhr" / "Neubaugasse (Ostseite): Ladezone 7–17 Uhr. Fahren Sie das Auto vorher weg. Es kann abgeschleppt
werden."; the timer "Ihre Parkzeit von 2 Stunden endet um 15.40 Uhr: Neubaugasse."; a fine "einer Organstrafverfügung von € 50";
"I moved my car" "CURB benachrichtigt Sie dort, wo Sie als Nächstes parken." Paid sides have no alerts, as everywhere.

Fixed only for Austria, though Switzerland's layer has the same gaps (left as they were, the brief's rule): the car pill's label in a
window ("Ihr Auto: jetzt Reinigung"), the alerts toast's night ("Wir erinnern Sie an diesem Abend gegen 21 Uhr ans Wegfahren"), the
street pages' source note, "Wien, Österreich" on the about page, the about page's description (no comma before "und"), the map's name
("Karte der Parkregeln in Wien": a "Parkkarte" reads as a parking card), „…“ for Switzerland's «…», "Kehrmaschine" for "Wischmaschine".

### The Austrian German, settled (read 18 December 2026; no native speaker has read it yet)

- **"Sie", not "du"**: the City's pages (« Sie haben 2 Möglichkeiten, einen Parkschein zu buchen », [HANDYPARKEN](https://www.wien.gv.at/verkehr/handyparken)),
  the City's parking app ([handyparken.at](https://www.handyparken.at/), A1 for the City: « Mit HANDYPARKEN buchen Sie Ihre
  Parkscheine ») and its mobility app ([WienMobil](https://www.wienerlinien.at/wienmobil-app): « wir planen die beste Route für Sie »)
  all address their readers as Sie. The page, the readable pages, the pushes, the city's words and the share card say Sie; the layer's
  AT_SIE turns the Swiss tables' "du" formal after Austria's words (a test reads every fixed string and the page's sentences for a "du"
  left), notify-core's ATDE_WORDS the pushes'.
- **"Anrainerparkplätze"**, not "Anwohnerparken", for the kind: the City's own page is titled « Anrainerparken - Parkplätze für
  Anwohnerinnen und Anwohner » ([wien.gv.at](https://www.wien.gv.at/verkehr/anwohnerparkplaetze)), its dataset is
  « AnrainerInnenparkplätze », and ORF Wien and the ÖAMTC write "Anrainerparkplätze". The plate itself reads « Anwohnerparken … Bezirk
  lt. Amtsblatt Wien » (verdict 1), so the residents' line quotes it: "Anrainerparkplätze (auf der Zusatztafel „Anwohnerparken“)".
- **"Christtag" and "Stefanitag"**: the City's holiday list names them so, and the other eleven as the layer does
  ([wien.gv.at/amtshelfer/feiertage](https://www.wien.gv.at/amtshelfer/feiertage/)); the law's « Weihnachten » and « Stephanstag » stay
  in the law.
- **"Strafe"** for the card's "Fine": the City's page on the ticket says « Die Strafe wird nicht überprüft oder herabgesetzt » and
  « Strafbetrag », and names the ticket « Organstrafverfügung (= Strafzettel) » ([wien.gv.at](https://www.wien.gv.at/verkehr/organstrafverfuegung)).
- **"Kurzparkzone"** for the paid side's verdict and legend, the zone's name on its sign and the City's page
  ([Kurzparkzone](https://www.wien.gv.at/verkehr/kurzparkzonen)), and **"Gebühr"** in the narrow facts column and the badge, the City's
  « Parkgebühr bezahlen » ([Parkgebühren](https://www.wien.gv.at/verkehr/parkgebuehren)).
- **"€ 3,40"**, the euro sign first, as the parking app's tariff writes it (« € 1,70 / 30 Minuten », handyparken.at): CURB's card is a
  price label like it. wien.gv.at writes « 3,40 Euro » in its list, so both are the City's; one form everywhere, the pushes' fines too.
- Read again and kept: "Halte- und Parkverbot in ihren Zeiten, ausgenommen Ladetätigkeit" (the plate's « ausgen. Ladetätigkeit »),
  "Parkpickerl für den 16. oder 17. Bezirk: gratis und unbegrenzt" (the City: « Mit Parkpickerl im eigenen Bezirk: unbegrenzt »),
  "Geschäftsstraße: mit Parkpickerl für den 7. Bezirk max. 1,5 Std. mit Parkuhr" (« Parkuhr einlegen », the City's word for the disc),
  "Parkregeln".

## What the map can and cannot say

- It can say: the zone's hours, price and longest stay on every kerb the City maps parking along, a shopping street's own hours, a loading
  zone's windows, residents' spots, which Parkpickerl parks free there, the holidays.
- It cannot say: kerbs with parking but no surface on the City's map (much of the outer districts), disabled bays, taxi and car sharing
  spots, temporary bans, a Parkpickerl's holder: CURB shows the fee to everyone. A blank street is not free.
- The English push for a loading zone says "No parking" (US English: BAN_COPY_GB's "Loading zone" is Britain's and Australia's).

## Open questions

For the owner:
1. **Launch** (branch build/vienna-launch, not pushed): data + licence + gates are done, Street View 7 of 13 agree; the 2 misses on a
   side's extent now read right by the data (a side drawn only along its surfaces where they cover under 60%, since 18 December).
   Recommendation: a new look at the stretches listed under Street View, then launch.
2. **Parking kerbs only** draws 42% of the zone's kerb, 21% in Donaustadt. Every side in a zone would be "paid" on main roads too.
   Recommendation: keep parking kerbs only, as Rotterdam.
3. **The Parkpickerl**: shown as the card's line, not as a rule. Recommendation: keep.
4. Disabled bays left out (points, no length). Recommendation: leave out.

For the City (none sent): Does the Anonymverfügung for parking without a Parkschein still cost €48 in 2026? Could the FMZK's parking
surfaces carry their use (marked bays, loading, taxi)?

## Build

`node scripts/cities/vienna.mjs` (`--refresh` to fetch again; the City's layers cached in `private/cache/vienna/`, gitignored, about
120 MB), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/vienna.pmtiles`, cut with `pmtiles extract` from Protomaps
build 20261218 over the region `basemap-city.mjs` would use, z0 to 13; its line in `basemap/cities/index.json`), `node
scripts/cities/city-page.mjs vienna`, and `node scripts/check-city.mjs vienna <site>`. Tests: `scripts/cities/vienna.test.mjs`,
`lib/i18n-de.test.mjs`, `lib/notify-core-de.test.mjs`, `sweep-window-words.test.mjs`.
