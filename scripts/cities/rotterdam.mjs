#!/usr/bin/env node
// Rotterdam for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/rotterdam.md), in Dutch (lib/i18n-nl.js).
//
// The City publishes no parking bays with their rules (its open data portal and PDOK have none; its own parking map, kaartlaag.rotterdam.nl,
// draws the same paid zones as the register, with no licence stated). So this build is a zone fill (scripts/cities/dutch-zones.mjs):
//   1. RDW's Open Data Parkeren (area manager 599, public domain, CC0): the paid areas (usage BETAALDP), their outlines, hours and prices.
//   2. Rijkswaterstaat's Wegkenmerkendatabase parkeervlakken (CC0): where a street has parking along it, by side, from the BGT.
//   3. The national road file (NWB Wegen, CC0) for the streets, and CBS's neighbourhoods (CC0) for the welcome card and street pages.
// Each side with parking takes the hours and price of the area it lies in. The holidays are the City's own list (below), read from its
// decrees, not the register's special days (which put Summer Carnival 2026 on 25 July, the decree on 26 July).
//
// Run: node scripts/cities/rotterdam.mjs [--refresh] [--as-of 2027-01-01]   (inputs cached in private/cache/rotterdam/)
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCity, introZone, introZonesNl, CC0, RDW_PAGE, WKD_PAGE, CBS_PAGE } from './dutch-zones.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PAGES = {
  // Nadere regels parkeerregulering en parkeerbelastingen 2027 (in force 1 January 2027): art. 20 the prices, art. 21 the holidays, the
  // annex every street's hours and price
  rules2027: 'https://zoek.officielebekendmakingen.nl/gmb-2026-567243.html',
  // Tarievenoverzicht straatparkeren Rotterdam 2026 (version of 1 December 2026), art. 7: the 2026 holidays
  tariffs2026: 'https://lokaleregelgeving.overheid.nl/CVDR749974',
  // Verordening parkeerregulering en parkeerbelastingen 2027, tariff table chapter 2: the parking ticket's costs
  ordinance2027: 'https://zoek.officielebekendmakingen.nl/gmb-2026-548635.html',
  city: 'https://www.rotterdam.nl/betaald-parkeren',
  // Marktreglement Rotterdam 2025 (gmb-2025-268851), art. 2: the weekly markets, their days and hours; rotterdam.nl/markten: where each is
  marketRules: 'https://zoek.officielebekendmakingen.nl/gmb-2025-268851.html',
  markets: 'https://www.rotterdam.nl/markten',
  nwb: 'https://www.pdok.nl/introductie/-/article/nationaal-wegen-bestand-nwb-',
};

