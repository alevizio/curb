#!/usr/bin/env node
// West Hollywood for CURB (city build, docs/multi-city/city-build.md; research in docs/multi-city/west-hollywood.md).
// Builds data/west-hollywood/ from the City of West Hollywood's GIS server (gis.weho.org, no license stated):
//
//   1. DPW/Street_Sweeping (MapServer): six line layers, one per program. Layers 1 to 5 are the residential days, Monday
//      to Friday (538 lines, each with its day and two hour window: "8am-10am", "9:30am-11am", "12pm-2pm"); layer 0 is the
//      early morning commercial routes (182 lines: "Daily 4am-7am", "Monday-Friday 4am-6am", "Monday-Friday 4am-7am",
//      "Tuesday-Thursday 5am-7am"). The lines are CURB lines, one per side, so each is laid on the side of the City's
//      street centerline it runs along, with Santa Monica's placement code (santa-monica.mjs).
//   2. OnlineLookups/MapServer/2 Centerlines: the City's 737 street centerlines with names, address ranges and a segment
//      id (FACILITYID, "SEG000123"), the block id.
//   3. OnlineLookups/MapServer/1 SiteAddressPoint: house number and street only, to check the odd side.
//   4. OnlineLookups/MapServer/3 StreetSweeping: 439 polygons with a day and hours, the City's own street sweeping lookup:
//      the cross-check (report.json lookupCheck).
//
// The parcel layer on the same server carries owner names: it is never requested.
//
// Run: node scripts/cities/west-hollywood.mjs [--refresh]   (Node 18+; inputs cached in private/cache/west-hollywood/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, compass, matchCurbs, keepRules, limits, crossStreets } from './santa-monica.mjs';
import { fetchLayer, oddSideFromPoints, titleCase } from './santa-barbara.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/west-hollywood/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/west-hollywood/';
const log = (...a) => console.error('[west-hollywood]', ...a);

const GIS = 'https://gis.weho.org/arcgis/rest/services/';
const SWEEP = GIS + 'DPW/Street_Sweeping/MapServer/';
export const DAY_LAYERS = [
  { layer: 0, name: 'Early Morning (commercial)' }, { layer: 1, name: 'Monday' }, { layer: 2, name: 'Tuesday' },
  { layer: 3, name: 'Wednesday' }, { layer: 4, name: 'Thursday' }, { layer: 5, name: 'Friday' },
].map((l) => ({ ...l, url: SWEEP + l.layer, oid: 'OBJECTID', outFields: 'OBJECTID,Day,Schedule,Zone', file: `sweeping-${l.layer}.json` }));
export const SOURCES = {
  centerlines: { url: GIS + 'OnlineLookups/MapServer/2', oid: 'OBJECTID_1', file: 'centerlines.json',
    outFields: 'OBJECTID_1,FACILITYID,FULLNAME,PREDIRABRV,NAME,SUFTYPABRV,SUFDIRABRV,LFROMADD,LTOADD,RFROMADD,RTOADD,TYPE_FINAL,LCITY_L,LCITY_R' },
  addresses: { url: GIS + 'OnlineLookups/MapServer/1', oid: 'OBJECTID', file: 'addresses.json', outFields: 'OBJECTID,AddNum,PreDir,StrName,StrType' },
  lookup: { url: GIS + 'OnlineLookups/MapServer/3', oid: 'OBJECTID', file: 'lookup.json', outFields: 'OBJECTID,Day,StartTime,EndTime,Notes' },
};

// Local projection for West Hollywood (meters east and north of a point in town).
const LAT0 = 34.09, LON0 = -118.37, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** The point halfway along a line, and the unit vector pointing to its left (looking along the line), in meters. */
export function midAndLeft(c) {
  let half = lineLen(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d && half <= d) {
      const t = half / d;
      return { at: [c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])], left: [-(b[1] - a[1]) / d, (b[0] - a[0]) / d] };
    }
    half -= d;
  }
  return { at: c[c.length - 1], left: [0, 0] };
}
const fromXY = ([x, y]) => [x / KX + LON0, y / KY + LAT0];

