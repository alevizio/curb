#!/usr/bin/env node
// Casey (the City of Casey, Melbourne's south-east, Victoria) for CURB (research in docs/multi-city/casey.md), in Australian English
// (lib/i18n-gb.js, 'en-AU', as Brisbane, Sydney, Perth, the Gold Coast, Melbourne and Darwin). Builds data/casey/ from:
//
//   1. The City's "City of Casey Parking Restriction Zones" (its own portal, data.casey.vic.gov.au, licence "CC BY 3", credit "City of
//      Casey"): 4,361 lines drawn along the kerb, each with its street, restriction (restrtype: No Stopping, 2P, Bus Zone, …), days and
//      times (daysop1 / timesop1, and a second window in daysop2 / timesop2, free text: "8:00am - 9:15am", "School Days"), the side of
//      the road (sideroad: North, South, East, West, a few diagonals), whether it is in a car park (carpark) and any exception.
//   2. The Department of Education's Victorian school term dates (vic.gov.au), for the signs that run on "School Days".
//   3. OpenStreetMap (ODbL) for the street centrelines (a block is an OSM road cut at every junction) and the suburbs.
//      data/casey/segments.json is a derived database of OpenStreetMap (its _meta).
//
// The rules (docs/multi-city/casey.md): the Road Safety Road Rules 2017 r 318 (a sign that names days of the week doesn't apply on a
// public holiday); a sign whose days the data gives as "All Days" may name every day or none, so it is kept in force on public holidays
// (flag 1, the stricter reading: owner, 2026-12-16, a wrong "free" costs a fine or a tow); "School Days" follow the government school
// calendar, rules on its listed dates. A bus zone or a mail zone is no stopping for a car (r 183, r 186: "a driver must not stop in a
// bus zone"); the loading zones are loading zones. Left out: "When Flags Displayed", garbage collection days, car park lines, No
// Parking (the map's words for this city's no parking hours are "No stopping"), accessible bays and permit zones (no kind fits: the
// page's permit side says "Permit holders only", and the bays are single spaces), rows with no days or unreadable times, signs
// that hold on market or football days. Time zone Australia/Melbourne (daylight saving, the first Sunday of October to the first
// Sunday of April).
//
// Run: node scripts/cities/casey.mjs [--refresh]   (inputs cached in private/cache/casey/, gitignored)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ws, r6, tally, compass, cacheIn, fetchRetry, OVERPASS, inRing, projector, lenOf, piecesOf, blocksOf } from './france.mjs';
import { cutsOf, sliceLine, crossNames } from './lisbon.mjs';
import { FLAG, nameKey as bneKey, blockIndex } from './brisbane.mjs';
import { useSpans, MIN_SPAN, LOADING, ringsOf } from './perth.mjs';
import { HOLIDAYS } from './melbourne.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/casey/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/casey/';
const log = (...a) => console.error('[casey]', ...a);
const cached = cacheIn(CACHE, log);

const PORTAL = 'https://data.casey.vic.gov.au/';
const API = PORTAL + 'api/explore/v2.1/catalog/datasets/';
const DATASET = 'city-of-casey-parking-zones';
export const SOURCES = {
  zones: { id: DATASET, file: 'zones.geojson', page: `${PORTAL}explore/dataset/${DATASET}/information/` },
  osm: { page: 'https://www.openstreetmap.org/copyright' },
};
// the pages behind the rules (read 16 December 2026, UTC)
export const PAGES = {
  terms: 'https://www.vic.gov.au/school-term-dates-and-holidays-victoria',
  schoolParking: 'https://www.casey.vic.gov.au/safe-school-parking',
  fines: 'https://www.casey.vic.gov.au/fines-infringements',
  penalties: 'https://www.legislation.vic.gov.au/in-force/statutory-rules/road-safety-general-regulations-2019',
  discretionary: 'https://www.merri-bek.vic.gov.au/my-council/news-and-publications/news/parking-fines-refund-scheme2/',
  roadRules: 'https://www.legislation.vic.gov.au/in-force/statutory-rules/road-safety-road-rules-2017',
  holidays2026: 'https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2026',
  holidays2027: 'https://business.vic.gov.au/business-information/public-holidays/victorian-public-holidays-2027',
};
// the licence the City's portal gives the dataset (its information page: "License CC BY 3", no link; data.vic.gov.au's relist the same)
export const LICENCE = 'CC BY 3';

// ---------- the sign's days and times ----------------------------------------------------------------------------------------------

const DAYW = { SUN: 0, SUNDAY: 0, MON: 1, MONDAY: 1, TUE: 2, TUES: 2, TUESDAY: 2, WED: 3, WEDNESDAY: 3, THU: 4, THUR: 4, THURS: 4, THURSDAY: 4,
  FRI: 5, FRIDAY: 5, SAT: 6, SATURDAY: 6 };
const ALL = [0, 1, 2, 3, 4, 5, 6];
/** A days field → { days: [dow…], every } (every: "All Days", which the sign may write as every day or as none), { school: true },
 *  or { why } (left out: "When Flags Displayed", garbage collection days, none, unreadable). */
export function daysOf(s) {
  const t = ws(s).toUpperCase();
  if (!t) return { why: 'no days' };
  if (t === 'ALL DAYS') return { days: ALL, every: true };
  if (t === 'SCHOOL DAYS') return { school: true };
  if (/FLAG/.test(t)) return { why: 'when flags displayed' };
  if (/GARBAGE|BIN COLLECTION/.test(t)) return { why: 'garbage collection days' };
  const m = /^([A-Z]+)(?:\s*-\s*([A-Z]+))?$/.exec(t);
  if (!m || !(m[1] in DAYW) || (m[2] && !(m[2] in DAYW))) return { why: 'unreadable days' };
  const a = DAYW[m[1]], z = m[2] ? DAYW[m[2]] : a, days = [];
  for (let d = a; ; d = (d + 1) % 7) { days.push(d); if (d === z) break; }
  return { days };
}