// The weekly markets (PAGES.marketRules art. 2, read 29 December 2026; each market's square or street and address from PAGES.markets,
// placed with PDOK's Locatieserver). A side on a market's stretch is left out (dutch-zones.mjs marketOf): parking is banned there around
// the market, hours the register prices as paid. `streets` are the national road file's names; `within` metres of `at` ([lon, lat]).
export const MARKETS = [
  { name: 'Binnenrotte (Centrummarkt)', when: 'Tuesday 8:00-17:30, Friday 12:00-18:00, Saturday 8:00-17:00; Sunday 12:00-17:00 from 15 April to 30 September', streets: ['Binnenrotte'], at: [4.48465, 51.92271], within: 400 },
  { name: 'Eendrachtsplein', when: 'Tuesday 8:30-17:30', streets: ['Eendrachtsplein'], at: [4.47390, 51.91689], within: 150 },
  { name: 'Afrikaanderplein', when: 'Wednesday 8:00-17:30, Saturday 8:00-17:00', streets: ['Afrikaanderplein'], at: [4.50307, 51.90037], within: 200 },
  // the square's kerbs bear its neighbours' names; signs at its corners: no parking "op marktdagen donderdag en zaterdag van 5.00 tot 19.00"
  { name: 'Visserijplein', when: 'Thursday 8:00-17:30, Saturday 8:00-17:00; its signs ban parking 5:00 to 19:00 on both days', streets: ['Visserijplein'], at: [4.44152, 51.91162], within: 150,
    kerbs: ['n600226898 R', 'n600226932 R', 'n179272086 R'] },   // Gijsingstraat's north, Jan Kobellstraat's west, Grote Visserijstraat's east side
  { name: 'Noordplein', when: 'Saturday 7:00-19:00 (the City\'s page: the Oogstmarkt, 10:00-17:00)', streets: ['Noordplein'], at: [4.48393, 51.93013], within: 200 },
  { name: 'IJsselmonde (Herenwaard)', when: 'Thursday 8:00-17:30', streets: ['Herenwaard'], at: [4.54708, 51.88767], within: 200 },
  { name: 'Prins Alexander (Samuel Esmeijerplein)', when: 'Friday 8:00-17:30', streets: ['Samuel Esmeijerplein'], at: [4.54866, 51.94054], within: 150 },
  { name: 'Zuidwijk (Asterlo)', when: 'Friday 8:00-17:30', streets: ['Asterlo'], at: [4.48317, 51.87421], within: 150 },
  { name: 'Hoogvliet (Middenbaan)', when: 'Thursday 8:00-17:30', streets: ['Middenbaan-Noord', 'Middenbaan-Zuid'], at: [4.35379, 51.86548], within: 200 },
  { name: 'Ommoord (Hesseplaats)', when: 'Wednesday 8:00-17:30', streets: ['Hesseplaats'], at: [4.55363, 51.96266], within: 150 },
  { name: 'Schiebroek (Peppelweg)', when: 'Friday 8:00-17:30', streets: ['Peppelweg'], at: [4.47385, 51.95912], within: 150 },
  { name: 'Overschie (Duyvesteynstraat)', when: 'Friday 6:00-18:00 (the City\'s page: 8:00-16:00)', streets: ['Duyvesteynstraat'], at: [4.42744, 51.93257], within: 150 },
  { name: 'Hoek van Holland (Brinkplein)', when: 'Tuesday 5:00-17:00 (the City\'s page: 8:00-15:00)', streets: ['Brinkplein', 'Rietdijkstraat'], at: [4.12388, 51.97539], within: 200 },
  { name: 'Rozenburg (Raadhuisplein)', when: 'Wednesday 6:00-18:00 (the City\'s page: 9:00-15:30)', streets: ['Raadhuisplein'], at: [4.24948, 51.90546], within: 150 },
];

// The City's holidays (Tarievenoverzicht straatparkeren Rotterdam 2026 art. 7, Nadere regels 2027 art. 21): free ("geen
// parkeerbelasting verschuldigd") or charged as a Sunday ("de parkeerbelasting verschuldigd die op een zondag verschuldigd is"). In 2027
// only New Year's Day and Christmas Day are on the list, both as a Sunday; every other holiday is an ordinary day.
export const FREE = { '2026-01-01': "New Year's Day", '2026-04-05': 'Easter Sunday', '2026-05-24': 'Whit Sunday', '2026-12-25': 'Christmas Day' };
export const AS_SUNDAY = {
  '2026-02-17': 'Chinese New Year', '2026-03-04': 'Holi Phagwa', '2026-03-20': 'Eid al-Fitr', '2026-04-06': 'Easter Monday', '2026-04-27': "King's Day",
  '2026-05-05': 'Liberation Day', '2026-05-14': 'Ascension Day', '2026-05-18': 'Rotterdam Reconstruction Day', '2026-05-25': 'Whit Monday',
  '2026-05-27': 'Eid al-Adha', '2026-07-26': 'Summer Carnival', '2026-09-05': 'World Port Days', '2026-09-12': 'Rosh Hashanah', '2026-12-26': 'Boxing Day',
  '2027-01-01': "New Year's Day", '2027-12-25': 'Christmas Day',
};
export const HOLIDAYS = Object.fromEntries(Object.entries({ ...FREE, ...AS_SUNDAY }).sort());