// ---------- schedule ------------------------------------------------------------------------------

const DOW = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
// The early morning layer's day words. "Tuesday-Thursday" is Zone D, which the City's maps (Early Morning Street Sweeping
// Schedule, 2008; Commercial street sweeping map, March 2020) give as "Tuesday & Thursday" and "T & TH": two days, not three.
export const DAY_WORDS = { daily: [0, 1, 2, 3, 4, 5, 6], 'monday-friday': [1, 2, 3, 4, 5], 'tuesday-thursday': [2, 4] };
function clock(s) {
  const m = /^(\d{1,2})(?::(\d{2}))?-?(am|pm)$/i.exec(s.trim().replace(/\s+/g, ''));
  if (!m) return null;
  const h = +m[1], mi = m[2] ? +m[2] : 0;
  if (h < 1 || h > 12 || mi > 59) return null;
  return { h: (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0), mi };
}
const fmt = ({ h, mi }) => (mi ? `${h}:${String(mi).padStart(2, '0')}` : h);

/** "8am-10am", "9:30am-11am", "10am-12-pm" (sic), "12pm-2pm" → { from, to }, or null. */
export function parseWindow(s) {
  const m = /^\s*(\d{1,2}(?::\d{2})?\s*[ap]m)\s*-\s*(\d{1,2}(?::\d{2})?\s*-?\s*[ap]m)\s*$/i.exec(String(s ?? ''));
  if (!m) return null;
  const a = clock(m[1]), b = clock(m[2]);
  if (!a || !b || b.h * 60 + b.mi <= a.h * 60 + a.mi) return null;
  return { from: fmt(a), to: fmt(b) };
}

/** One line's Day and Schedule → rule tuples [dow, from, to, weeks, months, flags], or { why }. */
export function parseSchedule(day, schedule) {
  const d = String(day ?? '').trim().toLowerCase();
  const days = DOW[d] !== undefined ? [DOW[d]] : DAY_WORDS[d.replace(/\s+/g, '')];
  if (!days) return { rules: [], why: `day "${day}"` };
  const w = parseWindow(schedule);
  if (!w) return { rules: [], why: `hours "${schedule}"` };
  return { rules: days.map((dow) => [dow, w.from, w.to, 31, 0, 0]) };
}

/** The City's lookup polygons write "8 a.m." / "10 a.m." / "12 p.m." / "9:30 a.m." → hours as in the rules (8, "9:30"). */
export function lookupHour(s) {
  const m = /^\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\s*$/i.exec(String(s ?? ''));
  if (!m) return null;
  return fmt({ h: (+m[1] % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0), mi: m[2] ? +m[2] : 0 });
}
const LOOKUP_DAYS = { daily: [0, 1, 2, 3, 4, 5, 6], 'monday through friday': [1, 2, 3, 4, 5], 'tuesday and thursday': [2, 4] };
/**
 * A lookup polygon's Day, StartTime and EndTime → { days, from, to }, or null ("UNKNOWN", "ALLEY - TWICE WEEKLY").
 * "10 a.m." to "12 a.m." (28 Wednesday polygons) is read as 10 AM to noon.
 */
export function lookupRule(day, start, end) {
  const d = String(day ?? '').trim().toLowerCase(), days = DOW[d] !== undefined ? [DOW[d]] : LOOKUP_DAYS[d];
  let from = lookupHour(start), to = lookupHour(end);
  if (!days || from === null || to === null) return null;
  if (to === 0 && from !== 0) to = 12;
  return { days, from, to };
}

// ---------- names --------------------------------------------------------------------------------

