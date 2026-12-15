#!/usr/bin/env node
// Brussels (the Brussels-Capital Region, Belgium) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/brussels.md), in
// French, Belgium's Dutch and English: the Region is bilingual, so the page offers both of its languages and English.
//
// What the Region publishes, and what this build reads (parking.brussels, the Region's parking agency; CC BY 4.0, credit
// "parking.brussels"; served by its WFS, ows.parking.brussels):
//   1. on_street, "Offre de stationnement en voirie": 259,537 parking spaces as points, from the agency's 2020 field survey, kept up
//      to date at least twice a year. Each names its street side (si_id), its tariff zone (typreg), its regulation (code_metier, a
//      code of the rule table), what it is reserved for (typres: deliveries, disabled drivers, taxis, car sharing, charging ...), its
//      commune (muniscode) and how many car lengths it holds (evp; 1 evp = 5 m).
//   2. regulation_surfaces, "Règles et zones de stationnement en voirie": 94 rows, one per code and time window: the zone (red,
//      orange, grey, green, blue, residents only, trucks, events), whether it is paid, paid except for card holders, a parking disc
//      or reserved, its days and hours, the longest stay, what 30, 60, 120, 180 and 240 minutes cost, and the flat fee for not paying.
//   3. demand_by_street_side_2023: the 30,756 street sides the spaces' si_id names (99.8% of them), each a line along its own side of
//      the street with its street in French and Dutch and its first and last house number.
//   4. OpenStreetMap (ODbL, © OpenStreetMap contributors) for the street centerlines: a block is an OSM road cut at its junctions
//      (scripts/cities/barcelona.mjs blocksOf), its id the OSM nodes at its two ends. data/brussels/segments.json is then a derived
//      database of OpenStreetMap, offered under the ODbL, as Madrid's and Barcelona's are.
//   5. Belgium's ten legal public holidays (scripts/cities/dutch-curbs.mjs holidaysBE). The communes' regulations stop the paid hours
//      on Sundays and legal holidays ("à l'exception des dimanches et des jours fériés légaux", the City of Brussels's, 14 December
//      2026); a zone paid seven days a week is paid on them too ("y compris les dimanches et jours fériés légaux").
//
// Each space goes on the block of its own street (by the street side's French or Dutch name) nearest to it, and on the side its
// street side's line lies on; a side takes the rule of most of its spaces' kerb, quarter hour by quarter hour, for a car without a
// residents' card (scripts/cities/dutch-curbs.mjs sideWeek): paid in its zone's hours (flag 128; 129 where the zone is paid every
// day), a blue zone (free with the parking disc up to its longest stay in its hours, flag 512, the card's entry at rule[7]),
// residents only (32 | 256 | 1), no parking (a reserved space: 32 | 1), free, or left out (a space whose rule the data doesn't give,
// a 30 or 60 minute or shop & go space, whose hours it doesn't give).
//
// Run: node scripts/cities/brussels.mjs [--refresh]   (inputs cached in private/cache/brussels/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ST, FLAG, SLOTS, windowSlots, frame, covered, cover, MIN_COVER, blockGrid, sideWeek, rulesOf, limitRules, limitAt, priceTable, paidEntry,
  sideLabel, holidaysBE, fetchText, r6, r1, tally } from './dutch-curbs.mjs';
import { blocksOf } from './barcelona.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/brussels/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/brussels/';
const log = (...a) => console.error('[brussels]', ...a);

const WFS = 'https://ows.parking.brussels/ws/ParkingBrussels/ows?service=WFS&version=2.0.0&request=GetFeature&outputFormat=csv&srsName=EPSG:4326&sortBy=id';
const RULE_FIELDS = 'code,type_validity,niscode,typreg_nameeng,type_nameeng,startday_nameeng,endday_nameeng,starthour,endhour,maxtime,freetime,charge30,charge60,charge120,charge180,charge240,chargeextra,fee';
export const LICENSE = 'CC BY 4.0';
export const SOURCES = {
  spaces: { name: 'Offre de stationnement en voirie / Parkeeraanbod op de openbare weg (parking.brussels)', layer: 'ParkingBrussels:on_street', file: 'spaces.csv', pages: 3,
    page: 'https://datastore.brussels/web/data/dataset/e0396d91-4f11-11ef-b5dd-f020ff9afd75' },
  rules: { name: 'Règles et zones de stationnement en voirie / Parkeerregels en -zones op de openbare weg (parking.brussels)', layer: 'ParkingBrussels:regulation_surfaces', file: 'rules.csv',
    page: 'https://datastore.brussels/web/data/dataset/3a549366-4a95-11ef-9cb4-f020ff9afd75' },
  sides: { name: 'Street sides of the 2023 parking demand survey (parking.brussels)', layer: 'ParkingBrussels:demand_by_street_side_2023', file: 'street-sides.csv',
    page: 'https://ows.parking.brussels/ws/ParkingBrussels/ows?service=WFS&request=GetCapabilities' },
  // the Region's roads, in four boxes (the public Overpass servers turn a query this size away when they are busy)
  osm: { file: 'osm-ways.json', url: 'https://overpass-api.de/api/interpreter',
    boxes: ['50.755,4.235,50.8375,4.3625', '50.755,4.3625,50.8375,4.49', '50.8375,4.235,50.92,4.3625', '50.8375,4.3625,50.92,4.49'],
    query: (box) => `[out:json][timeout:300];way["highway"~"^(motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian)$"](${box});out body geom;` },
};
export const PAGES = {
  zones: 'https://parking.brussels/fr/zones-de-stationnement',
  communes: 'https://parking.brussels/fr/communes',
  // the City of Brussels's parking regulation, coordinated version voted on 14 December 2026 (its zones' hours, holidays and fees)
  city: 'https://www.brussels.be/sites/default/files/bxl/workflow/14-12-2026s/14%2012%202026%20OJ%20point_punt%20(137)/137_R%C3%A8glement%20FR%20(version%20coordonn%C3%A9e).pdf',
  license: 'https://creativecommons.org/licenses/by/4.0/legalcode',
  holidays: 'https://www.belgium.be/fr/la_belgique/connaitre_le_pays/la_belgique_en_bref/jours_feries',
};

