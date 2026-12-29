#!/usr/bin/env node
// Amsterdam for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/amsterdam.md), in Dutch (lib/i18n-nl.js).
//
// What the City publishes, and what this build reads (all CC0):
//   1. Parkeervakken (api.data.amsterdam.nl/v1/parkeervakken): every parking bay, about 260,000, with its outline, its street,
//      how it lies (Langs: along the kerb, Haaks: at a right angle, Vissengraat: angled), soort (FISCAAL: paid, NIET FISCAAL:
//      free, MULDER: a bay with a traffic sign of its own) and, for a signed bay, `regimes`: the RVV 1990 sign (eType: E1 no
//      parking, E5 taxis, E6a/E6b disabled drivers, E7 loading, E8 certain vehicles, mostly electric cars charging, E9 permit
//      holders, car sharing among them, E10 a parking disc zone), its days and hours.
//   2. RDW's Open Data Parkeren (opendata.rdw.nl, CC0), the national parking register Amsterdam (area manager 363) keeps: the
//      paid areas (GEBIED REGELING usage BETAALDP), their outlines (GEOMETRIE GEBIED), their hours (TIJDVAK), their prices
//      (TARIEFDEEL) and the days priced as another (SPECIALE DAG: holidays as a Sunday, "ZONDAG"; King's Day free, "VRIJPARK").
// The streets are the national road file (NWB Wegen, Rijkswaterstaat, CC0, through PDOK): named road segments with their
// house numbers, joined end to end into blocks. Each bay goes on the block of its own street nearest to it, on the side it
// lies; a side takes the rule of most of its bays' kerb, quarter hour by quarter hour (scripts/cities/dutch-curbs.mjs), for
// a car without a permit: paid in the area's hours (flag 128), permit holders only (32 | 256), loading or another bay a car
// can't use (32), free, or never.
//
// Run: node scripts/cities/amsterdam.mjs [--refresh] [--as-of YYYY-MM-DD]   (the register's hours and prices on that day; inputs cached in private/cache/amsterdam/)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ST, SLOTS, windowSlots, frame, ringOf, inPolygon, bboxOf, covered, cover, MIN_COVER, normName, blocksOf, blockGrid, placeBays, sideWeek, rulesOf,
  pricedRules, priceTable, sidePrices,
  sideLabel, holidaysNL, fetchJson, fetchNwb, NWB_WFS, asOfArg, r5, r1, tally } from './dutch-curbs.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/amsterdam/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/amsterdam/';
const log = (...a) => console.error('[amsterdam]', ...a);

const RDW = (id, am = '363') => `https://opendata.rdw.nl/resource/${id}.json?$limit=50000&$where=areamanagerid='${am}'`;
export const SOURCES = {
  bays: { name: 'Parkeervakken (Gemeente Amsterdam)', url: 'https://api.data.amsterdam.nl/v1/parkeervakken/parkeervakken/?_format=geojson&_pageSize=5000',
    page: 'https://data.amsterdam.nl/datasets/9fTTpWWRaYqQaQ/parkeervakken/', file: 'bays.json', license: 'CC0 1.0' },
  nwb: { name: 'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', page: 'https://www.pdok.nl/introductie/-/article/nationaal-wegen-bestand-nwb-',
    url: NWB_WFS, file: 'nwb.json', license: 'CC0 1.0' },
  areas: { name: 'Open Data Parkeren: GEBIED REGELING (RDW)', url: RDW('qtex-qwd8'), file: 'rdw-area-regulations.json', page: 'https://opendata.rdw.nl/d/qtex-qwd8' },
  shapes: { name: 'Open Data Parkeren: GEOMETRIE GEBIED (RDW)', url: RDW('nsk3-v9n7'), file: 'rdw-area-shapes.json', page: 'https://opendata.rdw.nl/d/nsk3-v9n7' },
  regulations: { name: 'Open Data Parkeren: REGELING (RDW)', url: RDW('yefi-qfiq'), file: 'rdw-regulations.json', page: 'https://opendata.rdw.nl/d/yefi-qfiq' },
  hours: { name: 'Open Data Parkeren: TIJDVAK (RDW)', url: RDW('ixf8-gtwq'), file: 'rdw-hours.json', page: 'https://opendata.rdw.nl/d/ixf8-gtwq' },
  fares: { name: 'Open Data Parkeren: TARIEFDEEL (RDW)', url: RDW('534e-5vdg'), file: 'rdw-fares.json', page: 'https://opendata.rdw.nl/d/534e-5vdg' },
  days: { name: 'Open Data Parkeren: SPECIALE DAG (RDW)', url: RDW('hpi4-mynq'), file: 'rdw-special-days.json', page: 'https://opendata.rdw.nl/d/hpi4-mynq' },
};
export const PAGES = {
  hours: 'https://lokaleregelgeving.overheid.nl/CVDR733886',   // Nadere regels Parkeerverordening Amsterdam 2025, Bijlage I: the areas' hours
  tariffs: 'https://lokaleregelgeving.overheid.nl/CVDR732612',   // Parkeerverordening Amsterdam 2025: prices, the bays without parking tax
  holidays: 'https://www.amsterdam.nl/parkeren-op-feestdagen',
  ticket: 'https://www.amsterdam.nl/parkeerbon-betalen',
  towing: 'https://www.amsterdam.nl/regels-wegslepen-auto',
  fines: 'https://www2.om.nl/boetebase/',   // the Openbaar Ministerie's fines, 2026: R 397 h (loading), R 397 i (permit holders), R 584 (E1)
};
// The City's districts by the first letter of a bay's buurtcode
export const DISTRICTS = { A: 'Centrum', B: 'Westpoort', E: 'West', F: 'Nieuw-West', K: 'Zuid', M: 'Oost', N: 'Noord', S: 'Weesp', T: 'Zuidoost' };

