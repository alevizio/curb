#!/usr/bin/env node
// Santa Ana (California) for CURB (city build, docs/multi-city/city-build.md; research in docs/multi-city/santa-ana.md).
// Builds data/santa-ana/ from the City of Santa Ana's GIS server (gis.santa-ana.org, Public folder):
//
//   1. PWA_SweepTrash layer 0, ResidentialStreetSweeping: 5,954 street centerline segments, each with a weekday (DOW_LS:
//      M, T, W, H, F) and a morning or afternoon route (TOD_LS: A, P). "Residential City streets are swept every week and
//      are posted with the day and time"; both sides of a segment are swept the same day, except where SS_LS (N, S, E, W)
//      or a note ("WEST SIDE ONLY") names one side. These segments are the blocks.
//   2. The hours of the two routes are not in the data. The City's street sweeping map (the "Find out when my street
//      sweeping day/time is" link on santa-ana.gov/street-sweeping, web map 1a93986aeb404cf1a1e8e121d1722f23) shows them in
//      its popup: "8:00 AM - 12:00 PM" and "11:30 AM - 3:30 PM" (WINDOWS below). A hidden layer of the same map says
//      "12:00 PM - 4:00 PM" for the afternoon; a posted sign (W 3rd St at N Baker St, Street View May 2025) reads 11:30 AM
//      to 3:30 PM, so the visible popup is used. See the research page.
//   3. PWA_ROWCenterlines (the City's right of way centerlines, PDDL on the City's open data hub): street names, house
//      number ranges and cross streets. Each sweeping segment takes the name of the centerline it lies on.
//   4. Neighborhoods (PDDL): the 65 neighborhood association areas, for `h`.
//   5. PWA_SweepTrash layer 2: the polygons the City's map searches addresses in, one per route (the cross-check).
//
// The City publishes no address points apart from the assessor parcels, which carry owner names: they are never requested,
// so the odd side comes from the centerline ranges alone.
//
// Run: node scripts/cities/santa-ana.mjs [--refresh]   (Node 18+; inputs cached in private/cache/santa-ana/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, compass, matchCurbs, limits, hoodAt } from './santa-monica.mjs';
import { fetchLayer, titleCase } from './santa-barbara.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/santa-ana/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/santa-ana/';
const log = (...a) => console.error('[santa-ana]', ...a);

const GIS = 'https://gis.santa-ana.org/server/rest/services/Public/';
export const SOURCES = {
  sweeping: { url: GIS + 'PWA_SweepTrash/FeatureServer/0', oid: 'OBJECTID', file: 'sweeping.json',
    outFields: 'OBJECTID,MSLINK,TOD_LS,DOW_LS,SS_LS,COM_LS,TEXT_NOTE,TimeDay' },
  centerlines: { url: GIS + 'PWA_ROWCenterlines/FeatureServer/0', oid: 'OBJECTID', file: 'centerlines.json',
    outFields: 'OBJECTID,FULLNAME,ST_DIR_PREFIX,ST_NAME,ST_SUFFIX,FROMLEFT,TOLEFT,FROMRIGHT,TORIGHT,MUNILEFT,MUNIRIGHT,CITY_FCS' },
  hoods: { url: GIS + 'Neighborhoods/FeatureServer/0', oid: 'OBJECTID', file: 'neighborhoods.json', outFields: 'OBJECTID,NAME' },
  search: { url: GIS + 'PWA_SweepTrash/FeatureServer/2', oid: 'OBJECTID', file: 'search-polygons.json', outFields: 'OBJECTID,TimeDay' },
};
export const MAP_URL = 'https://gis.santa-ana.org/portal/apps/webappviewer/index.html?id=927a41e6acf34387a3d4c7a13f0b08fa';

// Local projection for Santa Ana (meters east and north of a point in town).
const LAT0 = 33.74, LON0 = -117.88, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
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

