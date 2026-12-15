# Europe

The shared groundwork for CURB's first European cities, built on `feat/europe-map` on 14 December 2026, and what each
of them still needs that a US or Canadian city doesn't. The cities queued on 14 December:

| City | Data | License | Language |
|---|---|---|---|
| Barcelona | paid zones: trams and horaris | CC BY 4.0 | Spanish |
| Camden (London) | bays and suspensions | OGL v3 | English |
| Strasbourg | parking rows | Licence Ouverte | France's French (public 15 December: [strasbourg.md](strasbourg.md)) |
| Valencia, Madrid | ORA lines, SER points | CC BY | Spanish (public 15 December: [valencia.md](valencia.md), [madrid.md](madrid.md); Valencia without its orange zone) |
| Paris, Rennes | parking data | ODbL (share-alike: mark the data files) | France's French (public 15 December: [paris.md](paris.md), [rennes.md](rennes.md)) |
| Stockholm | service days (servicedagar), on OpenStreetMap streets | free reuse, no licence; streets ODbL (marked) | Swedish (public 15 December: [stockholm.md](stockholm.md)) |
| Amsterdam, Den Haag | every bay, RDW's paid areas, on the national road file (NWB) | CC0 | Dutch (public 15 December: [amsterdam.md](amsterdam.md), [den-haag.md](den-haag.md)) |
| Gent | every bay and the City's road segments; temporary bans read live | Modellicentie Gratis Hergebruik (credit Stad Gent) | Dutch, Belgium's words (public 15 December: [gent.md](gent.md)) |
| Brussels (the Brussels-Capital Region) | every parking space and the rule table (parking.brussels), on OpenStreetMap streets | CC BY 4.0 (credit parking.brussels); streets ODbL (marked) | French, Belgium's Dutch and English (built and public 15 December: [brussels.md](brussels.md)) |
| Florence | street cleaning days (Alia, by the Comune), on the data's own segments, both sides | CC BY-NC-SA 4.0 per the Comune, CC BY 4.0 per dati.gov.it (the file marked share-alike) | Italian (built and public 15 December: [florence.md](florence.md)) |
| Lisbon | EMEL's paid and residents' lines, on OpenStreetMap streets | CC BY-SA; streets ODbL (marked) | Portugal's Portuguese (built and public 15 December: [lisbon.md](lisbon.md)) |
| Copenhagen | every stretch of legal street parking by side, the paid zones' prices, residents' licence zones, the Kommune's centerlines | CC BY 4.0 ("Indeholder data fra data.kk.dk") | Danish (built and public 15 December: [copenhagen.md](copenhagen.md); its 3 hour zones wait on a time limit kind) |
| Malmö | miljöparkering, a ban a few hours once a month on a date, every curb with one, on OpenStreetMap streets | CC0 (credit Malmö stad); streets ODbL (marked) | Swedish, in the City's word miljöparkering (built and public 15 December: [malmo.md](malmo.md)) |
| Geneva | every run of marked spaces (SITG, Office cantonal des transports), on OpenStreetMap streets | SITG terms of use, level A (free use, the source and its date credited); streets ODbL (marked) | Switzerland's French (built and public 15 December: [geneva.md](geneva.md); its free white zones with a disc limit around the clock wait on a time limit kind) |

The owner's decisions of 14 December: /cities gets a map per continent; a city in a language CURB lacks is translated
before it goes public; share-alike sources are fine, with the data files marked.

## What is built, and when it shows

Nothing below shows until a European city is public (`scripts/cities/public.mjs` PUBLIC). Every existing page and
/cities was checked against main: /cities and every about page come out byte for byte the same, and zoomed out over
North America and over Europe every map page shows the same pins and outline paths and fetches only
`north-america.json?v=2` (Chrome, page by page).