// ---------- a bay's week for a car without a permit --------------------------------------------------------------------

const DAG = { zo: 0, ma: 1, di: 2, wo: 3, do: 4, vr: 5, za: 6 };
const mins = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : null; };
/** A regime's windows: its days (all week when it names none) and hours (all day when it has none; "09:00" to "09:00" too). */
export function regimeWindows(r) {
  const days = (r.dagen || []).map((d) => DAG[d]).filter((d) => d != null);
  const on = days.length ? days : [0, 1, 2, 3, 4, 5, 6];
  const from = mins(r.beginTijd), to0 = mins(r.eindTijd);
  if (from == null || to0 == null || from === to0) return [{ days: on, from: 0, to: 1440 }];
  return [{ days: on, from, to: to0 === 0 ? 1440 : to0 }];
}
// car sharing bays (E9 with a car sharing company's sign): never a visitor's
const SHARE = /autodate|greenwheels|mywheels|car2go|share ?now|deelauto/i;
/**
 * What a bay is for a car without a permit, in its sign's hours: E1 no parking, E5 taxis, E6a/E6b disabled drivers, E7 loading,
 * E8 other vehicles (mostly electric cars charging), E9 car sharing (no) or permit holders ("Belanghebbenden" and others),
 * Kiss & Ride (no), E10 a parking disc zone (a time limit). → 'no' | 'permit' | 'limited' | null (no sign of its own).
 */
export function signUse(r) {
  const e = String(r.eType || '').toUpperCase(), bord = String(r.bord || '');
  if (!e) return null;
  if (e === 'E9') return SHARE.test(bord) || /kiss/i.test(bord) ? 'no' : 'permit';
  if (e === 'E10') return 'limited';
  if (/^E(1|2|3|5|6A|6B|7|8)$/.test(e)) return 'no';
  return 'other';
}
const STATE = { no: ST.NO, permit: ST.PERMIT, limited: ST.LIMITED, other: ST.OTHER };
/**
 * One bay's week: `paid` = the paid area's week (a Uint8Array of 0/1, or null outside every paid area). A paid bay (FISCAAL) is
 * paid in the area's hours and free outside them; a free one (NIET FISCAAL) is free; a signed one (MULDER, or a paid bay with a
 * sign) is its sign's use in the sign's hours and an ordinary bay of its area outside them (a loading bay Monday to Friday 8 to
 * 9 is a paid bay at 10). An electric car's charging bay (E8) is no place for another car at any hour.
 * → { slots: Uint8Array(672) of ST, use } or { why }
 */
export function bayWeek(p, paid) {
  const soort = String(p.soort || '').toUpperCase();
  const base = new Uint8Array(SLOTS);
  if (/^NIET FISCA/.test(soort)) base.fill(ST.FREE);
  else for (let i = 0; i < SLOTS; i++) base[i] = !paid || !paid[i] ? ST.FREE : paid[i] === 2 ? ST.NO : ST.PAID;
  // A sign's regimes: where some carry hours, the ones with neither days nor hours are its header, not a window of their own
  // (Westerstraat's market bays: "E9" with nothing, then "E9 ma 07:00 to 17:00": permit holders on Monday market days only)
  let signs = (p.regimes || []).map((r) => ({ r, use: signUse(r) })).filter((x) => x.use);
  const timed = new Set(signs.filter((x) => x.r.beginTijd && x.r.eindTijd).map((x) => String(x.r.eType)));
  signs = signs.filter((x) => !timed.has(String(x.r.eType)) || (x.r.beginTijd && x.r.eindTijd));
  if (!signs.length) {
    if (soort === 'MULDER') return { why: `a signed bay with no sign (${p.eType || 'no eType'})` };
    return { slots: base, use: /^NIET FISCA/.test(soort) ? 'free' : paid ? 'paid' : 'free (outside every paid area)' };
  }
  const slots = base.slice();
  for (const { r, use } of signs) for (const w of regimeWindows(r)) for (const i of windowSlots(w)) slots[i] = Math.max(slots[i], STATE[use]);
  return { slots, use: signs.map((s) => `${s.r.eType} ${s.use}`).join(', ') };
}

