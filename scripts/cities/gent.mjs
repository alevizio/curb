#!/usr/bin/env node
// Gent (Ghent, Belgium) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/gent.md), in Flemish Dutch
// (lib/i18n-nl.js with Belgium's words).
//
// What the City publishes, and what this build reads (data.stad.gent, Modellicentie Gratis Hergebruik v1.0, "Stad Gent"):
//   1. Straatparkeerplaatsen-Gent (Mobiliteitsbedrijf Gent): 33,351 street parking bays, each with its outline, its street (a
//      CRAB street code), its regime (pregime: 0 blue zone, 1 red, 2 orange, 3 yellow, 4 green, 5 free, 6 residents only, 7
//      reserved: disabled drivers, car sharing, electric cars, loading, taxis, markets...), its type (ptype, the attached
//      table "Metadata Straatparkeren PTypes.xlsx") and its tariff zone (zone: TARROOD, TARORANJE, TARGEEL, TARGROEN, TARBLAUW).
//   2. Wegsegmenten Gent (Dienst Wegen, Bruggen en Waterlopen): the City's own road segments, with their street name and the
//      same CRAB code. Each bay goes on the segment of its own street nearest to it, on the side it lies.
//   3. The tariff zones' hours are the City's page (stad.gent, "Parkeertarieven op straat", read 15 December 2026): red and
//      orange Monday to Sunday 9 to 23, yellow and green Monday to Saturday 9 to 19 and free on Sundays and public holidays;
//      the blue zone is a parking disc zone (2 hours, 9 to 18), which CURB doesn't draw yet.
//   Gegunde parkeerverboden Gent (temporary parking bans, refreshed daily, CORS-open) is read live by the page
//   (lib/gent-bans.js), never by this build.
// A side takes the rule of most of its bays' kerb, quarter hour by quarter hour (scripts/cities/dutch-curbs.mjs), for a car
// without a resident's card: paid in its zone's hours (flag 128; red and orange also on holidays, 129), residents only (32 |
// 256 | 1: "bewonersparkeren"), no parking (a reserved bay: 32 | 1), free, or never.
//
// Run: node scripts/cities/gent.mjs [--refresh]   (inputs cached in private/cache/gent/)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ST, FLAG, SLOTS, windowSlots, frame, ringOf, covered, cover, MIN_COVER, blocksOf, placeBays, sideWeek, rulesOf,
  pricedRules, priceTable, sidePrices,
  sideLabel, holidaysBE, fetchText, r6, r1, tally } from './dutch-curbs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/gent/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/gent/';
const log = (...a) => console.error('[gent]', ...a);
const ODS = 'https://data.stad.gent/api/explore/v2.1/catalog/datasets/';
export const LICENSE = 'Modellicentie Gratis Hergebruik v1.0';
export const SOURCES = {
  bays: { name: 'Straatparkeerplaatsen-Gent (Mobiliteitsbedrijf Gent)', url: ODS + 'straatparkeerplaatsen-gent/exports/geojson', file: 'bays.geojson',
    page: 'https://data.stad.gent/explore/dataset/straatparkeerplaatsen-gent/' },
  segments: { name: 'Wegsegmenten Gent (Dienst Wegen, Bruggen en Waterlopen)', url: ODS + 'wegsegmenten-gent/exports/geojson', file: 'segments.geojson',
    page: 'https://data.stad.gent/explore/dataset/wegsegmenten-gent/' },
  zones: { name: 'Parkeertariefzones Gent (Mobiliteitsbedrijf Gent)', url: ODS + 'parkeertariefzones-gent/exports/geojson', file: 'zones.geojson',
    page: 'https://data.stad.gent/explore/dataset/parkeertariefzones-gent/' },
  bans: { name: 'Gegunde parkeerverboden Gent (Mobiliteitsbedrijf Gent), read live by the page', dataset: 'gegunde-parkeerverboden-gent',
    page: 'https://data.stad.gent/explore/dataset/gegunde-parkeerverboden-gent/' },
};
export const PAGES = {
  tariffs: 'https://stad.gent/nl/mobiliteit-openbare-werken/parkeren/parkeren-op-straat/parkeertarieven-op-straat',
  // Retributiereglement straatparkeren, from 1 April 2026: the zones, the fees (€48 not paying, €108 a residents' bay without a card)
  retributie: 'https://apidg.gent.be/supporting/dss-public/v1/sharedfiles/dbe32448-c033-4421-9870-8d8be70eee41',
  gas: 'https://stad.gent/nl/mobiliteit-openbare-werken/vergunningen-mobiliteit-en-parkeren/gas4-boete-verkeersovertreding',
  license: 'https://www.vlaanderen.be/digitaal-vlaanderen/onze-oplossingen/open-data/voorwaarden-voor-het-hergebruik-van-overheidsinformatie/modellicentie-gratis-hergebruik',
  holidays: 'https://www.belgium.be/nl/over_belgie/land/belgie_in_een_notendop/feestdagen',
};