export const DOW = { M: 1, T: 2, W: 3, H: 4, F: 5 };
// The two routes' hours, from the City's street sweeping map (top of this file): morning 8 AM to noon; afternoon 11:30 AM to
// 4 PM, the wider of the map's two readings (11:30 to 3:30 visible, noon to 4 hidden), so a car parked 3:30 to 4 is never
// shown as safe while that's unconfirmed (owner, 2026-11-30: make it public).
export const WINDOWS = { A: [8, 12], P: ['11:30', 16] };

/** One segment's route (TOD_LS "A"|"P") and day (DOW_LS "M","T","W","H","F") → a rule tuple, or { why }. */
export function parseRoute(tod, dow) {
  const t = String(tod ?? '').trim().toUpperCase(), d = String(dow ?? '').trim().toUpperCase();
  if (!WINDOWS[t]) return { rule: null, why: `route "${tod}"` };
  if (DOW[d] === undefined) return { rule: null, why: `day "${dow}"` };
  return { rule: [DOW[d], WINDOWS[t][0], WINDOWS[t][1], 31, 0, 0] };
}

const SIDE_WORD = { N: 'North', S: 'South', E: 'East', W: 'West' };
/**
 * The side a segment's notes name: SS_LS ("N","S","E","W"), or a note ("WEST SIDE ONLY", "SOUTH SIDE OF SANTA CLARA
 * ONLY"). { side: letter|null, conflict: true when SS_LS and a note name different sides }.
 */
export function namedSide(ss, ...notes) {
  const fromField = /^[NSEW]$/.test(String(ss ?? '').trim().toUpperCase()) ? String(ss).trim().toUpperCase() : null;
  let fromNote = null;
  for (const n of notes) {
    const m = /\b(NORTH|SOUTH|EAST|WEST) SIDE\b/i.exec(String(n ?? ''));
    if (m) { fromNote = m[1][0].toUpperCase(); break; }
  }
  if (fromField && fromNote && fromField !== fromNote) return { side: fromField, conflict: true, note: fromNote };
  return { side: fromField || fromNote, conflict: false };
}

/** Which side of a line (L|R, looking from its first point) faces the compass side `letter`, or null when neither does. */
export function sideFacing(coords, letter, project = xy) {
  const word = SIDE_WORD[letter], L = compass(coords, 'L', project), R = compass(coords, 'R', project);
  const l = L.includes(word), r = R.includes(word);
  return l && !r ? 'L' : r && !l ? 'R' : null;
}

// ---------- names --------------------------------------------------------------------------------

const SUFFIX = { AV: 'Ave', AVE: 'Ave', BL: 'Blvd', BLVD: 'Blvd', CI: 'Cir', CIR: 'Cir', CT: 'Ct', DR: 'Dr', LN: 'Ln', PL: 'Pl', RD: 'Rd', CRES: 'Cres', GN: 'Grn',
  ST: 'St', TR: 'Ter', TER: 'Ter', WY: 'Way', WAY: 'Way', PY: 'Pkwy', PKWY: 'Pkwy', PZ: 'Plaza', SQ: 'Sq', TL: 'Trl', LP: 'Loop', RW: 'Row', WK: 'Walk' };
/** A ROW centerline's street as people write it: "W 3rd St", "N Baker St". Unnamed ("*****") → ''. */
export function streetName(p) {
  const pre0 = String(p.ST_DIR_PREFIX || '').trim().toUpperCase(), pre = /^[NSEW]$/.test(pre0) ? pre0 : '';   // one row has "-90"
  const name = String(p.ST_NAME || '').trim(), suf = String(p.ST_SUFFIX || '').trim().toUpperCase();
  if (!name || /^\*+$/.test(name)) return '';
  return [pre, titleCase(name), SUFFIX[suf] || titleCase(suf)].filter(Boolean).join(' ');
}

const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
/** Lowest and highest house number, and the side (L|R along the centerline) the ranges put the odd numbers on. */
export function ranges(p) {
  const L = [num(p.FROMLEFT), num(p.TOLEFT)].filter(Boolean), R = [num(p.FROMRIGHT), num(p.TORIGHT)].filter(Boolean), all = [...L, ...R];
  const lOdd = L.length ? L.every((n) => n % 2) : null, rOdd = R.length ? R.every((n) => n % 2) : null;
  let odd = null;
  if (lOdd === true && rOdd !== true) odd = 'L'; else if (rOdd === true && lOdd !== true) odd = 'R';
  else if (lOdd === false && rOdd === null) odd = 'R'; else if (rOdd === false && lOdd === null) odd = 'L';
  return { n: all.length ? [Math.min(...all), Math.max(...all)] : null, odd };
}