| Piece | Where | Shows |
|---|---|---|
| Europe's picture and outlines, from Natural Earth (public domain) | `scripts/cities/hub-map.mjs` CONTINENTS → `basemap/europe.svg` (1000×897), `basemap/europe.json` (129 KB) | files only, unreferenced until then |
| /cities: a Europe section after the states and provinces: its map with a pin per city, its cards by country, a "Europe" link in the jump list | `scripts/cities/city-pages.mjs` hubPage | once a public city's center is in Europe's window |
| The maps zoomed out (z9 and below): Europe's outlines under its pins | `index.html` CONTINENTS, drawOutlines | once a map or a "soon" pin is in Europe |
| A first visit or a locate outside every map: the maps of the visitor's own continent (every map when it has none), never closer than zoom 6 | `index.html` showAllCities | once Europe has a map; today it is every map, as before |
| A first visit inside a European city's bounds opens it | `index.html` mapAt on CITY_MAPS (unchanged) | as soon as configs.mjs writes the city into CITY_MAPS |
| Fines and rates in euros and pounds: "a €100 ticket" in English; on French and Spanish pages "135 €", "2,50 €/h", "15 €/jour"; in their pushes the fine, "135 €" | `public.mjs` signFirst, `lib/notify-core.js` fineIn, `lib/i18n-fr.js` and `lib/i18n-es.js` MONEY | with the city's data; dollars read as before |
| The weather in Celsius everywhere but the US | `public.mjs` fahrenheit, `city-page.mjs` | with the city's page |
| The time core on Europe's clocks: the hour the clocks skip opened an hour late east of UTC (2:30 AM in Madrid read as 4:30); fixed, tested for Madrid, Paris and London beside New York and Los Angeles | `lib/sweep-core.js` wallToInstant (`?v=9`) | now; no US, Canadian or Argentine instant changes |
| Street search without accents ("passeig de gracia" finds Passeig de Gràcia) | `lib/city.js` streetKey | now |

Tests: `scripts/cities/launch.test.mjs` (no Europe on /cities today; a Barcelona stand-in lands on Europe's picture, never
North America's; index.html's windows match hub-map.mjs), `first-visit.test.mjs` (continents, a stand-in's first
visit), `scripts/check-first-visit.mjs` (in Chrome: no europe.json today; with a stand-in, its outlines and pin, a first
visit in Barcelona opening /barcelona and one in Lyon shown Europe's maps), and the money, Celsius, clock and accent
tests next to their code.

Making a European city public is the usual order (`public.mjs` header): its Europe section, outlines and first visit
come with it. Widen hub-map.mjs's Europe frame (west -11 to east 20, south 35 to north 61: north from 57 on 15 December, for
Stockholm and the Nordic cities queued after it, Gothenburg, Malmö and Copenhagen, with Sweden and Denmark in `main`) for a
city outside it (Warsaw, Helsinki, northern Norway) and add its country to `main`, then rerun hub-map.mjs and city-pages.mjs,
as North America's was widened for Edmonton. Its outlines under the maps (`win`, europe.json) already reach the North Cape.

## Built with Barcelona (15 December 2026)

Barcelona went public on 15 December ([barcelona.md](barcelona.md)). Of the needs below, these are now done for every city:

| Need | Done in |
|---|---|
| Spain's Spanish, page and pushes, a dialect a city picks with city.json `languages: ['es-ES', 'en']` | lib/i18n-es.js (EXACT_ES, ATTR_ES, PHRASES_ES, RULES_ES), lib/notify-core.js (COPY_ES_ES, from the config's `dialect`) |
| Rates and maximum stays on paid rules, the paid card ("€2.50 to €3.75 an hour · 2 hours max", the side's hours, the zone) | segments.json `paid` + rule[7], lib/city.js expand, index.html paidCard |
| The paid head's "Mon to Sat" for every city | index.html paidDays (the side's own days) |
| JSON-LD's currency | city.json `currency` ("EUR"), city-page.mjs |
| check-city's Spanish check, and the priced card and Spain's address order | scripts/check-city.mjs |
| Street words and addresses in Spain ("Mallorca 401", "Carrer de Mallorca, 401", "c/ Aragó") | lib/city.js looseKey (a second try), city-page.mjs for a city whose region is Spain |
| Request a city's countries for Spain ("España", "Catalunya") and the client error country | api/_live-cities.js, api/client-error.js |
| The About page and llms.txt counting a city outside the US and Canada | about.html, scripts/build-llms.mjs |

Still open: French of France, British English and the date order, the readable pages in Spanish or French, the forfait
post-stationnement words, the owner word "the Council", and the other countries' names in Request a city.

## Built with Camden (15 December 2026)

Camden went public on 15 December ([camden.md](camden.md)). Done for every city since:

| Need | Done in |
|---|---|
| British English, page, readable pages and pushes, for a city with city.json `languages: ['en-GB']`: "kerb", "Pay by phone", "PCN", "bank holiday", dates day first, "8.30am" | lib/i18n-gb.js (gb, gbHtml), lib/notify-core.js (COPY_GB, BAN_COPY_GB), lib/cities.js `gb`, city-page.mjs, city-pages.mjs |
| The owner word: "the Council's page" | city.json `words.owner`, city-pages.mjs |
| A permit side (flag 256) and live bay suspensions, shown like SF's temporary no parking line | city-page.mjs, lib/camden-suspensions.js (city.json `suspensions`) |
| check-city's British check | scripts/check-city.mjs |
| A readable page's description measured as it reads | city-hoods.mjs pickDesc |
| Request a city's names for the UK ("UK", "England", "London"), and a city whose name another place shares answered only with its region (Camden, New Jersey) | api/_live-cities.js (COUNTRY_EU, REGION_EU, NEEDS_REGION) |
| The client error country, the About page and llms.txt counting the UK | api/client-error.js, about.html, scripts/build-llms.mjs |

Still open: French of France, the readable pages in Spanish or French, the forfait post-stationnement words, and the other
countries' names in Request a city.

## Built with Strasbourg, Rennes and Paris (public 15 December 2026)

| Need | Done in |
|---|---|
| France's French, page and pushes, a dialect a city picks with city.json `languages: ['fr-FR', 'en']`: "voiture", "stationnement payant", "aire de livraison", "FPS", "jours fériés", "9 h–19 h", French spacing; Montréal's words unchanged | lib/i18n-fr.js (EXACT_FR, RULES_FR, KEYED_FR, franceOf, CURB_FR.text), lib/notify-core.js (COPY_FR_FR), api/send-notifications.js, city-page.mjs |
| The forfait post-stationnement words, under a paid side's facts | city.json `paidAfterpass` and `words_fr.paidAfterpass` |
| A paid card for a grid by duration (French cities): the first hour's price to the dearest hour's | scripts/cities/france.mjs `gridEntry`, `perHour` |
| France's holidays, Alsace-Moselle's two more | scripts/cities/france.mjs `frenchHolidays` |
| check-city's France check | scripts/check-city.mjs |
| A dated no parking rule in the City's words, on the days it lists: Strasbourg's Christmas market on the Grande-Île, through 24 December | scripts/cities/strasbourg.mjs `MARKET`, segments.json `dates`, city.json `datedAfterpass`, city-page.mjs |
| Room above an accented capital in the verdict headline ("JUSQU’À", "MÅN") on a page in another language than English | city-page.mjs |
| Request a city's names for France, its départements and regions; app events from France (FR) | api/_live-cities.js, api/client-error.js |