const hourOf = (h, m, ap) => (+h % 12) + (ap === 'pm' ? 12 : 0) + (+m || 0) / 60;
const WIN = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*(?:-|to)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)$/;
/** A times field → { always } ("At All Times", "24/7"), { none } (empty, "N/a"), { wins: [[from, to], …] } in hours (a window that
 *  crosses midnight has to < from; one ending at midnight ends at 24), or { why } (unreadable: a lone "m" for am or pm, no am or pm
 *  at its end, a date, "All Other Times", a proposed line). An hour without am or pm takes its end's ("8-9:30am"), or the other where
 *  that puts it after its end ("11-1pm"). */
export function timesOf(s) {
  let t = ws(s).toLowerCase();
  if (!t || /^(n\/?a|n\.a|na|n|no|`)$/.test(t)) return { none: true };
  if (/^(at )?all times$|^24\/7$/.test(t)) return { always: true };
  t = t.replace(/(\d):oo/g, '$1:00').replace(/(\d)\s*ppm\b/g, '$1pm').replace(/\b12\s*noon\b|\bnoon\b/g, '12:00pm').replace(/\bmidnight\b/g, '12:00am');
  const wins = [];
  for (const part of t.split(/\s*[;,]\s*/)) {
    const m = WIN.exec(part.trim());
    if (!m) return { why: 'unreadable times' };
    const [, h1, m1, a1, h2, m2, a2] = m;
    if (+h1 > 12 || +h2 > 12 || +h1 < 1 && !a1 || (m1 && +m1 > 59) || (m2 && +m2 > 59)) return { why: 'unreadable times' };
    let to = hourOf(h2, m2, a2), from = hourOf(h1, m1, a1 || a2);
    if (!a1 && from >= to && to) from = hourOf(h1, m1, a2 === 'pm' ? 'am' : 'pm');
    if (to === 0) to = 24;   // "6:00pm - Midnight"
    if (from === to) return { why: 'unreadable times' };
    wins.push([from, to]);
  }
  return { wins };
}

// a time limit's longest stay, in minutes
export const LIMITS = { '1/4P': 15, '1/2P': 30, '1P': 60, '2P': 120, '3P': 180, '4P': 240, 'P2 MINUTE': 2, 'P5 MINUTE': 5, 'P10 MINUTE': 10 };
// the restrictions a car can't stop in: no stopping, a bus zone (r 183) and a mail zone (r 186)
const STOP = new Set(['NO STOPPING', 'BUS ZONE', 'MAIL ZONE']);
// the restrictions left out, with why
const OUT_TYPES = {
  'NO PARKING': 'no parking (the map words this city\'s no parking hours "No stopping")',
  ACCESSIBLE: 'accessible bays (no kind fits: single spaces, for disability permit holders)',
  'PERMIT ZONE': 'permit zones (no kind fits: single spaces)',
  PARKING: 'unrestricted parking ("Parking", "P"): no rule', P: 'unrestricted parking ("Parking", "P"): no rule',
  'TAXI ZONE': 'taxi zones', 'TRUCK ZONE': 'truck zones', '': 'no restriction type',
};
// an exception that makes the sign hold on days the data doesn't give, or that the data doesn't spell out
const EVENT_EXC = /MARKET DAYS|FOOTBALL DAYS|EXCEPT AS SIGNED|ALL CLEAR TIMES/i;
// school days: windows within the school day only ("2:30 - 3:30 Am" is a typo the map can't fix)
export const SCHOOL_FROM = 6, SCHOOL_TO = 19;

/**
 * One line's properties → { use, wins: [{ days | school, every, from, to }], max?, exc? } or { why }. `use`: 'nostop' (no stopping at
 * any time, every day), 'stop' (no stopping in its hours: a no stopping sign, a bus zone or a mail zone), 'loading', 'limit'.
 */
export function restrictionOf(p) {
  if (isCarPark(p)) return { why: 'car park' };
  const type = ws(p.restrtype).toUpperCase(), exc = ws(p.exceptions);
  if (type in OUT_TYPES || !(STOP.has(type) || type === 'LOADING ZONE' || type in LIMITS)) return { why: OUT_TYPES[type] || `restriction "${ws(p.restrtype)}"` };
  if (EVENT_EXC.test(exc)) return { why: `held on days the data doesn't give ("${exc}")` };
  if (/PROPOSED/i.test(ws(p.timesop1) + ' ' + ws(p.timesop2))) return { why: 'a proposed line' };
  const d1 = daysOf(p.daysop1);
  if (d1.why) return { why: d1.why };
  const t1 = timesOf(p.timesop1);
  if (t1.none) return { why: 'no times' };
  if (t1.why) return { why: t1.why };
  const wins = [];
  const add = (d, t) => { for (const [from, to] of t.always ? [[0, 24]] : t.wins) wins.push({ ...(d.school ? { school: true } : { days: d.days }), every: !!d.every, from, to }); };
  add(d1, t1);
  if (!t1.always) {
    const t2 = timesOf(p.timesop2), d2 = ws(p.daysop2) ? daysOf(p.daysop2) : d1;
    if (t2.why) return { why: t2.why };
    if (d2.why) return { why: d2.why };
    if (t2.none) {
      // a second days field with no times: the same days (nothing more), else hours the data doesn't give
      const within = d2.school ? d1.school : !d1.school && d2.days.every((d) => d1.days.includes(d));
      if (!within) return { why: 'second days with no times' };
    } else add(d2, t2);
  }
  // school days: windows within the school day only
  if (wins.some((w) => w.school && (w.from < SCHOOL_FROM || w.to > SCHOOL_TO || w.to < w.from))) return { why: 'unreadable times' };
  // a loading zone on some days "At All Times": its sign's hours, likely left out of the data (a loading zone holds in set hours)
  if (type === 'LOADING ZONE' && t1.always && !d1.every) return { why: 'a loading zone on some days at all times (its hours likely missing)' };
  const use = STOP.has(type) ? (wins.every((w) => w.every && w.from === 0 && w.to === 24) ? 'nostop' : 'stop') : type === 'LOADING ZONE' ? 'loading' : 'limit';
  return { use, type, wins, ...(use === 'limit' ? { max: LIMITS[type] } : use === 'loading' ? { max: LOADING_MAX } : {}), ...(exc && use === 'limit' ? { exc } : {}) };
}
export const isCarPark = (p) => !!ws(p.carpark) && !/^(no|not applicable)$/i.test(ws(p.carpark));
// a loading zone's limit where its sign gives none: 30 minutes (Road Safety Road Rules 2017 r 179(2))
export const LOADING_MAX = 30;

// ---------- school days ------------------------------------------------------------------------------------------------------------

/** Victorian government school terms, 2026 and 2027 (the Department of Education's page, updated 2 October 2026): each term's first
 *  and last day. Term 1's first day is the teachers' (students start the next day): kept, the stricter reading. */
export const TERMS = [
  ['2026-01-27', '2026-04-02'], ['2026-04-20', '2026-06-26'], ['2026-07-13', '2026-09-18'], ['2026-10-05', '2026-12-18'],
  ['2027-01-27', '2027-03-25'], ['2027-04-12', '2027-06-25'], ['2027-07-12', '2027-09-17'], ['2027-10-04', '2027-12-17'],
];
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dowOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
/** The school days from `from` on: the terms' weekdays, less Victoria's public holidays (schools are shut: Labour Day, Anzac Day, the
 *  King's Birthday, Melbourne Cup Day, the Friday before the Grand Final, Good Friday when Easter falls in a term). */
export function schoolDays(from = '2026-01-01', holidays = HOLIDAYS) {
  const out = [];
  for (const [a, z] of TERMS) for (let d = a; d <= z; d = shift(d, 1)) if (d >= from && dowOf(d) >= 1 && dowOf(d) <= 5 && !holidays[d]) out.push(d);
  return out;
}

// ---------- a line's rules ---------------------------------------------------------------------------------------------------------

const hh = (h) => (h % 1 ? `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}` : h);
const byDay = (a, b) => (a[0] + 7) % 7 - (b[0] + 7) % 7 || parseFloat(a[1]) - parseFloat(b[1]);
/** A restriction → its rules (segments.json rule arrays). A no stopping window is flag 32 (no parking for the page, worded "No
 *  stopping" in this city: city.json words_au), a loading zone's 32 | 1024 with its limit at rule[7], a time limit's 512 with its
 *  longest stay at rule[7]; flag 1 where the data says "All Days" (kept in force on public holidays); a school day rule is on the
 *  list of school days, which leaves the public holidays out (no flag 1: the street pages never say "also on holidays" for it); a
 *  sign naming its days stops on public holidays (r 318). No stopping at any time is seven all-day
 *  rules, flag 1 | 32 | 64. `keyOf(entry)` gives an entry's key in segments.json `paid`. */
export function rulesOf(r, keyOf) {
  if (r.use === 'nostop') return ALL.map((d) => [d, 0, 24, 31, 0, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | FLAG.NO_STOPPING]);
  const kind = r.use === 'stop' ? FLAG.NO_PARKING : r.use === 'loading' ? FLAG.NO_PARKING | LOADING : 512;
  const entry = r.use === 'stop' ? null : { max: r.max, ...(r.exc && /PERMIT|ZONE \d/i.test(r.exc) ? { zone: permitWords(r.exc) } : {}) };
  const rules = [];
  for (const w of r.wins) {
    if (w.school) { rules.push([-1, hh(w.from), hh(w.to), 0, 0, kind, 'school', ...(entry ? [keyOf({ ...entry, zone: ['School days', entry.zone].filter(Boolean).join(' · ') })] : [])]); continue; }
    for (const d of w.days) rules.push([d, hh(w.from), hh(w.to), 31, 0, kind | (w.every ? FLAG.NOT_SUSPENDED : 0), ...(entry ? [0, keyOf(entry)] : [])]);
  }
  return dedupe(rules).sort((a, b) => (a[0] < 0) - (b[0] < 0) || byDay(a, b));
}
const dedupe = (rules) => [...new Map(rules.map((x) => [JSON.stringify(x), x])).values()];
// "Zone 13 Permit Area", "Permit Zone 1 Excepted" → "Zone 13 permit holders excepted"
const permitWords = (exc) => { const n = /\b(\d+)\b/.exec(exc); return n ? `Zone ${n[1]} permit holders excepted` : 'Permit holders excepted'; };

// ---------- placing a line on its kerb ---------------------------------------------------------------------------------------------

// the street words the City shortens that brisbane.mjs's key doesn't ("Wy", "Pkwy", "La"), and a leading "St" as Saint
const MORE = { WY: 'WAY', PKWY: 'PARKWAY', LA: 'LANE', AL: 'ALLEY', STREE: 'STREET', BVD: 'BOULEVARD', CRT: 'COURT', GDNS: 'GARDENS', MT: 'MOUNT' };
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’'.]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
export const nameKey = (s) => {
  const w = plain(s).split(' ').filter(Boolean);
  if (w.length > 2 && (w[0] === 'ST' || w[0] === 'SAINT')) w[0] = 'SAINT';
  return bneKey(w.map((x, i) => (i === 0 && x === 'SAINT' ? x : MORE[x] || x)).join(' ')).replace(/^STREET /, 'SAINT ');
};
// a sideroad's compass word → a unit vector (east, north)
const C = Math.SQRT1_2;
export const SIDEROAD = { NORTH: [0, 1], SOUTH: [0, -1], EAST: [1, 0], WEST: [-1, 0], NORTHEAST: [C, C], NORTHWEST: [-C, C], SOUTHEAST: [C, -C], SOUTHWEST: [-C, -C] };
export const sideVec = (s) => SIDEROAD[plain(s).replace(/ /g, '')] || null;
export const ON_AXIS = 1.5;   // a piece this close to the centreline has no side by where it lies
export const NEAR_D = 25, OTHER_D = 8;   // a piece on a block of its own street within 25 m, another street's within 8 m
// a stricter rule wins where two meet on a kerb: no stopping at any time, a line left out (the kerb stays blank rather than read
// free), a loading zone, no stopping in its hours, a time limit
export const RANK = { nostop: 10, out: 8, loading: 7, stop: 5, limit: 2 };

// ---------- build ------------------------------------------------------------------------------------------------------------

const LAT0 = -38.07, LON0 = 145.29;
const xy = projector(LAT0, LON0);
const topOf = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
const ROADS = 'trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|pedestrian';
// four tiles over the City's lines (south, west, north, east)
const TILES = ['-38.24,145.20,-38.09,145.30', '-38.24,145.30,-38.09,145.40', '-38.09,145.20,-37.94,145.30', '-38.09,145.30,-37.94,145.40'];
const tileQuery = (box) => `[out:json][timeout:600];(way["highway"~"^(${ROADS})$"](${box});way["highway"="service"]["name"](${box}););out body geom;`;
const placesQ = '[out:json][timeout:300];rel["boundary"="administrative"]["admin_level"~"^(9|10)$"](-38.24,145.20,-37.94,145.40);out geom;';

async function overpassQ(q) {
  for (let round = 0; round < 6; round++) for (const url of OVERPASS) {
    try {
      const r = await fetchRetry(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: q }) }, { tries: 2, log });
      const t = await r.text(), j = JSON.parse(t);
      if (Array.isArray(j.elements) && j.elements.length) return t;
      log(`${url}: no elements`);
    } catch (e) { log(`${url}: ${e.message}`); }
    await new Promise((res) => setTimeout(res, 5000 * Math.min(round + 1, 6)));
  }
  throw new Error('no Overpass instance answered');
}
const linesOf = (g) => (!g ? [] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []);