// ---------- the rule table --------------------------------------------------------------------------------------

const DAY = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
const minutes = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(h).trim()); if (!m) return null; const v = +m[1] * 60 + +m[2]; return v === 1439 ? 1440 : v; };   // 23:59 ends the day
const num = (v) => (v === '' || v === '-' || v == null ? null : Number(v));
/** "Monday" to "Saturday" → [1, 2, 3, 4, 5, 6]; "Saturday" to "Sunday" → [6, 0]; "Sunday" to "Sunday" → [0] */
export function daysOf(start, end) {
  const a = DAY[start], b = DAY[end];
  if (a == null || b == null) return null;
  const out = [];
  for (let d = a; ; d = (d + 1) % 7) { out.push(d); if (d === b) break; }
  return out;
}
/** The zone's words for the paid card, as its signs name it; grey and green zones are free for a residents' card holder. */
export function zoneName(zone, type) {
  const z = String(zone || '').replace(/ \((week|weekend)\)$/, '');
  const name = { 'Red zone': 'Red zone', 'Orange zone': 'Orange zone', 'Grey zone': 'Grey zone', 'Green zone': 'Green zone' }[z];
  if (!name) return '';
  return type === 'Payable except permit' ? `${name} (free with a residents' card)` : name;
}
/** What each further hour of a stay costs (the rule table's prices for 30, 60, 120, 180 and 240 minutes, then each extra hour),
 *  within the longest stay: red [3.6, 5.6] (€0.90 the first half hour, €2.70 the second, €5.60 the second hour). */
export function hourlyRates(r) {
  const c30 = num(r.charge30), c60 = num(r.charge60), c120 = num(r.charge120), c180 = num(r.charge180), c240 = num(r.charge240), extra = num(r.chargeextra);
  const max = num(r.maxtime) || Infinity, out = [];
  const first = c60 != null ? c60 : c30 != null ? c30 * 2 : null;
  if (first == null) return out;
  out.push(first);
  const steps = [[120, c120, c60], [180, c180, c120], [240, c240, c180]];
  for (const [end, total, before] of steps) if (end - 60 < max && total != null && before != null) out.push(+(total - before).toFixed(2));
  if (max > 240 && extra != null) out.push(extra);
  return out.filter((v) => v > 0);
}
/** A blue zone's card line: residents' cards (the "cartes de dérogation") park there without a limit (the City of Brussels's
 *  regulation, art. 7 §5; parking.brussels's zones page). */
export const BLUE_ZONE = 'Blue zone (no limit with a residents\' card)';
/** The hours of a zone whose commune's regulation says otherwise than the rule table: the City of Brussels's blue zone, 9 to 21 in
 *  the table, "tous les jours de la semaine de 9 heures à 19 heures à l'exception des dimanches et des jours fériés légaux" in its
 *  regulation (art. 7 §4, the coordinated version voted on 14 December 2026): the regulation's. */
export const OWN_HOURS = { PB04A40: { from: 540, to: 1140 } };
/**
 * The rule table → { code: { windows: [{ days, from, to, use: 'paid' | 'limited' | 'permit' | 'no' | 'other', entry, max, sunday }],
 * fee } }. Event rows (only on match and concert days, which the data doesn't list) are left out; secondary rows add their
 * windows to the dominant one's (Schaerbeek's red zone, green after 6 PM). `max`: the longest stay, in minutes (a blue zone's).
 */
export function readRules(rows) {
  const out = {};
  for (const r of rows) {
    if (!r.code || r.code === 'FREE' || r.type_validity === 'event-based') continue;
    const own = r.type_validity === 'dominant' && OWN_HOURS[r.code];
    const days = daysOf(r.startday_nameeng, r.endday_nameeng), from = own ? own.from : minutes(r.starthour), to = own ? own.to : minutes(r.endhour);
    if (!days || from == null || to == null) throw new Error(`rules: ${r.code} has no days or hours (${r.startday_nameeng}-${r.endday_nameeng} ${r.starthour}-${r.endhour})`);
    const type = r.type_nameeng, zone = r.typreg_nameeng;
    // a zone paid around the clock (Schaerbeek's PB15A32 on Rue d'Aerschot, 00:00 to 23:59 every day; the commune's page names only
    // a 9 to 21 zone every day) is left out until the Region confirms it
    const allHours = days.length === 7 && from === 0 && to === 1440;
    const use = (type === 'Payable' || type === 'Payable except permit') && !allHours ? 'paid' : type === 'Disk' ? 'limited'
      : type === 'Reserved' && /Resident reserved/.test(zone) ? 'permit' : type === 'Reserved' && /Truck zone/.test(zone) ? 'no' : 'other';
    const entry = use === 'paid' ? paidEntry(hourlyRates(r), [num(r.maxtime) || 0], zoneName(zone, type)) : null;
    (out[r.code] ||= { windows: [], fee: num(r.fee), zone, type }).windows.push({ days, from, to, use, entry, max: num(r.maxtime) || 0, sunday: days.includes(0), why: `${zone} (${type})` });
  }
  return out;
}

// what a space is reserved for (typres, the agency's table): for a car without a card, no parking, except the short stay zones (30
// and 60 minutes, shop & go: a time limit whose hours the table doesn't give) and the two it doesn't explain ("Zone E1", "Autre"),
// all three unknown: a side of them stays out, and a few of them on a side don't change its rule (a blue zone's is the limit drawn)
export const RESERVED = { 1: 'delivery', 2: 'trucks', 3: 'buses', 5: 'disabled drivers', 6: 'taxis', 8: 'diplomats', 9: 'police', 10: 'motorcycles',
  11: 'bicycles', 12: 'kiss & ride', 13: 'delivery zone', 14: 'kiss & ride zone', 16: '30 minute zone', 17: '60 minute zone', 18: 'shop & go zone',
  19: 'electric charging', 20: 'car sharing', 21: 'coach drop-off', 22: 'coach waiting', 23: 'coach overnight', 24: 'truck zone', 25: 'zone E1', 26: 'other' };