const SUFFIX = { AVE: 'Ave', BLVD: 'Blvd', CT: 'Ct', DR: 'Dr', LN: 'Ln', PL: 'Pl', RD: 'Rd', ST: 'St', TER: 'Ter', WAY: 'Way', CIR: 'Cir', PKWY: 'Pkwy' };
/** A centerline's street as people write it: "N Robertson Blvd", "Santa Monica Blvd". */
export function streetName(p) {
  const pre = String(p.PREDIRABRV || '').trim().toUpperCase(), name = String(p.NAME || '').trim();
  const suf = String(p.SUFTYPABRV || '').trim().toUpperCase(), post = String(p.SUFDIRABRV || '').trim().toUpperCase();
  if (!name) return '';
  return [pre, titleCase(name), SUFFIX[suf] || titleCase(suf), post].filter(Boolean).join(' ');
}
export const streetKey = (dir, name) => `${String(dir || '').trim().toUpperCase()}|${String(name || '').trim().toUpperCase().replace(/\s+/g, ' ')}`;

const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
/** Lowest and highest house number, and the side (L|R along the line) the ranges put the odd numbers on. */
export function ranges(p) {
  const L = [num(p.LFROMADD), num(p.LTOADD)].filter(Boolean), R = [num(p.RFROMADD), num(p.RTOADD)].filter(Boolean), all = [...L, ...R];
  const lOdd = L.length ? L.every((n) => n % 2) : null, rOdd = R.length ? R.every((n) => n % 2) : null;
  let odd = null;
  if (lOdd === true && rOdd !== true) odd = 'L'; else if (rOdd === true && lOdd !== true) odd = 'R';
  else if (lOdd === false && rOdd === null) odd = 'R'; else if (rOdd === false && lOdd === null) odd = 'L';
  return { n: all.length ? [Math.min(...all), Math.max(...all)] : null, odd };
}

// ---------- holidays ------------------------------------------------------------------------------

// weho.org Parking Enforcement, "Holiday Parking Enforcement" (read 2026-11-30): street cleaning is "Not Enforced" on New
// Year's Day, Martin Luther King's Birthday, Presidents' Day, the March 31 holiday, Memorial Day, Juneteenth, Independence
// Day, Labor Day, Indigenous Peoples' Day, Veterans Day, Thanksgiving Day and Christmas Day; it IS enforced on Harvey Milk
// Day (May 22). "If a national holiday falls on a Saturday it is observed on Friday; if it falls on a Sunday, it is observed
// on Monday. Changes in restrictions occur on both the holiday and the observed holiday": both dates are listed (the early
// morning Zone A runs every day). No make-up day is mentioned.
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-01-19': "Martin Luther King's Birthday", '2026-02-16': "Presidents' Day",
  '2026-03-31': 'March 31 holiday', '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth',
  '2026-07-03': 'Independence Day (observed)', '2026-07-04': 'Independence Day', '2026-09-07': 'Labor Day',
  '2026-10-12': "Indigenous Peoples' Day", '2026-11-11': 'Veterans Day', '2026-11-26': 'Thanksgiving Day', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-01-18': "Martin Luther King's Birthday", '2027-02-15': "Presidents' Day",
  '2027-03-31': 'March 31 holiday', '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth (observed)', '2027-06-19': 'Juneteenth',
  '2027-07-04': 'Independence Day', '2027-07-05': 'Independence Day (observed)', '2027-09-06': 'Labor Day',
  '2027-10-11': "Indigenous Peoples' Day", '2027-11-11': 'Veterans Day', '2027-11-25': 'Thanksgiving Day',
  '2027-12-24': 'Christmas Day (observed)', '2027-12-25': 'Christmas Day', '2027-12-31': "New Year's Day (observed)",
};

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
function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPolygon = (pt, g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [])
  .some((rings) => inRing(pt, rings[0]) && !rings.slice(1).some((h) => inRing(pt, h)));

const BLOCK_TYPES = new Set(['Highway', 'Primary', 'Secondary', 'Minor']);   // not alleys, ramps or private roads
const STUB_M = 20;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ruleText = (r) => `${DAYS[r[0]]} ${r[1]}-${r[2]}`;
const startsAt = (r) => (typeof r[1] === 'number' ? r[1] : parseInt(r[1], 10));