// ---------- the paid areas (RDW) --------------------------------------------------------------------------------------

const DAYS = { ZONDAG: 0, MAANDAG: 1, DINSDAG: 2, WOENSDAG: 3, DONDERDAG: 4, VRIJDAG: 5, ZATERDAG: 6 };
const live = (from, to, today) => String(from).slice(0, 8) <= today && today < String(to || '29991231').slice(0, 8);
const hhmm = (v) => { const n = +v; return Math.floor(n / 100) * 60 + (n % 100); };
/** The price of an hour at a fare code (TARIEFDEEL, the part from minute 0), in euros; 0 for a free code, null when unknown. */
export function hourly(parts) {
  const p = (parts || []).filter((x) => +x.startdurationfarepart === 0)[0];
  if (!p) return null;
  const step = +p.stepsizefarepart || 0, amount = +p.amountfarepart || 0;
  return step ? Math.round(((amount * 60) / step) * 100) / 100 : null;
}
/**
 * Every paid area that applies today: { id, shapes (GeoJSON polygons: an area is often several), bb, week (Uint8Array: 1 paid,
 * 2 no parking, 0 free), rates (euros an hour), exception (a street section with its own rules, "_U01") }. An area's base
 * regulation sells the right to park by the hour in its windows (TIJDVAK, a day of the week), and a window is paid when a
 * right can be claimed in it (claimrightpossible J) at a price above zero; a window where none can be ("verbod 16-19", a rush
 * hour clearway) is no parking. Its cards (a day, evening, night or Sunday ticket: "_D0919", "_A1924", "_Z1219", "_N1904") are
 * products sold for those hours, not hours of their own, so they are left out. Special days (VRIJPARK) are the holidays'.
 */