// The register's special days against the City's list (report.json): FEEST GRAT free, FEEST ZOND as a Sunday
export function specialDaysCheck(days) {
  const rdw = {};
  for (const d of days) if (/^FEEST (GRAT|ZOND)$/.test(d.namespecialday) && /^202[67]/.test(d.datespecialday))
    rdw[`${d.datespecialday.slice(0, 4)}-${d.datespecialday.slice(4, 6)}-${d.datespecialday.slice(6, 8)}`] = /GRAT/.test(d.namespecialday) ? 'free' : 'sunday';
  const city = Object.fromEntries([...Object.keys(FREE).map((k) => [k, 'free']), ...Object.keys(AS_SUNDAY).map((k) => [k, 'sunday'])]);
  const keys = [...new Set([...Object.keys(rdw), ...Object.keys(city)])].sort();
  return { agree: keys.filter((k) => rdw[k] === city[k]).length, differ: keys.filter((k) => rdw[k] !== city[k]).map((k) => `${k}: the City ${city[k] || 'nothing'}, RDW ${rdw[k] || 'nothing'}`) };
}

export function cityJson({ bounds, neighborhoods, areas, fetched }) {
  return {
    id: 'rotterdam', name: 'Rotterdam', region: 'Netherlands', tz: 'Europe/Amsterdam',
    center: [51.9195, 4.4772], zoom: 15, bounds,   // the centre by the Witte de Withstraat: the dearest paid streets, until 1 AM on Friday and Saturday
    languages: ['nl', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    holidays: HOLIDAYS, holidaysSource: PAGES.city, holidayRule: 'all',
    // not paying: the parking ticket (naheffingsaanslag), the Verordening 2027's tariff table, chapter 2
    fine: '€84.30', tow: 'no', fineSource: PAGES.ordinance2027,
    fineNote: 'Not paying, or parking longer than you paid for: a parking ticket (naheffingsaanslag) of €84.30 plus an hour\'s parking tax at that street\'s rate. Loading, permit holders\' and disabled bays aren\'t on this map: their signs apply, and a car without the right to park there gets a traffic fine and can be towed',
    agency: 'Gemeente Rotterdam, Parkeren', scheduleUrl: PAGES.rules2027,
    kinds: true,
    currency: 'EUR',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    covers: ['Paid parking areas'],
    cardNote: 'The City\'s paid parking areas: hours and prices on streets with parking along them',
    sources: [
      { name: 'Open Data Parkeren: the paid areas, their hours and prices (RDW)', url: RDW_PAGE, license: 'Public domain (CC0 1.0)', licenseUrl: CC0, fetched: fetched.rdw },
      { name: 'Wegkenmerkendatabase: parkeervlakken, where streets have parking (Rijkswaterstaat)', url: WKD_PAGE, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.wkd },
      { name: 'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', url: PAGES.nwb, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.nwb },
      { name: 'Wijken en Buurten 2025: neighbourhoods (CBS, via PDOK)', url: CBS_PAGE, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.cbs },
      { name: 'Nadere regels parkeerregulering en parkeerbelastingen 2027 (prices, holidays, every street\'s hours)', url: PAGES.rules2027, license: 'Official publication', fetched: '2026-12-18' },
      { name: 'Tarievenoverzicht straatparkeren Rotterdam 2026 (the 2026 holidays)', url: PAGES.tariffs2026, license: 'Official publication', fetched: '2026-12-18' },
      { name: 'Verordening parkeerregulering en parkeerbelastingen 2027 (the parking ticket)', url: PAGES.ordinance2027, license: 'Official publication', fetched: '2026-12-18' },
      { name: 'Marktreglement Rotterdam 2025 (the weekly markets, whose stretches are left out)', url: PAGES.marketRules, license: 'Official publication', fetched: '2026-12-29' },
    ],
    credit: 'Parking data: RDW and Rijkswaterstaat (CC0). Streets: NWB, Rijkswaterstaat (CC0).',
    creditUrl: RDW_PAGE,
    paidNote: 'Pay with a parking app or at the parking meter, with your licence plate',
    paidAfterpass: 'Not paying: a parking ticket (naheffingsaanslag) of €84.30 plus an hour\'s parking tax.',
    words: {
      title: 'Rotterdam Parking Map: Paid Parking Hours and Prices | CURB',
      what: 'parking rules', tagline: 'the paid parking hours and prices of its streets',
      owner: 'City',
      source: 'the national parking register (RDW) and Rijkswaterstaat\'s road data',
      rule: 'Rotterdam\'s paid parking areas charge in their hours, usually Monday to Saturday 9 AM to 11 PM and Sunday noon to 11 PM, in the centre until 1 AM on Friday and Saturday nights. In 2027 an hour costs €7.32 in the centre, €5.08 in the ring around it and €3.04 elsewhere.',
      afterpass: 'Loading, permit holders\' and disabled bays aren\'t on this map: their signs apply, and a car without the right to park there gets a traffic fine and can be towed.',
      dataNotes: 'CURB\'s Rotterdam covers the City\'s paid parking areas. Each area\'s hours and prices come from the national parking register (RDW), which the parking apps charge by; where a street has parking along it comes from Rijkswaterstaat\'s road data (the parking surfaces of the national topography). Each side with parking shows the hours and price of the area it lies in. Loading, permit holders\', disabled and car sharing bays aren\'t in these data, so they aren\'t drawn, and nor is the stretch of a weekly market, where parking is banned around the market. A street the map leaves blank is not in the data, not free.',
      faq: [['What does CURB cover in Rotterdam?', 'The City\'s paid parking areas, on the streets with parking along them: where and when you pay and what an hour costs, from the national parking register the parking apps charge by. Loading, permit holders\', disabled and car sharing bays aren\'t in the data, so they aren\'t drawn: read the signs there. A kerb outside the paid areas stays blank.']],
      alerts: 'Alerts and calendar reminders run on Rotterdam time. Paid sides have none: tap your side for its hours and price.',
      holidays: 'Christmas Day 2026 is free. Boxing Day 2026 and, in 2027, New Year\'s Day and Christmas Day charge as a Sunday; every other holiday has the usual hours. CURB\'s colors already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in Dutch: most of the city's paid streets
    og: { h1: 'Weet waar je<br>kunt parkeren<br>in Rotterdam', h1Size: 62, sub: 'Betaald parkeren per straatkant: de tijden en het tarief van elk gebied.',
      from: 'met data van RDW en Rijkswaterstaat', no: 'BETAALD<br>PARKEREN', days: 'MA T/M ZA', time: '9 <span class="to">–</span> 23 <small>UUR</small>', tow: '',
      plate: 'Betaald <em>tot 23:00</em>' },
    words_nl: {
      tagline: 'de tijden en tarieven van betaald parkeren', source: 'de open data van RDW en Rijkswaterstaat',   // the Dutch copy's description and heading (city-page.mjs)
      rule: 'De betaalgebieden van Rotterdam rekenen in hun tijden, meestal maandag tot en met zaterdag van 9.00 tot 23.00 uur en zondag van 12.00 tot 23.00 uur, in het centrum op vrijdag- en zaterdagnacht tot 1.00 uur. In 2027 kost een uur € 7,32 in het centrum, € 5,08 in de ring eromheen en € 3,04 elders.',
      afterpass: 'Laad- en losplaatsen, plekken voor vergunninghouders en gehandicaptenparkeerplaatsen staan niet op deze kaart: daar geldt het bord, en een auto zonder recht om daar te staan krijgt een verkeersboete en kan worden weggesleept.',
      credit: 'Parkeerdata: RDW en Rijkswaterstaat (CC0). Straten: NWB, Rijkswaterstaat (CC0).',
      dataNotes: 'CURB toont in Rotterdam de betaalgebieden van de gemeente. De tijden en tarieven van elk gebied komen uit het Nationaal Parkeerregister (RDW), waarmee de parkeerapps rekenen; waar een straat parkeerplaatsen heeft, komt uit de wegdata van Rijkswaterstaat (de parkeervlakken van de landelijke topografie). Elke kant met parkeerplaatsen toont de tijden en het tarief van het gebied waarin hij ligt. Laad- en losplaatsen, plekken voor vergunninghouders, gehandicaptenparkeerplaatsen en deelautoplekken zitten niet in deze data en staan dus niet op de kaart, en de straat van een weekmarkt ook niet: rond de markt geldt daar een parkeerverbod. Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
      alerts: 'Meldingen en agenda-herinneringen volgen de Rotterdamse tijd. Betaalde kanten krijgen er geen: tik op je kant voor de tijden en het tarief.',
      faq: [['Wat laat CURB zien in Rotterdam?', 'De betaalgebieden van de gemeente, in de straten met parkeerplaatsen langs de stoep: waar en wanneer je betaalt en wat een uur kost, uit het Nationaal Parkeerregister waarmee de parkeerapps rekenen. Laad- en losplaatsen, plekken voor vergunninghouders, gehandicaptenparkeerplaatsen en deelautoplekken zitten niet in de data en staan dus niet op de kaart: kijk daar naar de borden. Een stoep buiten de betaalgebieden blijft leeg.']],
      paidNote: 'Betaal met een parkeerapp of bij de parkeerautomaat, met je kenteken',
      paidAfterpass: 'Niet betaald: een naheffingsaanslag (parkeerbon) van € 84,30 plus een uur parkeerbelasting.',
      holidays: 'Eerste kerstdag 2026 is gratis. Op tweede kerstdag 2026 en in 2027 op nieuwjaarsdag en eerste kerstdag geldt het zondagtarief; op alle andere feestdagen gelden de gewone tijden. De kleuren van CURB houden er al rekening mee.',
      fineNote: 'Niet betalen, of langer parkeren dan je betaald hebt: een naheffingsaanslag (parkeerbon) van € 84,30 plus een uur parkeerbelasting tegen het tarief van die straat. Laad- en losplaatsen, plekken voor vergunninghouders en gehandicaptenparkeerplaatsen staan niet op deze kaart: daar geldt het bord, en een auto zonder recht om daar te staan krijgt een verkeersboete en kan worden weggesleept',
      agency: 'Gemeente Rotterdam, Parkeren',
      hood: 'buurt',   // its neighbourhoods are CBS's buurten
      // the paid card's zone lines (Stop & Shop's first half hour)
      zones: introZonesNl(areas),
      // the sources' names, in the order of `sources`
      sources: ['Open Data Parkeren: de betaalgebieden, hun tijden en tarieven (RDW)', 'Wegkenmerkendatabase: parkeervlakken, waar straten parkeerplaatsen hebben (Rijkswaterstaat)',
        'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', 'Wijken en Buurten 2025: de buurten (CBS, via PDOK)',
        'Nadere regels parkeerregulering en parkeerbelastingen 2027 (tarieven, feestdagen, de tijden van elke straat)', 'Tarievenoverzicht straatparkeren Rotterdam 2026 (de feestdagen van 2026)',
        'Verordening parkeerregulering en parkeerbelastingen 2027 (de naheffingsaanslag)', 'Marktreglement Rotterdam 2025 (de weekmarkten, waarvan de straten zijn weggelaten)'],
    },
  };
}

export const CONFIG = {
  id: 'rotterdam', gme: 'Rotterdam', am: '599', lat: 51.92, lon: 4.48,
  sundays: Object.keys(AS_SUNDAY), zoneOf: introZone, cityJson, markets: MARKETS, marketsSources: [PAGES.marketRules, PAGES.markets],
  report: ({ rdw }) => ({ holidays: { kept: HOLIDAYS, free: Object.keys(FREE), asSunday: Object.keys(AS_SUNDAY), source: [PAGES.tariffs2026, PAGES.rules2027],
    rule: 'The City\'s decrees: on a free day (2026: 1 January, Easter Sunday, Whit Sunday, Christmas Day) no paid hours; on a day charged as a Sunday each paid side\'s Sunday hours, as rules on the listed dates (segments.json dates.sundays).',
    againstRdw: specialDaysCheck(rdw.days) } }),
};

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) runCity(CONFIG, ROOT).catch((e) => { console.error(e); process.exit(1); });
