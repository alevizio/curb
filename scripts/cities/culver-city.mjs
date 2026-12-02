#!/usr/bin/env node
// Culver City for CURB (city build, docs/multi-city/city-build.md; research in docs/multi-city/culver-city.md).
// Builds data/culver-city/ from:
//
//   1. The City of Culver City's Street Sweeping layer (Draftv1_Street_Sweeping_Map_WFL1, the data behind the City's
//      interactive street sweeping map): 568 lines, one per curb, each with its weekday and its window in DAY___TIME
//      ("Tuesday 8-10", "Wednesday 11-1": no AM or PM). The City Traffic Engineer wrote on 2 Dec 2026 that CURB may use
//      it: public domain, provided "as is". DAY___TIME is the field the City corrected: on 12 lines DAY_ and TIME_ still
//      hold an older day or a 4 hour window, so the build reads DAY___TIME only.
//   2. LA County's CAMS Address Lines (eGIS): street centerlines with names and address ranges, in the box around the
//      curb lines. Each curb line is laid on the side of the centerline it runs along, with Santa Monica's placement code
//      (santa-monica.mjs), as in west-hollywood.mjs.
//
// The night sweeping routes are only on the City's nighttime map (a PDF), not in this layer, so they are not on CURB.
//
// Run: node scripts/cities/culver-city.mjs [--refresh]   (Node 18+; inputs cached in private/cache/culver-city/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { partsOf, compass, matchCurbs, keepRules, limits, crossStreets } from './santa-monica.mjs';
import { fetchLayer } from './santa-barbara.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/culver-city/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/culver-city/';
const log = (...a) => console.error('[culver-city]', ...a);

export const SOURCES = {
  sweeping: { url: 'https://services2.arcgis.com/LNAhiRpezPbHTIUO/arcgis/rest/services/Draftv1_Street_Sweeping_Map_WFL1/FeatureServer/0',
    oid: 'FID', outFields: 'FID,DAY_,TIME_,DAY___TIME', file: 'sweeping.json' },
  centerlines: { url: 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/eGIS_Addressing_ROAD_LINES/FeatureServer/0',
    oid: 'OBJECTID', outFields: 'OBJECTID,SourceID,FullName,Type,Elevation,From_L,To_L,From_R,To_R,Parity_L,Parity_R,LCity_L,LCity_R',
    file: 'centerlines.json' },
  // the City's legal boundary, simplified to about 40 m: city.json `area`, so a first visit in Palms or Mar Vista (inside
  // Culver City's box, outside the City) opens Los Angeles, not this map (index.html mapAt)
  boundary: { url: 'https://services.arcgis.com/RmCCgQtiZLDCtblq/arcgis/rest/services/City_and_Unincorporated_Boundaries_(Legal)/FeatureServer/0',
    file: 'boundary.json' },
};
const MAP_URL = 'https://experience.arcgis.com/experience/fa3689942316468fb44b19b8562f29d7';
const SCHEDULE_URL = 'https://www.culvercity.gov/Services/Parking-Streets-Transportation/Street-Sweeping';
const HOLIDAYS_URL = 'https://www.culvercity.gov/City-Hall';

// Local projection for Culver City (meters east and north of a point in town).
const LAT0 = 34.0, LON0 = -118.4, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110950;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}

// ---------- schedule ------------------------------------------------------------------------------

const DOW = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
/**
 * An hour as the City writes it, with no AM or PM, on the 24 hour clock: 6 to 11 are the morning, 12 is noon, 1 to 5 the
 * afternoon (its windows run 6 AM to 3 PM). Anything else is not read.
 */