const CARD = /_(A|D|Z|N)\d{4}$|_D24H$/;
export function paidAreas({ areas, shapes, hours, fares }, today) {
  const fareParts = {};
  for (const f of fares) if (live(f.startdatefarepart, f.enddatefarepart, today)) (fareParts[f.farecalculationcode] ||= []).push(f);
  // a regulation's week, and in each paid quarter hour its price an hour and the longest stay it sells (minutes, 0: none)
  const regWeek = new Map(), regRate = new Map(), regPrice = new Map(), regMax = new Map();
  for (const t of hours) {
    if (!live(t.startdatetimeframe, t.enddatetimeframe, today) || !(t.daytimeframe in DAYS) || CARD.test(t.regulationid)) continue;
    const from = hhmm(t.starttimetimeframe), to = hhmm(t.endtimetimeframe);
    if (to <= from) continue;
    const rate = t.claimrightpossible === 'J' ? hourly(fareParts[t.farecalculationcode]) : null;
    const v = t.claimrightpossible === 'N' ? 2 : rate ? 1 : 0;   // 0: a free code (TC0, NULTARIEF) or one with no price today
    if (!regWeek.has(t.regulationid)) { regWeek.set(t.regulationid, new Uint8Array(SLOTS)); regRate.set(t.regulationid, new Set());
      regPrice.set(t.regulationid, new Float32Array(SLOTS)); regMax.set(t.regulationid, new Int16Array(SLOTS)); }
    const w = regWeek.get(t.regulationid), pr = regPrice.get(t.regulationid), mx = regMax.get(t.regulationid);
    for (const i of windowSlots({ days: [DAYS[t.daytimeframe]], from, to })) {
      w[i] = Math.max(w[i], v);
      if (v === 1) { pr[i] = Math.max(pr[i], rate); mx[i] = +t.maxdurationright > 0 ? +t.maxdurationright : 0; }
    }
    if (rate) regRate.get(t.regulationid).add(rate);
  }
  // an area's outlines in force today (the register keeps older ones, and an area is often several polygons)
  const shapeOf = new Map(), iso = `${today.slice(0, 4)}-${today.slice(4, 6)}-${today.slice(6, 8)}`;
  for (const s of shapes) {
    const from = String(s.startdatearea || '').slice(0, 10), to = String(s.enddatearea || '9999').slice(0, 10);
    if (from > iso || to <= iso) continue;
    try { const g = wkt(s.areageometryastext); if (!shapeOf.has(s.areaid)) shapeOf.set(s.areaid, []); shapeOf.get(s.areaid).push(g); } catch { /* unreadable */ }
  }
  const by = new Map();
  for (const a of areas) {
    if (a.usageid !== 'BETAALDP' || !live(a.startdatearearegulation, a.enddatearearegulation, today) || !regWeek.has(a.regulationid)) continue;
    const sh = shapeOf.get(a.areaid);
    if (!sh) continue;
    if (!by.has(a.areaid)) by.set(a.areaid, { id: a.areaid, shapes: sh, bb: sh.map(bboxOf).reduce((p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])]),
      week: new Uint8Array(SLOTS), price: new Float32Array(SLOTS), max: new Int16Array(SLOTS), rates: new Set(), regs: [], exception: /_[A-Z]{1,2}\d{2}$/.test(a.areaid) });
    const x = by.get(a.areaid), w = regWeek.get(a.regulationid), pr = regPrice.get(a.regulationid), mx = regMax.get(a.regulationid);
    for (let i = 0; i < SLOTS; i++) { x.week[i] = Math.max(x.week[i], w[i]); if (pr[i] > x.price[i]) { x.price[i] = pr[i]; x.max[i] = mx[i]; } }
    for (const r of regRate.get(a.regulationid)) x.rates.add(r);
    x.regs.push(a.regulationid);
  }
  return [...by.values()];
}
/** WKT (POLYGON / MULTIPOLYGON, lon lat) → GeoJSON */
export function wkt(s) {
  const t = String(s || '').trim(), multi = /^MULTIPOLYGON/i.test(t);
  const nums = (ring) => ring.trim().split(',').map((p) => p.trim().split(/\s+/).map(Number));
  const body = t.replace(/^\w+\s*/, '');
  if (!multi) return { type: 'Polygon', coordinates: body.replace(/^\(\(|\)\)$/g, '').split(/\)\s*,\s*\(/).map(nums) };
  return { type: 'MultiPolygon', coordinates: body.replace(/^\(\(\(|\)\)\)$/g, '').split(/\)\)\s*,\s*\(\(/).map((poly) => poly.split(/\)\s*,\s*\(/).map(nums)) };
}
/** The paid week at a point: the paid areas holding it, a street section's own rules (an exception area) over its area's; with
 *  each quarter hour's price and longest stay (one shared object per combination of areas) */
const AT = new Map();
export function paidAt(pt, areas) {
  let hit = areas.filter((a) => pt[0] >= a.bb[0] && pt[0] <= a.bb[2] && pt[1] >= a.bb[1] && pt[1] <= a.bb[3] && a.shapes.some((g) => inPolygon(pt, g)));
  if (hit.some((a) => a.exception)) hit = hit.filter((a) => a.exception);
  if (!hit.length) return null;
  const key = hit.map((a) => a.id).sort().join('+');
  if (AT.has(key)) return AT.get(key);
  const w = new Uint8Array(SLOTS), price = new Float32Array(SLOTS), max = new Int16Array(SLOTS);
  for (const a of hit) for (let i = 0; i < SLOTS; i++) { w[i] = Math.max(w[i], a.week[i]); if (a.price[i] > price[i]) { price[i] = a.price[i]; max[i] = a.max[i]; } }
  const out = { week: w, price, max, areas: hit.map((a) => a.id), rates: [...new Set(hit.flatMap((a) => [...a.rates]))].sort((p, q) => p - q) };
  AT.set(key, out);
  return out;
}

// ---------- streets (NWB) ---------------------------------------------------------------------------------------------

// road kinds people park along: carriageways, residential yards ("erf"), parallel roads and other carriageways; never cycle
// paths, footpaths, bus lanes, parking lots, ramps
export const CAR_ROADS = new Set(['RB', 'ERF', 'PAR', 'OVB', 'NRB', 'VBW', 'VWG', 'HR', 'MRB', 'GRB', 'BST', 'RP', 'CADO']);
const RANK = { RB: 3, HR: 3, PAR: 2, VWG: 2, OVB: 2, NRB: 2, ERF: 1 };
/** NWB segments (PDOK, { p: properties, g: geometry }) of a municipality → segments for blocksOf */
export function nwbSegments(rows, gme) {
  const out = [];
  for (const { p, g } of rows) {
    if (p.gmeNaam !== gme || !p.sttNaam || !CAR_ROADS.has(p.bstCode) || !g) continue;
    const parts = g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : [];
    const coords = parts.flat().filter((c, i, a) => !i || c[0] !== a[i - 1][0] || c[1] !== a[i - 1][1]);
    if (coords.length < 2) continue;
    const side = (s, lo, hi) => (lo > 0 && hi > 0 ? { lo: Math.min(lo, hi), hi: Math.max(lo, hi), parity: s } : null);
    out.push({ id: String(Math.round(p.wvkId)), name: p.sttNaam.trim(), coords, a: String(p.jteIdBeg), z: String(p.jteIdEnd), rank: RANK[p.bstCode] || 0,
      nums: { L: side(p.hnrstrlnks, +p.eHnrLnks || 0, +p.lHnrLnks || 0), R: side(p.hnrstrrhts, +p.eHnrRhts || 0, +p.lHnrRhts || 0) } });
  }
  return out;
}

