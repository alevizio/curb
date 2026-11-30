#!/usr/bin/env node
// Santa Barbara for CURB (city build, docs/multi-city/city-build.md; research in docs/multi-city/santa-barbara.md).
// Builds data/santa-barbara/ from four public layers:
//
//   1. Street Sweeping Routes 2026 (City of Santa Barbara, Sustainability & Resilience and Transportation Department,
//      ArcGIS item b663a3ff05454b52a66b62d8325425d7, the layer behind the City's street sweeping map): about 3,470 lines,
//      each with a route type (Residential, Commercial) and the schedule as the sign says it ("2nd & 4th Fridays 8am –
//      12pm", "Thursdays 9am – 12pm", "Mondays/Wednesdays/Fridays 1am – 4am", "Not Swept"). No street names, no side.
//      The lines are CURB lines, one per side of a street, so each one is laid on the side of the street centerline it
//      runs along, with the placement code of Santa Monica (santa-monica.mjs).
//   2. SBC Centerlines (Santa Barbara County, the countywide street centerline with names and address ranges, 2021
//      edition, data edited 2025): the block lines. A block is one centerline of class Street or Highway; its id is the
//      NG9-1-1 road centerline id (RCL_NGUID), which stays the same between editions.
//   3. Address Points (Santa Barbara County): house number and street only. They check which side of each block holds
//      the odd numbers (the `o` field) against the centerline's ranges.
//   4. Neighborhoods (City of Santa Barbara, Clean Community version): the 32 neighborhoods, for `h` and the welcome card.
//
// The layers carry editor account names (Creator, Editor): they are never requested.
//
// Run: node scripts/cities/santa-barbara.mjs [--refresh]   (Node 18+; inputs cached in private/cache/santa-barbara/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, compass, matchCurbs, keepRules, limits, crossStreets, hoodAt } from './santa-monica.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/santa-barbara/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/santa-barbara/';
const log = (...a) => console.error('[santa-barbara]', ...a);

const CITY_ORG = 'https://services3.arcgis.com/hMpg7vsYb74pEKjX/arcgis/rest/services/';
const COUNTY_ORG = 'https://services.arcgis.com/KkJhFbLnXVqahKz2/arcgis/rest/services/';
export const SOURCES = {
  sweeping: { url: CITY_ORG + 'StreetSweepingRoutes2026_WFL1/FeatureServer/2', oid: 'OBJECTID', file: 'sweeping.json',
    outFields: 'OBJECTID,Id,Route_Type,Schedule' },
  centerlines: { url: COUNTY_ORG + 'SBC_Centerlines_20210908/FeatureServer/0', oid: 'FID', file: 'centerlines.json',
    outFields: 'FID,PREFIX,NAME,SUFFIX,ADLF,ADLT,ADRF,ADRT,CLASS,LCOM,RCOM,RCL_NGUID' },
  addresses: { url: COUNTY_ORG + 'Address_Points/FeatureServer/0', oid: 'OBJECTID', file: 'addresses.json',
    outFields: 'OBJECTID,houseNumberStart,streetPrefix,streetName,streetSuffix,streetDirection', where: "City='SANTA BARBARA'" },
  hoods: { url: CITY_ORG + 'Neighborhoods_Clean_Community_Version/FeatureServer/0', oid: 'FID', file: 'neighborhoods.json',
    outFields: 'FID,NEIGHBORHO' },
  // the sweeping areas drawn on the City's street sweeping map with the routes: the cross-check (areaCheck)
  areas: { url: CITY_ORG + 'Street_Sweeping_Areas_2023/FeatureServer/0', oid: 'OBJECTID', file: 'areas.json',
    outFields: 'OBJECTID,SCHEDULE,NAME' },
};

// Local projection for Santa Barbara (meters east and north of a point downtown).
const LAT0 = 34.42, LON0 = -119.7, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
export function midpoint(c) {
  let half = lineLen(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]; }
    half -= d;
  }
  return c[c.length - 1];
}

// ---------- schedule ------------------------------------------------------------------------------

const DOW = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const WEEK = { '1st': 1, '2nd': 2, '3rd': 3, '4th': 4, '5th': 5 };
function clock(s) {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i.exec(s.trim());
  if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0;
  if (h < 1 || h > 12 || mi > 59) return null;
  return { h: (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0), mi };
}
const fmt = ({ h, mi }) => (mi ? `${h}:${String(mi).padStart(2, '0')}` : h);