const UNKNOWN = new Set([16, 17, 18, 25, 26]);
const STATE = { free: ST.FREE, paid: ST.PAID, permit: ST.PERMIT, no: ST.NO, limited: ST.LIMITED, other: ST.OTHER };
/** A space's week for a car without a card: { slots, use, why, entries (by quarter hour: the paid card's entry), lim (a blue zone's
 *  longest stay, in minutes, by quarter hour), sunday }. */
export function spaceWeek(p, rules) {
  const slots = new Uint8Array(SLOTS), entries = new Array(SLOTS).fill(null), typres = +p.typres || 0;
  const all = (use, why) => { slots.fill(STATE[use]); return { slots, entries, use, why }; };
  if (typres) return all(UNKNOWN.has(typres) ? 'other' : 'no', RESERVED[typres] || `reserved ${typres}`);
  if (p.code === 'FREE') return all('free', 'free');
  const rule = rules[p.code];
  if (!rule) return all('other', `code ${p.code} not in the rule table`);
  const paid = rule.windows.filter((w) => w.use === 'paid'), disc = rule.windows.filter((w) => w.use === 'limited');
  // a blue zone: free with the parking disc up to its longest stay in its hours, free outside them
  if (!paid.length && disc.length) {
    const lim = new Int16Array(SLOTS);
    slots.fill(ST.FREE);
    for (const w of rule.windows) for (const i of windowSlots(w)) { slots[i] = w.use === 'limited' ? ST.LIMITED : ST.OTHER; lim[i] = w.use === 'limited' ? w.max : 0; }
    return { slots, entries, lim, use: 'limited', why: disc[0].why, sunday: disc.some((w) => w.sunday) };
  }
  if (!paid.length) return all(rule.windows[0].use, rule.windows[0].why);
  slots.fill(ST.FREE);
  for (const w of rule.windows) for (const i of windowSlots(w)) {
    slots[i] = w.use === 'paid' ? ST.PAID : w.use === 'limited' ? ST.LIMITED : ST.OTHER;
    entries[i] = w.use === 'paid' ? w.entry : null;
  }
  return { slots, entries, use: 'paid', why: paid[0].why, sunday: paid.some((w) => w.sunday) };
}

const top = (arr, key) => Object.entries(tally(arr, key)).sort((p, q) => q[1] - p[1])[0][0];
const hm = (m) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m / 60);
const minutesOf = (h) => (typeof h === 'string' ? +h.split(':')[0] * 60 + +h.split(':')[1] : h * 60);
/**
 * A side's rule from its spaces (`bays`: { len, slots, entries, lim, use, sunday }), quarter hour by quarter hour (dutch-curbs.mjs
 * sideWeek): → { kind, rules } or { skip }. A paid side is paid on holidays too (flag 1) where the zone of most of its paid kerb
 * is paid every day of the week, and its paid hours are cut where the price changes (Schaerbeek's red zone until 6 PM, green
 * after), each rule naming the card's entry most of its paid kerb has then (rule[7], a key of `prices.paid`, the file's table).
 * A blue zone side is time limited the same way: its hours flagged 512 (and 1 where most of its zone holds on Sundays), each rule
 * naming its longest stay and the disc (BLUE_ZONE's entry); one whose limit the data gives no stay for stays out.
 */
export function sideRules(bays, prices) {
  const r = sideWeek(bays, { limited: true });
  if (r.skip) return r;
  const len = (xs) => xs.reduce((t, x) => t + x.len, 0);
  if (r.kind === 'limit') {
    if (r.week.some((s, i) => s === ST.LIMITED && !limitAt(bays, i))) return { skip: 'a time limit the data gives no hours for' };
    const disc = bays.filter((x) => x.use === 'limited'), flag = len(disc.filter((x) => x.sunday)) * 2 > len(disc) ? FLAG.NOT_SUSPENDED : 0;
    return { kind: 'limit', rules: limitRules(r.week, (i) => limitAt(bays, i), (max) => ({ max, disc: true, zone: BLUE_ZONE }), prices, flag) };
  }
  let rules = rulesOf(r);
  if (r.kind === 'paid') {
    const paidBays = bays.filter((x) => x.use === 'paid');
    const flag = len(paidBays.filter((x) => x.sunday)) * 2 > len(paidBays) ? FLAG.NOT_SUSPENDED : 0;
    const entryAt = (i) => { const by = new Map();
      for (const x of paidBays) { const e = x.entries[i]; if (x.slots[i] === ST.PAID && e) { const j = JSON.stringify(e); by.set(j, (by.get(j) || 0) + x.len); } }
      return by.size ? [...by.entries()].sort((p, q) => q[1] - p[1])[0][0] : null; };
    const keyOf = (json) => { if (!prices.keys.has(json)) { const k = 'p' + (prices.keys.size + 1); prices.keys.set(json, k); prices.paid[k] = JSON.parse(json); } return prices.keys.get(json); };
    rules = rules.flatMap(([day, from, to, weeks, months, flags]) => {
      const z = minutesOf(to), runs = [];   // [first minute, entry] of each stretch of one price
      for (let m = minutesOf(from); m < z; m += 15) { const e = entryAt((day * 96 + m / 15) % SLOTS); if (!runs.length || runs[runs.length - 1][1] !== e) runs.push([m, e]); }
      return runs.map(([m, e], i) => [day, hm(m), hm(i + 1 < runs.length ? runs[i + 1][0] : z), weeks, months, flags | flag, ...(e ? [0, keyOf(e)] : [])]);
    });
  }
  return { kind: r.kind, rules };
}

// ---------- names ---------------------------------------------------------------------------------------------------

