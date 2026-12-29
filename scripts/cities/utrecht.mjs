#!/usr/bin/env node
// Utrecht for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/utrecht.md), in Dutch (lib/i18n-nl.js).
//
// The City publishes no parking bays with their rules: its open data (data.utrecht.nl, its GeoServer, CC0) has only special bays
// (disabled, loading, car sharing, charging: no hours), parking meters and the BGT. So this build is a zone fill
// (scripts/cities/dutch-zones.mjs):
//   1. RDW's Open Data Parkeren (area manager 344, public domain, CC0): the paid areas (usage BETAALDP), their outlines, hours and prices,
//      its day and evening cards left out (products, not hours).
//   2. Rijkswaterstaat's Wegkenmerkendatabase parkeervlakken (CC0): where a street has parking along it, by side, from the BGT.
//   3. The national road file (NWB Wegen, CC0) for the streets, and CBS's neighbourhoods (CC0) for the welcome card and street pages.
// Each side with parking takes the hours and price of the area it lies in, and the card names its zone (A1, A2 or BC, the tariff groups
// of the Verordening parkeerbelastingen). Holidays are ordinary days: "Er is geen uitzondering meer voor betaald parkeren op feestdagen."
//
// Run: node scripts/cities/utrecht.mjs [--refresh] [--as-of 2027-01-01]   (inputs cached in private/cache/utrecht/)
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runCity, CC0, RDW_PAGE, WKD_PAGE, CBS_PAGE } from './dutch-zones.mjs';
import { holidaysNL } from './dutch-curbs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const PAGES = {
  // Verordening parkeerbelastingen gemeente Utrecht 2027 (in force 1 January 2027): the zones and their prices, art. 11 the parking ticket
  ordinance2027: 'https://zoek.officielebekendmakingen.nl/gmb-2026-537252.html',
  // the change of the Aanwijzingsbesluit parkeerapparatuurplaatsen from 1 January 2027: zones A1 and A2 paid on Sunday 9 to 23
  hours2027: 'https://zoek.officielebekendmakingen.nl/gmb-2026-558915.html',
  city: 'https://www.utrecht.nl/wonen-en-leven/parkeren/bezoeker/betaald-parkeren',   // "Er is geen uitzondering meer voor betaald parkeren op feestdagen."
  // Inrichtingsplan markten gemeente Utrecht (gmb-2024-484501), art. 1: the weekly markets, their days and hours; utrecht.nl/markten
  marketRules: 'https://zoek.officielebekendmakingen.nl/gmb-2024-484501.html',
  markets: 'https://www.utrecht.nl/wonen-en-leven/vrije-tijd/markten/',
  nwb: 'https://www.pdok.nl/introductie/-/article/nationaal-wegen-bestand-nwb-',
};