// ---------- holidays ------------------------------------------------------------------------------

// santa-ana.gov/holiday-street-sweeping-schedule (read 2026-11-30): "There is no street sweeping on the following dates due
// to City observed holiday", the 13 dates of 2026 below. The Public Works FAQ gives the rule ("Streets are not swept on City
// holidays and are not rescheduled for sweeping the following day. City Holidays are New Year's day, Martin Luther King
// Day, Presidents Day, Cesar Chavez Day, Memorial Day, Independence Day, Labor Day, Veteran's Day, Thanksgiving Day, the
// day following Thanksgiving, Christmas Day, and the last working day before Christmas day or, if Christmas Day falls on
// Thursday, the Friday following Christmas Day. Holidays which fall on a Sunday will be observed on the following Monday
// and holidays which fall on a Saturday will be observed on the Friday preceding the Holiday."). 2027 is not posted yet:
// it is derived from that rule (HOLIDAYS_2027_DERIVED; holidaysNote says so).
export const HOLIDAYS_2026 = {
  '2026-01-01': "New Year's Day", '2026-01-19': 'Martin Luther King, Jr. Day', '2026-02-16': "Presidents' Day",
  '2026-03-31': 'Cesar Chavez Day', '2026-05-25': 'Memorial Day', '2026-07-03': 'Independence Day (observed)',
  '2026-09-07': 'Labor Day', '2026-11-11': "Veterans' Day", '2026-11-26': 'Thanksgiving Day',
  '2026-11-27': 'Friday after Thanksgiving Day', '2026-12-24': 'Christmas Eve', '2026-12-25': 'Christmas Day',
};
export const HOLIDAYS_2027_DERIVED = {
  '2027-01-01': "New Year's Day", '2027-01-18': 'Martin Luther King, Jr. Day', '2027-02-15': "Presidents' Day",
  '2027-03-31': 'Cesar Chavez Day', '2027-05-31': 'Memorial Day', '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day', '2027-11-11': "Veterans' Day", '2027-11-25': 'Thanksgiving Day',
  '2027-11-26': 'Friday after Thanksgiving Day', '2027-12-23': 'Last working day before Christmas',
  '2027-12-24': 'Christmas Day (observed)', '2027-12-31': "New Year's Day (observed)",
};
export const HOLIDAYS = { ...HOLIDAYS_2026, ...HOLIDAYS_2027_DERIVED };

// ---------- build ---------------------------------------------------------------------------------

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
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const key5 = ([x, y]) => `${x.toFixed(5)},${y.toFixed(5)}`;
/** Segments drawn twice (one line per side, or a copy): the same two end points, in either direction. */
export const segmentKey = (c) => [key5(c[0]), key5(c[c.length - 1])].sort().join('|');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ruleText = (r) => `${DAYS[r[0]]} ${r[1]}-${r[2]}`;
const NAMED_FCS = new Set(['LOCAL', 'LOCAL_MAP', 'LOCAL COMMERCIAL', 'MAJOR ARTERIAL', 'PRIMARY ARTERIAL', 'SECONDARY ARTERIAL', 'COMMUTER', 'PRINCIPAL', 'OCL']);