// The agency's Dutch street names (and a few French ones) went through a wrong code page once, twice or three times: "FranÃƒÂ§ois
// Ruytinxstraat", "Rue Val├¿re Broekaert". Each round is undone: Windows-1252 (or Latin-1) characters back to bytes, read as UTF-8,
// and the DOS code page's "├" followed by a second byte.
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
const CP850_HIGH = 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ';
const utf8 = new TextDecoder('utf-8', { fatal: true });
export function fixText(s) {
  let t = String(s ?? '');
  t = t.replace(/├(.)/g, (m, c) => { const i = CP850_HIGH.indexOf(c); if (i < 0) return m; try { return utf8.decode(Uint8Array.from([0xc3, 0x80 + i])); } catch (_) { return m; } });
  for (let round = 0; round < 4 && /[ÃÂ][\u0080-¿Œ-™]/.test(t); round++) {
    const bytes = [];
    for (const ch of t) { const c = ch.charCodeAt(0); if (c < 0x100) bytes.push(c); else if (CP1252[ch] != null) bytes.push(CP1252[ch]); else { bytes.length = 0; break; } }
    if (!bytes.length) break;
    try { t = utf8.decode(Uint8Array.from(bytes)); } catch (_) { break; }
  }
  return t.replace(/\s+/g, ' ').trim();
}
/** A street name to compare two sources' spellings: "Rue Antoine Bréart" = "rue antoine breart"; "Sint-Pieterssteenweg" = "sint pieterssteenweg". */
export const nameKey = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'.,()]/g, ' ').replace(/[-/]/g, ' ').replace(/\s+/g, ' ').trim();
/** A street as Brussels signs it, French above Dutch: "Rue de la Loi / Wetstraat"; one name where both are the same. */
export const both = (fr, nl) => { const f = fixText(fr), n = fixText(nl); return !n || nameKey(n) === nameKey(f) ? f || n : !f ? n : `${f} / ${n}`; };
// OSM in Brussels: name "Rue de la Loi - Wetstraat", name:fr "Rue de la Loi", name:nl "Wetstraat"
const osmNames = (t) => {
  const fr = t['name:fr'], nl = t['name:nl'], parts = String(t.name || '').split(' - ');
  return { fr: fr || (parts.length === 2 ? parts[0] : t.name || ''), nl: nl || (parts.length === 2 ? parts[1] : '') };
};
// the communes (NIS code → French / Dutch), the neighbourhoods of the welcome card
export const COMMUNES = { 21001: ['Anderlecht', 'Anderlecht'], 21002: ['Auderghem', 'Oudergem'], 21003: ['Berchem-Sainte-Agathe', 'Sint-Agatha-Berchem'],
  21004: ['Bruxelles', 'Brussel'], 21005: ['Etterbeek', 'Etterbeek'], 21006: ['Evere', 'Evere'], 21007: ['Forest', 'Vorst'], 21008: ['Ganshoren', 'Ganshoren'],
  21009: ['Ixelles', 'Elsene'], 21010: ['Jette', 'Jette'], 21011: ['Koekelberg', 'Koekelberg'], 21012: ['Molenbeek-Saint-Jean', 'Sint-Jans-Molenbeek'],
  21013: ['Saint-Gilles', 'Sint-Gillis'], 21014: ['Saint-Josse-ten-Noode', 'Sint-Joost-ten-Node'], 21015: ['Schaerbeek', 'Schaarbeek'], 21016: ['Uccle', 'Ukkel'],
  21017: ['Watermael-Boitsfort', 'Watermaal-Bosvoorde'], 21018: ['Woluwe-Saint-Lambert', 'Sint-Lambrechts-Woluwe'], 21019: ['Woluwe-Saint-Pierre', 'Sint-Pieters-Woluwe'] };
const communeName = (nis) => (COMMUNES[nis] ? both(...COMMUNES[nis]) : '');
/** A house number's numeric part ("13A" → 13, "61/1" → 61, "2BIS" → 2), or null. */
export const houseNumber = (s) => { const m = /^\s*(\d+)/.exec(String(s ?? '')); return m && +m[1] > 0 ? +m[1] : null; };

// ---------- placing the spaces ----------------------------------------------------------------------------------------

const F = frame(50.846, 4.352);   // metres around the Grand-Place
/**
 * Each space → the block of its own street nearest to it within `maxD` m, along it (not past its ends). `near(ll, r)` the blocks
 * within r m (dutch-curbs.mjs blockGrid), `keysOf(space)` its street's keys (the street side's French and Dutch names); blocks
 * carry theirs (`b.keys`). → { placed: [{ space, block, d, t, side }], unplaced: [space] }
 */
export function placeSpaces(spaces, near, keysOf, { maxD = 30 } = {}) {
  const placed = [], unplaced = [];
  for (const sp of spaces) {
    const keys = keysOf(sp);
    let best = null;
    if (keys.length) for (const b of near(sp.ll, maxD)) {
      if (!b.keys.some((k) => keys.includes(k))) continue;
      const h = F.along(sp.ll, b.coords);
      if (!h || h.d > maxD || h.t < 0.5 || h.t > b.len - 0.5) continue;
      if (!best || h.d < best.d) best = { block: b, d: h.d, t: h.t, side: h.side };
    }
    if (best) placed.push({ space: sp, ...best }); else unplaced.push(sp);
  }
  return { placed, unplaced };
}
/**
 * The OSM street a street side's line runs along, for a line whose name finds none ("Nom inconnu", or written short: "av du
 * stade", "toison d'or"): every 10 m of the line, the nearest block within `maxD` m running the same way; the block most of
 * them name wins when it holds half of them. → that block's keys (its names and its way, '#<id>'), or null.
 */
