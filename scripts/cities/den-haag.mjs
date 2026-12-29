#!/usr/bin/env node
// Den Haag (The Hague) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/den-haag.md), in Dutch (lib/i18n-nl.js).
//
// What the City publishes, and what this build reads (CC0, den-haag-opendata.opendatasoft.com, also on data.overheid.nl):
//   1. Parkeerplekken: 58,789 records of parking spots from the City's management system, each with its outline, its type
//      (Parkeergelegenheid: an ordinary spot; Laden en lossen; Parkeerverbod; Verbod stil te staan; Gehandicapte op kenteken;
//      Elektrische auto; Autodate; Arts; ...), the days it applies (maandag to zondag, Ja or Nee) and its hours (van, tot).
//      One spot is often several records, one per regime ("Elektrische auto" 10:00 to 22:00, "Parkeergelegenheid" the rest of
//      the day): the build joins them by outline. No street name: the street is the nearest one the spot lies along.
//   2. Parkeertariefgebieden: the paid areas (T01 to T50) with their outlines and the City's words for their hours and price.
//   3. RDW's Open Data Parkeren (CC0): the same areas' hours as the national parking register holds them (TIJDVAK), which the
//      parking apps charge by, and their prices (TARIEFDEEL).
// The streets are the national road file (NWB Wegen, Rijkswaterstaat, CC0). A side takes the rule of most of its spots' kerb,
// quarter hour by quarter hour (scripts/cities/dutch-curbs.mjs), for a car without a permit: paid in its area's hours (flag
// 128), no parking (loading, a spot for disabled drivers or electric cars, a no parking or no stopping spot: 32), free, never.
//
// Run: node scripts/cities/den-haag.mjs [--refresh] [--as-of YYYY-MM-DD]   (the register's hours and prices on that day; inputs cached in private/cache/den-haag/)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ST, FLAG, SLOTS, windowSlots, frame, ringOf, inPolygon, bboxOf, covered, cover, MIN_COVER, blocksOf, blockGrid, placeBays, sideWeek, rulesOf,
  pricedRules, priceTable, sidePrices,
  sideLabel, fetchJson, fetchText, fetchNwb, NWB_WFS, asOfArg, r6, r1, tally } from './dutch-curbs.mjs';
import { nwbSegments, hourly } from './amsterdam.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/den-haag/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/den-haag/';
const log = (...a) => console.error('[den-haag]', ...a);
const ODS = 'https://den-haag-opendata.opendatasoft.com/api/explore/v2.1/catalog/datasets/';
const RDW = (id) => `https://opendata.rdw.nl/resource/${id}.json?$limit=50000&$where=areamanagerid='518'`;
export const SOURCES = {
  spots: { name: 'Parkeerplekken Den Haag (Gemeente Den Haag)', url: ODS + 'parkeerplekken/exports/geojson', file: 'spots.geojson',
    page: 'https://data.overheid.nl/dataset/parkeerplekken', license: 'CC0 1.0' },
  tariffs: { name: 'Parkeertariefgebieden Den Haag (Gemeente Den Haag)', url: ODS + 'parkeertariefgebieden/exports/geojson', file: 'tariff-areas.geojson',
    page: 'https://data.overheid.nl/dataset/parkeertariefgebieden', license: 'CC0 1.0' },
  permits: { name: 'Parkeervergunninggebieden Den Haag (Gemeente Den Haag)', url: ODS + 'parkeervergunninggebieden/exports/geojson', file: 'permit-areas.geojson',
    page: 'https://data.overheid.nl/dataset/parkeervergunninggebieden', license: 'CC0 1.0' },
  nwb: { name: 'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', url: NWB_WFS, file: 'nwb.json', license: 'CC0 1.0',
    page: 'https://www.pdok.nl/introductie/-/article/nationaal-wegen-bestand-nwb-' },
  areas: { name: 'Open Data Parkeren: GEBIED REGELING (RDW)', url: RDW('qtex-qwd8'), file: 'rdw-area-regulations.json' },
  hours: { name: 'Open Data Parkeren: TIJDVAK (RDW)', url: RDW('ixf8-gtwq'), file: 'rdw-hours.json' },
  fares: { name: 'Open Data Parkeren: TARIEFDEEL (RDW)', url: RDW('534e-5vdg'), file: 'rdw-fares.json' },
  days: { name: 'Open Data Parkeren: SPECIALE DAG (RDW)', url: RDW('hpi4-mynq'), file: 'rdw-special-days.json', page: 'https://opendata.rdw.nl/d/hpi4-mynq' },
};
export const PAGES = {
  decree: 'https://zoek.officielebekendmakingen.nl/gmb-2025-575489.html',   // the 2026 decree: every street's hours, price and maximum stay
  ordinance: 'https://lokaleregelgeving.overheid.nl/CVDR668677',
  towing: 'https://www.denhaag.nl/nl/parkeren/wegslepen-voertuigen/',
  newYear: 'https://www.denhaag.nl/nl/veiligheid/betaald-parkeren-op-straat-tijdens-de-jaarwisseling/',
  fines: 'https://www2.om.nl/boetebase/',
};