/**
 * One line's Schedule → rule tuples [dow, from, to, weeks, months, flags], or { why } when it can't be read.
 * "1st & 3rd Fridays 8am – 12pm", "2nd & 4th Fridays 8am - 9am", "1st Thursdays 1pm – 2pm", "Mondays 10am – 12pm",
 * "Mondays/Wednesdays/Fridays 1am – 4am", "1st & 3rd Mondays 6:30am – 7:30am". "Not Swept" → why 'not swept'.
 */
export function parseSchedule(schedule) {
  const s = String(schedule ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return { rules: [], why: 'no schedule' };
  if (/^not swept$/i.test(s)) return { rules: [], why: 'not swept' };
  const m = /^((?:(?:1st|2nd|3rd|4th|5th)\s*(?:&|and)\s*)*(?:1st|2nd|3rd|4th|5th)\s+)?((?:[a-z]+day)s?(?:\s*\/\s*[a-z]+days?)*)\s+(\d{1,2}(?::\d{2})?\s*[ap]m)\s*[–—-]\s*(\d{1,2}(?::\d{2})?\s*[ap]m)$/i.exec(s);
  if (!m) return { rules: [], why: `schedule "${s}"` };
  const weeks = m[1] ? m[1].match(/1st|2nd|3rd|4th|5th/gi).reduce((mask, w) => mask | (1 << (WEEK[w.toLowerCase()] - 1)), 0) : 31;
  const days = m[2].split('/').map((d) => DOW[d.trim().toLowerCase().replace(/s$/, '')]);
  if (days.some((d) => d === undefined)) return { rules: [], why: `day in "${s}"` };
  const a = clock(m[3]), b = clock(m[4]);
  if (!a || !b || b.h * 60 + b.mi <= a.h * 60 + a.mi) return { rules: [], why: `hours in "${s}"` };
  return { rules: days.map((dow) => [dow, fmt(a), fmt(b), weeks, 0, 0]) };
}

/**
 * A sweeping area's schedule on the City's map ("2nd & 4th Mondays & Tuesdays", "Wednesdays & Thursdays", "Wednesdays 2x
 * A Month") → { days: [dow], weeks: mask, or null when the area does not say which weeks }, or null.
 */
export function parseArea(schedule) {
  const s = String(schedule ?? '').replace(/\s+/g, ' ').trim();
  const m = /^((?:(?:1st|2nd|3rd|4th)\s*&\s*)*(?:1st|2nd|3rd|4th)\s+)?([a-z]+days?(?:\s*&\s*[a-z]+days?)*)(\s+2x a month)?$/i.exec(s);
  if (!m) return null;
  const days = m[2].split('&').map((d) => DOW[d.trim().toLowerCase().replace(/s$/, '')]);
  if (days.some((d) => d === undefined)) return null;
  const weeks = m[1] ? m[1].match(/1st|2nd|3rd|4th/gi).reduce((mask, w) => mask | (1 << (WEEK[w.toLowerCase()] - 1)), 0) : m[3] ? null : 31;
  return { days, weeks };
}
/** Does a side's daytime rule agree with the area it lies in: its weekday among the area's, and the same weeks. */
export const agreesWithArea = (rule, area) => area.days.includes(rule[0]) && (area.weeks === null || area.weeks === rule[3]);

// ---------- names --------------------------------------------------------------------------------

// The County's street types → the way the City's signs and maps write them.
const SUFFIX = { AV: 'Ave', AVE: 'Ave', BL: 'Blvd', BLVD: 'Blvd', CI: 'Cir', CIR: 'Cir', CT: 'Ct', DR: 'Dr', HY: 'Hwy', HWY: 'Hwy',
  LN: 'Ln', LP: 'Loop', PK: 'Park', PL: 'Pl', PY: 'Pkwy', PKWY: 'Pkwy', PZ: 'Plaza', PLZ: 'Plaza', RD: 'Rd', RW: 'Row', SQ: 'Sq',
  ST: 'St', TR: 'Ter', TER: 'Ter', TL: 'Trl', WK: 'Walk', WY: 'Way', WAY: 'Way' };
const KEEP_UPPER = new Set(['N', 'S', 'E', 'W', 'NE', 'NW', 'SE', 'SW']);
/** "DE LA VINA" → "De La Vina", "CALLE DEL ORO" → "Calle Del Oro" (as the County's labels write them). */
export function titleCase(s) {
  return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').split(' ').filter(Boolean).map((w) => {
    if (KEEP_UPPER.has(w.toUpperCase())) return w.toUpperCase();
    if (/^\d/.test(w)) return w;
    return w.replace(/(^|[-'’(])([a-z])/g, (x, p, c) => p + c.toUpperCase()).replace(/^Mc([a-z])/, (x, c) => 'Mc' + c.toUpperCase());
  }).join(' ');
}
/** A County centerline's street as people write it: "E Cabrillo Blvd", "De La Vina St". */
export function streetName(p) {
  const pre = String(p.PREFIX || '').trim(), name = String(p.NAME || '').trim(), suf = String(p.SUFFIX || '').trim().toUpperCase();
  if (!name) return '';
  return [pre && KEEP_UPPER.has(pre.toUpperCase()) ? pre.toUpperCase() : titleCase(pre), titleCase(name), SUFFIX[suf] || titleCase(suf)]
    .filter(Boolean).join(' ');
}
/** The key a centerline and an address point share: direction + name ("E|CABRILLO"). */
export const streetKey = (dir, name) => `${String(dir || '').trim().toUpperCase()}|${String(name || '').trim().toUpperCase().replace(/\s+/g, ' ')}`;

// ---------- house numbers and the odd side --------------------------------------------------------

const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
/** Lowest and highest house number, and the side (L|R along the line) the ranges put the odd numbers on. */
export function ranges(p) {
  const L = [num(p.ADLF), num(p.ADLT)].filter(Boolean), R = [num(p.ADRF), num(p.ADRT)].filter(Boolean), all = [...L, ...R];
  const lOdd = L.length ? L.every((n) => n % 2) : null, rOdd = R.length ? R.every((n) => n % 2) : null;
  let odd = null;
  if (lOdd === true && rOdd === false) odd = 'L'; else if (rOdd === true && lOdd === false) odd = 'R';
  else if (lOdd === true && rOdd === null) odd = 'L'; else if (rOdd === true && lOdd === null) odd = 'R';
  return { n: all.length ? [Math.min(...all), Math.max(...all)] : null, odd };
}

/**
 * Which side of a block line holds the odd numbers, by the address points of its street near it: { odd: 'L'|'R'|null,
 * n, share }. pts: [[number, lon, lat]]. A point counts when its number is inside the block's numbers, it lies within
 * 45 m of the line and projects onto it (not past its ends). 4 points and 80% agreement decide (as Berkeley's build).
 */
export function oddSideFromPoints(coords, nums, pts, project = xy) {
  if (!nums || !pts.length) return { odd: null, n: 0, share: 0 };
  const [lo, hi] = nums, P = coords.map(project);
  let forL = 0, forR = 0;
  for (const [n, lon, lat] of pts) {
    if (n < lo || n > hi) continue;
    const q = project([lon, lat]);
    let best = null;
    for (let i = 1; i < P.length; i++) {
      const [x1, y1] = P[i - 1], [x2, y2] = P[i], dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      if (!l2) continue;
      const t = ((q[0] - x1) * dx + (q[1] - y1) * dy) / l2, tc = Math.max(0, Math.min(1, t));
      const d = Math.hypot(q[0] - x1 - tc * dx, q[1] - y1 - tc * dy);
      const inside = (i > 1 || t >= -0.05) && (i < P.length - 1 || t <= 1.05);
      if (!best || d < best.d) best = { d, inside, left: dx * (q[1] - y1) - dy * (q[0] - x1) > 0 };
    }
    if (!best || best.d > 45 || !best.inside) continue;
    if ((n % 2 === 1) === best.left) forL++; else forR++;
  }
  const n = forL + forR;
  if (n < 4) return { odd: null, n, share: 0 };
  const share = Math.max(forL, forR) / n;
  return { odd: share >= 0.8 ? (forL > forR ? 'L' : 'R') : null, n, share: Math.round(share * 100) / 100 };
}

// ---------- holidays ------------------------------------------------------------------------------

// santabarbaraca.gov/StreetSweeping, "2026 Holiday Sweeping Cancelations" (read 2026-11-30): "Street sweeping (and parking
// enforcement in sweeping zones) is canceled on the following holidays", 2026 and January 1, 2027, with "no shift in
// schedule or make-up days". A Saturday holiday is kept the Friday before (Independence Day 2026 on Fri Jul 3). The rest of
// 2027 is not posted yet: it is derived from the same list and the same rule (a Sunday holiday kept the Monday after), and
// marked derived in holidaysNote. Check the page again when the City posts 2027.
export const HOLIDAYS_2026 = {
  '2026-01-01': "New Year's Day", '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': "Presidents' Day",
  '2026-03-31': 'Cesar Chavez Day', '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day',
  '2026-09-07': 'Labor Day', '2026-11-11': 'Veterans Day', '2026-11-26': 'Thanksgiving Day', '2026-11-27': 'Day after Thanksgiving',
  '2026-12-25': 'Christmas Day', '2027-01-01': "New Year's Day",
};
export const HOLIDAYS_2027_DERIVED = {
  '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': "Presidents' Day", '2027-03-31': 'Cesar Chavez Day',
  '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth (observed)', '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day', '2027-11-11': 'Veterans Day', '2027-11-25': 'Thanksgiving Day', '2027-11-26': 'Day after Thanksgiving',
  '2027-12-24': 'Christmas Day (observed)', '2027-12-31': "New Year's Day (observed)",
};
export const HOLIDAYS = { ...HOLIDAYS_2026, ...HOLIDAYS_2027_DERIVED };

// ---------- fetch ---------------------------------------------------------------------------------

async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'curb-city-build (+https://curb.guide)' } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const j = await r.json();
      if (j.error) throw new Error(`${url}: ${JSON.stringify(j.error)}`);
      return j;
    } catch (e) {
      if (i >= tries) throw e;
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
/** Every feature of an ArcGIS layer as GeoJSON in WGS84, only the fields named, optionally inside a box [w, s, e, n]. */
export async function fetchLayer({ url, oid, outFields, where = '1=1' }, box = null, fetchJSON = getJSON) {
  // Pages follow the server's own page size (maxRecordCount may be under 2000): the next offset is what came back so far.
  const out = [];
  for (;;) {
    const q = new URLSearchParams({ where, outFields, outSR: '4326', f: 'geojson', orderByFields: oid, resultOffset: out.length, resultRecordCount: 2000 });
    if (box) { q.set('geometry', box.join(',')); q.set('geometryType', 'esriGeometryEnvelope'); q.set('inSR', '4326'); q.set('spatialRel', 'esriSpatialRelIntersects'); }
    const page = await fetchJSON(`${url}/query?${q}`), got = (page.features || []).length;
    out.push(...(page.features || []));
    if (!got || (got < 2000 && !(page.exceededTransferLimit || (page.properties && page.properties.exceededTransferLimit)))) return out;
  }
}
async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
function expectShape(name, features, fields, min) {
  if (features.length < min) throw new Error(`${name}: ${features.length} features, expected at least ${min}`);
  const missing = fields.filter((k) => !(k in (features[0].properties || {})));
  if (missing.length) throw new Error(`${name}: no field ${missing.join(', ')} (the layer changed)`);
}

// ---------- build ---------------------------------------------------------------------------------

const BLOCK_CLASSES = new Set(['Street', 'Highway']);   // streets people park on: not freeways, ramps, alleys, traffic circles
const STUB_M = 20;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ruleText = (r) => `${DAYS[r[0]]} ${r[1]}-${r[2]}${r[3] === 31 ? '' : ` w${r[3]}`}`;

async function main() {
  const refresh = process.argv.includes('--refresh');
  const sweeping = await cached(SOURCES.sweeping.file, () => { log('fetching the sweeping routes…'); return fetchLayer(SOURCES.sweeping); }, refresh);
  expectShape('sweeping', sweeping, ['OBJECTID', 'Route_Type', 'Schedule'], 3000);
  let w = 180, s = 90, e = -180, n = -90;
  for (const f of sweeping) for (const c of partsOf(f.geometry)) for (const [lo, la] of c) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
  const box = [w - 0.004, s - 0.004, e + 0.004, n + 0.004].map((v) => +v.toFixed(5));
  const centerlines = await cached(SOURCES.centerlines.file, () => { log('fetching the County centerlines around the routes…'); return fetchLayer(SOURCES.centerlines, box); }, refresh);
  const addressPts = await cached(SOURCES.addresses.file, () => { log('fetching the address points…'); return fetchLayer(SOURCES.addresses, box); }, refresh);
  const hoods = await cached(SOURCES.hoods.file, () => { log('fetching the neighborhoods…'); return fetchLayer(SOURCES.hoods); }, refresh);
  const areas = await cached(SOURCES.areas.file, () => { log('fetching the sweeping areas…'); return fetchLayer(SOURCES.areas); }, refresh);
  expectShape('areas', areas, ['SCHEDULE'], 15);
  expectShape('centerlines', centerlines, ['FID', 'NAME', 'CLASS', 'ADLF', 'ADLT', 'ADRF', 'ADRT', 'RCL_NGUID'], 2500);
  expectShape('addresses', addressPts, ['houseNumberStart', 'streetName'], 20000);
  expectShape('neighborhoods', hoods, ['NEIGHBORHO'], 25);
  log(`${sweeping.length} route lines, ${centerlines.length} centerlines, ${addressPts.length} address points, ${hoods.length} neighborhoods`);

  // 1. curb lines and their rules
  const curbs = [], notSwept = { n: 0, m: 0 }, unreadable = [], schedules = {};
  for (const f of sweeping) {
    const p = f.properties, coords = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!coords.length) continue;
    const len = coords.reduce((t, c) => t + lineLen(c), 0);
    const { rules, why } = parseSchedule(p.Schedule);
    if (why === 'not swept') { notSwept.n++; notSwept.m += len; continue; }
    if (!rules.length) { unreadable.push({ id: p.OBJECTID, type: p.Route_Type, schedule: p.Schedule, why, m: Math.round(len), at: midpoint(coords[0]).map(r6) }); continue; }
    const k = `${p.Route_Type}: ${String(p.Schedule).replace(/\s+/g, ' ').trim()}`;
    schedules[k] = schedules[k] || { lines: 0, km: 0 }; schedules[k].lines++; schedules[k].km += len / 1000;
    curbs.push({ id: p.OBJECTID, coords, rules, label: String(p.Schedule).replace(/\s+/g, ' ').replace(/ - /, ' – ').trim(), type: p.Route_Type });
  }

  // 2. blocks: County centerlines of class Street or Highway
  const pieces = [], ids = new Set();
  let dupIds = 0;
  for (const f of centerlines) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1);
    const name = streetName(p);
    if (!BLOCK_CLASSES.has(String(p.CLASS).trim()) || !name || !parts.length) continue;
    let id = String(p.RCL_NGUID || '').replace(/@.*$/, '').trim() || `fid${p.FID}`;
    if (ids.has(id)) { dupIds++; id = `${id}-${p.FID}`; }
    ids.add(id);
    pieces.push({ id, name, key: streetKey(p.PREFIX, p.NAME), coords: parts.flat(), props: p });
  }
  const ends = limits(pieces, { project: xy }), byId = new Map(pieces.map((p) => [p.id, p]));
  const crossNear = crossStreets(pieces, { project: xy });
  const crossing = (p) => lineLen(p.coords) < STUB_M && crossNear(p.coords[0], p.name) && crossNear(p.coords[p.coords.length - 1], p.name);
  const stubs = pieces.filter(crossing), blocks = pieces.filter((p) => !crossing(p));

  // 3. curbs → block sides
  const m = matchCurbs(curbs, blocks, { project: xy });
  const sidesByBlock = new Map(), multi = [], dropped = { sides: 0, m: 0 }, middle = [];
  for (const [key, side] of m.sides) {
    const i = key.lastIndexOf('|'), id = key.slice(0, i), lr = key.slice(i + 1), b = byId.get(id);
    const { rules, kept } = keepRules(side, lineLen(b.coords));
    if (!rules.length) { dropped.sides++; dropped.m += side.len; continue; }
    if (side.dist / side.len < 2.5 && side.len > 30) middle.push({ c: b.id, s: b.name, side: lr, meanM: +(side.dist / side.len).toFixed(1), m: Math.round(side.len) });
    const label = compass(b.coords, lr, xy);
    if (kept > 1) multi.push({ c: b.id, s: b.name, side: label, rules: rules.map(ruleText) });
    if (!sidesByBlock.has(b.id)) sidesByBlock.set(b.id, []);
    sidesByBlock.get(b.id).push([lr, label, rules]);
  }

  // 4. the odd side: the address points where they decide, else the centerline's ranges
  const ptsByKey = new Map();
  for (const f of addressPts) {
    const p = f.properties, nn = num(p.houseNumberStart), g = f.geometry;
    if (!nn || !g || g.type !== 'Point' || !p.streetName) continue;
    const name = [p.streetPrefix, p.streetName].filter((x) => x && String(x).trim()).join(' ');
    const k = streetKey(p.streetDirection, name);
    if (!ptsByKey.has(k)) ptsByKey.set(k, []);
    ptsByKey.get(k).push([nn, g.coordinates[0], g.coordinates[1]]);
  }
  const parity = { agree: 0, fixed: [], pointsOnly: 0, rangesOnly: 0, unclear: 0, none: 0 };
  const out = [];
  for (const [id, d] of sidesByBlock) {
    const b = byId.get(id), [a, z] = ends.get(b), rg = ranges(b.props);
    const pt = oddSideFromPoints(b.coords, rg.n, ptsByKey.get(b.key) || []);
    let o = rg.odd;
    if (pt.odd && rg.odd) { if (pt.odd === rg.odd) parity.agree++; else { parity.fixed.push({ c: id, s: b.name, ranges: [b.props.ADLF, b.props.ADLT, b.props.ADRF, b.props.ADRT].join(' '), points: pt.n }); o = pt.odd; } }
    else if (pt.odd) { parity.pointsOnly++; o = pt.odd; }
    else if (rg.odd) { parity.rangesOnly++; if (pt.n >= 4) parity.unclear++; }
    else parity.none++;
    const hood = hoodAt(midpoint(b.coords), hoods, 'NEIGHBORHO');
    out.push({ c: id, s: b.name, l: [a, z].filter(Boolean).join(' - '),
      ...(hood ? { h: hood } : {}), ...(rg.n ? { n: rg.n } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: d.sort((x, y) => x[0].localeCompare(y[0])) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  // 5. counts
  const sideCount = out.reduce((t, b) => t + b.d.length, 0);
  const ruleCount = out.reduce((t, b) => t + b.d.reduce((u, [, , r]) => u + r.length, 0), 0);
  const both = out.filter((b) => b.d.length === 2);
  const sameBoth = both.filter((b) => JSON.stringify(b.d[0][2]) === JSON.stringify(b.d[1][2])).length;
  const unplaced = new Set(m.unassigned.map((u) => u.id));
  const unplacedExamples = curbs.filter((c) => unplaced.has(c.id)).map((c) => ({ id: c.id, label: c.label,
    m: Math.round(c.coords.reduce((t, x) => t + lineLen(x), 0)), at: midpoint(c.coords[0]).map(r6) })).sort((x, y) => y.m - x.m);
  const hoodBoxes = new Map(), hoodCount = {};
  for (const b of out) if (b.h) {
    hoodCount[b.h] = (hoodCount[b.h] || 0) + 1;
    const bb = hoodBoxes.get(b.h) || [180, 90, -180, -90];
    for (const [lo, la] of b.g) { bb[0] = Math.min(bb[0], lo); bb[1] = Math.min(bb[1], la); bb[2] = Math.max(bb[2], lo); bb[3] = Math.max(bb[3], la); }
    hoodBoxes.set(b.h, bb);
  }
  const byRule = {};
  for (const b of out) for (const [, , rs] of b.d) for (const r of rs) byRule[ruleText(r)] = (byRule[ruleText(r)] || 0) + 1;
  // cross-check: each side's daytime rules against the sweeping area the City's map draws around it (night rules are the
  // commercial routes, which the areas do not cover)
  const areaCheck = { sidesChecked: 0, agree: 0, disagree: 0, outsideAnyArea: 0, areaWithoutWeeks: 0, disagreeExamples: [], byArea: {} };
  for (const b of out) {
    const at = hoodAt(midpoint(b.g), areas, 'SCHEDULE'), area = at ? parseArea(at) : null;
    for (const [, label, rs] of b.d) {
      const day = rs.filter((r) => (typeof r[1] === 'number' ? r[1] : parseInt(r[1], 10)) >= 6);
      if (!day.length) continue;
      if (!area) { areaCheck.outsideAnyArea++; continue; }
      areaCheck.sidesChecked++;
      if (area.weeks === null) areaCheck.areaWithoutWeeks++;
      const ok = day.every((r) => agreesWithArea(r, area));
      const k = areaCheck.byArea[at] || (areaCheck.byArea[at] = { agree: 0, disagree: 0 });
      if (ok) { areaCheck.agree++; k.agree++; } else { areaCheck.disagree++; k.disagree++; if (areaCheck.disagreeExamples.length < 20) areaCheck.disagreeExamples.push({ c: b.c, s: b.s, side: label, rules: day.map(ruleText), area: at }); }
    }
  }

  // 6. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Street Sweeping Routes 2026 (City of Santa Barbara, Sustainability & Resilience and Transportation Department)', url: SOURCES.sweeping.url,
      license: 'no license stated; public layer behind the City\'s street sweeping map, credit as the City asks', fetched: today },
    { name: 'SBC Centerlines (Santa Barbara County street centerline)', url: SOURCES.centerlines.url, license: 'no license stated; public, reference use, no warranty', fetched: today },
    { name: 'Address Points (Santa Barbara County)', url: SOURCES.addresses.url, license: 'no license stated; public', fetched: today },
    { name: 'Neighborhoods (City of Santa Barbara)', url: SOURCES.hoods.url, license: 'no license stated; public', fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  let bw = 180, bs = 90, be = -180, bn = -90;
  for (const b of out) for (const [lo, la] of b.g) { bw = Math.min(bw, lo); be = Math.max(be, lo); bs = Math.min(bs, la); bn = Math.max(bn, la); }
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { city: 'santa-barbara', time_zone: 'America/Los_Angeles', generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: County road centerline id (RCL_NGUID), s: street, l: cross streets, h: neighborhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [jsDow, from, to, weeksMask (bit i = week i+1, 31 = every week), monthsMask (0 = all year), flags (0: holidays stop it, no tow)]' },
    b: out }));

  const city = {
    id: 'santa-barbara', name: 'Santa Barbara', region: 'California', tz: 'America/Los_Angeles',
    center: [34.4279, -119.6849], zoom: 15,   // the most swept blocks within 600 m (the Eastside, around Milpas St)
    bounds: [[+(bs - 0.002).toFixed(4), +(bw - 0.002).toFixed(4)], [+(bn + 0.002).toFixed(4), +(be + 0.002).toFixed(4)]],
    holidays: HOLIDAYS, holidaysSource: 'https://santabarbaraca.gov/StreetSweeping',
    holidaysNote: '2026 and January 1, 2027 from the City\'s list; the rest of 2027 is not posted yet and is derived from the same holidays (a Saturday holiday kept the Friday before, a Sunday one the Monday after)',
    holidayRule: 'all',
    fine: null, tow: 'no', fineSource: null,
    agency: 'City of Santa Barbara (residential sweeping: Sustainability & Resilience, Creeks Division; commercial sweeping: Public Works, Streets Division)',
    scheduleUrl: 'https://santabarbaraca.gov/StreetSweeping',
    sources,
    credit: 'Sustainability & Resilience and Transportation Department, City of Santa Barbara', creditUrl: 'https://santabarbaraca.gov/streetsweepingmap',
    words: {
      rule: 'Street sweeping by posted signs: no parking on the days and hours on the sign, weekly or on set weeks of the month; on many streets the two sides have different days.',
      afterpass: 'All year · not on City holidays, or when the City cancels for rain · a ticket where signs are posted, no tow',
      dataNotes: 'The City\'s 2026 street sweeping routes (the data behind its street sweeping map) give each curb its own line with the schedule as the sign says it. Each line was put on the side of the County\'s street centerline it runs along. The City cancels sweeping and its tickets on holidays and in steady rain: check santabarbaraca.gov/StreetSweeping or the hotline, (805) 897-1903.',
    },
    neighborhoods: [...hoodBoxes.entries()].filter(([h]) => hoodCount[h] >= 15).sort((x, y) => x[0].localeCompare(y[0]))
      .map(([name, bb]) => ({ name, bbox: bb.map((v) => v.toFixed(4)).join(',') })),
  };
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1));

  const round = (o) => Object.fromEntries(Object.entries(o).sort((x, y) => y[1].km - x[1].km).map(([k, v]) => [k, { lines: v.lines, km: +v.km.toFixed(1) }]));
  const report = {
    generated: new Date().toISOString(),
    season: 'All year. Weekly, twice a month (1st & 3rd or 2nd & 4th weekday), once a month, or three nights a week, as each line says. No sweeping and no sweeping tickets on the City\'s holidays or when the City cancels for rain; no make-up day.',
    input: { routeLines: sweeping.length, withSchedule: curbs.length, notSwept: notSwept.n, notSweptKm: +(notSwept.m / 1000).toFixed(1),
      unreadable: unreadable.length, schedules: round(schedules), centerlinesInBox: centerlines.length, blockCenterlines: pieces.length,
      duplicateCenterlineIds: dupIds, intersectionPiecesLeftOut: stubs.length, addressPoints: addressPts.length },
    placement: {
      method: 'Each route line sampled every 5 m; a sample goes to the nearest County centerline of class Street or Highway within 30 m whose direction is within about 37 degrees of the line, on the side where it lies (code shared with santa-monica.mjs). A side keeps a schedule carried by at least 15% of the block length and 15 m of curb (60% of a block shorter than 25 m).',
      sampledKm: +(m.sampled / 1000).toFixed(1), placedKm: +(m.placed / 1000).toFixed(1), placedShare: +(m.placed / m.sampled).toFixed(4),
      linesMostlyUnplaced: m.unassigned.length, linesMostlyUnplacedKm: +(m.unassigned.reduce((t, u) => t + u.len, 0) / 1000).toFixed(2),
      unplacedExamples: unplacedExamples.slice(0, 15),
      sidesBelowThreshold: dropped.sides, sidesBelowThresholdKm: +(dropped.m / 1000).toFixed(2),
      sidesWithSeveralSchedules: multi.length, severalSchedulesExamples: multi.slice(0, 15),
      sidesCloseToTheCenterline: { count: middle.length, note: 'Sides whose line runs within 2.5 m of the centerline on average (a route drawn down the middle, not along a curb): its side is a guess.', examples: middle.slice(0, 15) },
    },
    sides: { blocksWithTwoSides: both.length, sameRulesBothSides: sameBoth, differentRulesBothSides: both.length - sameBoth, oneSideOnly: out.length - both.length,
      note: 'The data has no side field, but its lines are curbs, one per side: the two sides are told apart by where each line lies.' },
    oddSide: { ...parity, fixed: parity.fixed.length, fixedExamples: parity.fixed.slice(0, 15),
      note: 'Which side holds the odd numbers: the County address points of the block\'s street where 4 or more decide with 80% agreement, else the centerline\'s address ranges.' },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, rulesByDayAndHours: byRule, oddSideKnown: out.filter((b) => b.o).length,
      withNeighborhood: out.filter((b) => b.h).length, blocksByNeighborhood: hoodCount },
    skipped: { notSwept: `${notSwept.n} lines (${(notSwept.m / 1000).toFixed(1)} km) say "Not Swept"`, unreadable },
    ticketCheck: 'Santa Barbara publishes no parking citations with time and place, so no ticket cross-check. The City\'s own street sweeping map reads this same routes layer.',
    areaCheck: { ...areaCheck, source: SOURCES.areas.url,
      note: 'The City\'s street sweeping map also draws sweeping areas with a schedule ("2nd & 4th Tuesdays", "Wednesdays & Thursdays"). Each side\'s daytime rules are checked against the area holding its block\'s midpoint: the weekday among the area\'s days and the same weeks of the month ("Wednesdays 2x A Month" says no weeks: day only).' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
  log(`lines: ${curbs.length} with a schedule, ${notSwept.n} not swept, ${unreadable.length} unreadable`);
  log(`placed ${(m.placed / 1000).toFixed(1)} of ${(m.sampled / 1000).toFixed(1)} km; ${m.unassigned.length} lines mostly unplaced; ${dropped.sides} sides under the threshold; ${middle.length} sides near the centerline`);
  log(`${out.length} blocks, ${sideCount} sides (${both.length} blocks with two: ${both.length - sameBoth} differ), ${ruleCount} rules, ${multi.length} sides with several schedules`);
  log(`area check: ${areaCheck.agree} of ${areaCheck.sidesChecked} daytime sides agree with the City's sweeping areas, ${areaCheck.outsideAnyArea} outside any area`);
  log(`odd side: ${parity.agree} agree, ${parity.fixed.length} fixed by points, ${parity.pointsOnly} points only, ${parity.rangesOnly} ranges only, ${parity.none} none`);
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/santa-barbara/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