export function streetOfLine(line, near, { maxD = 20 } = {}) {
  const pts = [];
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]], a = F.xy(p), b = F.xy(q), len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / 10));
    const dir = [(b[0] - a[0]) / (len || 1), (b[1] - a[1]) / (len || 1)];
    for (let k = 0; k < n; k++) pts.push({ ll: [p[0] + ((q[0] - p[0]) * (k + 0.5)) / n, p[1] + ((q[1] - p[1]) * (k + 0.5)) / n], dir });
  }
  const votes = new Map();
  for (const p of pts) {
    let best = null;
    for (const b of near(p.ll)) {
      const h = F.along(p.ll, b.coords);
      if (!h || h.d > maxD || h.t < 0.5 || h.t > b.len - 0.5 || Math.abs(h.dir[0] * p.dir[0] + h.dir[1] * p.dir[1]) < 0.8) continue;
      if (!best || h.d < best.d) best = { b, d: h.d };
    }
    if (best) votes.set(best.b, (votes.get(best.b) || 0) + 1);
  }
  const top = [...votes.entries()].sort((x, y) => y[1] - x[1])[0];
  return top && top[1] * 2 >= pts.length ? top[0].keys : null;
}
/** The side a street side's line lies on, along a block: most of its points within the block's stretch, left or right. */
export function lineSide(line, block) {
  const v = { L: 0, R: 0 };
  for (const p of line) { const h = F.along(p, block.coords); if (h && h.d < 40 && h.t > 0.5 && h.t < block.len - 0.5) v[h.side]++; }
  return v.L === v.R ? null : v.L > v.R ? 'L' : 'R';
}

// ---------- the city's facts and words --------------------------------------------------------------------------------

export function cityJson({ bounds, fetched, holidays, neighborhoods, fr, nl }) {
  return {
    id: 'brussels', name: 'Brussels', region: 'Belgium', tz: 'Europe/Brussels',
    center: [50.8435, 4.3615], zoom: 15, bounds,   // the centre by the Mont des Arts: the Pentagone's red and grey zones and Ixelles's
    languages: ['fr-BE', 'nl-BE', 'en'],
    ...(neighborhoods.length ? { neighborhoods } : {}),
    holidays, holidaysSource: PAGES.city, holidayRule: 'all',
    // the time limited kind (rule flag 512: city-page.mjs words it from here): its name, the readable pages' words for it
    limit: { name: 'Blue zone', about: 'the blue zones' },
    tow: 'sometimes', fineSource: PAGES.zones,   // no single `fine`: the flat fee goes by the zone and the space (fineNote)
    fineNote: 'Not paying, or staying too long: a flat fee (redevance forfaitaire) of €37 in a green or blue zone and €47 in a grey zone for each 4 h 30, €42 in a red or orange zone for each 2 hours; a residents\' space without a residents\' card: €25 to €50',
    agency: 'parking.brussels and the 19 communes', scheduleUrl: PAGES.zones,
    portal: SOURCES.spaces.page,
    kinds: true,
    currency: 'EUR',
    sources: [
      { name: SOURCES.spaces.name, url: SOURCES.spaces.page, license: `${LICENSE}, parking.brussels`, fetched: fetched.spaces },
      { name: SOURCES.rules.name, url: SOURCES.rules.page, license: `${LICENSE}, parking.brussels`, fetched: fetched.rules },
      { name: SOURCES.sides.name, url: SOURCES.sides.page, license: `${LICENSE}, parking.brussels`, fetched: fetched.sides },
      { name: 'OpenStreetMap streets (the blocks the spaces are placed on)', url: 'https://www.openstreetmap.org/copyright', license: 'ODbL 1.0, © OpenStreetMap contributors; data/brussels/segments.json is offered under the ODbL', derived: true, fetched: fetched.osm },
      { name: 'Zones de stationnement: the zones, their prices and flat fees (parking.brussels)', url: PAGES.zones, license: 'Agency page', fetched: fetched.read },
      { name: 'Règlement de stationnement de la Ville de Bruxelles, coordinated version of 14 December 2026: hours, Sundays and legal holidays', url: PAGES.city, license: 'Official publication', fetched: fetched.read },
    ],
    credit: 'Parking data: parking.brussels (CC BY 4.0). Streets: © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.spaces.page,
    paidNote: 'Pay at the meter or in an app with your plate · the first 15 minutes are free with a ticket in most zones (20 in the City of Brussels) · in grey and green zones a residents\' card parks free',
    paidAfterpass: 'Not paying: a flat fee of €37 to €47 (redevance forfaitaire).',
    // a blue zone side's own line (city-page.mjs: under its facts)
    discAfterpass: 'In a blue zone\'s hours, set the parking disc to the half hour mark after you arrive (arriving at 11:10, set it to 11:30), then you can stay 2 hours, with no change to the disc while you stay. A residents\' card parks there without a limit. No disc, or staying longer: a flat fee (redevance forfaitaire) of €35 to €37.',
    words: {
      what: 'parking rules', tagline: 'the paid zones, blue zones, residents\' spaces and reserved spaces of every street',
      source: 'the Brussels Region\'s open data', owner: 'Region', hood: 'commune',
      rule: 'Brussels\'s streets are paid by zone, Monday to Saturday from 9 AM to between 6 and 9 PM by commune: red and orange zones 2 hours at most, grey zones 4½ hours, green zones no limit. A residents\' card parks free in grey and green zones. Blue zones are free for 2 hours with a parking disc, in their commune\'s hours.',
      afterpass: 'Reserved spaces (deliveries, disabled drivers, taxis, car sharing, charging) are for them alone, at any hour: a delivery zone\'s flat fee is €100. Residents\' spaces need a residents\' card: without one, €25 to €50 a half day.',
      dataNotes: 'The spaces come from parking.brussels\'s survey of every space on the street; each was put on the side of the OpenStreetMap street its street side lies on, and a side shows the rule of most of its spaces, hour by hour. Blue zones are drawn with their hours and longest stay; event days around the stadiums aren\'t. A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on Brussels time. Paid, free and blue zone sides have none; the parking timer can ping you before your time is up.',
      holidays: 'Paid zones are free on Sundays and Belgium\'s ten legal holidays, except those paid every day of the week, which charge on holidays too. Blue zones have no limit then either. CURB\'s colors already know.',
    },
    // the share card (scripts/cities/og-city.mjs) in French, the page's own for most visitors: the commonest hours, Monday to Saturday 9 to 21
    og: { h1: 'Sachez où<br>vous garer à<br>Bruxelles', h1Size: 60, sub: 'Les zones payantes, les emplacements riverains et réservés, côté par côté, rue par rue.',
      from: 'avec les données de parking.brussels', no: 'STATIONNEMENT<br>PAYANT', days: 'LUNDI AU SAMEDI', time: '9 <span class="to">–</span> 21 <small>H</small>', tow: '',
      plate: 'Payant <em>jusqu’à 21 h</em>' },
    words_fr: fr,
    words_nl: nl,
  };
}