// ---------- the City's facts and words --------------------------------------------------------------------------------

export function cityJson({ bounds, fetched, holidays }) {
  return {
    id: 'amsterdam', name: 'Amsterdam', region: 'Netherlands', tz: 'Europe/Amsterdam',
    center: [52.3667, 4.8860], zoom: 15, bounds,   // the canal belt by the Jordaan: paid bays, loading bays and permit bays together
    languages: ['nl', 'en'],
    holidays, holidaysSource: PAGES.holidays, holidayRule: 'all',
    // a permit holders', loading or no parking bay: the Openbaar Ministerie's €130 fine (R 397 h, R 397 i, R 584) and €9 costs
    fine: '€139', tow: 'sometimes', fineSource: PAGES.fines,
    fineNote: 'Parking in a permit holders\' bay, a loading bay or a no parking spot: a €130 fine plus €9 administration costs; in a disabled bay €400. Not paying in a paid bay: a parking ticket (naheffingsaanslag) of €84.30 plus at least an hour\'s parking tax. Cars in a disabled or loading bay can be towed (€499 the first day)',
    agency: 'Gemeente Amsterdam, Parkeren', scheduleUrl: PAGES.hours,
    kinds: true,
    currency: 'EUR',   // the JSON-LD's price currency (scripts/cities/city-page.mjs)
    sources: [
      { name: SOURCES.bays.name, url: SOURCES.bays.page, license: 'CC0 1.0', fetched: fetched.bays },
      { name: 'Open Data Parkeren: paid areas, their hours, prices and special days (RDW)', url: 'https://opendata.rdw.nl/browse?category=Parkeren', license: 'CC0 1.0', fetched: fetched.rdw },
      { name: SOURCES.nwb.name, url: SOURCES.nwb.page, license: 'CC0 1.0', fetched: fetched.nwb },
      { name: 'Nadere regels Parkeerverordening Amsterdam 2025 (the areas\' hours, the holidays priced as Sundays, King\'s Day free)', url: PAGES.hours, license: 'Official publication', fetched: '2026-12-15' },
      { name: 'Feitenboekje parkeren en overlast 2026 (Openbaar Ministerie): the fines', url: PAGES.fines, license: 'Official publication', fetched: '2026-12-15' },
    ],
    credit: 'Parking data: Gemeente Amsterdam and RDW (CC0). Streets: NWB, Rijkswaterstaat (CC0).',
    creditUrl: SOURCES.bays.page,
    paidNote: 'Pay with a parking app or at the parking meter, with your licence plate',
    paidAfterpass: 'Not paying: a parking ticket (naheffingsaanslag) of €84.30 plus at least an hour\'s parking tax.',
    words: {
      what: 'parking rules', tagline: 'the paid, permit and loading bays of every street',
      source: 'Amsterdam\'s open data',
      rule: 'Almost every Amsterdam street is paid parking, around the clock in the centre and usually from 9 AM elsewhere; loading, permit holders\' and other signed bays have their own hours on their signs.',
      afterpass: 'Loading, permit holders\' and other signed bays: a car without the right to park there gets a €130 fine plus €9 costs, and can be towed.',
      dataNotes: 'The bays come from Amsterdam\'s parking bay data; each bay was put on the side of the street it lies on, and a side shows the rule of most of its bays, hour by hour. Paid hours come from the national parking register (RDW). A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on Amsterdam time. They come before a side\'s permit or loading hours start. Paid and free sides have none.',
      holidays: 'On public holidays paid parking keeps Sunday\'s hours, so a street with no Sunday hours is free then; on King\'s Day parking is free everywhere. Loading, permit holders\' and other signed bays apply on holidays too. CURB\'s colors and alerts already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in Dutch, as Stockholm's is in Swedish: a canal belt street's paid hours
    og: { h1: 'Weet waar je<br>kunt parkeren<br>in Amsterdam', h1Size: 62, sub: 'Betaald parkeren, laad- en losplaatsen en vergunninghouders, per straatkant, met meldingen.',
      from: 'met data van de Gemeente Amsterdam', no: 'BETAALD<br>PARKEREN', days: 'MA T/M ZA', time: '9 <span class="to">–</span> 24 <small>UUR</small>', tow: '',
      plate: 'Betaald <em>tot 24:00</em>' },
    words_nl: {
      tagline: 'de betaalde plekken, vergunningplekken en laad- en losplekken van elke straat',   // the rule's words in the copy's description (city-page.mjs headPairs)
      rule: 'Bijna elke straat in Amsterdam is betaald parkeren, in het centrum de klok rond en elders meestal vanaf 9.00 uur; laad- en losplaatsen, plekken voor vergunninghouders en andere vakken met een bord hebben eigen tijden op hun bord.',
      afterpass: 'Laden en lossen, vergunninghouders en andere vakken met een bord: een auto zonder recht om daar te staan krijgt een boete van € 130 plus € 9 kosten en kan worden weggesleept.',
      credit: 'Parkeerdata: Gemeente Amsterdam en RDW (CC0). Straten: NWB, Rijkswaterstaat (CC0).',
      dataNotes: 'De vakken komen uit de parkeervakkendata van Amsterdam; elk vak staat op de kant van de straat waar het ligt, en een kant toont de regel van de meeste vakken, uur na uur. De betaaltijden komen uit het Nationaal Parkeerregister (RDW). Een straat die de kaart leeg laat, ontbreekt in de data en is niet gratis.',
      alerts: 'Meldingen en agenda-herinneringen volgen de Amsterdamse tijd. Ze komen voordat de vergunning- of laad- en lostijden van een kant beginnen. Betaalde en gratis kanten krijgen er geen.',
      paidNote: 'Betaal met een parkeerapp of bij de parkeerautomaat, met je kenteken',
      paidAfterpass: 'Niet betaald: een naheffingsaanslag (parkeerbon) van € 84,30 plus minstens een uur parkeerbelasting.',
      holidays: 'Op feestdagen gelden voor betaald parkeren de tijden van zondag, dus een straat zonder zondagtijden is dan gratis; op Koningsdag parkeer je overal gratis. Laad- en losplaatsen, plekken voor vergunninghouders en andere vakken met een bord gelden ook op feestdagen. De kleuren en meldingen van CURB houden er al rekening mee.',
      fineNote: 'Parkeren op een plek voor vergunninghouders, een laad- en losplaats of bij een parkeerverbod: een boete van € 130 plus € 9 administratiekosten; op een gehandicaptenparkeerplaats € 400. Niet betalen op een betaalde plek: een naheffingsaanslag (parkeerbon) van € 84,30 plus minstens een uur parkeerbelasting. Auto\'s op een gehandicaptenparkeerplaats of laad- en losplaats kunnen worden weggesleept (€ 499 voor het eerste etmaal)',
      agency: 'Gemeente Amsterdam, Parkeren',
      // the sources' names, in the order of `sources`
      sources: ['Parkeervakken (Gemeente Amsterdam)', 'Open Data Parkeren: de betaalgebieden, hun tijden, tarieven en speciale dagen (RDW)',
        'Nationaal Wegenbestand (NWB) Wegen (Rijkswaterstaat, via PDOK)', 'Nadere regels Parkeerverordening Amsterdam 2025 (de tijden per gebied, feestdagen als zondag, Koningsdag gratis)',
        'Feitenboekje parkeren en overlast 2026 (Openbaar Ministerie): de boetes'],
    },
  };
}

// ---------- build --------------------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
async function fetchBays() {
  const all = [];
  let url = SOURCES.bays.url;
  for (let p = 1; url && p < 300; p++) {
    const j = await fetchJson(url, { headers: { 'Accept-Crs': 'EPSG:4326' } });
    all.push(...j.features);
    url = ((j._links || []).find((l) => l.rel === 'next') || {}).href;
  }
  return all;
}

const unnamed = (s) => !s || /^onbekend$/i.test(String(s).trim());
async function main() {
  const refresh = process.argv.includes('--refresh'), asOf = asOfArg(), today = asOf.replace(/-/g, '');
  const bays = await cached(SOURCES.bays.file, fetchBays, refresh);
  if (bays.length < 200000 || !bays[0].properties || !('soort' in bays[0].properties) || !('regimes' in bays[0].properties)) throw new Error(`bays: ${bays.length} or a missing field (the API changed)`);
  const nwb = await cached(SOURCES.nwb.file, () => fetchNwb('Amsterdam'), refresh);
  const rdw = {};
  for (const k of ['areas', 'shapes', 'regulations', 'hours', 'fares', 'days']) rdw[k] = await cached(SOURCES[k].file, () => fetchJson(SOURCES[k].url), refresh);
  log(`${bays.length} bays, ${nwb.length} NWB segments, RDW: ${rdw.areas.length} area regulations, ${rdw.shapes.length} outlines, ${rdw.hours.length} windows`);

  // 1. the paid areas and the holidays: dates priced as a Sunday (ZONDAG) or free (VRIJPARK), 2026 and 2027
  const areas = paidAreas(rdw, today);
  const special = rdw.days.filter((d) => /^202[67]/.test(d.datespecialday)).map((d) => ({ iso: `${d.datespecialday.slice(0, 4)}-${d.datespecialday.slice(4, 6)}-${d.datespecialday.slice(6, 8)}`, kind: d.namespecialday }));
  const names = { ...holidaysNL(2026), ...holidaysNL(2027) };
  const holidays = Object.fromEntries(special.map((d) => [d.iso, names[d.iso] || (d.kind === 'VRIJPARK' ? "King's Day" : 'Public holiday')]).sort());
  const sundays = special.filter((d) => d.kind === 'ZONDAG').map((d) => d.iso);
  log(`${areas.length} paid areas; special days`, special.map((d) => d.iso + ' ' + d.kind).join(', '));

  // 2. the streets
  const F = frame(52.37, 4.89);
  const segs = nwbSegments(nwb, 'Amsterdam'), blocks = blocksOf(segs);
  const byName = new Map();
  for (const b of blocks) { b.len = F.lineLen(b.coords); const k = normName(b.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(b); }
  log(`${segs.length} NWB segments → ${blocks.length} blocks`);

  // 3. each bay's week, then its block side
  const noWeek = [], placed = [];
  const district = new Map();
  for (const f of bays) {
    const p = f.properties, pts = ringOf(f.geometry);
    if (pts.length < 3) { noWeek.push(`${p.straatnaam}: no outline`); continue; }
    const c = pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length], [0, 0]);
    const paid = /^FISCAAL$/i.test(p.soort) || /^MULDER$/i.test(p.soort) ? paidAt(c, areas) : null;
    const w = bayWeek(p, paid && paid.week);
    if (w.why) { noWeek.push(`${p.straatnaam}: ${w.why}`); continue; }
    placed.push({ points: pts, slots: w.slots, use: w.use, name: p.straatnaam, id: p.id, soort: p.soort, eType: p.eType || '', type: p.type,
      // a bay whose street the data doesn't name ("ONBEKEND") goes on the nearest street it lies along, lying as it does
      orient: !unnamed(p.straatnaam) ? '' : p.type === 'Langs' ? 'along' : p.type === 'Haaks' ? 'across' : '', district: DISTRICTS[String(p.buurtcode || '').charAt(0)] || '',
      rates: paid ? paid.rates : [], areas: paid ? paid.areas : [], price: paid && paid.price, max: paid && paid.max });
  }
  const near = blockGrid(blocks, F);
  const { sides, out: noBlock } = placeBays(placed, (bay) => (unnamed(bay.name) ? near(bay.points[0], 20) : byName.get(normName(bay.name)) || []), F, { maxD: 40 });
  log(`bays placed on ${sides.size} sides; no week ${noWeek.length}, no block ${noBlock.length}`);

  // 4. each side's rule
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], lens = { paid: 0, never: 0, timed: 0, free: 0 }, paidFacts = [], prices = priceTable();
  for (const [key, bs] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id), cv = cover(covered(bs.map((x) => [x.t0, x.t1]), b.len), b.len);
    const r = cv < MIN_COVER ? { skip: `bays cover under ${MIN_COVER * 100}% of its kerb` } : sideWeek(bs);
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.name, why: r.skip, cover: r1(cv * 100), uses: Object.keys(tally(bs, (x) => x.use)) }); continue; }
    // the paid card's price for each paid rule: the rates an hour (a span where they vary) and the longest stay, from the paid
    // bays' areas in the rule's quarter hours
    const rules = pricedRules(rulesOf(r, { sundays, sundaysName: 'sundays' }), sidePrices(bs), prices);
    lens[r.kind] += Math.min(bs.reduce((s, x) => s + x.len, 0), b.len);
    if (r.kind === 'paid') {
      const rates = [...new Set(bs.flatMap((x) => x.rates))].sort((p, q) => p - q);
      paidFacts.push({ c: id, side: lr, rates, areas: [...new Set(bs.flatMap((x) => x.areas))].sort() });
    }
    if (!kept.has(id)) kept.set(id, { b, sides: {}, district: tally(bs, (x) => x.district) });
    kept.get(id).sides[lr] = { rules, kind: r.kind, week: r.week, top: Object.entries(tally(bs, (x) => x.use)).sort((p, q) => q[1] - p[1])[0][0] };
  }

  // 5. blocks
  const out = [], kinds = { paid: 0, never: 0, timed: 0, free: 0 }, mainUse = {};
  let ruleCount = 0;
  for (const [id, { b, sides: sd, district: dt }] of kept) {
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length;
      const uses = (mainUse[sd[lr].kind] ||= {}); uses[sd[lr].top] = (uses[sd[lr].top] || 0) + 1;
      return [lr, sideLabel(b.coords, lr, F), sd[lr].rules]; });
    const hood = Object.entries(dt).sort((p, q) => q[1] - p[1])[0]?.[0] || '';
    out.push({ c: 'n' + id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(hood ? { h: hood } : {}), ...(b.n ? { n: b.n } : {}), ...(b.o ? { o: b.o } : {}),
      // its line to 5 decimals (about a metre), points that round onto the one before dropped: the file stays under 6 MB
      g: b.coords.map(([lo, la]) => [r5(lo), r5(la)]).filter((q, i, a) => !i || q[0] !== a[i - 1][0] || q[1] !== a[i - 1][1]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 6. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, asOf, preview: true, sources: [SOURCES.bays.page, 'https://opendata.rdw.nl/browse?category=Parkeren', SOURCES.nwb.page],
      license: 'Bays: Gemeente Amsterdam, CC0 1.0. Paid hours: RDW Open Data Parkeren, CC0 1.0. Streets: NWB Wegen, Rijkswaterstaat, CC0 1.0. This file: CC0 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = "n" + the block\'s first NWB wegvak id; paid sides (flag 128; holidays priced as Sundays as rules on the listed dates `dates.sundays`, flag 129), permit holders only (32 | 256 | 1), loading or other no parking hours (32 | 1), never sides (1 | 32, all week), free sides with no rules; a side not listed is not in the data' },
    // the holidays priced as a Sunday, named by every paid side's holiday rules
    dates: { sundays: [...sundays].sort() },
    // the paid card's prices (index.html paidCard), named by each paid rule's rule[7]
    paid: prices.paid,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays, fetched: { bays: fetched(SOURCES.bays.file), nwb: fetched(SOURCES.nwb.file), rdw: fetched(SOURCES.areas.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, preview: true,
    in: { bays: bays.length, soort: tally(bays, (x) => x.properties.soort), eType: tally(bays, (x) => x.properties.eType || '(none)'), nwbSegments: nwb.length,
      carSegments: segs.length, blocks: blocks.length, paidAreas: areas.length },
    meaning: 'A bay for a car without a permit: FISCAAL paid in its area\'s hours (RDW), NIET FISCAAL free, a sign (regimes) in its hours: E9 permit holders (car sharing and Kiss & Ride: no parking), E1, E5, E6a, E6b, E7, E8: no parking, E10 a parking disc zone (a time limit, not drawn); outside the sign\'s hours an ordinary bay of its area. Electric car charging bays (E8) are no place for other cars at any hour.',
    hours: { unreadable: noWeek.length, examples: noWeek.slice(0, 10) },
    placement: { method: 'Each bay on the block of its own street (NWB, the same name) nearest to it within 40 m, along it (not past its ends); a bay whose street the data leaves unnamed ("ONBEKEND") on the nearest block within 20 m it lies along, lying as it does (a bay along the kerb along the block, one at a right angle across it). Its side is where most points of its outline lie.',
      placed: placed.length - noBlock.length, noBlock: noBlock.length, noBlockExamples: noBlock.slice(0, 15).map((x) => `${x.name} (${x.id}, ${x.use})`) },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.cover}% of its kerb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its bays cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: out.length, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse,
      permitSides: [...kept.values()].reduce((t, k) => t + Object.values(k.sides).filter((s) => s.rules.some((x) => x[5] & 256)).length, 0),
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    // the paid card's prices (segments.json `paid`): each paid side's rates an hour (RDW TARIEFDEEL), its areas, the table's entries
    paidFacts: { sides: paidFacts.length, rates: tally(paidFacts, (x) => x.rates.map((v) => '€' + v.toFixed(2)).join(' / ')), entries: prices.paid, examples: paidFacts.slice(0, 8) },
    holidays: { kept: holidays, source: SOURCES.days.page, rule: 'RDW SPECIALE DAG for area manager 363: on "ZONDAG" days the paid hours are the Sunday\'s (each paid side\'s Sunday windows as listed rules), on "VRIJPARK" (King\'s Day) parking is free. Signs (permit, loading, no parking) run on holidays too.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/amsterdam/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