async function main() {
  const refresh = process.argv.includes('--refresh');
  const sweeping = await cached(SOURCES.sweeping.file, () => { log('fetching the sweeping segments…'); return fetchLayer(SOURCES.sweeping); }, refresh);
  const centerlines = await cached(SOURCES.centerlines.file, () => { log('fetching the ROW centerlines…'); return fetchLayer(SOURCES.centerlines); }, refresh);
  const hoods = await cached(SOURCES.hoods.file, () => { log('fetching the neighborhoods…'); return fetchLayer(SOURCES.hoods); }, refresh);
  const search = await cached(SOURCES.search.file, () => { log('fetching the search polygons…'); return fetchLayer(SOURCES.search); }, refresh);
  expectShape('sweeping', sweeping, ['OBJECTID', 'MSLINK', 'TOD_LS', 'DOW_LS', 'SS_LS', 'COM_LS', 'TEXT_NOTE'], 5000);
  expectShape('centerlines', centerlines, ['ST_NAME', 'FROMLEFT', 'TOLEFT', 'FROMRIGHT', 'TORIGHT', 'CITY_FCS'], 8000);
  expectShape('neighborhoods', hoods, ['NAME'], 50);
  expectShape('search polygons', search, ['TimeDay'], 10);
  log(`${sweeping.length} sweeping segments, ${centerlines.length} centerlines, ${hoods.length} neighborhoods, ${search.length} search polygons`);

  // 1. the sweeping segments and their rules; a segment drawn twice (one line per side) keeps both lines
  const lines = [], unreadable = [], conflicts = [], noted = [], drawn = new Map();
  for (const f of sweeping) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!parts.length) { unreadable.push({ id: p.OBJECTID, why: 'no geometry' }); continue; }
    const coords = parts.flat();
    const { rule, why } = parseRoute(p.TOD_LS, p.DOW_LS);
    if (!rule) { unreadable.push({ id: p.OBJECTID, mslink: p.MSLINK, why }); continue; }
    const ns = namedSide(p.SS_LS, p.TEXT_NOTE, p.COM_LS);
    if (ns.conflict) conflicts.push({ id: p.OBJECTID, ss: p.SS_LS, note: [p.COM_LS, p.TEXT_NOTE].filter(Boolean).join('; ') });
    if (p.COM_LS || p.TEXT_NOTE) noted.push({ id: p.OBJECTID, route: p.TimeDay, ss: p.SS_LS, note: [p.COM_LS, p.TEXT_NOTE].filter(Boolean).join('; ') });
    const k = segmentKey(coords);
    drawn.set(k, (drawn.get(k) || 0) + 1);
    lines.push({ id: p.OBJECTID, coords: [coords], rules: [rule], label: String(p.OBJECTID), side: ns.conflict ? null : ns.side, route: p.TimeDay });
  }
  const lineById = new Map(lines.map((l) => [String(l.id), l]));

  // 2. blocks: the City's named ROW centerlines (the sweeping segments split streets anywhere, a quarter of them under
  //    40 m); each sweeping segment is laid on the centerline it runs along (within 8 m, the same way), on both sides
  const row = [];
  for (const f of centerlines) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1), name = streetName(p);
    if (!parts.length || !name || !NAMED_FCS.has(String(p.CITY_FCS || '').trim())) continue;
    row.push({ id: p.OBJECTID, name, coords: parts.flat(), props: p });
  }
  const rowById = new Map(row.map((r) => [r.id, r]));
  const m = matchCurbs(lines, row, { maxD: 8, project: xy });
  const onBlock = new Map();   // row id → Map(line id → meters), both sides added up: the lines run down the middle
  for (const [key, side] of m.sides) {
    const rowId = +key.slice(0, key.lastIndexOf('|'));
    if (!onBlock.has(rowId)) onBlock.set(rowId, new Map());
    const mm = onBlock.get(rowId);
    for (const [label, sc] of side.scheds) mm.set(label, (mm.get(label) || 0) + sc.len);
  }
  const ends = limits(row, { project: xy });

  // 3. each block keeps the segments covering at least 15% of it and 15 m (60% of a block under 25 m), on both sides or
  //    on the side the City names
  const out = [], oneSideUnplaced = [], dropped = { lines: 0, m: 0 }, multi = [];
  let oneSide = 0, bothSides = 0;
  const uniq = (rs) => [...new Map(rs.map((r) => [r.join('|'), r])).values()].sort((x, y) => x[0] - y[0] || String(x[1]).localeCompare(String(y[1]), 'en', { numeric: true }));
  for (const [rowId, mm] of onBlock) {
    const b = rowById.get(rowId), len = lineLen(b.coords), need = Math.max(Math.min(15, 0.6 * len), 0.15 * len) - 0.5;
    const sides = { L: [], R: [] };
    for (const [lid, meters] of mm) {
      if (meters < need) { dropped.lines++; dropped.m += meters; continue; }
      const l = lineById.get(lid);
      if (!l.side) { sides.L.push(...l.rules); sides.R.push(...l.rules); bothSides++; continue; }
      const s = sideFacing(b.coords, l.side);
      if (s) { sides[s].push(...l.rules); oneSide++; }
      else { sides.L.push(...l.rules); sides.R.push(...l.rules); oneSideUnplaced.push({ id: l.id, side: l.side, street: b.name }); }   // the safe reading: both
    }
    const d = ['L', 'R'].filter((s) => sides[s].length).map((s) => [s, compass(b.coords, s, xy), uniq(sides[s])]);
    if (!d.length) continue;
    if (d.some(([, , rs]) => rs.length > 1)) multi.push({ c: String(rowId), s: b.name, sides: d.map(([, lab, rs]) => `${lab}: ${rs.map(ruleText).join(', ')}`) });
    const rg = ranges(b.props), [a, z] = ends.get(b), hood = hoodAt(midpoint(b.coords), hoods, 'NAME');
    out.push({ c: String(rowId), s: b.name, l: [a, z].filter(Boolean).join(' - '), ...(hood ? { h: titleCase(hood) } : {}),
      ...(rg.n ? { n: rg.n } : {}), ...(rg.odd ? { o: rg.odd } : {}),
      g: b.coords.map(([x, y]) => [r6(x), r6(y)]), d });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const placedLines = new Set([...onBlock.values()].flatMap((mm) => [...mm.keys()]));
  const unplaced = lines.filter((l) => !placedLines.has(String(l.id))).map((l) => ({ id: l.id, route: l.route, m: Math.round(lineLen(l.coords[0])), at: midpoint(l.coords[0]).map(r6) }))
    .sort((x, y) => y.m - x.m);

  // 4. cross-check: the City's search polygons (one per route) against each block's routes
  const inRing = (pt, ring) => { let inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
  const polys = search.filter((f) => f.geometry).map((f) => ({ td: String(f.properties.TimeDay).trim(), rings: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) }));
  const check = { blocksChecked: 0, agree: 0, otherRoute: 0, outsideAll: 0, inOutsideArea: 0, examples: [] };
  const tdOf = (r) => `${r[1] === 8 ? 'A' : 'P'}${Object.keys(DOW).find((k) => DOW[k] === r[0])}`;
  for (const b of out) {
    const at = midpoint(b.g), here = polys.filter((p) => p.rings.some((rings) => inRing(at, rings[0]) && !rings.slice(1).some((h) => inRing(at, h)))).map((p) => p.td);
    const routes = new Set(b.d.flatMap(([, , rs]) => rs.map(tdOf)));
    check.blocksChecked++;
    if (!here.length) { check.outsideAll++; continue; }
    if (here.every((t) => t === 'N/A')) { check.inOutsideArea++; if (check.examples.length < 15) check.examples.push({ c: b.c, s: b.s, routes: [...routes], search: here }); continue; }
    if ([...routes].some((t) => here.includes(t))) check.agree++;
    else { check.otherRoute++; if (check.examples.length < 15) check.examples.push({ c: b.c, s: b.s, routes: [...routes], search: here }); }
  }

  // 5. counts
  const sideCount = out.reduce((t, b) => t + b.d.length, 0), ruleCount = out.reduce((t, b) => t + b.d.reduce((u, [, , r]) => u + r.length, 0), 0);
  const byRoute = {};
  for (const b of out) for (const [, , rs] of b.d) for (const r of rs) byRoute[ruleText(r)] = (byRoute[ruleText(r)] || 0) + 1;
  const hoodCount = {}, hoodBoxes = new Map();
  for (const b of out) if (b.h) {
    hoodCount[b.h] = (hoodCount[b.h] || 0) + 1;
    const bb = hoodBoxes.get(b.h) || [180, 90, -180, -90];
    for (const [lo2, la] of b.g) { bb[0] = Math.min(bb[0], lo2); bb[1] = Math.min(bb[1], la); bb[2] = Math.max(bb[2], lo2); bb[3] = Math.max(bb[3], la); }
    hoodBoxes.set(b.h, bb);
  }

  // 6. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Residential Street Sweeping (Public Works Agency, PWA_SweepTrash layer 0)', url: SOURCES.sweeping.url,
      license: 'Public layer of the City\'s GIS server; no license on the layer. The City\'s open data hub publishes its street sweeping map from the same routes under ODC PDDL', fetched: today },
    { name: 'Street sweeping map (route hours, from its popup)', url: MAP_URL, license: 'City of Santa Ana web map', fetched: today },
    { name: 'Centerlines (PWA_ROWCenterlines)', url: SOURCES.centerlines.url, license: 'ODC PDDL (City of Santa Ana open data hub)', fetched: today },
    { name: 'Neighborhoods Associations', url: SOURCES.hoods.url, license: 'ODC PDDL (City of Santa Ana open data hub)', fetched: today },
    { name: 'Residential Street Sweeping search polygons (PWA_SweepTrash layer 2), for the cross-check', url: SOURCES.search.url, license: 'Public layer of the City\'s GIS server', fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  let bw = 180, bs = 90, be = -180, bn = -90;
  for (const b of out) for (const [lo2, la] of b.g) { bw = Math.min(bw, lo2); be = Math.max(be, lo2); bs = Math.min(bs, la); bn = Math.max(bn, la); }
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { city: 'santa-ana', time_zone: 'America/Los_Angeles', generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: ROW Centerlines OBJECTID, s: street, l: cross streets, h: neighborhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [jsDow, from, to, weeksMask (31 = every week), monthsMask (0 = all year), flags (0: holidays stop it, no tow)]' },
    b: out }));

  const city = {
    id: 'santa-ana', name: 'Santa Ana', region: 'California', tz: 'America/Los_Angeles',
    center: [33.7395, -117.8605], zoom: 15,   // the most swept blocks within 600 m (Pacific Park, south of downtown)
    bounds: [[+(bs - 0.002).toFixed(4), +(bw - 0.002).toFixed(4)], [+(bn + 0.002).toFixed(4), +(be + 0.002).toFixed(4)]],
    holidays: HOLIDAYS, holidaysSource: 'https://santa-ana.gov/holiday-street-sweeping-schedule/',
    holidaysNote: '2026 from the City\'s holiday street sweeping schedule; 2027 is not posted yet and is derived from the City holiday rule in the Public Works FAQ (a Saturday holiday kept the Friday before, a Sunday one the Monday after)',
    holidayRule: 'all',
    fine: null, tow: 'no', fineSource: null,
    agency: 'City of Santa Ana Public Works Agency', scheduleUrl: 'https://santa-ana.gov/street-sweeping/',
    sources,
    words: {
      rule: 'Weekly street sweeping by posted signs: no parking on the sweeping day in the morning (8 AM to noon) or the afternoon (11:30 AM to 4 PM), as the sign says; both sides of a street are swept the same day.',
      afterpass: 'All year · not on City holidays, or when the City cancels for rain · a ticket, no tow',
      dataNotes: 'The City\'s residential street sweeping map data gives each street segment its weekday and a morning or afternoon route; the hours are the ones the City\'s street sweeping map gives for each route. Both sides are swept the same day unless the City marks one side only. The City cancels sweeping in steady rain and announces it on santa-ana.gov and the mySantaAna app.',
    },
    neighborhoods: [...hoodBoxes.entries()].filter(([h]) => hoodCount[h] >= 40).sort((x, y) => x[0].localeCompare(y[0]))
      .map(([name, bb]) => ({ name, bbox: bb.map((v) => v.toFixed(4)).join(',') })),
  };
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1));

  const report = {
    generated: new Date().toISOString(),
    season: 'All year, weekly. No sweeping on the City\'s holidays (13 in 2026), and none in steady rain when the City cancels; no make-up day.',
    hours: { morning: '8 AM to noon', afternoon: '11:30 AM to 4 PM (the wider of the two readings)', source: MAP_URL,
      note: 'Not in the data. The City\'s street sweeping map popup (visible layer) gives "8:00 AM - 12:00 PM" and "11:30 AM - 3:30 PM"; a hidden layer of the same map gives "12:00 PM - 4:00 PM" for the afternoon. A posted sign on W 3rd St west of N Baker St (an afternoon Tuesday segment; Street View, May 2025) reads "11:30 A.M. - 3:..." (the end is hidden by a pole).' },
    input: { segments: sweeping.length, unreadable: unreadable.length, segmentsDrawnTwice: [...drawn.values()].filter((n) => n > 1).length,
      segmentLengthQuartilesM: (() => { const a = lines.map((l) => lineLen(l.coords[0])).sort((x, y) => x - y); return [0.25, 0.5, 0.75].map((q) => Math.round(a[Math.floor(q * (a.length - 1))])); })(),
      centerlines: centerlines.length, namedCenterlines: row.length },
    placement: {
      method: 'The sweeping segments are street centerlines split anywhere (a quarter under 40 m), so the blocks are the City\'s named ROW centerlines. Each segment is sampled every 5 m; a sample goes to the nearest named centerline within 8 m running the same way (code shared with santa-monica.mjs). A block keeps a segment covering at least 15% of it and 15 m (60% of a block under 25 m), on both sides, or on the one side the City names.',
      sampledKm: +(m.sampled / 1000).toFixed(1), placedKm: +(m.placed / 1000).toFixed(1), placedShare: +(m.placed / m.sampled).toFixed(4),
      segmentsNotPlaced: unplaced.length, segmentsNotPlacedKm: +(unplaced.reduce((t, u) => t + u.m, 0) / 1000).toFixed(2), notPlacedExamples: unplaced.slice(0, 15),
      piecesBelowThreshold: dropped.lines, piecesBelowThresholdKm: +(dropped.m / 1000).toFixed(2),
      sidesWithSeveralRules: multi.length, severalRulesExamples: multi.slice(0, 15) },
    sides: { linesOnBothSides: bothSides, linesOnOneSide: oneSide,
      oneSideNotPlaceable: { count: oneSideUnplaced.length, examples: oneSideUnplaced.slice(0, 10), note: 'A line marked for one side (N, S, E, W) on a street running that way: shown on both sides (the safe reading).' },
      sideConflicts: { count: conflicts.length, examples: conflicts, note: 'SS_LS and the note name different sides: shown on both sides (the safe reading).' },
      notes: noted },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, rulesByDayAndHours: byRoute, oddSideKnown: out.filter((b) => b.o).length,
      withNeighborhood: out.filter((b) => b.h).length, blocksByNeighborhood: hoodCount },
    skipped: { unreadable },
    ticketCheck: 'Santa Ana publishes no parking citations with time and place, so no ticket cross-check.',
    searchCheck: { ...check, source: SOURCES.search.url,
      note: 'The City\'s street sweeping map finds an address\'s schedule in polygons, one per route (AM Monday ... PM Friday) and one "Address Outside of Residental Sweeping Area". Each block\'s middle is tested: agree = it lies in a polygon of one of its routes.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
  log(`${lines.length} segments with a route, ${unreadable.length} unreadable; placed ${(m.placed / 1000).toFixed(1)} of ${(m.sampled / 1000).toFixed(1)} km, ${unplaced.length} segments not placed (${(unplaced.reduce((t, u) => t + u.m, 0) / 1000).toFixed(2)} km)`);
  log(`lines: ${bothSides} on both sides, ${oneSide} on one side, ${oneSideUnplaced.length} one-side lines shown on both, ${conflicts.length} side conflicts`);
  log(`${out.length} blocks, ${sideCount} sides, ${ruleCount} rules; odd side known on ${out.filter((b) => b.o).length}`);
  log(`search check: ${check.agree} of ${check.blocksChecked} agree, ${check.otherRoute} other route, ${check.inOutsideArea} in the outside area, ${check.outsideAll} outside all`);
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/santa-ana/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