// The weekly markets (PAGES.marketRules art. 1, read 29 December 2026; each market's square or street from PAGES.markets, placed with
// PDOK's Locatieserver; the Oudegracht flower market's stretch by the Bakkerbrug). A side on a market's stretch is left out
// (dutch-zones.mjs marketOf): parking is banned there around the market, hours the register prices as paid. Breedstraat's sign: no
// parking Friday 7 PM to Saturday 4 PM, towing (Street View, docs/multi-city/utrecht.md U2). `streets` are the national road file's
// names; `within` metres of `at` ([lon, lat]).
export const MARKETS = [
  { name: 'Vredenburg', when: 'Wednesday 9:00-17:00, Friday 9:00-17:00 (with the Boerenmarkt), Saturday 8:00-17:00; Sunday 11:00-17:00 once a month', streets: ['Vredenburg'], at: [5.11361, 52.09290], within: 150 },
  { name: 'Breedstraat (Lapjesmarkt)', when: 'Saturday 8:00-13:00; its sign bans parking Friday 19:00 to Saturday 16:00', streets: ['Breedstraat'], at: [5.11996, 52.09522], within: 150 },
  { name: 'Janskerkhof (flowers)', when: 'Saturday 8:00-17:00', streets: ['Janskerkhof'], at: [5.12187, 52.09319], within: 150 },
  { name: 'Oudegracht (flowers)', when: 'Saturday 8:00-17:00', streets: ['Oudegracht'], at: [5.11720, 52.09177], within: 150 },
  { name: 'Hoograven (Smaragdplein)', when: 'Tuesday 9:00-14:00', streets: ['Smaragdplein'], at: [5.12443, 52.07268], within: 150 },
  { name: 'Ondiep (Plantage)', when: 'Wednesday 9:00-13:00', streets: ['Plantage'], at: [5.09958, 52.10257], within: 150 },
  { name: 'Overvecht (Zamenhofdreef)', when: 'Thursday 9:00-13:00', streets: ['Zamenhofdreef'], at: [5.11325, 52.11367], within: 150 },
  { name: 'Kanaleneiland (Van Starkenborghhof)', when: 'Friday 9:00-13:00', streets: ['Van Starkenborghhof'], at: [5.09338, 52.07450], within: 150 },
  { name: 'Vleuten (Hindersteinlaan)', when: 'Tuesday 12:00-17:00', streets: ['Hindersteinlaan'], at: [5.01771, 52.10512], within: 150 },
  { name: 'Parkwijk (Verlengde Houtrakgracht)', when: 'Friday 9:00-16:00', streets: ['Verlengde Houtrakgracht'], at: [5.05368, 52.08762], within: 150 },
  { name: 'Leidsche Rijn Centrum (Brusselplein)', when: 'Thursday 9:00-18:00', streets: ['Brusselplein'], at: [5.06432, 52.09801], within: 150 },
];
// The tariff groups (RDW fare codes) are the Verordening's zones: A1 the city centre, A2 around it, BC further out
export const ZONES = { TAR01: 'Zone A1', TAR02: 'Zone A2', TAR03: 'Zone BC' };
/** The paid card's zone for a side: the one its paid areas' fares name, when they name one. */
export const zoneOf = (ps) => { const z = new Set(ps.flatMap((p) => p.fares.map((f) => ZONES[f] || ''))); return z.size === 1 ? [...z][0] : ''; };
// The Dutch public holidays (scripts/cities/dutch-curbs.mjs), for the report: every paid rule runs on them (flag 1), and city.json lists
// none, as Den Haag's, so the pages say the City names no holidays for parking
export const HOLIDAYS = { ...holidaysNL(2026), ...holidaysNL(2027) };