// ---------- a spot's week ------------------------------------------------------------------------------------------

const DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
// "07:00", "7:00", "10.00", "2200" (the data's hours are typed by hand)
const mins = (t) => { const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(String(t || '').trim()); return m && +m[1] <= 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
/** A record's window: its days (Ja) and hours ("00:00" to "24:00": all day). null when it names no day or its hours can't be read. */
export function recordWindow(p) {
  const days = DAGEN.map((d, i) => (p[d] === 'Ja' ? i : -1)).filter((i) => i >= 0);
  const from = mins(p.van), to = mins(p.tot);
  if (!days.length || from == null || to == null || from === to) return null;
  return { days, from, to: to === 0 ? 1440 : to };
}
// What a type is for a car without a permit. Not curb parking at all (a driveway, private ground, a waste container's place, a
// kerb marking): left out of the kerb count.
export const USE = {
  Parkeergelegenheid: 'park',
  'Laden en lossen': 'no', Parkeerverbod: 'no', 'Verbod stil te staan': 'no', 'Gehandicapte op kenteken': 'no', 'Gehandicapte algemeen': 'no',
  'Elektrische auto': 'no', 'Oplaadpunt alleen autodate': 'no', Autodate: 'no', Arts: 'no', Verloskundige: 'no', Taxistandplaats: 'no',
  'Ambassade + internationale zaken': 'no', Ambassadeur: 'no', 'Internationale organisatie': 'no', 'Alleen voertuigen conform bord': 'no',
  Gereserveerd: 'no', 'K + R': 'no',
  'In/Uitrit': null, 'Eigen terrein': null, Orac: null, 'Doorgetrokken geleband': null, 'Onderbroken geleband': null, Parkeerverbodzone: null,
};
/**
 * A spot (its records, one per regime) → { slots, use, types } or { why } or null (not curb parking). An ordinary spot's hours are
 * its area's: paid in its paid hours (`paid`: the area's week of 0 free, 1 paid), free outside them; another type's hours are no
 * parking. Hours no record covers are ordinary parking (the general rule).
 */
export function spotWeek(records, paid, permit) {
  const types = [...new Set(records.map((p) => p.type_parkeerplek || ''))];
  if (types.every((t) => USE[t] === null)) return null;
  const unknown = types.filter((t) => !(t in USE));
  if (unknown.length) return { why: `type "${unknown.join(', ')}"` };
  const slots = new Uint8Array(SLOTS);
  // an ordinary spot: paid in its paid area's hours; in its permit area's other hours, permit holders only (a visitor can't pay
  // then: Bomenbuurt's permit runs Monday to Saturday 9 to 24, its paid parking 18 to 24); else free
  for (let i = 0; i < SLOTS; i++) slots[i] = paid && paid[i] ? ST.PAID : permit && permit[i] ? ST.PERMIT : ST.FREE;
  for (const p of records) {
    if (USE[p.type_parkeerplek] !== 'no') continue;
    const w = recordWindow(p);
    if (!w) return { why: `hours "${p.van} to ${p.tot}"` };
    for (const i of windowSlots(w)) slots[i] = ST.NO;
  }
  return { slots, use: types.filter((t) => USE[t]).sort().join(' + ') };
}
// how a spot lies: along the kerb (File), at a right angle (Haaks), angled (Visgraat)
const ORIENT = { File: 'along', Haaks: 'across', Visgraat: '' };

// ---------- the City's words for hours --------------------------------------------------------------------------------

const DAG = { zondag: 0, maandag: 1, dinsdag: 2, woensdag: 3, donderdag: 4, vrijdag: 5, zaterdag: 6 };
/**
 * The City's words for an area's hours → [{ days, from, to }] in minutes (to 1440 for midnight; a window into the next morning
 * ends past 1440, as windowSlots reads it), or null when they can't be read:
 *   "Maandag tot en met zaterdag van 9.00 - 24.00 uur, zondag van 13.00 - 24.00 uur",
 *   "Maandag, woensdag, vrijdag en zaterdag van 9.00 - 24.00 uur en dinsdag, donderdag en zondag van 18.00 - 24.00 uur",
 *   "vrijdag van 9.00 tot zaterdag 02.00 uur". Days run until the hours that follow them.
 */
export function parseDutchHours(text) {
  const s = String(text || '').toLowerCase().replace(/\(.*?\)/g, ' ').split(';')[0];
  const TOK = /(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)|(tot en met|t\/m)|van (\d{1,2})[.:](\d{2})\s*(?:-|tot)\s*(?:(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag) )?(\d{1,2})[.:](\d{2})/g;
  const out = [];
  let days = [], range = false, fresh = true;
  for (const m of s.matchAll(TOK)) {
    if (m[1]) {
      const d = DAG[m[1]];
      if (fresh) { days = []; fresh = false; }
      if (range && days.length) { for (let x = days[days.length - 1]; x !== d; x = (x + 1) % 7) days.push((x + 1) % 7); }
      else days.push(d);
      range = false;
      continue;
    }
    if (m[2]) { range = true; continue; }
    if (!days.length) return null;
    const from = +m[3] * 60 + +m[4], to0 = +m[6] * 60 + +m[7];
    const to = m[5] ? to0 + 1440 * ((DAG[m[5]] - days[0] + 7) % 7 || 7) : to0 === 0 ? 1440 : to0;
    if (to === from) return null;
    // a window into the next morning ("vrijdag van 9.00 tot zaterdag 02.00 uur") is one window past midnight
    out.push({ days: [...new Set(days)], from, to: to > 1440 ? to - 1440 : to });
    fresh = true;
  }
  return out.length ? out : null;
}

// ---------- the paid areas ---------------------------------------------------------------------------------------------

const DAYS = { ZONDAG: 0, MAANDAG: 1, DINSDAG: 2, WOENSDAG: 3, DONDERDAG: 4, VRIJDAG: 5, ZATERDAG: 6 };
const live = (from, to, today) => String(from).slice(0, 8) <= today && today < String(to || '29991231').slice(0, 8);
const hhmm = (v) => { const n = +v; return Math.floor(n / 100) * 60 + (n % 100); };
/** The City's paid areas (their outlines, code T..) with RDW's hours for the same code: { code, name, words, shape, bb, week,
 *  price (each quarter hour's price an hour: a linear fare's; 0 for a rising one, "eerste 20 minuten € 7", whose hour has no one
 *  price), max (the longest stay it sells, minutes), rates } */
export function paidAreas(tariffs, { areas, hours, fares }, today) {
  const fareParts = {};
  for (const f of fares) if (live(f.startdatefarepart, f.enddatefarepart, today)) (fareParts[f.farecalculationcode] ||= []).push(f);
  const linear = (code) => (fareParts[code] || []).length === 1 ? hourly(fareParts[code]) : null;
  const regOf = new Map();
  for (const a of areas) if (a.usageid === 'BETAALDP' && live(a.startdatearearegulation, a.enddatearearegulation, today)) {
    if (!regOf.has(a.areaid)) regOf.set(a.areaid, []);
    regOf.get(a.areaid).push(a.regulationid);
  }
  const weekOfReg = new Map(), rateOfReg = new Map(), priceOfReg = new Map(), maxOfReg = new Map();
  for (const t of hours) {
    if (!live(t.startdatetimeframe, t.enddatetimeframe, today) || !(t.daytimeframe in DAYS) || t.claimrightpossible !== 'J') continue;
    const rate = hourly(fareParts[t.farecalculationcode]);
    if (!rate) continue;
    const from = hhmm(t.starttimetimeframe), to = hhmm(t.endtimetimeframe);
    if (to <= from) continue;
    if (!weekOfReg.has(t.regulationid)) { weekOfReg.set(t.regulationid, new Uint8Array(SLOTS)); rateOfReg.set(t.regulationid, new Set());
      priceOfReg.set(t.regulationid, new Float32Array(SLOTS)); maxOfReg.set(t.regulationid, new Int16Array(SLOTS)); }
    const price = linear(t.farecalculationcode) || 0;
    for (const i of windowSlots({ days: [DAYS[t.daytimeframe]], from, to })) {
      weekOfReg.get(t.regulationid)[i] = 1;
      if (price > priceOfReg.get(t.regulationid)[i]) { priceOfReg.get(t.regulationid)[i] = price; maxOfReg.get(t.regulationid)[i] = +t.maxdurationright > 0 ? +t.maxdurationright : 0; }
    }
    rateOfReg.get(t.regulationid).add(rate);
  }
  const out = [];
  for (const f of tariffs.features || []) {
    const p = f.properties, code = String(p.code || '').trim(), regs = (regOf.get(code) || []).filter((r) => weekOfReg.has(r));
    if (!f.geometry || !regs.length) continue;
    const week = new Uint8Array(SLOTS), price = new Float32Array(SLOTS), max = new Int16Array(SLOTS), rates = new Set();
    for (const r of regs) {
      const w = weekOfReg.get(r), pr = priceOfReg.get(r), mx = maxOfReg.get(r);
      for (let i = 0; i < SLOTS; i++) { if (w[i]) week[i] = 1; if (pr[i] > price[i]) { price[i] = pr[i]; max[i] = mx[i]; } }
      for (const x of rateOfReg.get(r)) rates.add(x);
    }
    out.push({ code, name: p.naam, words: p.werkingstijden, shape: f.geometry, bb: bboxOf(f.geometry), week, price, max, rates: [...rates].sort((a, b) => a - b), regs });
  }
  return out;
}
/** The City's permit areas (parkeervergunninggebieden) with the hours a permit is needed, from their words: { code, name, shape,
 *  bb, week (1 in a permit hour) }. "00 Den Haag" (the whole city, all hours) is left out: it is no street's area. */
export function permitAreas(fc) {
  const out = [];
  for (const f of fc.features || []) {
    const p = f.properties, code = String(p.code || '').trim();
    if (!f.geometry || code === '00') continue;
    const w = parseDutchHours(p.werkingstijden);
    if (!w) continue;
    const week = new Uint8Array(SLOTS);
    for (const win of w) for (const i of windowSlots(win)) week[i] = 1;
    out.push({ code, name: p.naam, words: p.werkingstijden, shape: f.geometry, bb: bboxOf(f.geometry), week });
  }
  return out;
}
export function permitAt(pt, areas) {
  const hit = areas.filter((a) => pt[0] >= a.bb[0] && pt[0] <= a.bb[2] && pt[1] >= a.bb[1] && pt[1] <= a.bb[3] && inPolygon(pt, a.shape));
  if (!hit.length) return null;
  const week = new Uint8Array(SLOTS);
  for (const a of hit) for (let i = 0; i < SLOTS; i++) if (a.week[i]) week[i] = 1;
  return { week, codes: hit.map((a) => a.code) };
}
// one shared object per combination of paid areas
const AT = new Map();
export function paidAt(pt, areas) {
  const hit = areas.filter((a) => pt[0] >= a.bb[0] && pt[0] <= a.bb[2] && pt[1] >= a.bb[1] && pt[1] <= a.bb[3] && inPolygon(pt, a.shape));
  if (!hit.length) return null;
  const key = hit.map((a) => a.code).sort().join('+');
  if (AT.has(key)) return AT.get(key);
  const week = new Uint8Array(SLOTS), price = new Float32Array(SLOTS), max = new Int16Array(SLOTS);
  for (const a of hit) for (let i = 0; i < SLOTS; i++) { if (a.week[i]) week[i] = 1; if (a.price[i] > price[i]) { price[i] = a.price[i]; max[i] = a.max[i]; } }
  const out = { week, price, max, codes: hit.map((a) => a.code), name: hit.length === 1 ? hit[0].name : '', rates: [...new Set(hit.flatMap((a) => a.rates))].sort((p, q) => p - q) };
  AT.set(key, out);
  return out;
}

// ---------- the City's facts and words ---------------------------------------------------------------------------

export function cityJson({ bounds, fetched, holidays, neighborhoods }) {
  return {
    id: 'den-haag', name: 'Den Haag', region: 'Netherlands', tz: 'Europe/Amsterdam',
    center: [52.0786, 4.3007], zoom: 15, bounds,   // the centre by the Lange Voorhout: paid streets, loading and permit spots together
    languages: ['nl', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    // no holiday: "Op 31 december 2026 (oudjaarsdag) en 1 januari 2027 (nieuwjaarsdag) gelden dezelfde regels als normaal voor betaald
    // parkeren", and no special day for Den Haag in the national parking register
    holidays, holidaysSource: PAGES.newYear, holidayRule: 'all',
    fine: '€139', tow: 'sometimes', fineSource: PAGES.fines,
    fineNote: 'Parking in a loading spot, a no parking or no stopping spot or a reserved spot: a €130 fine plus €9 administration costs; in a disabled spot €400. Not paying in a paid street: a parking ticket (naheffingsaanslag) of €84.30 plus the hour\'s rate. Wrongly parked cars can be towed (€306 the first day)',
    agency: 'Gemeente Den Haag, Parkeren', scheduleUrl: PAGES.decree,
    kinds: true,
    currency: 'EUR',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    sources: [
      { name: SOURCES.spots.name, url: SOURCES.spots.page, license: 'CC0 1.0', fetched: fetched.spots },
      { name: SOURCES.tariffs.name, url: SOURCES.tariffs.page, license: 'CC0 1.0', fetched: fetched.tariffs },
      { name: SOURCES.permits.name, url: SOURCES.permits.page, license: 'CC0 1.0', fetched: fetched.permits },
      { name: 'Open Data Parkeren: the paid areas\' hours and prices (RDW)', url: 'https://opendata.rdw.nl/browse?category=Parkeren', license: 'CC0 1.0', fetched: fetched.rdw },
      { name: SOURCES.nwb.name, url: SOURCES.nwb.page, license: 'CC0 1.0', fetched: fetched.nwb },
      { name: 'Aanwijzingsbesluit betaald parkeren Den Haag 2026 (every street\'s hours, price and maximum stay)', url: PAGES.decree, license: 'Official publication', fetched: '2026-12-15' },
      { name: 'Feitenboekje parkeren en overlast 2026 (Openbaar Ministerie): the fines', url: PAGES.fines, license: 'Official publication', fetched: '2026-12-15' },
    ],
    credit: 'Parking data: Gemeente Den Haag and RDW (CC0). Streets: NWB, Rijkswaterstaat (CC0).',
    creditUrl: SOURCES.spots.page,
    paidNote: 'Pay with a parking app or at the parking meter, with your licence plate',
    paidAfterpass: 'Not paying: a parking ticket (naheffingsaanslag) of €84.30 plus the hour\'s rate.',
    words: {
      what: 'parking rules', tagline: 'the paid, loading and no parking spots of every street',
      source: 'Den Haag\'s open data',
      rule: 'Most Den Haag streets are paid parking in their area\'s hours: Monday to Saturday from 9 AM in the centre, only in the evening (6 PM to midnight) in many neighbourhoods; holidays are ordinary days.',
      afterpass: 'Loading, no parking and reserved spots: a car that may not park there gets a €130 fine plus €9 costs, and can be towed.',
      dataNotes: 'The spots come from Den Haag\'s parking spot data; each spot was put on the side of the street it lies on, and a side shows the rule of most of its spots, hour by hour. Paid hours come from the national parking register (RDW) for each paid area. A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on Den Haag time. They come before a side\'s loading or no parking hours start. Paid and free sides have none.',
    },
    // the share card (scripts/cities/og-city.mjs) in Dutch: the centre's paid hours
    og: { h1: 'Weet waar je<br>kunt parkeren<br>in Den Haag', h1Size: 62, sub: 'Betaald parkeren en laad- en losplaatsen, per straatkant, met meldingen.',
      from: 'met data van de Gemeente Den Haag', no: 'BETAALD<br>PARKEREN', days: 'MA T/M ZA', time: '9 <span class="to">–</span> 24 <small>UUR</small>', tow: '',
      plate: 'Betaald <em>tot 24:00</em>' },
    words_nl: {
      tagline: 'de betaalde plekken, laad- en losplekken en parkeerverboden van elke straat',   // the rule's words in the copy's description (city-page.mjs headPairs)
      rule: 'De meeste straten in Den Haag zijn betaald parkeren in de tijden van hun gebied: in het centrum maandag tot en met zaterdag vanaf 9.00 uur, in veel wijken alleen \'s avonds (18.00 tot 24.00 uur); feestdagen zijn gewone dagen.',
      afterpass: 'Laden en lossen, parkeerverbod en gereserveerde plekken: een auto die daar niet mag staan krijgt een boete van € 130 plus € 9 kosten en kan worden weggesleept.',
      credit: 'Parkeerdata: Gemeente Den Haag en RDW (CC0). Straten: NWB, Rijkswaterstaat (CC0).',
      dataNotes: 'De plekken komen uit de parkeerplekkendata van Den Haag; elke plek staat op de kant van de straat waar hij ligt, en een kant toont de regel van de meeste plekken, uur na uur. De betaaltijden komen per betaalgebied uit het Nationaal Parkeerregister (RDW). Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
      alerts: 'Meldingen en agenda-herinneringen volgen de Haagse tijd. Ze komen voordat de laad- en lostijden of het parkeerverbod van een kant beginnen. Betaalde en gratis kanten krijgen er geen.',
      paidNote: 'Betaal met een parkeerapp of bij de parkeerautomaat, met je kenteken',
      paidAfterpass: 'Niet betaald: een naheffingsaanslag (parkeerbon) van € 84,30 plus het uurtarief.',
      fineNote: 'Parkeren op een laad- en losplaats, bij een parkeer- of stopverbod of op een gereserveerde plek: een boete van € 130 plus € 9 administratiekosten; op een gehandicaptenparkeerplaats € 400. Niet betalen in een betaalde straat: een naheffingsaanslag (parkeerbon) van € 84,30 plus het uurtarief. Fout geparkeerde auto\'s kunnen worden weggesleept (€ 306 voor het eerste etmaal)',
      agency: 'Gemeente Den Haag, Parkeren',
      hood: 'wijk',   // its neighborhoods are the City's permit areas, its wijken (lib/i18n-nl.js)
      // the sources' names, in the order of `sources`
      sources: ['Parkeerplekken Den Haag (Gemeente Den Haag)', 'Parkeertariefgebieden Den Haag (Gemeente Den Haag)', 'Parkeervergunninggebieden Den Haag (Gemeente Den Haag)',
        'Open Data Parkeren: de tijden en tarieven van de betaalgebieden (RDW)', 'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)',
        'Aanwijzingsbesluit betaald parkeren Den Haag 2026 (de tijden, het tarief en de maximale parkeerduur van elke straat)',
        'Feitenboekje parkeren en overlast 2026 (Openbaar Ministerie): de boetes'],
    },
  };
}

// ---------- build --------------------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh, json = true) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return json ? JSON.parse(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f, 'utf8');
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v));
  return typeof v === 'string' && json ? JSON.parse(v) : v;
}
const centroid = (pts) => pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);