// ---------- the zones' hours (the City's page, read 15 December 2026) ----------------------------------------------------

const WEEK = [0, 1, 2, 3, 4, 5, 6], MON_SAT = [1, 2, 3, 4, 5, 6];
// zone → its paid windows and whether a public holiday frees it ("Gratis parkeren van 19 - 9 uur en op zon- en feestdagen" for
// yellow and green; red and orange "Betalend parkeren maandag t.e.m. zondag van 9 - 23 uur")
export const ZONES = {
  TARROOD: { name: 'Red zone', windows: [{ days: WEEK, from: 540, to: 1380 }], holidays: false },
  TARORANJE: { name: 'Orange zone', windows: [{ days: WEEK, from: 540, to: 1380 }], holidays: false },
  TARGEEL: { name: 'Yellow zone', windows: [{ days: MON_SAT, from: 540, to: 1140 }], holidays: true },
  TARGROEN: { name: 'Green zone', windows: [{ days: MON_SAT, from: 540, to: 1140 }], holidays: true },
};
// each zone's price an hour and longest stay (minutes, 0: none) by the hour, from the Retributiereglement straatparkeren (art. 6,
// from 1 April 2026; indexed each February): red €0.07666 a minute 9 to 19 (3 hours max) and about €2.20 an hour 19 to 23; orange
// about €2.20 9 to 19 (5 hours max), €1.80 19 to 23 (4 hours max); yellow about €2.20 (5 hours max); green €0.02 a minute
export const PRICES = {
  TARROOD: [{ from: 540, to: 1140, rate: 4.6, max: 180 }, { from: 1140, to: 1380, rate: 2.2, max: 0 }],
  TARORANJE: [{ from: 540, to: 1140, rate: 2.2, max: 300 }, { from: 1140, to: 1380, rate: 1.8, max: 240 }],
  TARGEEL: [{ from: 540, to: 1140, rate: 2.2, max: 300 }],
  TARGROEN: [{ from: 540, to: 1140, rate: 1.2, max: 0 }],
};
// a zone's prices by the quarter hour, one shared pair of arrays a zone
const PRICED = Object.fromEntries(Object.entries(PRICES).map(([z, ps]) => {
  const price = new Float32Array(SLOTS), max = new Int16Array(SLOTS);
  for (const p of ps) for (const i of windowSlots({ days: WEEK, from: p.from, to: p.to })) { price[i] = p.rate; max[i] = p.max; }
  return [z, { price, max }];
}));
// what a bay is for a car without a resident's card: its regime (pregime) and type (ptype, the City's table)
export function bayUse(p) {
  const reg = String(p.pregime ?? ''), t = +p.ptype;
  if (reg === '0') return { use: 'limited', why: 'blue zone (parking disc)' };
  if (['1', '2', '3', '4'].includes(reg)) return ZONES[p.zone] ? { use: 'paid', zone: p.zone } : { use: 'other', why: `paid regime ${reg} in zone ${p.zone}` };
  if (reg === '5') return { use: 'free' };
  if (reg === '6') return { use: 'permit' };   // "Voorbehouden voor bewoners": residents' bays, at every hour
  if (reg === '7') {
    if (t === 815 || t === 816) return { use: 'limited', why: 'short stay (Shop & Go, kortparkeren)' };
    if (t >= 794 && t <= 799) return { use: 'other', why: 'a market or time window the data has no hours for' };
    return { use: 'no' };   // reserved: disabled drivers, car sharing, electric cars, loading, taxis, coaches, lorries, ...
  }
  return { use: 'other', why: `regime ${reg}` };
}
const STATE = { free: ST.FREE, permit: ST.PERMIT, no: ST.NO, limited: ST.LIMITED, other: ST.OTHER };
export function bayWeek(p) {
  const u = bayUse(p), slots = new Uint8Array(SLOTS);
  if (u.use === 'paid') {
    slots.fill(ST.FREE);
    for (const w of ZONES[u.zone].windows) for (const i of windowSlots(w)) slots[i] = ST.PAID;
  } else slots.fill(STATE[u.use]);
  return { slots, ...u, ...(u.use === 'paid' ? PRICED[u.zone] : {}) };
}