export function clockHour(h) {
  const n = +h;
  if (!Number.isInteger(n)) return null;
  if (n >= 6 && n <= 12) return n;
  if (n >= 1 && n <= 5) return n + 12;
  return null;
}
/** "8-10", "11-1", "12-2", "1-3", "10-2", "6-7" → { from, to } on the 24 hour clock, or null. */
export function parseWindow(s) {
  const m = /^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/.exec(String(s ?? ''));
  if (!m) return null;
  const from = clockHour(m[1]), to = clockHour(m[2]);
  return from !== null && to !== null && to > from ? { from, to } : null;
}
/** DAY___TIME ("Tuesday 8-10", "Monday  9-11") → { rules: [[dow, from, to, 31, 0, 0]] } (every week), or { rules: [], why }. */
export function parseSchedule(dayTime) {
  const m = /^\s*([a-z]+)\s+(.+?)\s*$/i.exec(String(dayTime ?? ''));
  const dow = m ? DOW[m[1].toLowerCase()] : undefined;
  if (dow === undefined) return { rules: [], why: `day "${dayTime}"` };
  const w = parseWindow(m[2]);
  if (!w) return { rules: [], why: `hours "${dayTime}"` };
  return { rules: [[dow, w.from, w.to, 31, 0, 0]] };
}
/** Whether a [lng, lat] point is inside a ring of [lat, lng] (city.json `area`, index.html mapAt's order). */
export function inArea([lng, lat], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** A window longer than two hours: the old 4 hour windows the City is replacing (2 Dec 2026: the new ones are in place). */
export const oldWindow = (r) => r[2] - r[1] > 2;
/** A side's rules without an old window on a weekday where the side also has a 2 hour one (the new window replaced it). */
export const dropReplaced = (rules) => rules.filter((r) => !oldWindow(r) || !rules.some((q) => q !== r && q[0] === r[0] && !oldWindow(q)));

// ---------- names and numbers -----------------------------------------------------------------------

const SFX_WORD = { Avenue: 'Ave', Street: 'St', Boulevard: 'Blvd', Drive: 'Dr', Place: 'Pl', Road: 'Rd', Lane: 'Ln', Court: 'Ct' };
/** A CAMS line's street as people write it ("Culver Blvd", "W Washington Blvd"). */
export const streetName = (p) => String(p.FullName || '').trim().split(/\s+/).filter(Boolean).map((w) => SFX_WORD[w] || w).join(' ');
/** Lowest and highest house number, and the side (L|R along the line) holding the odd numbers, from CAMS's parity fields. */
export function numbers(p) {
  const all = ['From_L', 'To_L', 'From_R', 'To_R'].map((k) => +p[k]).filter((v) => Number.isFinite(v) && v > 0);
  const o = p.Parity_L === 'Odd' && p.Parity_R !== 'Odd' ? 'L' : p.Parity_R === 'Odd' && p.Parity_L !== 'Odd' ? 'R' : null;
  return { n: all.length ? [Math.min(...all), Math.max(...all)] : null, o };
}

// ---------- holidays ------------------------------------------------------------------------------

// culvercity.gov City Hall, the holiday table (read 2026-12-02): "No Street Sweeping" on New Year's Day, Memorial Day,
// Independence Day, Labor Day, Thanksgiving Day and Christmas Day; "Normal Street Sweeping" on Martin Luther King Day and the
// Friday after Thanksgiving. Other holidays aren't in the table: swept as usual. No make-up day, and no observed weekday
// for a holiday on a weekend, is mentioned (the curbs aren't swept on weekends).
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-05-25': 'Memorial Day', '2026-07-04': 'Independence Day', '2026-09-07': 'Labor Day',
  '2026-11-26': 'Thanksgiving Day', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-05-31': 'Memorial Day', '2027-07-04': 'Independence Day', '2027-09-06': 'Labor Day',
  '2027-11-25': 'Thanksgiving Day', '2027-12-25': 'Christmas Day',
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

const BLOCK_TYPES = new Set(['Highway', 'Primary', 'Secondary', 'Minor']);   // not alleys, ramps, driveways or private roads
const STUB_M = 20;
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ruleText = (r) => `${DAYS[r[0]]} ${r[1]}-${r[2]}`;

async function main() {
  const refresh = process.argv.includes('--refresh');
  const sweeping = await cached(SOURCES.sweeping.file, () => { log('fetching the street sweeping layer…'); return fetchLayer(SOURCES.sweeping); }, refresh);
  expectShape('street sweeping', sweeping, ['DAY_', 'TIME_', 'DAY___TIME'], 400);

  // 1. curb lines and their rules
  const curbs = [], unreadable = [], schedules = {}, fieldsDiffer = [];
  let w = 180, s = 90, e = -180, n = -90;
  for (const f of sweeping) {
    const p = f.properties, coords = partsOf(f.geometry).filter((c) => c.length > 1);
    if (!coords.length) { unreadable.push({ id: p.FID, schedule: p.DAY___TIME, why: 'no geometry' }); continue; }
    const len = coords.reduce((t, c) => t + lineLen(c), 0);
    const { rules, why } = parseSchedule(p.DAY___TIME);
    const older = `${String(p.DAY_ || '').trim()} ${String(p.TIME_ || '').trim()}`, now = String(p.DAY___TIME || '').replace(/\s+/g, ' ').trim();
    if (older !== now) fieldsDiffer.push({ id: p.FID, dayTime: now, day: p.DAY_, time: p.TIME_ });
    if (!rules.length) { unreadable.push({ id: p.FID, schedule: p.DAY___TIME, why, m: Math.round(len) }); continue; }
    schedules[now] = schedules[now] || { lines: 0, km: 0 }; schedules[now].lines++; schedules[now].km += len / 1000;
    curbs.push({ id: String(p.FID), coords, rules, label: now });
    for (const c of coords) for (const [lo, la] of c) { w = Math.min(w, lo); e = Math.max(e, lo); s = Math.min(s, la); n = Math.max(n, la); }
  }

  // the City's outline, one ring of [lat, lng]
  const boundary = await cached(SOURCES.boundary.file, async () => {
    log('fetching the City boundary…');
    const q = new URLSearchParams({ where: "CITY_NAME='Culver City'", outFields: 'CITY_NAME', outSR: '4326', geometryPrecision: '5', maxAllowableOffset: '0.0004', f: 'geojson' });
    const r = await fetch(`${SOURCES.boundary.url}/query?${q}`);
    if (!r.ok) throw new Error(`boundary: HTTP ${r.status}`);
    return (await r.json()).features || [];
  }, refresh);
  if (boundary.length !== 1 || boundary[0].geometry?.type !== 'Polygon') throw new Error('boundary: expected one Polygon for Culver City (the layer changed)');
  const area = boundary[0].geometry.coordinates[0].map(([lo, la]) => [+la.toFixed(4), +lo.toFixed(4)]);
  if (area.length < 20 || area.length > 400) throw new Error(`boundary: ${area.length} points`);

  // 2. blocks: the County's centerlines in the box around the curbs (plus about 200 m)
  const box = [w - 0.002, s - 0.002, e + 0.002, n + 0.002].map((v) => +v.toFixed(4));
  const centerlines = await cached(SOURCES.centerlines.file, () => { log('fetching the CAMS centerlines…'); return fetchLayer(SOURCES.centerlines, box); }, refresh);
  expectShape('centerlines', centerlines, ['SourceID', 'FullName', 'Type', 'From_L', 'Parity_L'], 2000);
  log(`${sweeping.length} curb lines (${curbs.length} with a schedule), ${centerlines.length} centerlines`);
  const pieces = [];
  for (const f of centerlines) {
    const p = f.properties, parts = partsOf(f.geometry).filter((c) => c.length > 1), name = streetName(p);
    if (!BLOCK_TYPES.has(String(p.Type || '').trim()) || String(p.Elevation || 'Surface') !== 'Surface' || !name || !parts.length || !p.SourceID) continue;
    pieces.push({ id: String(p.SourceID).trim().toUpperCase(), name, coords: parts.flat(), props: p });
  }
  const ends = limits(pieces, { project: xy }), byId = new Map(pieces.map((p) => [p.id, p]));
  const crossNear = crossStreets(pieces, { project: xy });
  const crossing = (p) => lineLen(p.coords) < STUB_M && crossNear(p.coords[0], p.name) && crossNear(p.coords[p.coords.length - 1], p.name);
  const stubs = pieces.filter(crossing), blocks = pieces.filter((p) => !crossing(p));

  // 3. curbs → block sides
  const m = matchCurbs(curbs, blocks, { project: xy });
  const sidesByBlock = new Map(), multi = [], replaced = [], dropped = { sides: 0, m: 0 }, distHist = {};
  for (const [key, side] of m.sides) {
    const i = key.lastIndexOf('|'), id = key.slice(0, i), lr = key.slice(i + 1), b = byId.get(id);
    const mean = Math.floor(side.dist / side.len);
    distHist[mean] = (distHist[mean] || 0) + Math.round(side.len);
    const keptRules = keepRules(side, lineLen(b.coords)).rules, rules = dropReplaced(keptRules);
    if (!rules.length) { dropped.sides++; dropped.m += side.len; continue; }
    const label = compass(b.coords, lr, xy);
    if (rules.length < keptRules.length) replaced.push({ c: b.id, s: b.name, side: label, dropped: keptRules.filter((r) => !rules.includes(r)).map(ruleText), kept: rules.map(ruleText) });
    if (rules.length > 1) multi.push({ c: b.id, s: b.name, side: label, rules: rules.map(ruleText) });
    if (!sidesByBlock.has(b.id)) sidesByBlock.set(b.id, []);
    sidesByBlock.get(b.id).push([lr, label, rules]);
  }

  // 4. blocks out
  const out = [], oldSides = [];
  for (const [id, d] of sidesByBlock) {
    const b = byId.get(id), [a, z] = ends.get(b), { n: nums, o } = numbers(b.props);
    for (const [, label, rules] of d) if (rules.some(oldWindow)) oldSides.push({ c: id, s: b.name, side: label, rules: rules.map(ruleText) });
    out.push({ c: id, s: b.name, l: [a, z].filter(Boolean).join(' - '),
      ...(nums ? { n: nums } : {}), ...(o ? { o } : {}),
      g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]),
      d: d.sort((x, y) => x[0].localeCompare(y[0])) });
  }
  out.sort((x, y) => x.c.localeCompare(y.c));
  if (out.length < 300) throw new Error(`only ${out.length} blocks: the placement or the layers changed`);

  // 5. counts, and the opening view: the block with the most swept blocks within 600 m
  const sideCount = out.reduce((t, b) => t + b.d.length, 0);
  const ruleCount = out.reduce((t, b) => t + b.d.reduce((u, [, , r]) => u + r.length, 0), 0);
  const both = out.filter((b) => b.d.length === 2);
  const sameBoth = both.filter((b) => JSON.stringify(b.d[0][2]) === JSON.stringify(b.d[1][2])).length;
  const unplaced = new Set(m.unassigned.map((u) => u.id));
  const unplacedExamples = curbs.filter((c) => unplaced.has(c.id)).map((c) => ({ id: c.id, label: c.label,
    m: Math.round(c.coords.reduce((t, x) => t + lineLen(x), 0)), at: c.coords[0][0].map(r6) })).sort((x, y) => y.m - x.m);
  const byRule = {};
  for (const b of out) for (const [, , rs] of b.d) for (const r of rs) byRule[ruleText(r)] = (byRule[ruleText(r)] || 0) + 1;
  const mids = out.map((b) => xy(b.g[Math.floor(b.g.length / 2)]));
  let bestI = 0, bestN = -1;
  mids.forEach(([x, y], i) => { const k = mids.filter(([u, v]) => Math.hypot(u - x, v - y) <= 600).length; if (k > bestN) { bestN = k; bestI = i; } });
  const center = out[bestI].g[Math.floor(out[bestI].g.length / 2)];

  // 6. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Street Sweeping (City of Culver City, the data behind the City\'s street sweeping map)', url: SOURCES.sweeping.url,
      license: 'Public domain, provided as is with no warranties (the City Traffic Engineer, by email, 2 Dec 2026)', fetched: today },
    { name: 'CAMS Address Lines (LA County eGIS)', url: SOURCES.centerlines.url,
      license: 'LA County eGIS terms of use (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use)', fetched: today },
    { name: 'City and Unincorporated Boundaries (Legal) (LA County eGIS), for which map a first visit opens', url: SOURCES.boundary.url,
      license: 'LA County eGIS terms of use (https://egis-lacounty.hub.arcgis.com/pages/terms-of-use)', fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  let bw = 180, bs = 90, be = -180, bn = -90;
  for (const b of out) for (const [lo, la] of b.g) { bw = Math.min(bw, lo); be = Math.max(be, lo); bs = Math.min(bs, la); bn = Math.max(bn, la); }
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { city: 'culver-city', time_zone: 'America/Los_Angeles', generated: new Date().toISOString(), sources, blocks: out.length, sides: sideCount,
      format: 'b[] = {c: CAMS SourceID, s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + 'rule = [jsDow, from, to, weeksMask (31 = every week), monthsMask (0 = all year), flags (0: holidays stop it, no tow)]' },
    b: out }));

  const city = {
    id: 'culver-city', name: 'Culver City', region: 'California', tz: 'America/Los_Angeles',
    center: [center[1], center[0]].map((v) => +v.toFixed(4)), zoom: 15,
    bounds: [[+(bs - 0.002).toFixed(4), +(bw - 0.002).toFixed(4)], [+(bn + 0.002).toFixed(4), +(be + 0.002).toFixed(4)]],
    area,
    holidays: HOLIDAYS, holidaysSource: HOLIDAYS_URL,
    holidaysNote: 'The City\'s holiday table: no street sweeping on New Year\'s Day, Memorial Day, Independence Day, Labor Day, Thanksgiving Day and Christmas Day; normal sweeping on Martin Luther King Day and the Friday after Thanksgiving.',
    holidayRule: 'all',
    fine: null, tow: null, fineSource: null,
    agency: 'City of Culver City Public Works (Mobility and Traffic Engineering)',
    scheduleUrl: SCHEDULE_URL, mapUrl: MAP_URL,
    sources,
    words: {
      rule: 'Weekly street sweeping by posted signs: no parking for the two hours on the sign, one weekday a week, each side of a street on its own day.',
      afterpass: 'All year · not on the City\'s six sweeping holidays',
      dataNotes: 'The City\'s street sweeping map data gives each curb its own line with its weekday and two hour window. Each line was put on the side of LA County\'s street centerline it runs along. The night sweeping routes are only on the City\'s nighttime map, so they are not here yet.',
    },
  };
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1));

  const round = (o) => Object.fromEntries(Object.entries(o).sort((x, y) => y[1].km - x[1].km).map(([k, v]) => [k, { lines: v.lines, km: +v.km.toFixed(1) }]));
  const report = {
    generated: new Date().toISOString(),
    season: 'All year, weekly: the layer gives each curb one weekday and no week of the month, as the City\'s map shows it. No sweeping on the six holidays of the City\'s holiday table; no make-up day is mentioned.',
    input: { lines: sweeping.length, withSchedule: curbs.length, unreadable: unreadable.length, schedules: round(schedules),
      fieldsDiffer: { lines: fieldsDiffer.length, examples: fieldsDiffer.slice(0, 15),
        note: 'Lines where DAY_ and TIME_ disagree with DAY___TIME. DAY___TIME is the corrected field (a day moved, a 4 hour window cut to 2); the build reads it.' },
      centerlines: centerlines.length, blockCenterlines: pieces.length, intersectionPiecesLeftOut: stubs.length, box },
    placement: {
      method: 'Each curb line sampled every 5 m; a sample goes to the nearest Highway, Primary, Secondary or Minor surface centerline within 30 m whose direction is within about 37 degrees of the line, on the side where it lies (code shared with santa-monica.mjs). A side keeps a schedule carried by at least 15% of the block length and 15 m of curb (60% of a block shorter than 25 m).',
      sampledKm: +(m.sampled / 1000).toFixed(1), placedKm: +(m.placed / 1000).toFixed(1), placedShare: +(m.placed / m.sampled).toFixed(4),
      metersBySideMeanDistance: distHist,
      linesMostlyUnplaced: m.unassigned.length, linesMostlyUnplacedKm: +(m.unassigned.reduce((t, u) => t + u.len, 0) / 1000).toFixed(2),
      unplacedExamples: unplacedExamples.slice(0, 15),
      sidesBelowThreshold: dropped.sides, sidesBelowThresholdKm: +(dropped.m / 1000).toFixed(2),
      sidesWithSeveralSchedules: multi.length, severalSchedulesExamples: multi.slice(0, 20),
    },
    oldWindows: { sides: oldSides.length, examples: oldSides.slice(0, 20),
      replacedOnSameDay: { sides: replaced.length, examples: replaced,
        note: 'A side with a window over two hours and a 2 hour window on the same weekday keeps only the 2 hour one: the City Traffic Engineer wrote on 2 Dec 2026 that the move to 2 hour windows is finished and the new signs are up.' },
      note: 'Sides that still keep a window longer than two hours (no 2 hour window that day): these few lines may not be updated in the layer yet; kept as published (a longer window holds the 2 hour one).' },
    sides: { blocksWithTwoSides: both.length, sameRulesBothSides: sameBoth, differentRulesBothSides: both.length - sameBoth, oneSideOnly: out.length - both.length },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, rulesByDayAndHours: byRule, oddSideKnown: out.filter((b) => b.o).length,
      openingView: { center: city.center, blocksWithin600m: bestN },
      area: { points: area.length, blockMiddlesInside: out.filter((b) => inArea(b.g[Math.floor(b.g.length / 2)], area)).length,
        note: 'city.json area: the City\'s legal boundary, simplified to about 40 m, [lat, lng]. Blocks on a boundary street can sit just outside it.' } },
    skipped: { unreadable },
    notInTheLayer: 'The night sweeping routes (the City\'s Street Sweeping Nighttime Map, a PDF from November 2025) are not in this layer. Asked the City whether that map\'s layer can be used too.',
    ticketCheck: 'Culver City publishes no parking citations with time and place, so no ticket cross-check.',
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1));
  log(`lines: ${curbs.length} with a schedule, ${unreadable.length} unreadable, ${fieldsDiffer.length} with DAY_/TIME_ unlike DAY___TIME`);
  log(`placed ${(m.placed / 1000).toFixed(1)} of ${(m.sampled / 1000).toFixed(1)} km; ${m.unassigned.length} lines mostly unplaced; ${dropped.sides} sides under the threshold`);
  log(`${out.length} blocks, ${sideCount} sides (${both.length} blocks with two: ${both.length - sameBoth} differ), ${ruleCount} rules, ${multi.length} sides with several schedules, ${oldSides.length} sides with a window over 2 hours`);
  log(`opening view ${city.center} (${bestN} blocks within 600 m)`);
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/culver-city/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