async function main() {
  const refresh = process.argv.includes('--refresh'), asOf = asOfArg(), today = asOf.replace(/-/g, '');
  const spots = await cached(SOURCES.spots.file, () => fetchText(SOURCES.spots.url), refresh);
  if ((spots.features || []).length < 50000 || !('type_parkeerplek' in spots.features[0].properties)) throw new Error('spots: the dataset changed');
  const tariffs = await cached(SOURCES.tariffs.file, () => fetchText(SOURCES.tariffs.url), refresh);
  const permits = await cached(SOURCES.permits.file, () => fetchText(SOURCES.permits.url), refresh);
  const nwb = await cached(SOURCES.nwb.file, () => fetchNwb("'s-Gravenhage"), refresh);
  const rdw = {};
  for (const k of ['areas', 'hours', 'fares', 'days']) rdw[k] = await cached(SOURCES[k].file, () => fetchJson(SOURCES[k].url), refresh);
  log(`${spots.features.length} spot records, ${tariffs.features.length} paid areas, ${nwb.length} NWB segments, RDW ${rdw.hours.length} windows, ${rdw.days.length} special days`);

  // 1. the paid areas, the permit areas' names (the welcome card's neighbourhoods), the holidays
  const areas = paidAreas(tariffs, rdw, today), pAreas = permitAreas(permits);
  const hoodAreas = (permits.features || []).filter((f) => f.geometry).map((f) => ({ name: String(f.properties.naam || '').split(' - ')[0].trim(), shape: f.geometry, bb: bboxOf(f.geometry) }));
  const hoodAt = (pt) => (hoodAreas.find((a) => pt[0] >= a.bb[0] && pt[0] <= a.bb[2] && pt[1] >= a.bb[1] && pt[1] <= a.bb[3] && inPolygon(pt, a.shape)) || {}).name || '';
  log(`${areas.length} paid areas with RDW hours, ${pAreas.length} permit areas with readable hours`);

  // 2. the streets, and a grid to find the ones near a spot
  const F = frame(52.07, 4.3);
  const segs = nwbSegments(nwb, "'s-Gravenhage"), blocks = blocksOf(segs);
  for (const b of blocks) b.len = F.lineLen(b.coords);
  const near = blockGrid(blocks, F), bySeg = new Map();
  for (const b of blocks) for (const s of b.segs) bySeg.set(s, b);
  log(`${segs.length} NWB segments → ${blocks.length} blocks`);

  // 3. spots: a spot's records joined by outline, its week, then its block side (the NWB segment it names, else the nearest
  // block it lies along, lying as it does)
  const live = spots.features.filter((f) => f.geometry && f.geometry.coordinates && !f.properties.einddatum
    && !(f.properties.begindatum && f.properties.begindatum.slice(0, 10).replace(/-/g, '') > today));
  const groups = new Map();
  for (const f of live) {
    const pts = ringOf(f.geometry); if (pts.length < 3) continue;
    const c = centroid(pts), k = c[0].toFixed(6) + ',' + c[1].toFixed(6);
    if (!groups.has(k)) groups.set(k, { pts, c, records: [] });
    groups.get(k).records.push(f.properties);
  }
  const noWeek = [], placed = [];
  let notCurb = 0;
  for (const { pts, c, records } of groups.values()) {
    const paid = paidAt(c, areas), permit = permitAt(c, pAreas), w = spotWeek(records, paid && paid.week, permit && permit.week);
    if (!w) { notCurb++; continue; }
    if (w.why) { noWeek.push(w.why); continue; }
    const nwbId = records.map((p) => p.nwb_id).find(Boolean), orient = ORIENT[records.map((p) => p.orientatie).find(Boolean)] ?? '';
    placed.push({ points: pts, slots: w.slots, use: w.use, orient, nwbId: nwbId ? String(nwbId) : '', hood: hoodAt(c),
      cap: Math.max(...records.map((p) => +p.capaciteit || 1)), rates: paid ? paid.rates : [], codes: paid ? paid.codes : [],
      price: paid && paid.price, max: paid && paid.max, area: paid ? paid.name : '' });
  }
  const { sides, out: noBlock } = placeBays(placed, (bay) => (bay.nwbId && bySeg.has(bay.nwbId) ? [bySeg.get(bay.nwbId)] : near(bay.points[0], 30)), F, { maxD: 25 });
  log(`${groups.size} spots (${notCurb} not curb parking); placed on ${sides.size} sides; no week ${noWeek.length}, no block ${noBlock.length}`);

  // 4. each side's rule
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], lens = { paid: 0, never: 0, timed: 0, free: 0 }, paidFacts = [], prices = priceTable();
  for (const [key, bs] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id), cv = cover(covered(bs.map((x) => [x.t0, x.t1]), b.len), b.len);
    const r = cv < MIN_COVER ? { skip: `spots cover under ${MIN_COVER * 100}% of its kerb` } : sideWeek(bs);
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.name, why: r.skip, cover: r1(cv * 100), uses: Object.keys(tally(bs, (x) => x.use)) }); continue; }
    // the paid card's price for each paid rule: its area's rate an hour (a span where it varies), the longest stay it sells, and the
    // area by the City's name ("Bomenbuurt/Regentessekwartier")
    const area = Object.entries(tally(bs.filter((x) => x.area), (x) => x.area)).sort((p, q) => q[1] - p[1])[0]?.[0] || '';
    // (paid rules run on holidays too, flag 1: the City names none, and charges on New Year's Day as on any other)
    const rules = pricedRules(rulesOf(r).map((x) => (x[5] & FLAG.PAID ? [...x.slice(0, 5), x[5] | FLAG.NOT_SUSPENDED, ...x.slice(6)] : x)), sidePrices(bs, area), prices);
    lens[r.kind] += Math.min(bs.reduce((s, x) => s + x.len, 0), b.len);
    if (r.kind === 'paid') paidFacts.push({ c: id, side: lr, rates: [...new Set(bs.flatMap((x) => x.rates))].sort((p, q) => p - q), areas: [...new Set(bs.flatMap((x) => x.codes))].sort() });
    if (!kept.has(id)) kept.set(id, { b, sides: {}, hood: tally(bs.filter((x) => x.hood), (x) => x.hood) });
    kept.get(id).sides[lr] = { rules, kind: r.kind, top: Object.entries(tally(bs, (x) => x.use)).sort((p, q) => q[1] - p[1])[0][0] };
  }

  // 5. blocks
  const out = [], kinds = { paid: 0, never: 0, timed: 0, free: 0 }, mainUse = {};
  let ruleCount = 0;
  for (const [id, { b, sides: sd, hood }] of kept) {
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length;
      const uses = (mainUse[sd[lr].kind] ||= {}); uses[sd[lr].top] = (uses[sd[lr].top] || 0) + 1;
      return [lr, sideLabel(b.coords, lr, F), sd[lr].rules]; });
    const h = Object.entries(hood).sort((p, q) => q[1] - p[1])[0]?.[0] || '';
    out.push({ c: 'n' + id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), ...(b.n ? { n: b.n } : {}), ...(b.o ? { o: b.o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 6. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, asOf, preview: true, sources: [SOURCES.spots.page, SOURCES.tariffs.page, 'https://opendata.rdw.nl/browse?category=Parkeren', SOURCES.nwb.page],
      license: 'Spots and paid areas: Gemeente Den Haag, CC0 1.0. Paid hours: RDW Open Data Parkeren, CC0 1.0. Streets: NWB Wegen, Rijkswaterstaat, CC0 1.0. This file: CC0 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = "n" + the block\'s first NWB wegvak id; paid sides (flag 129: holidays are ordinary days; the paid card\'s price at rule[7]), loading or other no parking hours (32 | 1), never sides (1 | 32, all week), free sides with no rules; a side not listed is not in the data' },
    paid: prices.paid,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  // the welcome card's neighbourhoods: the permit areas' names, framed by their outlines
  const neighborhoods = [...new Set(hoodAreas.map((a) => a.name))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'nl')).map((name) => {
    const bb = hoodAreas.filter((a) => a.name === name).map((a) => a.bb).reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]);
    return { name, bbox: bb.map((v) => v.toFixed(4)).join(',') };
  });
  const holidays = {};   // RDW lists no special day for Den Haag: the apps charge a holiday as its weekday
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays, neighborhoods, fetched: { spots: fetched(SOURCES.spots.file), tariffs: fetched(SOURCES.tariffs.file), permits: fetched(SOURCES.permits.file), nwb: fetched(SOURCES.nwb.file), rdw: fetched(SOURCES.hours.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, preview: true,
    in: { records: spots.features.length, types: tally(spots.features, (x) => x.properties.type_parkeerplek || '(none)'), live: live.length, spots: groups.size, notCurb,
      nwbSegments: nwb.length, carSegments: segs.length, blocks: blocks.length, paidAreas: areas.length },
    meaning: { rule: 'What each type means for a car without a permit (USE in scripts/cities/den-haag.mjs): an ordinary spot is paid in its area\'s hours and free outside them; another type is no parking in its hours; driveways, private ground, waste containers and kerb markings are not curb parking', USE },
    paidAreas: areas.map((a) => ({ code: a.code, name: a.name, cityWords: a.words, rdw: a.regs.join(', '), rates: a.rates })),
    hours: { unreadable: noWeek.length, examples: noWeek.slice(0, 10) },
    placement: { method: 'Each spot (its records joined by outline) on the NWB segment it names, else the nearest block within 25 m it lies along, lying as it does (a spot along the kerb along the block, one at a right angle across it); its side is where most points of its outline lie.',
      placed: placed.length - noBlock.length, noBlock: noBlock.length },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.cover}% of its kerb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its spots cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    paidFacts: { sides: paidFacts.length, rates: tally(paidFacts, (x) => x.rates.map((v) => '€' + v.toFixed(2)).join(' / ')), entries: Object.keys(prices.paid).length, examples: paidFacts.slice(0, 8) },
    holidays: { kept: holidays, rdwSpecialDays: rdw.days.length, rule: 'RDW lists no special day for Den Haag (area manager 518): a holiday is charged as its weekday.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/den-haag/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