// ---------- streets: the City's road segments --------------------------------------------------------------------------

// node keys from coordinates (the segments carry no junction ids): ends within half a metre are one node
const node = ([lo, la]) => (Math.round(lo * 2e5) / 2e5).toFixed(5) + ',' + (Math.round(la * 2e5) / 2e5).toFixed(5);
const RANK = { 'Motorway, Freeway or Other Major Road': 9, 'Major Road Less Important than a Motorway': 8, 'Other Major Road': 7, 'Secondary Road': 6,
  'Local Connecting Road': 5, 'Local Road of High Importance': 4, 'Local Road': 3, 'Local Road of Minor Importance': 2, 'Other Road': 1 };
// road segments people park along: not paths, private roads or motorways
export function gentSegments(fc) {
  const out = [];
  for (const f of fc.features || []) {
    const p = f.properties, g = f.geometry;
    if (!g || g.type !== 'LineString' || !p.straatnaam || p.einddatum) continue;
    if (['Path', 'Private roads', 'Motorway, Freeway or Other Major Road'].includes(p.frc_omschrijving)) continue;
    const coords = g.coordinates.filter((c, i, a) => !i || c[0] !== a[i - 1][0] || c[1] !== a[i - 1][1]);
    if (coords.length < 2) continue;
    out.push({ id: String(p.wegsegid), name: p.straatnaam.trim(), crab: String(p.crabcode || ''), pcode: String(p.pcode_rechts || p.pcode_links || ''),
      coords, a: node(coords[0]), z: node(coords[coords.length - 1]), rank: RANK[p.frc_omschrijving] || 0 });
  }
  return out;
}
// the deelgemeenten by postcode, for the welcome card's neighbourhoods
export const POSTCODES = { 9000: 'Gent', 9030: 'Mariakerke', 9031: 'Drongen', 9032: 'Wondelgem', 9040: 'Sint-Amandsberg', 9041: 'Oostakker',
  9042: 'Desteldonk, Mendonk, Sint-Kruis-Winkel', 9050: 'Gentbrugge, Ledeberg', 9051: 'Sint-Denijs-Westrem, Afsnee', 9052: 'Zwijnaarde' };

// ---------- the City's facts and words --------------------------------------------------------------------------------

