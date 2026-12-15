# Florence (Firenze)

Built 15 December 2026 (`scripts/cities/florence.mjs` → `data/florence/`), following [city-build.md](city-build.md) and the European
groundwork of [europe.md](europe.md). CURB's first city in Italian, a **local preview** (not in `scripts/cities/public.mjs`). Every
number below is in `data/florence/report.json` or the Comune's file. No people's names.

## Short version

- **The Comune publishes the street cleaning schedule of its operator, Alia (Plures), every week** (Pulizia Strade, 6,269 rows on
  5,576 street segments): the weekday, the week and the hours of each segment's cleaning. No side: the signs say the ban covers the
  whole roadway ("in tutta la sede stradale"), so both sides carry it.
- **"Settimane dispari / pari" means the weekday on odd or even calendar dates**, not the 1st, 3rd and 5th weeks, and not ISO weeks.
  Settled with the operator's own words and calendar and with the signs (below). The data's 768 such rows are all nights inside the
  viali and in the Oltrarno; the other rows name the month's 1st to 5th weekday ("2° martedì del mese").
- **The map**: 5,574 blocks, 11,148 sides, 11,368 rules; nights 0 to 6 on 53% of them; segments.json 1.7 MB; 119 rioni.
- **Holidays follow the signs**: a ban on a weekday of the month, by day or by night, shows the working days symbol (⚒, "giorni
  feriali") and is off on public holidays and on 24 June, San Giovanni; a ban on odd or even dates or on a Sunday has no symbol and
  holds on them (flag 1: 1,296 of 5,684 rules a side).
- **The fine**: €42 (art. 7 of the Highway Code, 42 to 173 €; €29.40 within 5 days), and the signs show the tow truck: towed to the
  City's pound on Via Allende.
- **Street View: 9 signs read, 9 agree** with the map (weekday, week or odd and even dates, hours), imagery 2022 to 2026; one more
  was not counted (below).
- **Italian**: the interface, the readable pages and the pushes (lib/i18n-it.js, lib/notify-core.js COPY_IT), with the other layers'
  rule: the ⓘ menu switches, Italian unless the browser's first language is English.

## What the Comune and Alia publish

| Need | Source | Notes |
|---|---|---|
| Cleaning days | [Pulizia Strade](https://opendata.comune.fi.it/?q=metarepo/datasetinfo&id=pulizia-strade), the GeoJSON [alia_spazzamenti.json](https://datigis.comune.fi.it/json/alia_spazzamenti.json) | 6,269 LineStrings, refreshed weekly ("così come forniti da Alia SpA"): cod_arco (the Comune's arc), nome_strada, settimana ("prima settimana" to "quinta settimana", "settimane dispari", "settimane pari", one "tutte le settimane"), giorno (lunedì to domenica), ora_da, ora_a. A segment's rows repeat its geometry; 595 segments have two rows or more |
| Licence | the dataset's metadata zip (licenza.txt) | CC BY-NC-SA 4.0 per the Comune; the national catalogue (dati.gov.it) lists CC BY 4.0. Owner's call (14 December): fine either way, credit the Comune and the operator; segments.json carries the share-alike licence in `_meta.license` |
| Cross streets | [Grafo stradale, Città Metropolitana di Firenze](https://www.dati.gov.it/view-dataset/dataset?id=grafo-stradale-citta-metropolitana-di-firenze1) (CC BY 4.0, its public WFS, the 11,148 arcs of the Comune) | the nearest other street within 12 m of each end |
| Neighborhoods | [Rioni](https://www.dati.gov.it/view-dataset/dataset?id=rioni), Comune di Firenze (CC BY 4.0) | 129 polygons, 119 with blocks; a block's rione by its middle |
| Odd and even days | Alia's FAQ ["Cartello spazzamento: martedì dispari, cosa significa?"](https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/cartello-spazzamento-marted-dispari-cosa-significa) (also on its old site, archived November 2025) and its [lookup](https://aliaestra.it/ambiente/raccolta-e-pulizia-strade/pulizia-strade) | below |
| Working days, holidays | Alia's FAQ ["Pulizia strade: giorni feriali e divieto di sosta"](https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/pulizia-strade-giorni-feriali-e-divieto-di-sosta); its notices of 20 December 2023 (day cleaning "su ordinanza" suspended on 25 and 26 December, 1 and 6 January) and 30 April 2024 (1 May) | below |
| The ban lasts its hours | Alia's FAQ ["Spazzatrice passata: posso parcheggiare?"](https://aliaestra.it/aiuto-e-guide/waste/pulizia-citt/spazzamento-strade/spazzatrice-passata-posso-parcheggiare) | no: the ban covers the whole window even after the sweeper |
| Fine | Codice della Strada art. 7 c. 15 | €42 to €173 (the biennial update froze through 2026; a rise is expected in 2027) |
| Holidays | law 260/1949; law 151/2025 (4 October, St Francis, from 2026) | and 24 June, San Giovanni, Florence's patron day |

Contacts for the data: opendata@comune.fi.it, sit@comune.fi.it (not written to).

## Odd and even weeks: what they mean (the open question of 14 December)

The data says "settimane dispari" and "settimane pari"; the signs on those streets say "venerdì dispari 0.00-6.00", "giovedì pari
0.00-6.00", "venerdì pari 0.00-6.00" (Street View, checks 1, 3 and 6 below). Three readings were possible: odd calendar dates, the
month's 1st, 3rd and 5th weekday, or odd ISO weeks. The evidence:

1. **Alia's FAQ**, current and archived: a sign "martedì dispari" means "solo nei martedì che coincidono con giorni dispari del
   calendario": the ban holds on Tuesday the 9th, not on Tuesday the 16th.
2. **Alia's lookup**, read 15 December in a browser for Via San Zanobi ("settimane dispari", venerdì): "Ogni Venerdi del mese nei
   giorni dispari dalle 00.00 alle 06.00", next 25 December, 1 January and 15 January. The 1st, 3rd and 5th week would give 18
   December first, ISO odd weeks 18 December too; only odd dates give 25 December. For Via del Campuccio ("settimane pari", venerdì):
   "nei giorni pari", next 18 December, 8 and 22 January: only even dates give them. (Screenshot:
   ~/Documents/curb-next-cities/shots/florence/alia-lookup-via-san-zanobi-odd-fridays.png.)
3. **The signs** name the weekday and the parity, as the FAQ explains them.

So a "settimane dispari" row is that weekday on odd dates: in December 2026 the Fridays on odd dates are the 2nd and 4th, in
January 2027 the 1st, 3rd and 5th. They are rules on listed dates (the file's `dates`: `fri-odd`, `thu-even`…, from the build day
to the end of next year), shown as "venerdì dispari" on the street pages.

## The rule

A street's cleaning is a parking ban, with tow, on its posted weekday and hours, "in tutta la sede stradale" (both sides). Signs
stand at the street's entrance (a red and blue no parking disc, the day and hours, a sweeper and a tow truck).

| Kind | Rules a side | On the map |
|---|---|---|
| A weekday of the month ("2° martedì", "1° e 3° giovedì", "1°-3°-5° venerdì") | 4,916 | a weekly rule with its weeks (`weeks`) |
| A weekday on odd or even dates ("venerdì dispari"), nights inside the viali and in the Oltrarno | 768 | listed dates |
| Nights 0 to 6 | 3,033 | named by the night before ("notte tra gio e ven") |

**Holidays**: the sign is the rule. A ban on a weekday of the month shows ⚒ ("giorni feriali"): read on the day signs of Via del
Perugino, Via Giovanni Segantini, Via di Peretola and Via Senese and on the night sign of Via Guido Cavalcanti ("⚒ 2° venerdì del
mese 00.00-06.00"). Alia's FAQ: on a holiday such a ban does not apply ("l'ordinanza che istituisce il divieto di sosta non è
valida"). The odd and even signs (Via Gino Capponi, Via San Gallo, Via del Campuccio) and the Sunday sign (Via Pierluigi da
Palestrina) have no symbol, and Alia's calendar keeps their holiday nights (25 December, 1 January for Via San Zanobi): they carry
flag 1. Alia also suspends some service around holidays by notice (no day cleaning on 25 and 26 December, 1 and 6 January 2024; no
cleaning in the night after 1 May 2024): those notices are yearly and are not in the data.

**A night from midnight is the night before**, as CURB's night wording does: the sign's "venerdì 0.00-6.00" is Thursday night. In
English "Thu night 12/24 → Fri 12 to 6 AM"; in Italian "notte tra gio e ven 25/12, ore 0–6", as the Comune names nights ("nella notte
tra il 1° ed il 2 maggio"). The push for it lands around 9 PM the evening before.

## How it was built

- **Segments**: each cod_arco is a block (`c`), its geometry as the data draws it (the street's centerline), its rows merged into
  rules (the same weekday and hours in several weeks are one rule). Six rows with an empty window (13:30 to 13:30) are skipped, and with them two segments that have no other row.
- **Names**: the data's capitals as the street signs write them ("Via Niccolò da Tolentino", "Via de' Guicciardini", "Borgo la
  Croce", "Via Giorgio La Pira", "Piazza dell'Unità Italiana").
- **Sides**: L and R both carry the segment's rules, labeled by compass ("Lato nord-ovest").
- **Cross streets**: the Città Metropolitana's graph, else the data's own segments, walking on along the same street where the
  Comune split it with nothing crossing: 274 blocks have none, 792 one.
- **Neighborhoods**: the Comune's rioni, "S." written out ("Santa Croce", "Sant'Ambrogio", "Santo Spirito"), a "… BIS" polygon joined
  to its rione, two typos fixed (Repubblica, Ponte a Ema).

## Street View checks (15 December 2026)

Crops in ~/Documents/curb-next-cities/shots/florence/. Sides chosen across the kinds (odd and even nights, a Sunday night, weekday
nights and mornings and afternoons), each sign read at the entrance of its segment:

| # | Street (segment), side | The sign | Imagery | The map | Verdict |
|---|---|---|---|---|---|
| 1 | Via Gino Capponi (266779), both | **venerdì dispari 0.00-6.00**, sweeper, tow, in tutta la sede stradale | Feb 2022 | Fridays on odd dates, 0 to 6 | agrees |
| 2 | Via del Perugino (263345), both | **2° martedì del mese ⚒ 13.30-18.30**, in tutta la sede stradale | Apr 2026 | 2nd Tuesday 13:30 to 18:30, off on holidays | agrees |
| 3 | Via San Gallo (263559), both | **giovedì pari 0.00-6.00**, sweeper, tow | Apr 2024 | Thursdays on even dates, 0 to 6 | agrees |
| 4 | Via Pierluigi da Palestrina (265214), both | **1ª domenica del mese 00.00-06.00**, sweeper, tow | Mar 2026 | 1st Sunday 0 to 6 | agrees |
| 5 | Via Giovanni Segantini (265854), both | **3° sabato del mese ⚒ 06.00-10.30**, sweeper, tow | Mar 2026 | 3rd Saturday 6 to 10:30 | agrees |
| 6 | Via del Campuccio (264757), both | **venerdì pari 0.00-6.00**, sweeper, tow | Feb 2022 | Fridays on even dates, 0 to 6 | agrees |
| 7 | Via di Peretola (267602), both | **1°-3°-5° venerdì del mese ⚒ 06.30-10.00** (and a market ban, Thursday from 6.00) | Apr 2026 | 1st, 3rd and 5th Friday 6:30 to 10 | agrees (the market ban is not on the map) |
| 8 | Via Guido Cavalcanti (263909), both | **⚒ 2° venerdì del mese 00.00-06.00**, sweeper, tow | Oct 2026 | 2nd Friday 0 to 6, off on holidays | agrees |
| 9 | Via Senese (259262), both | **1° giov. del mese ⚒ 13.00-18.00**, in tutta la sede stradale | Apr 2024 | 1st Thursday 13 to 18 | agrees |

9 of 9 agree, well inside the 1 in 6 the owner set. Not counted: Borgo Pinti between Via degli Alfani and Via della Colonna, whose
corner sign reads "domenica dispari 0.00-6.00" (Apr 2024): the data gives Borgo Pinti Fridays on odd dates and Via della Colonna,
from that corner east, Sundays on odd dates; the sign hangs on the corner and its orientation could not be told apart, so it is
counted for neither. Not found in the imagery: the signs of Via Aurelio Saffi, Via Rosolino Pilo, Via Vincenzo Gioberti, Via
Cosimo Rosselli and Via Brunetto Latini at the corners looked at (other no parking signs, or none). Every sign read says "in tutta la
sede stradale" where its bottom line was legible.

## What the page and the push say in Italian

`lib/i18n-it.js` (loaded on a city whose city.json lists `languages: ['it', 'en']` and `words_it`) rewrites the page as it renders,
as lib/i18n-sv.js does Swedish: "Parcheggia fino a / Notte tra gio e ven" in the verdict, "PULIZIA ven 0–6 · TRA 9 giorni · MULTA 42 €"
in the facts, "13.30–18.30 · 2° del mese · tra 28 giorni" on the schedule line, "Pulizia in corso · fino alle ore 18.30" during a
window, "poi 1 gen e 15 gen" after a listed date, dates day first ("mar 12/1", "ven 25 dic"), "Lato nord-ovest", "Rioni", "Avvisi",
the parking timer, the share text and the calendar event, and "Florence" as Firenze. The ⓘ menu's language item says "English" /
"Italiano"; the choice is localStorage `curbLang`, else Italian unless the browser's first language is English. The search takes an
address with its number after the street, as Italians write it ("Via Guelfa 20", "Via Guelfa, 20", city-page.mjs `numberLast`, as in
Spain); the data has no house numbers, so it finds the street, not the block. The readable pages
(/florence/about, /florence/n) load the same layer, with an "In English" / "In italiano" link by the breadcrumb; their street lists
say the signs' words ("2° martedì del mese 13.30–18.30", "venerdì dispari 0–6, anche nei festivi"), checked text by text in
lib/i18n-it.test.mjs.

A watch saved from the Italian page carries `lang: 'it'` (api/_spot.js), and its pushes come from COPY_IT in every voice, with the
whole window: "🌙 Sposta l'auto stasera" / "Via Gino Capponi (lato nord-ovest): pulizia stanotte ore 0–6. Spostala prima di andare a
dormire e svegliati senza multa." for a night; "🧹 Domani pulizia strada" / "Via del Perugino (lato nord-est): pulizia ore 13.30–18.30.
Sposta l'auto stasera e domani dormi tranquillo." the evening before a day; the button "Ho spostato l'auto"; its answer "Ricevuto" /
"Niente più avvisi per … per questa pulizia. Prossima pulizia: notte tra gio e ven 1/1."; the test push "Prova · La sera prima (lun ore 20)".

## What the map can and cannot say

- It can say: each segment's cleaning, by week of the month or odd and even dates, night or day, that a weekday of the month is off
  on holidays, the fine and the tow.
- It cannot say (yet): paid parking (the ZCS zones and meters are open data, CC BY), the ZTL, market bans (Via di Peretola's
  Thursday), residents' bays, temporary signs (48 hours' notice), Alia's yearly holiday notices, and house numbers (an address finds
  its street). The historic centre inside the
  ZTL is swept daily without bans and is blank on the map; hillside streets are swept without a ban and are not in the data.

## Open questions

For the owner:
1. The about page's generic sentences for a city whose holidays are mixed ("Most of it stops on the City's holidays; some overnight
   rules still run.") fit Florence roughly (77% of the rules stop; the odd and even nights and the Sundays run). The city.json
   `words.holidays` line says it exactly. Leave the generic sentence, or give a city its own?

For the Comune (none sent):
1. Do the bans on odd and even dates apply on public holidays (no ⚒ on their signs), and does 24 June count as a holiday for the ⚒
   signs?
2. Is CC BY-NC-SA 4.0 (the Comune's metadata) or CC BY 4.0 (dati.gov.it) the licence of Pulizia Strade?
3. Borgo Pinti: Fridays (the data) or Sundays (the corner sign) on odd dates?

## Launch

Not public. Its launch commit, when its turn comes: `florence` into `PUBLIC` in scripts/cities/public.mjs, then the generators in its
order (configs.mjs, city-page.mjs, boston-page.mjs, city-pages.mjs, city-hoods.mjs, `npm run build:hoodpages`) and `npm run
build:llms`; about.html's count and list by hand. With it: /cities' Europe picture holds Florence inside its frame (west -11 to east
20, south 35: Italy is inside; add Italy to hub-map.mjs `main` so it draws as one of CURB's countries); Request a city's names for
Italy ("Italia", "Firenze", "Toscana") and app events from Italy (api/_live-cities.js, api/client-error.js); the share card in
Italian (city.json `og`, og-florence.png). After launch: a native reader's pass over lib/i18n-it.js and COPY_IT, paid parking
(ZCS), and the yearly holiday notices.

## Build

`node scripts/cities/florence.mjs` (add `--refresh` to fetch again; the GeoJSON, the street graph and the rioni cached in
`private/cache/florence/`, gitignored), then `node scripts/cities/configs.mjs`, the basemap (`basemap/cities/florence.pmtiles`, cut
with `pmtiles extract` from planet 20261214 over the region basemap-city.mjs uses, z0 to 13; its line in
`basemap/cities/index.json`), `node scripts/cities/city-page.mjs florence`, and `node scripts/check-city.mjs florence <site>`.
Tests: `scripts/cities/florence.test.mjs`, `lib/i18n-it.test.mjs`, `lib/notify-core-it.test.mjs`.