export function cityJson({ bounds, neighborhoods, fetched }) {
  return {
    id: 'utrecht', name: 'Utrecht', region: 'Netherlands', tz: 'Europe/Amsterdam',
    center: [52.0907, 5.1186], zoom: 15, bounds,   // the city centre by the Neude: zone A1, 7 AM to 1 AM
    languages: ['nl', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    holidays: {}, holidaysSource: PAGES.city, holidayRule: 'all',
    // not paying: the parking ticket (naheffingsaanslag), the Verordening 2027 art. 11
    fine: '€78.41', tow: 'no', fineSource: PAGES.ordinance2027,
    fineNote: 'Not paying, or parking longer than you paid for: a parking ticket (naheffingsaanslag) of €78.41 plus the parking tax for the time you parked. Loading, permit holders\' and disabled bays aren\'t on this map: their signs apply, and a car without the right to park there gets a traffic fine and can be towed',
    agency: 'Gemeente Utrecht, Parkeren', scheduleUrl: PAGES.ordinance2027,
    kinds: true,
    currency: 'EUR',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    covers: ['Paid parking zones'],
    cardNote: 'The City\'s paid parking zones A1, A2 and BC: hours and prices on streets with parking along them',
    sources: [
      { name: 'Open Data Parkeren: the paid areas, their hours and prices (RDW)', url: RDW_PAGE, license: 'Public domain (CC0 1.0)', licenseUrl: CC0, fetched: fetched.rdw },
      { name: 'Wegkenmerkendatabase: parkeervlakken, where streets have parking (Rijkswaterstaat)', url: WKD_PAGE, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.wkd },
      { name: 'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', url: PAGES.nwb, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.nwb },
      { name: 'Wijken en Buurten 2025: neighbourhoods (CBS, via PDOK)', url: CBS_PAGE, license: 'CC0 1.0', licenseUrl: CC0, fetched: fetched.cbs },
      { name: 'Verordening parkeerbelastingen gemeente Utrecht 2027 (the zones, their prices, the parking ticket)', url: PAGES.ordinance2027, license: 'Official publication', fetched: '2026-12-18' },
      { name: 'Aanwijzingsbesluit parkeerapparatuurplaatsen, change of 1 January 2027 (Sunday hours in zones A1 and A2)', url: PAGES.hours2027, license: 'Official publication', fetched: '2026-12-18' },
      { name: 'Inrichtingsplan markten gemeente Utrecht (the weekly markets, whose stretches are left out)', url: PAGES.marketRules, license: 'Official publication', fetched: '2026-12-29' },
    ],
    credit: 'Parking data: RDW and Rijkswaterstaat (CC0). Streets: NWB, Rijkswaterstaat (CC0).',
    creditUrl: RDW_PAGE,
    paidNote: 'Pay with a parking app or at the parking meter, with your licence plate',
    paidAfterpass: 'Not paying: a parking ticket (naheffingsaanslag) of €78.41 plus the parking tax for the time parked.',
    words: {
      title: 'Utrecht Parking Map: Paid Zones, Hours and Prices | CURB',
      what: 'parking rules', tagline: 'the paid parking hours and prices of its streets',
      owner: 'City',
      source: 'the national parking register (RDW) and Rijkswaterstaat\'s road data',
      rule: 'Utrecht\'s paid parking zones charge in their hours: the city centre (zone A1) Monday to Saturday 7 AM to 1 AM and Sunday 9 AM to 11 PM, around it (zone A2) every day 9 AM to 11 PM, and further out (zone BC) each area at its own hours, some only on weekday mornings. In 2027 an hour costs €8.30 in A1, €7.19 in A2 and €5.53 in BC.',
      afterpass: 'Loading, permit holders\' and disabled bays aren\'t on this map: their signs apply, and a car without the right to park there gets a traffic fine and can be towed.',
      dataNotes: 'CURB\'s Utrecht covers the City\'s paid parking zones. Each area\'s hours and prices come from the national parking register (RDW), which the parking apps charge by; where a street has parking along it comes from Rijkswaterstaat\'s road data (the parking surfaces of the national topography). Each side with parking shows the hours and price of the area it lies in. Loading, permit holders\', disabled and car sharing bays aren\'t in these data, so they aren\'t drawn, and nor is the stretch of a weekly market, where parking is banned around the market. A street the map leaves blank is not in the data, not free.',
      faq: [['What does CURB cover in Utrecht?', 'The City\'s paid parking zones, on the streets with parking along them: where and when you pay and what an hour costs, from the national parking register the parking apps charge by. Loading, permit holders\', disabled and car sharing bays aren\'t in the data, so they aren\'t drawn: read the signs there. A kerb outside the paid zones stays blank.']],
      alerts: 'Alerts and calendar reminders run on Utrecht time. Paid sides have none: tap your side for its hours and price.',
      holidays: 'Utrecht has no holiday exception: on public holidays you pay as on any other day of the week. CURB\'s colors already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in Dutch: zone A2's hours from 2027, every day 9 to 23
    og: { h1: 'Weet waar je<br>kunt parkeren<br>in Utrecht', h1Size: 62, sub: 'Betaald parkeren per straatkant: de tijden en het tarief van elke zone.',
      from: 'met data van RDW en Rijkswaterstaat', no: 'BETAALD<br>PARKEREN', days: 'MA T/M ZO', time: '9 <span class="to">–</span> 23 <small>UUR</small>', tow: '',
      plate: 'Betaald <em>tot 23:00</em>' },
    words_nl: {
      tagline: 'de tijden en tarieven van betaald parkeren', source: 'de open data van RDW en Rijkswaterstaat',   // the Dutch copy's description and heading (city-page.mjs)
      rule: 'De betaalzones van Utrecht rekenen in hun tijden: de binnenstad (zone A1) maandag tot en met zaterdag van 7.00 tot 1.00 uur en zondag van 9.00 tot 23.00 uur, de wijken eromheen (zone A2) elke dag van 9.00 tot 23.00 uur, en verder weg (zone BC) elk gebied op eigen tijden, soms alleen op doordeweekse ochtenden. In 2027 kost een uur € 8,30 in A1, € 7,19 in A2 en € 5,53 in BC.',
      afterpass: 'Laad- en losplaatsen, plekken voor vergunninghouders en gehandicaptenparkeerplaatsen staan niet op deze kaart: daar geldt het bord, en een auto zonder recht om daar te staan krijgt een verkeersboete en kan worden weggesleept.',
      credit: 'Parkeerdata: RDW en Rijkswaterstaat (CC0). Straten: NWB, Rijkswaterstaat (CC0).',
      dataNotes: 'CURB toont in Utrecht de betaalzones van de gemeente. De tijden en tarieven van elk gebied komen uit het Nationaal Parkeerregister (RDW), waarmee de parkeerapps rekenen; waar een straat parkeerplaatsen heeft, komt uit de wegdata van Rijkswaterstaat (de parkeervlakken van de landelijke topografie). Elke kant met parkeerplaatsen toont de tijden en het tarief van het gebied waarin hij ligt. Laad- en losplaatsen, plekken voor vergunninghouders, gehandicaptenparkeerplaatsen en deelautoplekken zitten niet in deze data en staan dus niet op de kaart, en de straat van een weekmarkt ook niet: rond de markt geldt daar een parkeerverbod. Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
      alerts: 'Meldingen en agenda-herinneringen volgen de Utrechtse tijd. Betaalde kanten krijgen er geen: tik op je kant voor de tijden en het tarief.',
      faq: [['Wat laat CURB zien in Utrecht?', 'De betaalzones van de gemeente, in de straten met parkeerplaatsen langs de stoep: waar en wanneer je betaalt en wat een uur kost, uit het Nationaal Parkeerregister waarmee de parkeerapps rekenen. Laad- en losplaatsen, plekken voor vergunninghouders, gehandicaptenparkeerplaatsen en deelautoplekken zitten niet in de data en staan dus niet op de kaart: kijk daar naar de borden. Een stoep buiten de betaalzones blijft leeg.']],
      paidNote: 'Betaal met een parkeerapp of bij de parkeerautomaat, met je kenteken',
      paidAfterpass: 'Niet betaald: een naheffingsaanslag (parkeerbon) van € 78,41 plus de parkeerbelasting voor de tijd dat je er stond.',
      holidays: 'Utrecht kent geen uitzondering voor feestdagen: op feestdagen betaal je zoals op elke andere dag van de week. De kleuren van CURB houden er al rekening mee.',
      fineNote: 'Niet betalen, of langer parkeren dan je betaald hebt: een naheffingsaanslag (parkeerbon) van € 78,41 plus de parkeerbelasting voor de tijd dat je er stond. Laad- en losplaatsen, plekken voor vergunninghouders en gehandicaptenparkeerplaatsen staan niet op deze kaart: daar geldt het bord, en een auto zonder recht om daar te staan krijgt een verkeersboete en kan worden weggesleept',
      agency: 'Gemeente Utrecht, Parkeren',
      hood: 'buurt',   // its neighbourhoods are CBS's buurten
      // the sources' names, in the order of `sources`
      sources: ['Open Data Parkeren: de betaalgebieden, hun tijden en tarieven (RDW)', 'Wegkenmerkendatabase: parkeervlakken, waar straten parkeerplaatsen hebben (Rijkswaterstaat)',
        'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', 'Wijken en Buurten 2025: de buurten (CBS, via PDOK)',
        'Verordening parkeerbelastingen gemeente Utrecht 2027 (de zones, hun tarieven, de naheffingsaanslag)', 'Aanwijzingsbesluit parkeerapparatuurplaatsen, wijziging per 1 januari 2027 (zondagtijden in zone A1 en A2)',
        'Inrichtingsplan markten gemeente Utrecht (de weekmarkten, waarvan de straten zijn weggelaten)'],
    },
  };
}

export const CONFIG = {
  id: 'utrecht', gme: 'Utrecht', am: '344', lat: 52.09, lon: 5.12, runOnHolidays: true, zoneOf, cityJson, markets: MARKETS, marketsSources: [PAGES.marketRules, PAGES.markets],
  report: ({ rdw }) => ({ holidays: { kept: {}, publicHolidays: HOLIDAYS, source: PAGES.city, rule: 'No holiday exception: "Er is geen uitzondering meer voor betaald parkeren op feestdagen. Op feestdagen geldt het parkeertarief van de zone waar u parkeert." Every paid rule runs on the public holidays (flag 1), and city.json lists none, as Den Haag\'s.',
    rdwSpecialDays2026and2027: rdw.days.filter((d) => /^202[67]/.test(d.datespecialday)).length } }),
};

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) runCity(CONFIG, ROOT).catch((e) => { console.error(e); process.exit(1); });