export function cityJson({ bounds, fetched, holidays, neighborhoods }) {
  return {
    id: 'gent', name: 'Gent', region: 'Belgium', tz: 'Europe/Brussels',
    center: [51.0543, 3.7232], zoom: 15, bounds,   // the centre by the Korenmarkt: the red, orange and yellow zones meet
    languages: ['nl-BE', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    // Belgium's ten legal holidays and Flanders's 11 July: "het parkeren op zon- en feestdagen en op 11 juli in de groene en gele
    // tariefzone" is free (Retributiereglement art. 18); red and orange are paid, and reserved bays enforced, on them too
    holidays, holidaysSource: PAGES.tariffs, holidayRule: 'all',
    fine: '€108', tow: 'sometimes', fineSource: PAGES.retributie,
    fineNote: 'A residents\' bay without a residents\' card: a €108 parking fee (retributie); a loading or other reserved bay: a €58 administrative fine (GAS), a disabled bay €116; not paying in a paid zone, or a blue zone without a disc: €48',
    agency: 'Stad Gent, Mobiliteitsbedrijf', scheduleUrl: PAGES.tariffs,
    kinds: true,
    currency: 'EUR',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    // the page reads the City's granted temporary parking bans live (lib/gent-bans.js, the SF tow line's place)
    suspensions: { dataset: SOURCES.bans.dataset, page: SOURCES.bans.page, license: LICENSE, script: 'gent-bans' },
    sources: [
      { name: SOURCES.bays.name, url: SOURCES.bays.page, license: LICENSE, fetched: fetched.bays },
      { name: SOURCES.segments.name, url: SOURCES.segments.page, license: LICENSE, fetched: fetched.segments },
      { name: SOURCES.zones.name, url: SOURCES.zones.page, license: LICENSE, fetched: fetched.zones },
      { name: SOURCES.bans.name, url: SOURCES.bans.page, license: LICENSE, fetched: fetched.read },
      { name: 'Parkeertarieven op straat: the zones\' hours (Stad Gent)', url: PAGES.tariffs, license: 'City page', fetched: fetched.read },
      { name: 'Retributiereglement straatparkeren from 1 April 2026 (Stad Gent): zones, fees, holidays', url: PAGES.retributie, license: 'Official publication', fetched: fetched.read },
    ],
    credit: 'Parking data: Stad Gent, under the Modellicentie Gratis Hergebruik.',
    creditUrl: SOURCES.bays.page,
    paidNote: 'Pay with a parking app or at the parking meter, with your licence plate',
    paidAfterpass: 'Not paying: a €48 parking fee (retributie) from the City.',
    words: {
      what: 'parking rules', tagline: 'the paid, residents\' and reserved bays of every street',
      source: 'Stad Gent\'s open data', owner: 'City',
      rule: 'Gent\'s streets are paid by zone: red and orange every day 9 AM to 11 PM, holidays too; yellow and green Monday to Saturday 9 AM to 7 PM; residents\' bays are for residents\' cards only.',
      afterpass: 'Residents\' bays: without a residents\' card, a €108 parking fee. Reserved bays: a €58 fine. Both are checked on Sundays and holidays too.',
      dataNotes: 'The bays come from Gent\'s street parking data; each bay was put on the side of the street it lies on, and a side shows the rule of most of its bays, hour by hour. The zones\' hours are the City\'s. Blue zone streets (a parking disc) aren\'t drawn yet. A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on Gent time. Paid and free sides have none.',
      holidays: 'The yellow and green zones are free on Sundays, public holidays and 11 July; the red and orange zones charge on them too, and reserved bays are checked. CURB\'s colors and alerts already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in Belgium's Dutch: the green zone's hours, the most common
    og: { h1: 'Weet waar je<br>kan parkeren<br>in Gent', h1Size: 62, sub: 'De betalende zones en de bewonersstraten, per straatkant, met de tijdelijke parkeerverboden.',
      from: 'met data van Stad Gent', no: 'BETALEND<br>PARKEREN', days: 'MA T.E.M. ZA', time: '9 <span class="to">–</span> 19 <small>UUR</small>', tow: '',
      plate: 'Betalend <em>tot 19:00</em>' },
    words_nl: {
      tagline: 'de betalende plaatsen, bewonersplaatsen en voorbehouden plaatsen van elke straat',   // the rule's words in the copy's description (city-page.mjs headPairs)
      rule: 'In Gent betaal je per zone: rood en oranje elke dag van 9 tot 23 uur, ook op feestdagen; geel en groen van maandag tot en met zaterdag van 9 tot 19 uur; bewonersplaatsen zijn alleen voor wagens met een bewonerskaart.',
      afterpass: 'Bewonersplaatsen: zonder bewonerskaart een parkeerretributie van € 108. Voorbehouden plaatsen: een GAS-boete van € 58. Ook op zon- en feestdagen wordt gecontroleerd.',
      credit: 'Parkeerdata: Stad Gent, onder de Modellicentie Gratis Hergebruik.',
      dataNotes: 'De plaatsen komen uit de straatparkeerdata van Gent; elke plaats staat op de kant van de straat waar ze ligt, en een kant toont de regel van de meeste plaatsen, uur na uur. De uren van de zones zijn die van de stad. Straten in de blauwe zone (met parkeerschijf) staan er nog niet op. Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
      alerts: 'Meldingen en agendaherinneringen volgen de Gentse tijd. Betalende en gratis kanten krijgen er geen.',
      paidNote: 'Betaal met een parkeerapp of aan de parkeerautomaat, met je nummerplaat',
      paidAfterpass: 'Niet betaald: een parkeerretributie van € 48.',
      holidays: 'De gele en groene zone zijn gratis op zon- en feestdagen en op 11 juli; in de rode en oranje zone betaal je dan ook, en voorbehouden plaatsen worden gecontroleerd. De kleuren en meldingen van CURB houden er al rekening mee.',
      fineNote: 'Een bewonersplaats zonder bewonerskaart: een parkeerretributie van € 108; een laad- en losplaats of andere voorbehouden plaats: een GAS-boete van € 58, een plaats voor personen met een handicap € 116; niet betalen in een betalende zone, of een blauwe zone zonder parkeerschijf: € 48',
      agency: 'Stad Gent, Mobiliteitsbedrijf',
      // the paid card's zones (segments.json `paid`), as the City's signs name them
      zones: { 'Red zone': 'Rode zone', 'Orange zone': 'Oranje zone', 'Yellow zone': 'Gele zone', 'Green zone': 'Groene zone' },
      // the sources' names, in the order of `sources`
      sources: ['Straatparkeerplaatsen-Gent (Mobiliteitsbedrijf Gent)', 'Wegsegmenten Gent (Dienst Wegen, Bruggen en Waterlopen)', 'Parkeertariefzones Gent (Mobiliteitsbedrijf Gent)',
        'Gegunde parkeerverboden Gent (Mobiliteitsbedrijf Gent), live gelezen door de pagina', 'Parkeertarieven op straat: de uren van de zones (Stad Gent)',
        'Retributiereglement straatparkeren vanaf 1 april 2026 (Stad Gent): zones, retributies, feestdagen'],
    },
  };
}

// ---------- build --------------------------------------------------------------------------------------------------

async function cached(name, url, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const t = await fetchText(url);
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, t);
  return JSON.parse(t);
}

async function main() {
  const refresh = process.argv.includes('--refresh');
  const bays = await cached(SOURCES.bays.file, SOURCES.bays.url, refresh);
  if ((bays.features || []).length < 30000 || !('pregime' in bays.features[0].properties)) throw new Error('bays: the dataset changed');
  const segFc = await cached(SOURCES.segments.file, SOURCES.segments.url, refresh);
  const zones = await cached(SOURCES.zones.file, SOURCES.zones.url, refresh);
  log(`${bays.features.length} bays, ${segFc.features.length} road segments, ${zones.features.length} zone outlines`);

  // 1. the streets
  const F = frame(51.05, 3.72);
  const segs = gentSegments(segFc), blocks = blocksOf(segs);
  const crabOf = new Map(segs.map((s) => [s.id, s.crab])), pcodeOf = new Map(segs.map((s) => [s.id, s.pcode]));
  const byCrab = new Map();
  for (const b of blocks) {
    b.len = F.lineLen(b.coords);
    for (const c of new Set(b.segs.map((s) => crabOf.get(s)))) { if (!byCrab.has(c)) byCrab.set(c, []); byCrab.get(c).push(b); }
  }
  log(`${segs.length} road segments → ${blocks.length} blocks`);

  // 2. each bay's week, then its block side (its own street's blocks, by the CRAB code)
  const placed = [], noWeek = [];
  for (const f of bays.features) {
    const p = f.properties, pts = ringOf(f.geometry);
    if (pts.length < 3) { noWeek.push('no outline'); continue; }
    const w = bayWeek(p);
    placed.push({ points: pts, slots: w.slots, use: w.use, zone: w.zone || '', why: w.why || '', ptype: p.ptype, crab: String(p.straatcode || ''), price: w.price, max: w.max });
  }
  const { sides, out: noBlock } = placeBays(placed, (bay) => byCrab.get(bay.crab) || [], F, { maxD: 30 });
  log(`bays placed on ${sides.size} sides; no block ${noBlock.length}`);

  // 3. each side's rule: a paid side's zone says whether holidays free it
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], lens = { paid: 0, never: 0, timed: 0, free: 0 }, paidFacts = [], prices = priceTable();
  for (const [key, bs] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id), cv = cover(covered(bs.map((x) => [x.t0, x.t1]), b.len), b.len);
    const r = cv < MIN_COVER ? { skip: `bays cover under ${MIN_COVER * 100}% of its kerb` } : sideWeek(bs);
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.name, why: r.skip, cover: r1(cv * 100), uses: Object.keys(tally(bs, (x) => x.why || x.use)) }); continue; }
    let rules = rulesOf(r);
    if (r.kind === 'paid') {
      const zone = Object.entries(tally(bs.filter((x) => x.zone), (x) => x.zone)).sort((p, q) => q[1] - p[1])[0][0];
      if (!ZONES[zone].holidays) rules = rules.map((x) => [x[0], x[1], x[2], x[3], x[4], x[5] | FLAG.NOT_SUSPENDED]);
      // the paid card's price for each paid rule: the zone's rates an hour in its hours (red's €2.20 to €4.60, a span), the longest
      // stay where one holds the whole window, and the zone by name
      rules = pricedRules(rules, sidePrices(bs, ZONES[zone].name), prices);
      paidFacts.push({ c: id, side: lr, zone });
    }
    lens[r.kind] += Math.min(bs.reduce((s, x) => s + x.len, 0), b.len);
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = { rules, kind: r.kind, top: Object.entries(tally(bs, (x) => x.zone || x.use)).sort((p, q) => q[1] - p[1])[0][0] };
  }

  // 4. blocks
  const out = [], kinds = { paid: 0, never: 0, timed: 0, free: 0 }, mainUse = {};
  let ruleCount = 0;
  for (const [id, { b, sides: sd }] of kept) {
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length;
      const uses = (mainUse[sd[lr].kind] ||= {}); uses[sd[lr].top] = (uses[sd[lr].top] || 0) + 1;
      return [lr, sideLabel(b.coords, lr, F), sd[lr].rules]; });
    const h = POSTCODES[pcodeOf.get(b.segs[0])] || '';
    out.push({ c: b.id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(h ? { h } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 5. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.bays.page, SOURCES.segments.page, PAGES.tariffs],
      license: `Bays and road segments: Stad Gent, ${LICENSE} (${PAGES.license}). This file is derived from them and offered under the same licence.`,
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the block\'s first Wegsegmenten Gent id (wegsegid); paid sides (flag 128; 129 in the red and orange zones, paid on holidays too; the paid card\'s price at rule[7]), residents only (32 | 256 | 1), reserved bays (32 | 1), never sides (1 | 32, all week), free sides with no rules; a side not listed is not in the data' },
    paid: prices.paid,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const neighborhoods = Object.values(POSTCODES).map((name) => {
    const pts = out.filter((x) => x.h === name).flatMap((x) => x.g);
    if (pts.length < 20) return null;
    const s = (k) => pts.map((q) => q[k]).sort((a, c) => a - c), at = (v, q) => v[Math.floor(q * (v.length - 1))], lo = s(0), la = s(1);
    return { name, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  }).filter(Boolean);
  // Belgium's legal holidays and Flanders's own day, 11 July, which frees the yellow and green zones too
  const holidays = Object.fromEntries(Object.entries({ ...holidaysBE(2026), ...holidaysBE(2027), '2026-07-11': 'Flemish Community Day', '2027-07-11': 'Flemish Community Day' }).sort());
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays, neighborhoods, fetched: { bays: fetched(SOURCES.bays.file), segments: fetched(SOURCES.segments.file), zones: fetched(SOURCES.zones.file), read: '2026-12-15' } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, preview: true,
    in: { bays: bays.features.length, regimes: tally(bays.features, (x) => x.properties.pregime), zones: tally(bays.features, (x) => x.properties.zone || '(none)'),
      segments: segFc.features.length, carSegments: segs.length, blocks: blocks.length },
    meaning: 'A bay for a car without a resident\'s card: red, orange, yellow and green zone bays (pregime 1 to 4) paid in their zone\'s hours (ZONES); free bays (5) free; residents\' bays (6) residents only at every hour; reserved bays (7: disabled drivers, car sharing, electric cars, loading, taxis, coaches) no parking; blue zone bays (0) and short stay bays (815, 816) a time limit (not drawn); market bays (794 to 799) a window the data has no hours for (not drawn).',
    zones: ZONES,
    placement: { method: 'Each bay on the block of its own street (the City\'s road segments with the same CRAB code) nearest to it within 30 m, along it (not past its ends); its side is where most points of its outline lie.',
      placed: placed.length - noBlock.length, noBlock: noBlock.length, noBlockExamples: noBlock.slice(0, 10).map((x) => `${x.crab} ${x.use}`) },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.cover}% of its kerb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its bays cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse, segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    paidFacts: { sides: paidFacts.length, zones: tally(paidFacts, (x) => x.zone), entries: prices.paid, prices: PRICES, source: PAGES.retributie, examples: paidFacts.slice(0, 8) },
    holidays: { kept: holidays, rule: 'Belgium\'s ten legal public holidays and 11 July stop the yellow and green zones\' paid hours ("het parkeren op zon- en feestdagen en op 11 juli in de groene en gele tariefzone", Retributiereglement art. 18); red and orange are paid every day, holidays too (flag 1); reserved bays are checked on Sundays and holidays too.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/gent/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