// ---------- build --------------------------------------------------------------------------------------------------

async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  log('fetching', name, '…');
  const t = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, t);
  return t;
}
/** A CSV of the WFS (quoted fields, WKT geometries with commas) → rows of objects */
export function csvRows(text) {
  const rows = [], s = String(text);
  let row = [], field = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(field); field = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
/** WKT "MULTIPOINT ((x y))" or "MULTILINESTRING ((x y, x y), (...))" → [[x, y], ...] (every point, the parts in order) */
export const wktPoints = (w) => [...String(w).matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [+m[1], +m[2]]);
/** The Region's OSM roads, box by box, each retried with a growing pause while the server is full; ways in two boxes kept once. */
async function fetchOsm() {
  const ways = new Map();
  for (const box of SOURCES.osm.boxes) {
    for (let i = 0, wait = 30e3; ; i++, wait = Math.min(wait * 2, 240e3)) {
      let j = null;
      try { j = JSON.parse(await fetchText(SOURCES.osm.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: SOURCES.osm.query(box) }) }, 1)); } catch (_) { /* a busy server's page */ }
      if (j && Array.isArray(j.elements) && j.elements.length > 1000 && !j.remark) { for (const w of j.elements) ways.set(w.id, w); break; }
      if (i >= 12) throw new Error(`Overpass: no answer for ${box} after 13 tries`);
      log(`Overpass busy (${box}), again in ${wait / 1000} s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  return JSON.stringify({ generator: 'Overpass API (four boxes)', elements: [...ways.values()] });
}
const pagedCsv = async (layer, pages, props = '') => {
  let out = '';
  for (let k = 0; k < pages; k++) {
    const t = await fetchText(`${WFS}&typeNames=${layer}&count=100000&startIndex=${k * 100000}${props}`);
    out += k ? t.slice(t.indexOf('\n') + 1) : t;
  }
  return out;
};

async function main() {
  const refresh = process.argv.includes('--refresh');
  const spaceRows = csvRows(await cached(SOURCES.spaces.file, () => pagedCsv(SOURCES.spaces.layer, SOURCES.spaces.pages), refresh));
  const ruleRows = csvRows(await cached(SOURCES.rules.file, () => pagedCsv(SOURCES.rules.layer, 1, '&propertyName=' + RULE_FIELDS), refresh));
  const sideRows = csvRows(await cached(SOURCES.sides.file, () => pagedCsv(SOURCES.sides.layer, 1), refresh));
  const osm = JSON.parse(await cached(SOURCES.osm.file, fetchOsm, refresh));
  if (spaceRows.length < 250000 || !('code_metier' in spaceRows[0]) || !('si_id' in spaceRows[0])) throw new Error(`spaces: ${spaceRows.length} rows (the layer changed)`);
  if (ruleRows.length < 80 || !('charge60' in ruleRows[0])) throw new Error(`rules: ${ruleRows.length} rows (the layer changed)`);
  if (sideRows.length < 30000 || !('street_fr' in sideRows[0])) throw new Error(`street sides: ${sideRows.length} rows (the layer changed)`);
  log(`${spaceRows.length} spaces, ${ruleRows.length} rule rows, ${sideRows.length} street sides, ${osm.elements.length} OSM ways`);

  // 1. the rules, each space's week, its street side
  const rules = readRules(ruleRows);
  const lines = new Map(sideRows.map((r) => [String(r.id), { id: String(r.id), fr: fixText(r.street_fr), nl: fixText(r.street_nl), line: wktPoints(r.geom),
    nums: [houseNumber(r.start_nr), houseNumber(r.end_nr)].filter(Boolean) }]));
  const spaces = spaceRows.map((r) => {
    const [ll] = wktPoints(r.geom), w = spaceWeek({ typres: r.typres, code: r.code_metier }, rules);
    return { id: r.id, ll, side: lines.get(String(r.si_id)) || null, si: String(r.si_id), evp: Math.max(1, +r.evp || 1), nis: r.muniscode, code: r.code_metier, typres: +r.typres || 0, ...w };
  });

  // 2. the streets: OSM roads cut at their junctions, with their French and Dutch names
  const blocks = blocksOf(osm.elements);
  const tags = new Map(osm.elements.map((w) => [w.id, w.tags || {}]));
  for (const b of blocks) {
    const t = tags.get(b.way) || {}, n = osmNames(t);
    b.fr = n.fr; b.nl = n.nl;
    b.keys = [...new Set([n.fr, n.nl, t.name, t.alt_name, t['alt_name:fr'], t['alt_name:nl'], t.official_name, t.old_name].filter(Boolean).map(nameKey))];
  }
  for (const b of blocks) { b.len = F.lineLen(b.coords); b.keys.push('#' + b.way); }
  const near = blockGrid(blocks, F);
  // by name first; a street side whose name finds no block nearby ("Nom inconnu", "av du stade") by the street its line runs along
  const UNNAMED = /^(nom inconnu|si cree sans nom.*)$/;
  const keysOf = (sp) => (sp.side ? [nameKey(sp.side.fr), nameKey(sp.side.nl)].filter((k) => k && !UNNAMED.test(k)) : []);
  const first = placeSpaces(spaces, near, keysOf);
  const lineKeys = new Map();
  const byLine = (sp) => { if (!sp.side) return [];
    if (!lineKeys.has(sp.si)) lineKeys.set(sp.si, streetOfLine(sp.side.line, (ll) => near(ll, 25)) || []);
    return lineKeys.get(sp.si); };
  const second = placeSpaces(first.unplaced, near, byLine);
  for (const p of second.placed) p.byLine = true;
  const placed = [...first.placed, ...second.placed], unplaced = second.unplaced;
  log(`${blocks.length} blocks; ${placed.length} spaces placed (${second.placed.length} by their street side's line), ${unplaced.length} not`);

  // 3. each space's side: the side its street side's line lies on along the block (else its own)
  const lineSides = new Map();
  let agree = 0, sided = 0;
  for (const p of placed) {
    const k = p.block.id + '|' + p.space.si;
    if (!lineSides.has(k)) lineSides.set(k, p.space.side ? lineSide(p.space.side.line, p.block) : null);
    const ls = lineSides.get(k);
    if (ls) { sided++; if (ls === p.side) agree++; }
    p.lr = ls || p.side;
  }
  const bySide = new Map();
  for (const p of placed) {
    const k = p.block.id + '|' + p.lr;
    if (!bySide.has(k)) bySide.set(k, []);
    bySide.get(k).push(p);
  }

  // 4. each side's rule
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const prices = priceTable(), kept = new Map(), skipped = [], paidFacts = [], limitFacts = [];
  for (const [key, ps] of bySide) {
    const [id, lr] = key.split('|'), b = blockById.get(id);
    const bays = ps.map((p) => ({ len: p.space.evp * 5, t0: p.t - p.space.evp * 2.5, t1: p.t + p.space.evp * 2.5, slots: p.space.slots, entries: p.space.entries, lim: p.space.lim, use: p.space.use, why: p.space.why, sunday: p.space.sunday }));
    const cv = cover(covered(bays.map((x) => [x.t0, x.t1]), b.len), b.len);
    const r = cv < MIN_COVER ? { skip: `spaces cover under ${MIN_COVER * 100}% of its kerb` } : sideRules(bays, prices);
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.fr, why: r.skip, cover: r1(cv * 100), spaces: ps.length, uses: tally(bays, (x) => x.why) }); continue; }
    if (r.kind === 'paid') paidFacts.push({ c: id, side: lr, zone: top(bays.filter((x) => x.use === 'paid'), (x) => x.why) });
    if (r.kind === 'limit') limitFacts.push({ c: id, side: lr, zone: top(bays.filter((x) => x.use === 'limited'), (x) => x.why), max: [...new Set(r.rules.map((x) => prices.paid[x[7]].max))].join(','),
      commune: top(ps, (p) => p.space.nis) });
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = { rules: r.rules, kind: r.kind, ps, top: top(bays, (x) => x.why) };
  }

  // 5. blocks: names, cross streets, house numbers and the odd side from the street sides, the commune
  const at = new Map();
  for (const b of blocks) for (const n of b.ends) { if (!at.has(n)) at.set(n, []); at.get(n).push(b); }
  const cross = (b, n) => [...new Set((at.get(n) || []).filter((o) => o !== b && o.fr && !b.keys.includes(nameKey(o.fr))).map((o) => both(o.fr, o.nl)))].sort()[0] || '';
  const out = [], kinds = { paid: 0, limit: 0, never: 0, timed: 0, free: 0 }, mainUse = {}, parity = { blocks: 0, clear: 0, conflict: 0 };
  let ruleCount = 0, unnamed = 0;
  for (const [id, { b, sides: sd }] of kept) {
    const all = Object.values(sd).flatMap((x) => x.ps);
    // its name as the Region writes it, French and Dutch (from the spaces placed by it), else OpenStreetMap's; none: left out
    const name = Object.entries(tally(all.filter((p) => !p.byLine && p.space.side), (p) => both(p.space.side.fr, p.space.side.nl))).sort((p, q) => q[1] - p[1])[0]?.[0] || both(b.fr, b.nl);
    if (!name) { unnamed++; continue; }
    // each side's house numbers: its street sides' first and last numbers, and their parity
    const nums = { L: [], R: [] };
    for (const lr of ['L', 'R']) if (sd[lr]) for (const si of new Set(sd[lr].ps.map((p) => p.space.si))) nums[lr].push(...((lines.get(si) || {}).nums || []));
    const par = (lr) => { const n = nums[lr]; if (!n.length) return null; const odd = n.filter((v) => v % 2).length; return odd === n.length ? 'odd' : odd === 0 ? 'even' : 'mixed'; };
    const pl = par('L'), pr = par('R');
    let o = null;
    if (pl && pr) { parity.blocks++; if (pl !== 'mixed' && pr !== 'mixed' && pl !== pr) { o = pl === 'odd' ? 'L' : 'R'; parity.clear++; } else if (pl === pr && pl !== 'mixed') parity.conflict++; }
    else if (pl && pl !== 'mixed') o = pl === 'odd' ? 'L' : 'R';
    else if (pr && pr !== 'mixed') o = pr === 'odd' ? 'R' : 'L';
    const allNums = [...nums.L, ...nums.R];
    const h = communeName(Object.entries(tally(all, (p) => p.space.nis)).sort((p, q) => q[1] - p[1])[0][0]);
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length;
      const uses = (mainUse[sd[lr].kind] ||= {}); uses[sd[lr].top] = (uses[sd[lr].top] || 0) + 1;
      return [lr, o ? (lr === o ? 'Odd side' : 'Even side') : sideLabel(b.coords, lr, F), sd[lr].rules]; });
    out.push({ c: id, s: name, l: [cross(b, b.ends[0]), cross(b, b.ends[1])].filter(Boolean).join(' - '), ...(h ? { h } : {}),
      ...(allNums.length ? { n: [Math.min(...allNums), Math.max(...allNums)] } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 6. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.spaces.page, SOURCES.rules.page, PAGES.zones, 'https://www.openstreetmap.org/copyright'],
      license: 'ODbL 1.0: a derived database of OpenStreetMap (© OpenStreetMap contributors, https://www.openstreetmap.org/copyright), the blocks and their lines; the spaces and their rules are parking.brussels\'s (CC BY 4.0)',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the block\'s OSM end nodes; paid sides (flag 128; 129 where the zone is paid every day, holidays too; the paid card\'s price at rule[7]), blue zone sides (flag 512 in the zone\'s hours: free with a parking disc up to the longest stay of the entry at rule[7]; 513 where the zone holds on Sundays too), residents only (32 | 256 | 1), reserved spaces (32 | 1), free sides with no rules; a side not listed is not in the data or left out' },
    paid: prices.paid,
    b: out }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out.flatMap((x) => x.g.map((q) => q[1])), lngs = out.flatMap((x) => x.g.map((q) => q[0]));
  const neighborhoods = Object.keys(COMMUNES).map((nis) => {
    const name = communeName(nis), pts = out.filter((x) => x.h === name).flatMap((x) => x.g);
    if (pts.length < 20) return null;
    const s = (k) => pts.map((q) => q[k]).sort((a, c) => a - c), q = (v, f) => v[Math.floor(f * (v.length - 1))], lo = s(0), la = s(1);
    return { name, bbox: [q(lo, 0.02), q(la, 0.02), q(lo, 0.98), q(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  }).filter(Boolean).sort((a, c) => a.name.localeCompare(c.name, 'fr'));
  const holidays = Object.fromEntries(Object.entries({ ...holidaysBE(2026), ...holidaysBE(2027) }).sort());
  const { WORDS_FR, WORDS_NL } = await import('./brussels-words.mjs');
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays, neighborhoods, fr: WORDS_FR, nl: WORDS_NL,
    fetched: { spaces: fetched(SOURCES.spaces.file), rules: fetched(SOURCES.rules.file), sides: fetched(SOURCES.sides.file), osm: fetched(SOURCES.osm.file), read: '2026-12-15' } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const dist = placed.map((p) => p.d).sort((x, y) => x - y), q = (f) => r1(dist[Math.floor(f * (dist.length - 1))]);
  const report = {
    generated, preview: true,
    in: { spaces: spaces.length, evp: spaces.reduce((t, s) => t + s.evp, 0), byZone: tally(spaceRows, (r) => r.typreg), byUse: tally(spaces, (s) => s.use),
      reserved: Object.fromEntries(Object.entries(tally(spaces.filter((s) => s.typres), (s) => s.why)).sort((a, c) => c[1] - a[1])),
      ruleRows: ruleRows.length, codes: Object.keys(rules).length, eventRowsLeftOut: ruleRows.filter((r) => r.type_validity === 'event-based').length,
      streetSides: sideRows.length, spacesWithAStreetSide: spaces.filter((s) => s.side).length, osmWays: osm.elements.length, blocks: blocks.length },
    meaning: 'A space for a car without a residents\' card: paid in its zone\'s hours (red, orange, grey, green: the rule table\'s Payable and Payable except permit rows), free where the code is FREE, free with a parking disc up to its longest stay in a blue zone\'s hours (the rule table\'s Disk rows; the City of Brussels\'s 9 to 19, as its regulation says, where the table says 9 to 21) and free outside them, residents only in a residents\' zone (Resident reserved), no parking in a truck zone and in every reserved space (typres: deliveries, disabled drivers, taxis, diplomats, police, buses, motorcycles, bicycles, kiss & ride, charging, car sharing, coaches), unknown in a 30 or 60 minute or shop & go zone (a time limit whose hours the data doesn\'t give) and for "Zone E1" and "Autre". Event rows (match and concert days) are left out.',
    rules: Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, v.windows.map((w) => `${w.why}: ${w.days.join('')} ${w.from / 60}-${w.to / 60}${w.entry ? ' ' + JSON.stringify(w.entry) : ''}`)])),
    placement: { method: 'Each space on the OSM block nearest to it within 30 m whose name (French, Dutch, or OSM\'s other names) is its street side\'s, along it (not past its ends); its side is the side its street side\'s line lies on along that block (the line runs along its own side of the street), else the side the space lies on.',
      placed: placed.length, byTheirStreetSidesLine: placed.filter((p) => p.byLine).length, unplaced: unplaced.length, share: +(placed.length / spaces.length).toFixed(3),
      unplacedStreets: Object.fromEntries(Object.entries(tally(unplaced, (s) => (s.side ? s.side.fr : `(street side ${s.si} not listed)`))).sort((a, c) => c[1] - a[1]).slice(0, 25)),
      distanceFromCenterline: { p10: q(0.1), median: q(0.5), p90: q(0.9) },
      sideFit: { spacesWithALineSide: sided, onTheirLineSide: agree, share: +(agree / Math.max(1, sided)).toFixed(3),
        note: 'a space lies on the same side of the OSM centerline as its own street side\'s line' },
      parityFit: { ...parity, note: 'blocks with numbers on both sides: clear = one side odd and the other even (the odd side, o), conflict = both sides the same parity' } },
    sides: { placed: bySide.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 6)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.spaces} spaces, ${x.cover}% of its kerb): ${Object.keys(x.uses).join(', ')}`)])),
      coverRule: `A side is drawn when its spaces (5 m a car length) cover ${MIN_COVER * 100}% or more of its kerb (the block less 10 m at each end)` },
    out: { blocks: out.length, unnamedLeftOut: unnamed, sides: sideCount, bothSides: out.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds, mainUse,
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    paidFacts: { sides: paidFacts.length, zones: tally(paidFacts, (x) => x.zone), entries: prices.paid, source: PAGES.zones },
    limitFacts: { sides: limitFacts.length, zones: tally(limitFacts, (x) => x.zone), longestStays: tally(limitFacts, (x) => x.max), communes: tally(limitFacts, (x) => (COMMUNES[x.commune] || [x.commune])[0]),
      ownHours: 'The City of Brussels\'s blue zone (PB04A40): its regulation\'s 9 to 19 (art. 7 §4, 14 December 2026), where the rule table says 9 to 21', examples: limitFacts.slice(0, 8) },
    holidays: { kept: holidays, rule: 'Belgium\'s ten legal public holidays stop the paid hours of zones paid Monday to Saturday, and a blue zone\'s hours (the City of Brussels\'s regulation: "à l\'exception des dimanches et des jours fériés légaux"); zones paid every day of the week (flag 1) are paid on them too, as the City of Brussels\'s regulation has its 7/7 grey zone, and a blue zone that holds on Sundays holds on them.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/brussels/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