async function main() {
  const refresh = process.argv.includes('--refresh');
  const fc = JSON.parse(await cached(SOURCES.zones.file, async () => (await fetchRetry(`${API}${DATASET}/exports/geojson`, {}, { log })).text(), refresh));
  const meta = JSON.parse(await cached('meta.json', async () => (await fetchRetry(API + DATASET, {}, { log })).text(), refresh)).metas.default;
  if (ws(meta.license) !== LICENCE) throw new Error(`${DATASET}: licence "${meta.license}" (not "${LICENCE}" any more)`);
  const feats = fc.features;
  if (feats.length < 4000 || !['street', 'restrtype', 'timesop1', 'daysop1', 'timesop2', 'daysop2', 'sideroad', 'carpark', 'exceptions'].every((k) => k in feats[0].properties)) throw new Error(`zones: ${feats.length}, or a field is missing (the dataset changed)`);
  const ways = [];
  for (let i = 0; i < TILES.length; i++) ways.push(...JSON.parse(await cached(`osm-tile${i + 1}.json`, () => overpassQ(tileQuery(TILES[i])), refresh)).elements);
  const seen = new Set(), uniq = ways.filter((w) => !seen.has(w.id) && seen.add(w.id));
  const rels = JSON.parse(await cached('osm-localities.json', () => overpassQ(placesQ), refresh)).elements.filter((e) => e.type === 'relation' && e.tags && e.tags.name && e.tags.admin_level === '9');
  const places = rels.map((r) => ({ name: r.tags.name, rings: ringsOf(r) })).filter((p) => p.rings.length);
  const localityAt = (pt) => places.find((p) => p.rings.some((ring) => inRing(pt, ring)))?.name || '';
  log(`${feats.length} lines, ${uniq.length} OSM ways, ${places.length} suburbs`);

  // 1. each line's restriction
  const lines = feats.map((f) => ({ p: f.properties, g: linesOf(f.geometry), r: restrictionOf(f.properties) }));
  const outWhy = lines.filter((l) => l.r.why).map((l) => l.r.why);
  log(`read ${lines.length - outWhy.length}; left out ${JSON.stringify(tally(outWhy, (x) => x))}`);

  // 2. each line's 5 m pieces on their block side: the nearest block of its street within 25 m (another street's within 8 m) running
  // along it; the side where the piece lies, or, within 1.5 m of the centreline, the side its sideroad names; a piece whose sideroad
  // names the other side than where it lies is left out (counted)
  const blocks = blocksOf(uniq), index = blockIndex(xy, blocks), blockById = new Map(blocks.map((b) => [b.id, b]));
  for (const b of blocks) {
    b.key = nameKey(b.name);
    const p = b.coords.map(xy); b.cum = [0]; for (let i = 1; i < p.length; i++) b.cum.push(b.cum[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); b.pts = p;
  }
  // the block's direction (unit vector) `t` metres along it
  const dirAt = (b, t) => { let i = 1; while (i < b.cum.length - 1 && b.cum[i] < t) i++; const [x1, y1] = b.pts[i - 1], [x2, y2] = b.pts[i], l = Math.hypot(x2 - x1, y2 - y1) || 1; return [(x2 - x1) / l, (y2 - y1) / l]; };
  const notPlacedBy = {}, disagreeEx = [], bySide = new Map(), check = { pieces: 0, agree: 0, bySideroad: 0, byGeometry: 0, disagree: 0, noSide: 0, notPlaced: 0 }, disagreeLines = new Map();
  const sideOf = (id, lr) => { const k = id + '|' + lr; if (!bySide.has(k)) bySide.set(k, { uses: {}, hood: {}, street: {} }); return bySide.get(k); };
  const add = (o, k, n) => { o[k] = (o[k] || 0) + n; };
  const paid = {}, paidKeys = new Map();
  const keyOf = (e) => { const k = JSON.stringify(e); if (!paidKeys.has(k)) { paidKeys.set(k, 'p' + (paidKeys.size + 1)); paid['p' + paidKeys.size] = e; } return paidKeys.get(k); };
  let placedM = 0, totalM = 0;
  for (const [i, l] of lines.entries()) {
    if (l.r.why === 'car park') continue;
    const use = l.r.why ? 'out' : l.r.use, rules = l.r.why ? null : rulesOf(l.r, keyOf), rk = rules ? JSON.stringify(rules) : 'out';
    const key = nameKey(l.p.street), sv = sideVec(l.p.sideroad);
    for (const g of l.g) for (const p of piecesOf(xy, g, 5)) {
      const a = xy(p.from), z = xy(p.to), m = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], len = Math.hypot(z[0] - a[0], z[1] - a[1]);
      totalM += p.len; check.pieces++;
      const hit = index.near(m, len ? [(z[0] - a[0]) / len, (z[1] - a[1]) / len] : null, key, { maxD: NEAR_D, maxOther: OTHER_D });
      if (!hit) { check.notPlaced++; add(notPlacedBy, ws(l.p.street), p.len); continue; }
      const geo = Math.abs(hit.off) >= ON_AXIS ? (hit.off > 0 ? 'L' : 'R') : null;
      let sr = null;
      if (sv && hit.named) { const [dx, dy] = dirAt(hit.b, hit.t), dot = -dy * sv[0] + dx * sv[1]; if (Math.abs(dot) >= 0.35) sr = dot > 0 ? 'L' : 'R'; }
      if (geo && sr && geo !== sr) { check.disagree++; disagreeLines.set(i, (disagreeLines.get(i) || 0) + 1); if (disagreeEx.length < 30) disagreeEx.push({ named: hit.named, i, street: ws(l.p.street), osm: hit.b.name, sideroad: ws(l.p.sideroad), off: +hit.off.toFixed(1), geo: compass(xy, hit.b.coords, geo), type: l.p.restrtype, at: p.from.map((v) => +v.toFixed(5)) }); continue; }
      const lr = geo || sr;
      if (!lr) { check.noSide++; continue; }
      check[geo && sr ? 'agree' : geo ? 'byGeometry' : 'bySideroad']++;
      const s = sideOf(hit.b.id, lr);
      ((s.uses[use] ||= {})[rk] ||= { rules, type: l.r.type || 'out', st: [], lines: new Set() }).st.push([hit.t - p.len / 2, hit.t + p.len / 2]);
      s.uses[use][rk].lines.add(i);
      add(s.hood, localityAt(p.from), p.len); add(s.street, ws(l.p.street), p.len);
      placedM += p.len;
    }
  }
  log(`pieces: ${JSON.stringify(check)}; ${Math.round(placedM)} of ${Math.round(totalM)} m placed; ${disagreeLines.size} lines with pieces whose sideroad names the other side`);

  // 3. each side's rules where they run (useSpans: joined across 10 m gaps, 12 m or more, to the block's end within 10 m, all of it
  // at 80% of its kerb)
  const sideOut = new Map(), skipped = [];
  for (const [k, s] of bySide) {
    const b = blockById.get(k.split('|')[0]), entries = [];
    for (const [use, byRule] of Object.entries(s.uses)) for (const [rk, o] of Object.entries(byRule)) {
      const spans = useSpans(o.st, b.len);
      if (spans.length) entries.push({ use, rk, rules: o.rules, type: o.type, spans, st: o.st, lines: o.lines });
      else skipped.push({ side: k, why: `${use} under ${MIN_SPAN} m` });
    }
    if (entries.length) sideOut.set(k, { s, kept: entries });
  }

  // 4. blocks out, cut where their sides' rules begin and end: on each piece each side takes what covers half of it: no stopping at
  // any time; else a line left out leaves it blank; else its no stopping and loading zone hours together (the page words each its
  // own way), or its time limits together; a time limit where no stopping or loading hours lie too is left blank (the page can't show
  // a time limit and other hours on one kerb: a wrong "free" between them)
  const cross = crossNames(blocks), byBlock = new Map();
  for (const [k, v] of sideOut) { const [id, lr] = k.split('|'); if (!byBlock.has(id)) byBlock.set(id, []); byBlock.get(id).push([lr, v]); }
  const out = [], counts = { nostop: 0, stop: 0, loading: 0, stopload: 0, limit: 0 }, blank = { out: 0, mixedLimit: 0, limitClash: 0 }, sideRows = [], typeSides = {};
  let cutBlocks = 0, nSides = 0;
  const over = (spans, { p, q }) => spans.reduce((t, [s0, s1]) => t + Math.max(0, Math.min(q, s1) - Math.max(p, s0)), 0);
  for (const [id, sides] of byBlock) {
    const b = blockById.get(id), [a, z] = cross.get(b);
    const hoodLen = {}, streetLen = {};
    for (const [, v] of sides) { for (const [h, n] of Object.entries(v.s.hood)) if (h) add(hoodLen, h, n); for (const [h, n] of Object.entries(v.s.street)) add(streetLen, h, n); }
    sides.sort((x, y) => x[0].localeCompare(y[0]));
    const cuts = cutsOf(b.len, sides.flatMap(([, v]) => v.kept.flatMap((e) => e.spans)));
    const pieces = cuts.slice(1).map((q, i) => ({ p: cuts[i], q, d: [] }));
    for (const x of pieces) for (const [lr, v] of sides) {
      const on = v.kept.filter((e) => 2 * over(e.spans, x) >= x.q - x.p);
      if (!on.length) continue;
      const top = on.sort((m, n) => RANK[n.use] - RANK[m.use])[0];
      if (top.use === 'nostop') { x.d.push([lr, { use: 'nostop', rules: top.rules, sig: 'nostop', types: [top.type], lines: top.lines }]); continue; }
      if (top.use === 'out') { blank.out++; continue; }
      const lim = on.filter((e) => e.use === 'limit'), ban = on.filter((e) => e.use === 'stop' || e.use === 'loading');
      if (lim.length && ban.length) { blank.mixedLimit++; continue; }
      const group = lim.length ? lim : ban;
      const rules = group.flatMap((e) => e.rules);
      // two time limits over the same hours with different stays: which holds, the map can't tell
      if (lim.length > 1 && clash(rules)) { blank.limitClash++; continue; }
      const uses = [...new Set(group.map((e) => e.use))];
      const use = lim.length ? 'limit' : uses.length > 1 ? 'stopload' : uses[0];
      const merged = dedupe(rules).sort((a, b) => (a[0] < 0) - (b[0] < 0) || byDay(a, b));
      x.d.push([lr, { use, rules: merged, sig: JSON.stringify(merged), types: [...new Set(group.map((e) => e.type))], lines: new Set(group.flatMap((e) => [...e.lines])) }]);
    }
    // pieces in a row with the same rules on both sides draw as one
    const runs = [];
    for (const x of pieces) {
      const sig = x.d.map(([lr, e]) => lr + e.sig).join(';'), last = runs[runs.length - 1];
      if (last && last.sig === sig) { last.q = x.q; for (const [lr, e] of x.d) { const o = last.d.find((y) => y[0] === lr); if (o) for (const n of e.lines) o[1].lines.add(n); } } else runs.push({ ...x, d: x.d.map(([lr, e]) => [lr, { ...e, lines: new Set(e.lines) }]), sig });
    }
    const drawn = runs.filter((x) => x.d.length);
    if (drawn.length !== 1 || drawn[0].p > 0 || drawn[0].q < b.len) cutBlocks++;
    const base = { s: b.name || topOf(streetLen), l: [...new Set([a, z].filter(Boolean))].join(' - '), ...(topOf(hoodLen) ? { h: topOf(hoodLen) } : {}) };
    let n = 0;
    for (const x of drawn) {
      const whole = drawn.length === 1 && x.p === 0 && x.q === b.len;
      const g = whole ? b.coords : sliceLine(xy, b.coords, x.p, x.q);
      const c = whole ? id : `${id}.${++n}`;
      out.push({ c, ...base, g: g.map(([lo, la]) => [r6(lo), r6(la)]), d: x.d.map(([lr, e]) => [lr, compass(xy, b.coords, lr) + ' side', e.rules]) });
      for (const [lr, e] of x.d) {
        nSides++; counts[e.use]++;
        for (const t of e.types) add(typeSides, t, 1);
        sideRows.push({ c, street: base.s, l: base.l, h: base.h || '', side: lr, label: compass(xy, b.coords, lr) + ' side', use: e.use, types: e.types,
          m: Math.round(x.q - x.p), mid: g[Math.floor(g.length / 2)], signs: [...e.lines].slice(0, 6).map((i) => { const p = lines[i].p; return [p.street, p.restrtype, p.daysop1, p.timesop1, p.daysop2, p.timesop2, p.sideroad].filter(Boolean).join(' | '); }),
          ends: [...e.lines].slice(0, 3).flatMap((i) => lines[i].g.map((g) => [g[0], g[g.length - 1]].map(([lo, la]) => [r6(la), r6(lo)]))) });
      }
    }
  }
  out.sort((p, q) => p.c.localeCompare(q.c, 'en', { numeric: true }));
  log(`${out.length} blocks and pieces, ${nSides} sides: ${JSON.stringify(counts)}; by sign ${JSON.stringify(typeSides)}; pieces left blank ${JSON.stringify(blank)}; ${cutBlocks} blocks cut`);

  // the welcome card's suburbs, framed by their blocks (2nd to 98th percentile): the 24 with the most kerb drawn
  const byHood = {};
  for (const x of out) if (x.h) (byHood[x.h] ||= []).push(...x.g);
  const neighborhoods = Object.entries(byHood).sort(([, p], [, q]) => q.length - p.length).slice(0, 24).sort(([p], [q]) => p.localeCompare(q)).map(([nm, pts]) => {
    const sorted = (k) => pts.map((q) => q[k]).sort((p2, q2) => p2 - q2), at = (v, q) => v[Math.floor(q * (v.length - 1))];
    const lo = sorted(0), la = sorted(1);
    return { name: nm, bbox: [at(lo, 0.02), at(la, 0.02), at(lo, 0.98), at(la, 0.98)].map((v) => v.toFixed(4)).join(',') };
  });

  // write
  const lats = out.flatMap((x) => x.g.map((p) => p[1])), lngs = out.flatMap((x) => x.g.map((p) => p[0]));
  const generated = new Date().toISOString(), fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  fs.mkdirSync(OUT, { recursive: true });
  const usedPaid = new Set(out.flatMap((x) => x.d.flatMap(([, , rs]) => rs.map((r) => r[7]).filter(Boolean))));
  // the school days from the first of the build's month (a side's next window is never read from a date that has passed)
  const school = schoolDays(generated.slice(0, 8) + '01');
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, sources: [SOURCES.zones.page, PAGES.terms, SOURCES.osm.page],
      license: 'A derived database of OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright) and of the City of Casey\'s Parking Restriction Zones (data.casey.vic.gov.au, CC BY 3, City of Casey); this file is offered under the ODbL 1.0.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = the OSM nodes at the block\'s two ends (".N" a piece of it); no stopping at any time (seven all-day rules, flag 1 | 32 | 64: no stopping signs, yellow edge lines, bus and mail zones); no stopping in its hours (flag 32, worded "No stopping": city.json words_au); loading zones (flag 32 | 1024, their limit at rule[7] in `paid`); time limits (flag 512, the time limit kind, the longest stay in `paid`); flag 1 where the data says "All Days" (kept in force on public holidays); school zones on the list `school` in `dates` (the government school terms less public holidays); a sign naming its days stops on public holidays (Road Safety Road Rules 2017 r 318); a side not listed is not in the data' },
    dates: { school },
    paid: Object.fromEntries(Object.entries(paid).filter(([k]) => usedPaid.has(k)).sort(([p], [q]) => p.localeCompare(q, 'en', { numeric: true }))),
    b: out }));
  const city = cityJson({ bounds: [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]].map((p) => p.map((v) => +v.toFixed(4))),
    neighborhoods, fetched: { zones: fetched(SOURCES.zones.file), osm: fetched('osm-tile1.json') }, meta: { modified: (meta.modified || '').slice(0, 10) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const report = {
    generated,
    in: { lines: feats.length, modified: (meta.modified || '').slice(0, 10), licence: meta.license, types: tally(feats, (f) => ws(f.properties.restrtype) || 'null'),
      days1: tally(feats, (f) => ws(f.properties.daysop1) || 'null'), carPark: lines.filter((l) => isCarPark(l.p)).length, osmWays: uniq.length, blocks: blocks.length, suburbs: places.length },
    rules: {
      read: tally(lines.filter((l) => !l.r.why), (l) => `${l.r.type} → ${l.r.use}`),
      leftOut: tally(outWhy, (x) => x),
      leftOutByType: tally(lines.filter((l) => l.r.why && l.r.why !== 'car park'), (l) => `${ws(l.p.restrtype) || 'null'}: ${l.r.why}`),
      holidays: 'Victoria\'s public holidays (as Melbourne\'s: Business Victoria, the weekend holidays and their additional days both). Road Safety Road Rules 2017 r 318: a sign naming days of the week doesn\'t apply on a public holiday; "All Days" may be every day named or none, so kept in force (flag 1, the stricter reading); school days follow the school calendar, which leaves out the public holidays',
      school: { terms: TERMS, source: PAGES.terms, days: school.length, from: school[0], to: school[school.length - 1] },
    },
    placement: {
      method: `Each line cut into 5 m pieces, each on the nearest block of its street within ${NEAR_D} m (another street's within ${OTHER_D} m) running along it, on the side where it lies (${ON_AXIS} m or more from the centreline) or, nearer, on the side its sideroad names; a piece whose sideroad names the other side than where it lies is left out. A rule is drawn along its stretches joined across 10 m gaps where ${MIN_SPAN} m or longer, ends within 10 m of a corner run to it, all the block at 80% of its kerb; on each piece of a block a side takes no stopping at any time, else blank where a left out line lies, else its no stopping and loading zone hours, or its time limits; a time limit where no stopping or loading hours lie too is left blank`,
      pieces: check, linesWithDisagreeingPieces: disagreeLines.size, disagreeExamples: disagreeEx, notPlacedBy: Object.fromEntries(Object.entries(notPlacedBy).sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, v]) => [k, Math.round(v)])), placedMetres: Math.round(placedM), ofMetres: Math.round(totalM),
    },
    sides: { placed: bySide.size, skipped: tally(skipped, (x) => x.why) },
    out: { entries: out.length, blocks: byBlock.size, cutBlocks, sides: nSides, ...counts, bySign: typeSides, blankPieces: blank,
      paidKeys: Object.keys(paid).filter((k) => usedPaid.has(k)).length, suburbs: Object.keys(byHood).sort(), segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    holidays: { kept: Object.keys(HOLIDAYS).length },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  fs.writeFileSync(CACHE + 'sides.json', JSON.stringify(sideRows));   // for the Street View sample (gitignored)
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/casey/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}
// two time limits over the same day and hours with different stays
function clash(rules) {
  for (let i = 0; i < rules.length; i++) for (let j = i + 1; j < rules.length; j++) {
    const a = rules[i], b = rules[j];
    if (a[0] !== b[0] || a[6] !== b[6] || a[7] === b[7]) continue;
    const h = (x) => { const [hr, mi = 0] = String(x).split(':').map(Number); return hr + mi / 60; };
    if (Math.max(h(a[1]), h(b[1])) < Math.min(h(a[2]), h(b[2]))) return true;
  }
  return false;
}