async function main() {
  const refresh = process.argv.includes('--refresh');
  const layers = [];
  for (const L of DAY_LAYERS) {
    const f = await cached(L.file, () => { log(`fetching ${L.name}…`); return fetchLayer(L); }, refresh);
    expectShape(L.name, f, ['OBJECTID', 'Day', 'Schedule'], 50);
    layers.push({ ...L, features: f });
  }
  const centerlines = await cached(SOURCES.centerlines.file, () => { log('fetching the centerlines…'); return fetchLayer(SOURCES.centerlines); }, refresh);
  const addressPts = await cached(SOURCES.addresses.file, () => { log('fetching the address points…'); return fetchLayer(SOURCES.addresses); }, refresh);
  const lookup = await cached(SOURCES.lookup.file, () => { log('fetching the lookup polygons…'); return fetchLayer(SOURCES.lookup); }, refresh);
  expectShape('centerlines', centerlines, ['FACILITYID', 'NAME', 'TYPE_FINAL', 'LFROMADD', 'LTOADD', 'RFROMADD', 'RTOADD'], 600);
  expectShape('addresses', addressPts, ['AddNum', 'StrName'], 3000);
  expectShape('lookup', lookup, ['Day', 'StartTime', 'EndTime'], 300);
  log(`${layers.map((l) => `${l.name} ${l.features.length}`).join(', ')}; ${centerlines.length} centerlines, ${addressPts.length} address points, ${lookup.length} lookup polygons`);

  // 1. curb lines and their rules
  const curbs = [], unreadable = [], schedules = {};
  for (const L of layers) for (const f of L.features) {
    const p = f.properties, coords = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!coords.length) continue;
    const len = coords.reduce((t, c) => t + lineLen(c), 0);
    const { rules, why } = parseSchedule(p.Day, p.Schedule);
    if (!rules.length) { unreadable.push({ layer: L.layer, id: p.OBJECTID, day: p.Day, schedule: p.Schedule, why, m: Math.round(len) }); continue; }
    const k = `${L.layer === 0 ? 'Early morning' : 'Residential'}: ${p.Day} ${String(p.Schedule).trim()}${String(p.Zone || '').trim() ? ` (zone ${String(p.Zone).trim()})` : ''}`;
    schedules[k] = schedules[k] || { lines: 0, km: 0 }; schedules[k].lines++; schedules[k].km += len / 1000;
    curbs.push({ id: `${L.layer}:${p.OBJECTID}`, coords, rules, label: `${p.Day} ${String(p.Schedule).trim()}`, early: L.layer === 0 });
  }

  // 2. blocks: the City's street centerlines
  const pieces = [];
  for (const f of centerlines) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1), name = streetName(p);
    if (!BLOCK_TYPES.has(String(p.TYPE_FINAL).trim()) || !name || !parts.length || !p.FACILITYID) continue;
    pieces.push({ id: String(p.FACILITYID).trim(), name, key: streetKey(p.PREDIRABRV, p.NAME), coords: parts.flat(), props: p });
  }
  const ends = limits(pieces, { project: xy }), byId = new Map(pieces.map((p) => [p.id, p]));
  const crossNear = crossStreets(pieces, { project: xy });
  const crossing = (p) => lineLen(p.coords) < STUB_M && crossNear(p.coords[0], p.name) && crossNear(p.coords[p.coords.length - 1], p.name);
  const stubs = pieces.filter(crossing), blocks = pieces.filter((p) => !crossing(p));

  // 3. curbs → block sides
  const m = matchCurbs(curbs, blocks, { project: xy });
  const sidesByBlock = new Map(), multi = [], dropped = { sides: 0, m: 0 }, distHist = {};
  for (const [key, side] of m.sides) {
    const i = key.lastIndexOf('|'), id = key.slice(0, i), lr = key.slice(i + 1), b = byId.get(id);
    const mean = Math.floor(side.dist / side.len);
    distHist[mean] = (distHist[mean] || 0) + Math.round(side.len);
    const { rules, kept } = keepRules(side, lineLen(b.coords));
    if (!rules.length) { dropped.sides++; dropped.m += side.len; continue; }
    const label = compass(b.coords, lr, xy);
    if (kept > 1) multi.push({ c: b.id, s: b.name, side: label, rules: rules.map(ruleText) });
    if (!sidesByBlock.has(b.id)) sidesByBlock.set(b.id, []);
    sidesByBlock.get(b.id).push([lr, label, rules]);
  }

  // 4. the odd side (address points where they decide, else the ranges), and the lookup cross-check
  const ptsByKey = new Map();
  for (const f of addressPts) {
    const p = f.properties, nn = num(p.AddNum), g = f.geometry;
    if (!nn || !g || g.type !== 'Point' || !p.StrName) continue;
    const k = streetKey(p.PreDir, p.StrName);
    if (!ptsByKey.has(k)) ptsByKey.set(k, []);
    ptsByKey.get(k).push([nn, g.coordinates[0], g.coordinates[1]]);
  }
  const polys = lookup.filter((f) => f.geometry).map((f) => ({ g: f.geometry, r: lookupRule(f.properties.Day, f.properties.StartTime, f.properties.EndTime),
    day: String(f.properties.Day || '').trim() })).filter((p) => p.r);
  const parity = { agree: 0, fixed: [], pointsOnly: 0, rangesOnly: 0, unclear: 0, none: 0 };
  const check = { sidesChecked: 0, agree: 0, sameDayOtherHours: 0, disagree: 0, noPolygon: 0, earlyMorningRules: { checked: 0, agree: 0 }, daytimeRules: { checked: 0, agree: 0 }, examples: [] };
  const out = [];
  for (const [id, d] of sidesByBlock) {
    const b = byId.get(id), [a, z] = ends.get(b), rg = ranges(b.props);
    const pt = oddSideFromPoints(b.coords, rg.n, ptsByKey.get(b.key) || [], xy);
    let o = rg.odd;
    if (pt.odd && rg.odd) { if (pt.odd === rg.odd) parity.agree++; else { parity.fixed.push({ c: id, s: b.name, ranges: [b.props.LFROMADD, b.props.LTOADD, b.props.RFROMADD, b.props.RTOADD].join(' '), points: pt.n }); o = pt.odd; } }
    else if (pt.odd) { parity.pointsOnly++; o = pt.odd; }
    else if (rg.odd) { parity.rangesOnly++; if (pt.n >= 4) parity.unclear++; }
    else parity.none++;
    // the lookup polygons are drawn around each side's curb: test a point 6 m to that side of the block's middle
    const { at, left } = midAndLeft(b.coords), c0 = xy(at);
    for (const [lr, label, rules] of d) {
      const s = lr === 'L' ? 6 : -6, q = fromXY([c0[0] + s * left[0], c0[1] + s * left[1]]);
      const here = polys.filter((p) => inPolygon(q, p.g));
      check.sidesChecked++;
      if (!here.length) { check.noPolygon++; continue; }
      const found = (r) => here.some((p) => p.r.days.includes(r[0]) && String(p.r.from) === String(r[1]) && String(p.r.to) === String(r[2]));
      for (const r of rules) { const k = startsAt(r) < 7 ? check.earlyMorningRules : check.daytimeRules; k.checked++; if (found(r)) k.agree++; }
      const exact = rules.every(found), sameDay = rules.every((r) => here.some((p) => p.r.days.includes(r[0])));
      if (exact) check.agree++;
      else if (sameDay) check.sameDayOtherHours++;
      else check.disagree++;
      if (!exact && check.examples.length < 25) check.examples.push({ c: id, s: b.name, side: label, rules: [...new Set(rules.map(ruleText))], lookup: here.map((p) => `${p.day} ${p.r.from}-${p.r.to}`) });
    }
    out.push({ c: id, s: b.name, l: [a, z].filter(Boolean).join(' - '),
      ...(rg.n ? { n: rg.n } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: d.sort((x, y) => x[0].localeCompare(y[0])) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));

  // 5. counts
  const sideCount = out.reduce((t, b) => t + b.d.length, 0);
  const ruleCount = out.reduce((t, b) => t + b.d.reduce((u, [, , r]) => u + r.length, 0), 0);
  const both = out.filter((b) => b.d.length === 2);
  const sameBoth = both.filter((b) => JSON.stringify(b.d[0][2]) === JSON.stringify(b.d[1][2])).length;
  const earlyOnly = out.reduce((t, b) => t + b.d.filter(([, , rs]) => rs.every((r) => startsAt(r) < 7)).length, 0);
  const unplaced = new Set(m.unassigned.map((u) => u.id));
  const unplacedExamples = curbs.filter((c) => unplaced.has(c.id)).map((c) => ({ id: c.id, label: c.label,
    m: Math.round(c.coords.reduce((t, x) => t + lineLen(x), 0)), at: c.coords[0][0].map(r6) })).sort((x, y) => y.m - x.m);
  const byRule = {};
  for (const b of out) for (const [, , rs] of b.d) for (const r of rs) byRule[ruleText(r)] = (byRule[ruleText(r)] || 0) + 1;

  // 6. write
  const today = new Date().toISOString().slice(0, 10);
  const license = 'no license stated on the GIS server; weho.org\'s terms reserve copying and distribution of its content to written permission (see docs/multi-city/west-hollywood.md)';
  const sources = [
    { name: 'Street Sweeping (Public Works, DPW/Street_Sweeping MapServer: early morning and Monday to Friday layers)', url: SWEEP.replace(/\/$/, ''), license, fetched: today },
    { name: 'Centerlines (OnlineLookups)', url: SOURCES.centerlines.url, license, fetched: today },
    { name: 'Site Address Points (OnlineLookups)', url: SOURCES.addresses.url, license, fetched: today },
    { name: 'Street Sweeping lookup polygons (OnlineLookups), for the cross-check', url: SOURCES.lookup.url, license, fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  let bw = 180, bs = 90, be = -180, bn = -90;
  for (const b of out) for (const [lo, la] of b.g) { bw = Math.min(bw, lo); be = Math.max(be, lo); bs = Math.min(bs, la); bn = Math.max(bn, la); }
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { city: 'west-hollywood', time_zone: 'America/Los_Angeles', generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: Centerlines FACILITYID, s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [jsDow, from, to, weeksMask (31 = every week), monthsMask (0 = all year), flags (0: holidays stop it, no tow)]' },
    b: out }));

  const city = {
    id: 'west-hollywood', name: 'West Hollywood', region: 'California', tz: 'America/Los_Angeles',
    center: [34.0859, -118.3847], zoom: 15,   // the most swept blocks within 600 m (around Santa Monica Blvd and Larrabee St)
    bounds: [[+(bs - 0.002).toFixed(4), +(bw - 0.002).toFixed(4)], [+(bn + 0.002).toFixed(4), +(be + 0.002).toFixed(4)]],
    holidays: HOLIDAYS, holidaysSource: 'https://www.weho.org/city-government/city-departments/public-works/parking-services/parking-enforcement',
    holidaysNote: 'The City\'s table of holidays when street cleaning is not enforced, with its rule: a Saturday holiday also observed on the Friday, a Sunday one on the Monday, restrictions lifted on both days. Harvey Milk Day (May 22) is enforced.',
    holidayRule: 'all',
    fine: null, tow: 'no', fineSource: null,
    agency: 'City of West Hollywood Public Works (Facilities and Field Services; Parking Services)',
    scheduleUrl: 'https://www.weho.org/city-government/city-departments/public-works/parking-services/parking-enforcement/street-sweeping-schedules',
    sources,
    words: {
      rule: 'Weekly street sweeping by posted signs: no parking for the hour or two on the sign, one weekday a week, each side of a street on its own day; the main boulevards are also swept early in the morning.',
      afterpass: 'All year · not on the City\'s parking holidays · a ticket, no tow',
      dataNotes: 'The City\'s street sweeping map data (Public Works) gives each curb its own line with its day and hours, for the five weekdays and the early morning routes on the boulevards. Each line was put on the side of the City\'s street centerline it runs along.',
    },
  };
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1));

  const round = (o) => Object.fromEntries(Object.entries(o).sort((x, y) => y[1].km - x[1].km).map(([k, v]) => [k, { lines: v.lines, km: +v.km.toFixed(1) }]));
  const report = {
    generated: new Date().toISOString(),
    season: 'All year, weekly. Street cleaning is not enforced on the 12 holidays of the City\'s Holiday Parking Enforcement table (and on the observed Friday or Monday of a weekend holiday); it is enforced on Harvey Milk Day. No make-up day is mentioned.',
    input: { lines: Object.fromEntries(layers.map((l) => [l.name, l.features.length])), withSchedule: curbs.length, unreadable: unreadable.length,
      schedules: round(schedules), centerlines: centerlines.length, blockCenterlines: pieces.length, intersectionPiecesLeftOut: stubs.length,
      addressPoints: addressPts.length, lookupPolygons: lookup.length },
    placement: {
      method: 'Each curb line sampled every 5 m; a sample goes to the nearest Highway, Primary, Secondary or Minor centerline within 30 m whose direction is within about 37 degrees of the line, on the side where it lies (code shared with santa-monica.mjs). A side keeps a schedule carried by at least 15% of the block length and 15 m of curb (60% of a block shorter than 25 m).',
      sampledKm: +(m.sampled / 1000).toFixed(1), placedKm: +(m.placed / 1000).toFixed(1), placedShare: +(m.placed / m.sampled).toFixed(4),
      metersBySideMeanDistance: distHist,
      linesMostlyUnplaced: m.unassigned.length, linesMostlyUnplacedKm: +(m.unassigned.reduce((t, u) => t + u.len, 0) / 1000).toFixed(2),
      unplacedExamples: unplacedExamples.slice(0, 15),
      sidesBelowThreshold: dropped.sides, sidesBelowThresholdKm: +(dropped.m / 1000).toFixed(2),
      sidesWithSeveralSchedules: multi.length, severalSchedulesExamples: multi.slice(0, 20),
    },
    sides: { blocksWithTwoSides: both.length, sameRulesBothSides: sameBoth, differentRulesBothSides: both.length - sameBoth, oneSideOnly: out.length - both.length,
      sidesWithOnlyEarlyMorningRules: earlyOnly },
    oddSide: { ...parity, fixed: parity.fixed.length, fixedExamples: parity.fixed.slice(0, 15),
      note: 'Which side holds the odd numbers: the City\'s address points of the block\'s street where 4 or more decide with 80% agreement, else the centerline\'s address ranges.' },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, rulesByDayAndHours: byRule, oddSideKnown: out.filter((b) => b.o).length },
    skipped: { unreadable },
    ticketCheck: 'West Hollywood publishes no parking citations with time and place (data.weho.org has none), so no ticket cross-check.',
    lookupCheck: { ...check, source: SOURCES.lookup.url,
      note: 'The City\'s own street sweeping lookup (OnlineLookups/MapServer/3) draws polygons with a day and hours. For each side with daytime rules, a point 6 m to that side of the block\'s middle is tested: agree = a polygon there has the same day and hours.' },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
  log(`lines: ${curbs.length} with a schedule, ${unreadable.length} unreadable`);
  log(`placed ${(m.placed / 1000).toFixed(1)} of ${(m.sampled / 1000).toFixed(1)} km; ${m.unassigned.length} lines mostly unplaced; ${dropped.sides} sides under the threshold`);
  log(`${out.length} blocks, ${sideCount} sides (${both.length} blocks with two: ${both.length - sameBoth} differ), ${ruleCount} rules, ${multi.length} sides with several schedules, ${earlyOnly} early morning only`);
  log(`lookup check: ${check.agree} of ${check.sidesChecked} agree, ${check.sameDayOtherHours} same day other hours, ${check.disagree} disagree, ${check.noPolygon} no polygon`);
  log(`odd side: ${parity.agree} agree, ${parity.fixed.length} fixed by points, ${parity.pointsOnly} points only, ${parity.rangesOnly} ranges only, ${parity.none} none`);
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/west-hollywood/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