Still open: the readable pages in French (the owner's decision 6 of 16 December): /<id>/about and the street pages are English.

## Built with Brussels (public 15 December 2026)

| Need | Done in |
|---|---|
| A page in three languages, French, Belgium's Dutch and English: the kept choice, else the browser's first language (Dutch or English), else French; the ⓘ menu offers the other two | city-page.mjs `threeLangs` (the head script, `langItems`), scripts/check-city.mjs |
| Brussels's French on France's, Belgian words only where its signs differ ("riverains", "redevance forfaitaire", Belgium's holidays) | scripts/cities/brussels-words.mjs (the city's phrases), configs.mjs (`dialect: 'fr-FR'` for fr-BE) |
| A Dutch page saves `lang: 'nl'` (Amsterdam's, Den Haag's and Gent's had saved none, so their pushes came in English), and a Belgian city's Dutch pushes take Belgium's words by its region | city-page.mjs, lib/notify-core.js, lib/cities.js |
| A longest stay of hours and a half on the paid card ("4½ hours max") | city-page.mjs, scripts/check-city.mjs |
| A paid side's rules cut where its price changes (Schaerbeek's red streets turn green at 6 PM) | scripts/cities/brussels.mjs `sideRules` |
| Request a city's names: Bruxelles, Brussel, the Brussels-Capital Region in its three languages | api/_live-cities.js |

Still open: the readable pages in French and Dutch (English, as France's), the blue (disc) zones, and the readable pages' Dutch
layer for a city in French and Dutch (city-pages.mjs `dutchLayer` leaves Brussels's out, so they stay English rather than Dutch for
everyone).

## Built with Florence (public 15 December 2026)

| Need | Done in |
|---|---|
| Italian for the map, the readable pages and the pushes, in the words of Florence's signs, the Comune and Alia | lib/i18n-it.js, city-page.mjs, city-pages.mjs `italianOf`, lib/notify-core.js `COPY_IT` |
| A weekday on odd or even calendar dates ("venerdì dispari"), as listed dates | scripts/cities/florence.mjs `parityDates`, city-hoods.mjs |
| Holidays by the sign: the working days symbol stops a ban on a weekday of the month, the odd and even and Sunday bans hold | florence.mjs (flag 1) |
| An address with its number after the street ("Via Guelfa 20"), and where no block has house numbers the street instead of a guessed block | city-page.mjs `numberLast`, `addrMatch` |
| Italy on /cities' Europe picture, Request a city's names (Firenze, Toscana, Italia) and app events from Italy | hub-map.mjs, api/_live-cities.js, api/client-error.js |

Still open: a native reader's pass over the Italian, paid parking (the ZCS zones are open data) and Alia's yearly holiday notices.

## Built with Lisbon (public 15 December 2026)

| Need | Done in |
|---|---|
| Portuguese, page, readable pages and pushes, in dialects a city picks with city.json `languages: ['pt-PT', 'en']` (Brazil's 'pt-BR' a start): the third person, "estacionamento", "Só residentes", "coima", "9h–19h", "0,85 €/hora" | lib/i18n-pt.js (EXACT, RULES, BR), lib/notify-core.js (COPY_PT by dialect, PT_DIALECTS), api/_spot.js, api/send-notifications.js, api/test-notification.js, city-page.mjs, city-pages.mjs `portugueseOf`, configs.mjs |
| check-city's Portugal check | scripts/check-city.mjs |
| A paid card's zone by the City's number and tariff ("Tarifa verde · zona 007"), a daily ticket zone's price | segments.json `paid`, lib/i18n-pt.js |
| A side drawn only along its city's lines where they cover part of its block, the block cut into pieces (`<block>.1`, `.2`) | scripts/cities/lisbon.mjs `sideSpans`, `cutsOf` |
| Portugal on /cities' Europe picture, Request a city's names (Lisboa, Lissabon, by Portugal) and app events from Portugal | hub-map.mjs, api/_live-cities.js, api/client-error.js |

Still open: a native reader's pass over the Portuguese, the curbs paid by day and residents' at night (the "paid, then residents
only" view), loading bays with their lines from EMEL, and a lone side drawn on its curb rather than the centerline.

## Built with Copenhagen (public 15 December 2026)

| Need | Done in |
|---|---|
| Danish for the map, the readable pages and the pushes, in the words of Copenhagen's signs and the Kommune; kroner after the amount | lib/i18n-da.js, city-page.mjs, city-pages.mjs `danishOf`, lib/notify-core.js `COPY_DA`, `BAN_COPY_DA`, `fineIn` |
| A paid side charged around the clock says so ("Paid parking / Any time", "Daily, all day"), on a city whose paid sides all are | city-page.mjs (data-gated: Amsterdam's page unchanged) |
| The hours of a Danish sign: plain Monday to Friday, "(8-17)" Saturday, red ("søndag") Sundays and holidays, which come back on each holiday | scripts/cities/copenhagen.mjs `parseRestriction`, `rulesOf` |
| Street centerlines drawn for labels (they stop 10 m short of a junction) cut into blocks | scripts/cities/copenhagen.mjs `streetSegments` |
| An address with the number last ("Istedgade 20"); neighbourhood slugs with æ and ø spelled out | city-page.mjs, city-hoods.mjs `slugOf` |
| Request a city's names (København, Kopenhagen, by Denmark or the Capital Region) and app events from Denmark | api/_live-cities.js, api/client-error.js |

Still open: the 3 hour zones (a time limit kind, decision 12) and a native reader's pass over the Danish.

## Built with Malmö (public 15 December 2026)

| Need | Done in |
|---|---|
| A ban once a month on a date, weekends and holidays included: rules on listed dates, one list per day of the month ("d24"), each list from the build month's 1st (a list starting later read as off season) | scripts/cities/malmo.mjs `monthDates`, `tupleOf` |
| A side's own day where the order's words give the two sides different dates and the City's field one (Bennets väg) | scripts/cities/malmo.mjs `sideDays` |
| The street pages in the signs' words: "8 AM to 12 PM on the 24th of every month", "8–12 den 24:e varje månad" | city-hoods.mjs `monthDay`, lib/i18n-sv.js |
| A city's own word for its rule in Swedish (miljöparkering where Stockholm's say servicetid) on the map, the readable pages and the pushes, and a short card label ("Städning") | city.json `words_sv.terms` and `fact`, lib/i18n-sv.js `setTerms`, city-page.mjs, city-pages.mjs, lib/notify-core.js `svTermed`, scripts/check-city.mjs |
| Request a city's names (Malmo, Malmø, Malmoe, by Sweden or Skåne) | api/_live-cities.js |

Still open: a native reader's pass over Malmö's words, its paid hours and residents' zones (not in the dataset), and the two slips in
the City's data to ask about (malmo.md, Open questions).

## Built with Geneva (public 15 December 2026)

| Need | Done in |
|---|---|
| Switzerland's French, a dialect over France's a city picks with city.json `languages: ['fr-CH', 'en']`: France's words, the clock as the Canton writes it ("8h–19h", "11h30"), no space before : ; ! ?, francs "CHF 2.80 l’heure", the stay as the signs give it ("90 minutes maximum"), the Blue Zone and its disc; France's and Québec's French unchanged (3,959 strings read the same before and after) | lib/i18n-fr.js (EXACT_CH, RULES_CH, TYPESET_CH), city-page.mjs, configs.mjs (pushes in France's French, `dialect: 'fr-FR'`) |
| The Blue Zone, a kind of its own (rule flag 512): Basel's, from build/basel (lib/city.js cherry-picked as is; city-page.mjs's edits and city-hoods.mjs's words ported), so whichever of the two launches second rebases onto it | lib/city.js, city-page.mjs, city-hoods.mjs |
| The share card's sign in its city's own color (city.json og.sign): the Blue Zone's cerulean, as on the map (owner pick 15 December, "Launch with blue") | og-city.mjs |
| A free side's own line under its facts (city.json `freeAfterpass`), where words.afterpass is a no parking side's | city-page.mjs |
| An address with its number after the street in Switzerland ("Rue de Lausanne 12"), as Spain, Italy and Denmark | city-page.mjs `numberLast` |
| check-city's Blue Zone side and Swiss French checks | scripts/check-city.mjs |
| Its data named as the Canton's, never the City's (city.json words.source, words.owner, agency), and the SITG's source line saying the map is made from its data, with the extraction date; the readable page counts and names the Blue Zone | scripts/cities/geneva.mjs, city-pages.mjs `kindsOf` |
| Switzerland on /cities' Europe picture, Request a city's names (Genève, Genf, Ginevra, by Switzerland or the canton) and app events from Switzerland | hub-map.mjs, api/_live-cities.js, api/client-error.js |

Still open: the free white zones with a disc limit around the clock (664 sides: a time limit at any hour, a view the page lacks), the
paid hours read on a meter, and a native reader's pass over the Swiss French.

## What each city still needs

Estimates are working time with tests, before review.

### Language (before any of them is public)

| Need | Where | Who | Estimate |
|---|---|---|---|
| Spanish of Spain. The Spanish layer and pushes are Buenos Aires Spanish: voseo ("Tocá", "Podés", "Mové el auto"), "auto", "estacionar", "cuadra", "mano", "Medido". Spain: tú, "coche", "aparcar", "calle" or "tramo", "acera", "zona azul / verde / ORA / SER". A dialect table over the same EXACT, RULES and COPY_ES keys, chosen by city.json (`languages: ['es-ES']`), then a native read | `lib/i18n-es.js:6`, `:41` (EXACT), `:136`; `lib/notify-core.js:231` (COPY_ES) | Barcelona, Madrid, Valencia | 1.5 days |
| French of France. The French layer and pushes are Québec French: "auto", "stationné", "bordure", "balai", no space before "?" ("Nouveau?"). France: "voiture", "garé", "trottoir", a narrow no-break space before ? ! : ; | `lib/i18n-fr.js:1`, `:41`; `lib/notify-core.js:145` (COPY_FR) | Paris, Rennes, Strasbourg | 1 day |
| British English: dates day first (see dates), "kerb" in the words (the name CURB stays), "street" where the page says "block", a Penalty Charge Notice for a ticket | an en-GB layer on the i18n machinery, `lib/i18n-fr.js` as the model | Camden | 1 day |
| Swedish: built (lib/i18n-sv.js, COPY_SV in lib/notify-core.js, the readable pages through the same layer as they render), the French pages' switch and rule; a native read after launch | `lib/i18n-sv.js`, `scripts/cities/city-pages.mjs` swedishOf | Stockholm, Malmö | done, read pending |
| Catalan and Valencian are co-official: the data's names (zones, streets) stay as the City writes them; a Catalan page is a separate decision | city.json words_es | Barcelona, Valencia | decision |
| The readable pages (/<id>/about, /<id>/n, /cities) are English only, as Montréal's are. Spanish or French versions need a words table per language, `lang` and hreflang | `scripts/cities/city-pages.mjs:308` (aboutPage), `:617` (hubPage), `scripts/cities/city-hoods.mjs` | the six in Spanish or French | 2 days, decision first |
| check-city.mjs checks a French page only, with Québec words; no Spanish check | `scripts/check-city.mjs:216` | all but Camden | 1 hour |

### Money

| Need | Where | Who | Estimate |
|---|---|---|---|
| Write `fine` the English way, sign first ("€100", "£80"), like "$72": every reader now handles it (built). A discount or a range goes in `fineNote` | `docs/multi-city/city-build.md` | all | 0 |
| Rates and maximum stays. No field holds them: a paid side shows its hours only. Madrid's SER rates change by zone and by the car's environmental label; Barcelona's by zone. A `rate` and `maxStay` on paid rules (or city.json `paidFacts`, Mar del Plata's way), shown on the card; the page's words and the i18n MONEY rule already read "€2.50 an hour" | `index.html:1654` (paidHours) | all seven | 1 day, design pick first |
| A paid card's head says "Mon to Sat", Buenos Aires's days, for every city: read it from the side's rules | `index.html:1647` (KIND.paid) | the same | 2 hours |
| France: unpaid parking is a forfait post-stationnement (FPS) set by each city, not a fine; its words on the card and in the pushes | `lib/i18n-fr.js`, city.json fineNote | Paris, Rennes, Strasbourg | 1 hour |
| JSON-LD says the free app costs 0 USD; EUR or GBP on European pages | `scripts/cities/city-page.mjs:123`, `index.html:13` | all | 10 minutes |

### Dates, times and numbers

| Need | Where | Who | Estimate |
|---|---|---|---|
| English dates are month first ("Tue 12/8"): in London that reads 12 August. The Spanish and French layers already turn them day first; British English needs the same (part of the en-GB layer) or a date order in the time core | `lib/sweep-core.js:82`, `:89`; `index.html:3087`, `:3163`, `:3731`; `lib/notify-core.js:591` | Camden | in the en-GB day |
| Hours: the Spanish and French layers write the 24 hour clock; British English can keep "8:30 AM" (UK signs say "8.30am") | `lib/sweep-core.js:47` (fmtHour) | none | 0 |
| The about pages' dates are American ("Dec 14, 2026") | `scripts/cities/city-pages.mjs:34` | with the readable pages | 15 minutes |
| check-city.mjs takes 18:00 UTC as midday in every city ("UTC-3 to UTC-10"); in Europe it is evening. Only for a city with `extended` | `scripts/check-city.mjs:115` | none yet | 15 minutes |
| The share card writes times "9 A.M." in English | `scripts/cities/og-city.mjs:23` | the Spanish and French cities, if their card goes local | 30 minutes |

### Time zones and holidays

| Need | Where | Who | Estimate |
|---|---|---|---|
| Time zones: the core reads any IANA zone (Europe/Madrid, Europe/London, Europe/Paris); the one bug found is fixed (built) | `lib/sweep-core.js:132` | all | 0 |
| Holiday tables in city.json, the same shape: Spain's national, regional and the City's two local days (paid zones there are usually free on Sundays and holidays); England's bank holidays (GOV.UK publishes them as JSON under OGL); France's jours fériés, plus Good Friday and 26 December in Alsace-Moselle (Strasbourg). Check each City's own rule for what a holiday stops (`holidayRule`, flags) | city.json holidays, `lib/city.js:169` | all | 1 to 2 hours a city |

### Words that are American

| Need | Where | Who | Estimate |
|---|---|---|---|
| The owner word: the about pages say "the City's holidays", "the County's" or "the Borough's" from the agency's name; "London Borough of Camden" reads "City". Camden's is "the Council": a city.json `words.owner` (city.json `words.source` already covers "open data" elsewhere) | `scripts/cities/city-pages.mjs:314`, `scripts/cities/public.mjs:95` | Camden | 30 minutes |
| House number parity: odd and even sides are assumed when a block has `o`. Some UK streets are numbered up one side and down the other: leave `o` out there | `lib/city.js:244` | Camden | 0, in the build |
| Street words: the search shortens English ones (Street, Avenue). Spanish, Catalan and French ones and their articles: Calle / C/, Avenida / Av. / Avda., Paseo / Pº, Plaza / Pl.; Carrer / C., Avinguda, Passeig / Pg., Plaça; Rue, Boulevard / Bd, Place, Quai; "de", "del", "de la", "d'" left out as people type | `lib/city.js:86` (SHORT) | the Spanish and French cities | 3 hours |
| Addresses: the search reads the number first ("214 Steiner St"); Spain writes it after the street ("Calle de Alcalá, 45", "Mallorca 401"). Accept both | `scripts/cities/city-page.mjs:405`, `:424`, `:108` (the hint) | Barcelona, Madrid, Valencia | 2 hours |

### Generators, checks and the site

| Need | Where | Who | Estimate |
|---|---|---|---|
| Request a city answers "already on CURB" by name and US state or Canadian province: "Barcelona, Spain" works only if the city's `region` is "Spain"; "España", "Catalunya", "UK", "England" don't. Country names and short forms per European country | `api/_live-cities.js:24`, `:29`, `:104` | all | 1 hour |
| Client error reports from outside the US and Canada are dropped as a scraper's: a European map's load failures would never reach the owner. Add each public European city's country | `api/client-error.js:74` | all | 15 minutes |
| "46 cities in the US and Canada" on the About page, llms.txt and the store listing | `about.html:13`, `:20`, `:365`, `:640`; `scripts/build-llms.mjs:33` | the first city | 30 minutes, the owner's words |
| A city's region outside the US and Canada is its country ("Spain", "United Kingdom", "France"), as Argentina's: /cities groups Europe's cards by it | city.json region | all | 0 |
| No "soon" pins for Europe unless the owner asks | `scripts/cities/public.mjs:46` (IN_PROGRESS) | none | 0 |

### Licenses

| Need | Where | Who | Estimate |
|---|---|---|---|
| Attribution: CC BY 4.0 (Barcelona, Valencia, Madrid), Licence Ouverte (Strasbourg) and OGL v3 (Camden: "Contains public sector information licensed under the Open Government Licence v3.0.") each want a credit line: city.json `credit` and `creditUrl`, as Toronto's OGL credit | `scripts/cities/city-page.mjs:139` | all | 15 minutes a city |
| Share-alike (ODbL: Paris, Rennes): data/<id>/segments.json is then a derived database, offered under ODbL. Mark it: `_meta.license` in segments.json naming ODbL 1.0 and the source, `license` on the source in city.json (the about page lists it), and a check in launch.test.mjs that a city with a share-alike source carries the mark. Question for the owner: Duluth and Rochester already settle odd and even sides with OpenStreetMap (ODbL) and carry no mark in segments.json | data/<id>/, `scripts/cities/launch.test.mjs` | Paris, Rennes | 1 hour |

## Suggested order

1. The dialect layers and the date order (es-ES, fr-FR, en-GB): every city waits on its language.
2. Rates and the paid card's head, with the owner's design pick: every queued city is mostly paid or permit parking.
3. Per city: holidays, credit, license marks, owner word, then the build (docs/multi-city/city-build.md).
4. With the first public city: Request a city's countries, the client error countries, the About page and llms.txt.