// ---------- the city's facts and words ---------------------------------------------------------------------------------------

const NO_STOP_LINE = 'No stopping at any time, public holidays too: a $209 fine at a no stopping sign, $125 on a yellow edge line or in a bus zone. The sign at the kerb wins.';
// what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs): the City of Casey, all of it
export const COVERS = ['Narre Warren', 'Berwick', 'Cranbourne', 'Hampton Park', 'Endeavour Hills', 'Clyde North'];
export function cityJson({ bounds, neighborhoods = [], fetched, meta = {} }) {
  const read = '2026-12-16';
  return {
    id: 'casey', name: 'Casey', region: 'Australia', tz: 'Australia/Melbourne',
    center: [-38.0362, 145.3478], zoom: 15, bounds,   // Berwick's High Street, the City's busiest kerbs
    languages: ['en-AU'],
    neighborhoods,
    holidays: HOLIDAYS, holidaysSource: PAGES.holidays2027, holidayRule: 'all',
    // stopping at a no stopping sign: 1 penalty unit, set by law (Road Safety (General) Regulations 2019, sch 6, code 0793: r 167), at
    // $209.10 from 1 July 2026, rounded down as the City of Melbourne's page rounds; the sheet's fine on a side with no stopping hours
    fine: '$209', tow: 'no', fineSource: PAGES.penalties,
    // a kind's own: no stopping at any time ($209 at a sign; $125, 0.6 units, on a yellow edge line, code 0758, or in a bus zone, 0727,
    // or a mail zone, 0724), a time limit (0.2 to 0.5 units, the Council's to set: code 0701), a loading zone (1 unit, 0720)
    kindFines: { nostop: '$125 to $209', disc: '$41 to $104', loading: '$209' },
    fineNote: 'Stopping at a no stopping sign or in a loading zone without a goods vehicle: $209 (1 penalty unit, set by law). On a yellow edge line, or in a bus or mail zone: $125 (0.6 units). Staying past a time limit: $41 to $104 (0.2 to 0.5 units, the Council\'s to set; it doesn\'t publish which). At $209.10 a penalty unit from 1 July 2026',
    agency: 'the City of Casey', scheduleUrl: SOURCES.zones.page,
    portal: PORTAL, currency: 'AUD',
    kinds: true,   // no stopping, time limited and loading zone sides (lib/city.js)
    // the time limit kind (lib/city.js 'disc', flag 512), without a disc: "Free for 2 hours / Until 2pm"
    limit: { name: 'Time limit', about: 'free parking with a time limit' },
    sources: [
      { name: `City of Casey Parking Restriction Zones (City of Casey), modified ${meta.modified || '2026-12-07'}`, url: SOURCES.zones.page, license: 'CC BY 3, City of Casey', derived: true, fetched: fetched.zones },
      { name: 'OpenStreetMap streets and suburbs (the blocks the lines are placed on)', url: SOURCES.osm.page, license: 'ODbL 1.0, © OpenStreetMap contributors', derived: true, fetched: fetched.osm },
      { name: 'School term dates and holidays in Victoria, 2026 and 2027 (Department of Education, updated 2 October 2026): the school days', url: PAGES.terms, license: 'Victorian Government page', fetched: read },
      { name: 'Safe School Parking: school zone restrictions don\'t apply on weekends or in the school holidays (City of Casey)', url: PAGES.schoolParking, license: 'City of Casey page', fetched: read },
      { name: 'Road Safety (General) Regulations 2019 (Victoria), schedule 6: the parking fines in penalty units', url: PAGES.penalties, license: 'Law', fetched: read },
      { name: 'Parking fines refund: which fines councils set (0.2 to 0.5 penalty units) and which the law fixes (Merri-bek City Council)', url: PAGES.discretionary, license: 'Merri-bek City Council page', fetched: read },
      { name: 'Road Safety Road Rules 2017 (Victoria): r 318, signs on public holidays; r 183 and r 186, bus and mail zones', url: PAGES.roadRules, license: 'Law', fetched: read },
      { name: 'Victorian public holidays 2026 (Business Victoria)', url: PAGES.holidays2026, license: 'Victorian Government page', fetched: read },
      { name: 'Victorian public holidays 2027 (Business Victoria)', url: PAGES.holidays2027, license: 'Victorian Government page', fetched: read },
    ],
    credit: 'Parking data: City of Casey (CC BY 3). Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.zones.page,
    // the line under a no stopping side's facts, a time limited side's and a loading zone's
    noStopAfterpass: NO_STOP_LINE,
    discAfterpass: 'Staying longer than the sign allows: a fine of $41 to $104. On public holidays a sign that names its days doesn\'t apply; CURB keeps the limit where the data doesn\'t say which days the sign names. The sign at the kerb wins.',
    loadingAfterpass: 'Loading zone: in its hours only for goods vehicles loading or unloading, 30 minutes at most unless the sign says otherwise. Any other car: a $209 fine. The sign at the kerb wins.',
    // what the map covers, named wherever it is described (public.mjs seoWords, city-pages.mjs)
    covers: COVERS,
    cardNote: 'The City of Casey\'s no stopping zones, school zones and time limits: Narre Warren, Berwick, Cranbourne and the rest of the City',
    words: {
      title: 'Casey Parking Map: No Stopping and School Zones | CURB',
      what: 'parking rules',
      tagline: 'the no stopping zones, school zones and time limits of the City of Casey',
      owner: 'City', source: 'the City of Casey\'s open data',
      rule: 'CURB\'s Casey covers the City of Casey, all of it (Narre Warren, Berwick, Cranbourne, Hampton Park, Endeavour Hills, Clyde North and the rest), wherever the City\'s own data places a parking sign: no stopping zones, most of them at all times; school zones, no stopping on school days, mostly 8 to 9:15am and 3 to 4pm; bus zones, where a car can\'t stop; time limits in the shopping streets; a few loading zones.',
      afterpass: 'No stopping in its hours: a $209 fine ($125 in a bus zone). A school zone\'s sign holds on school days only, the government school terms. The sign at the kerb wins.',
      when: 'Each kerb follows its own sign. Most no stopping zones hold at all times; school zones on school days, the Victorian government school terms less public holidays; time limits mostly 9am to 5pm on weekdays. On public holidays a sign that names its days doesn\'t apply (Road Rule 318).',
      dataNotes: `Every kerb comes from the City of Casey's Parking Restriction Zones (CC BY 3), modified on ${dayWords(meta.modified || '2026-12-07')}, put on its side of the OpenStreetMap street; the school days from the Department of Education's term dates. Left out: car parks, No Parking signs, accessible bays and permit zones, signs that hold when flags are displayed, on bin days or on market or football days, and lines whose days or times the data doesn't give clearly. A kerb the map leaves blank is not in the data, not free.`,
      alerts: 'Alerts and calendar reminders run on Melbourne time. They come before a no stopping sign\'s hours start, a school zone\'s on school days only. Time limited kerbs have none: start the parking timer, and it pings you before your time runs out.',
      holidays: 'On Victoria\'s public holidays, Melbourne Cup Day and the Friday before the AFL Grand Final among them, a sign that names its days doesn\'t apply (Road Rule 318). Signs with no days still apply, and CURB keeps those whose days the data gives as every day. School zones follow the school terms: off on public holidays and in the school holidays. CURB\'s colours and alerts already know.',
      faq: [
        ['What does CURB cover in Casey?', 'The City of Casey, all of it, wherever the City\'s own parking data places a sign: no stopping zones, school zones, bus zones, time limits and loading zones, from Doveton and Endeavour Hills to Cranbourne, Clyde North and Tooradin. Car parks aren\'t in it, nor are No Parking signs, accessible bays and permit zones: check the signs there.'],
        ['When do school zone signs apply?', 'On school days: the Victorian government school terms (the Department of Education\'s dates), Monday to Friday, never on a public holiday or in the school holidays. Most run 8 to 9:15am and 3 to 4pm. A private school\'s term can start or end on other days: the sign wins.'],
        ['Can I stop in a bus zone?', 'Not in a car: only buses may stop in a bus zone (Road Rule 183), so CURB shows it as no stopping. A $125 fine.'],
        ['What does 2P mean?', 'Two hours\' parking in the hours on the sign. Staying longer is a fine of $41 to $104, the Council\'s to set.'],
      ],
    },
    // Australian English (lib/i18n-gb.js 'en-AU'): Casey's no parking windows are no stopping signs, school zones and bus zones (flag
    // 32): the page and the pushes say "No stopping" (lib/notify-core.js banWord); its loading zones say "Loading zone" (flag 1024)
    words_au: {
      ban: 'No stopping',
      // (every no parking window here is a no stopping sign's, a school zone's or a bus zone's: No Parking signs are left out)
      phrases: [['No parking', 'No stopping'], ['no parking', 'no stopping'], ['NO PARKING', 'NO STOPPING']],
    },
    og: { h1: 'Know where to<br>park in Casey', sub: 'The City of Casey\'s no stopping zones, school zones and time limits, street by street, with alerts.',
      from: 'from City of Casey open data', no: 'NO STOPPING', days: 'SCHOOL DAYS', time: '8 <small>AM</small> <span class="to">–</span> 9:15 <small>AM</small>',
      tow: '', plate: 'Park until <em>8am</em>' },
  };
}
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayWords = (iso) => `${+iso.slice(8, 10)} ${MONTH[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
