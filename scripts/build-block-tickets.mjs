#!/usr/bin/env node
// Ticket history per block: every curb ticket SF wrote on each block in the last 12 full months, for the block sheet's
// "When tickets land" strip (owner pick, 2026-12-01: Option B), the /b/ pages' "Tickets on this block" and the /n/ pages'
// "Most-ticketed blocks". Research: tickets-per-block (30 Nov to 1 Dec 2026).
//
//   data/tickets.json = { _meta, b: { <cnn>: [n, reasons, sides, grid?] }, u: { <cnn>: [n, reasons, street, from, to, hood] } }
//     b        every block CURB sweeps that has a ticket; the entry is read by lib/tickets.js (its header has the fields)
//     u        blocks CURB doesn't sweep (no curb on the map, no /b/ page) that rank in their neighborhood's top 15, so the
//              /n/ list can name them, unlinked, and stay a true "most-ticketed" list
//
// The join (research section 3): the feed's lat/long geocodes the TYPED address, so a ticket is keyed by that address, not by
// the nearest segment (which puts corner addresses on the cross street ~23% of the time):
//   B. the nearest centerline segment (3psu-pn9h) of the address's own street within 40 m of its point, else
//   C. the one segment of that street whose address range holds the number.
// Corners ("MISSION ST & 24TH ST"), landmarks and empty locations stay unkeyed. The side is the house number's parity read
// against the segment's left and right ranges, the same frame as the sweeping data's cnnrightleft (96.6% right on street
// cleaning in the research; `side_check` in _meta re-measures it every run, validate-data holds it).
//
// Hours: SF wall time, read from the feed through fixHour's guard (scripts/midnight-hour.mjs): the feed showed 12 AM
// tickets at a wrong hour until DataSF reloaded it (2026-10-22); a day with a ticket at 00:01 to 00:59 is from a fixed feed.
//
// One aggregate query a month (grouped by location, point, violation, weekday, hour), one at a time, ~1.2M rows in all.
// Run: npm run build:blocktickets   (Node 18+, no deps; ~10 to 15 min, in the monthly data-refresh)
import { writeFileSync, readFileSync } from 'node:fs';
import { SourceDown, keepSnapshot } from './source-down.mjs';
import { pathToFileURL } from 'node:url';
import { sweepIndex, fixHour, looksMisdated } from './midnight-hour.mjs';
import '../lib/tickets.js';

const { REASONS, GRID_MIN } = globalThis.curbTickets;
const ROOT = new URL('../', import.meta.url);
const CITES = 'https://data.sf.gov/resource/ab4h-6ztd.json';
const STREETS = 'https://data.sf.gov/resource/3psu-pn9h.json';
const SWEEP = 'https://data.sf.gov/resource/yhqp-riqs.json';
const PAGE = 50000;
const TOL_M = 40, CELL = 100;   // same as midnight-hour.mjs and build-enforcement-records.py
const TOP_UNSWEPT = 15;
const log = (...a) => console.error('[tickets]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Not curb tickets, so not block history (research section 1): Muni fare (stations and corners), garages and lots,
// voided, the Marina Green lot.
export const EXCLUDE = ['FAIL DISPL', 'UNAUTHFARE', 'CNTRFTFARE', 'FARE EVASI', 'FACIL CRG', 'FCL OT PK', 'FCL BLK SP',
  'OFF ST LST', 'OFF STREET', 'NO VIOL', 'MAR GRN PK'];
// violation_desc → a plain family (lib/tickets.js REASONS words them); anything else is 'o', other violations
export const FAMILY = {
  s: ['STR CLEAN', 'ST CLEANIN'],
  m: ['MTR OUT DT', 'METER DTN', 'OT MTR PK', 'PRK METER', 'PRK MTR #1'],
  p: ['RES/OT', 'RESIDENTL'],
  n: ['PRK PROHIB', 'PK PHB OTD', 'TRNST ONLY', 'RESTRICTED', 'NOPRK 10P6', 'NO PRK ZN', 'PKG PROHIB', 'PROHIB PRK', 'TWAWY ZONE',
    'TWAWY ZN#1', 'TRANSIT LN'],
  d: ['DRIVEWAY', 'ON SIDEWLK', 'DBL PARK', 'FIRE HYD', 'PK/CROSS', '20FT XWALK', 'OBSTRCT TF', 'OBSTRCT TR', 'BLK BIKE L',
    'PK INTER', 'BLK/INTER', 'WHLCHR ACC', '3 FT WLCHR', 'PK FR LN'],
  r: ['NO PLATES', 'NO EV REG', 'PLT LEF/AT', 'FAILRPLPLA', 'PLATECOVER', 'NOPL/PRDSP', 'ALT PLATES', 'REG TABS', 'V5204', 'PLT F/R',
    'IMP DPL PL', 'FRD DIS PL'],
  y: ['YEL ZONE', 'TRK ZONE'],
  z: ['RED ZONE', 'BUS ZONE', 'B ZN NO DP', 'B ZN XHTCH', 'BL ZNE BLK', 'SAFE/RED Z', 'SGTSEE BUS'],
  g: ['PRK GRADE', 'BLK WHEELS'],
  t: ['PK STANDS'],
  w: ['WHITE ZONE'],
  x: ['TMP PK RES', 'CNSTR TEMP', 'CNSTR ZONE'],
  l: ['OT OUT DT', 'OT PK DT', 'PK OVR 72H', 'GREEN ZONE', 'RMV CHLK'],
};
export const CODES = Object.keys(REASONS);
const FAM_OF = new Map(Object.entries(FAMILY).flatMap(([c, vs]) => vs.map((v) => [v, c])));
export const familyOf = (v) => FAM_OF.get(String(v || '').trim()) || 'o';

/** The last 12 full months the feed has (it lags 2 to 5 days): they end at the first of the month a week before `now`. */
export function windowFor(now = new Date()) {
  const d = new Date(+now - 7 * 864e5);
  const months = [];
  for (let i = 12; i >= 1; i--) {
    const a = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)), b = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1));
    months.push([a, b].map((x) => x.toISOString().slice(0, 10)));
  }
  return { since: months[0][0], until: months[11][1], months };
}

// ---- the address join ------------------------------------------------------------------------------------------------
const TYPES = { ST: 'ST', STREET: 'ST', AVE: 'AVE', AV: 'AVE', AVENUE: 'AVE', BLVD: 'BLVD', BOULEVARD: 'BLVD', DR: 'DR', DRIVE: 'DR',
  WAY: 'WAY', WY: 'WAY', RD: 'RD', ROAD: 'RD', LN: 'LN', LANE: 'LN', CT: 'CT', COURT: 'CT', PL: 'PL', PLACE: 'PL', TER: 'TER',
  TERRACE: 'TER', HWY: 'HWY', HIGHWAY: 'HWY', CIR: 'CIR', ALY: 'ALY', ALLEY: 'ALY', PLZ: 'PLZ', PLAZA: 'PLZ', ROW: 'ROW', LOOP: 'LOOP' };
const DIRS = new Set(['NORTH', 'SOUTH', 'EAST', 'WEST']);
/** One spelling for a street name on both sides of the join: "03RD" = "3RD", "O'FARRELL" = "OFARRELL", "THE EMBARCADERO" =
 *  "EMBARCADERO", "ST CHARLES" = "SAINT CHARLES". */
export const nameKey = (s) => String(s || '').toUpperCase().trim().replace(/^THE\s+/, '').replace(/^ST\s+(?=\S)/, 'SAINT ')
  .replace(/\b0+(?=\d)/g, '').replace(/[^A-Z0-9]/g, '');

/** "597 UTAH ST" → { num: 597, name: 'UTAH', type: 'ST' }; null for a corner, a landmark or no number. alt drops a trailing
 *  direction ("EMBARCADERO NORTH" is The Embarcadero). */
export function parseLocation(loc) {
  const m = String(loc || '').trim().toUpperCase().match(/^(\d{1,5})\s+([A-Z0-9][A-Z0-9 '.]*)$/);
  if (!m) return null;
  const parts = m[2].trim().split(/\s+/);
  // "BUENA VISTA AVE EAST", "MISSION BAY BLVD SOUTH": the centerlines name the street without the direction
  if (parts.length > 2 && DIRS.has(parts[parts.length - 1]) && TYPES[parts[parts.length - 2]]) parts.pop();
  let type = '';
  if (parts.length > 1 && TYPES[parts[parts.length - 1]]) type = TYPES[parts.pop()];
  const alt = parts.length > 1 && DIRS.has(parts[parts.length - 1]) ? nameKey(parts.slice(0, -1).join(' ')) : '';
  return { num: +m[1], name: nameKey(parts.join(' ')), type, alt };
}

const range = (a, b) => {
  a = Math.trunc(+a || 0); b = Math.trunc(+b || 0);
  if (!a && !b) return null;
  const xs = [a, b].filter(Boolean), par = xs.every((x) => x % 2 === xs[0] % 2) ? xs[0] % 2 : null;
  return { lo: Math.min(a, b), hi: Math.max(a, b), par };
};
const inRange = (r, n) => !!r && n >= r.lo && n <= r.hi;

/** 0 left, 1 right (as cnnrightleft), -1 unknown: the side whose address range has the number's parity. */
export function sideOf(seg, num) {
  const p = num % 2, L = !!seg.lf && seg.lf.par === p, R = !!seg.rt && seg.rt.par === p;
  if (L !== R) return L ? 0 : 1;
  const inL = inRange(seg.lf, num), inR = inRange(seg.rt, num);
  return inL !== inR ? (inL ? 0 : 1) : -1;
}

const LAT0 = 37.7749, LON0 = -122.4194;
const KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 110540;
const xy = (lon, lat) => [(lon - LON0) * KX, (lat - LAT0) * KY];
const cellOf = (v) => Math.floor(v / CELL);
const linesOf = (g) => (!g ? [] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'LineString' ? [g.coordinates] : []);

/** rows: 3psu-pn9h { cnn, street, st_type, lf_fadd, lf_toadd, rt_fadd, rt_toadd, line, ... } → the join's index. */
export function segmentIndex(rows) {
  const byName = new Map(), grid = new Map(), byCnn = new Map();
  for (const r of rows) {
    const seg = { cnn: String(r.cnn), key: nameKey(r.street), type: r.st_type || '', lf: range(r.lf_fadd, r.lf_toadd), rt: range(r.rt_fadd, r.rt_toadd), r };
    if (!seg.key) continue;
    byCnn.set(seg.cnn, seg);
    (byName.get(seg.key) || byName.set(seg.key, []).get(seg.key)).push(seg);
    for (const line of linesOf(r.line)) {
      const pts = line.map(([lon, lat]) => xy(lon, lat));
      for (let i = 1; i < pts.length; i++) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
        for (let cx = cellOf(Math.min(x1, x2) - TOL_M); cx <= cellOf(Math.max(x1, x2) + TOL_M); cx++)
          for (let cy = cellOf(Math.min(y1, y2) - TOL_M); cy <= cellOf(Math.max(y1, y2) + TOL_M); cy++) {
            const k = `${cx},${cy}`;
            (grid.get(k) || grid.set(k, []).get(k)).push([x1, y1, x2, y2, seg]);
          }
      }
    }
  }
  return { byName, grid, byCnn };
}

function nearest(idx, lon, lat, ok) {
  const [px, py] = xy(lon, lat);
  let best = null, bestD = TOL_M;
  for (const [x1, y1, x2, y2, seg] of idx.grid.get(`${cellOf(px)},${cellOf(py)}`) || []) {
    if (!ok(seg)) continue;
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    const d = Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
    if (d <= bestD) { bestD = d; best = seg; }
  }
  return best;
}

/** keyOf(location, lat, lon) → { cnn, side, how: 'B' | 'C' } or null, cached per location (one string, one point). */
export function makeKeyer(idx) {
  const cache = new Map();
  return function keyOf(loc, lat, lon) {
    const ck = `${loc}|${lat || ''}|${lon || ''}`;
    if (cache.has(ck)) return cache.get(ck);
    let out = null;
    const p = parseLocation(loc);
    const name = p && (idx.byName.has(p.name) ? p.name : p.alt && idx.byName.has(p.alt) ? p.alt : '');
    if (name) {
      let cands = idx.byName.get(name);
      const typed = p.type && cands.filter((s) => s.type === p.type);
      if (typed && typed.length) cands = typed;
      const la = parseFloat(lat), lo = parseFloat(lon), mine = new Set(cands);
      let seg = Number.isFinite(la) && Number.isFinite(lo) ? nearest(idx, lo, la, (s) => mine.has(s)) : null, how = 'B';
      if (!seg) {
        const hits = cands.filter((s) => inRange(s.lf, p.num) || inRange(s.rt, p.num));
        if (hits.length && hits.every((s) => s.cnn === hits[0].cnn)) { seg = hits[0]; how = 'C'; }
      }
      if (seg) out = { cnn: seg.cnn, side: sideOf(seg, p.num), how };
    }
    cache.set(ck, out);
    return out;
  };
}

// ---- the block records -----------------------------------------------------------------------------------------------
export const newBlock = () => ({ n: 0, fam: new Array(CODES.length).fill(0), sides: [0, 0], grid: new Array(168).fill(0) });
export function addTickets(b, code, side, dow, hour, n) {
  b.n += n;
  b.fam[CODES.indexOf(code)] += n;
  if (side === 0 || side === 1) b.sides[side] += n;
  if (dow >= 0 && dow < 7 && hour >= 0 && hour < 24) b.grid[dow * 24 + hour] += n;
}
/** A block's record for data/tickets.json: [n, top 3 reasons, sides (+ the left side's name), grid at GRID_MIN or more]. */
export function entryOf(b, leftName = '') {
  const reasons = b.fam.map((n, i) => [CODES[i], n]).filter(([, n]) => n > 0)
    .sort((x, y) => y[1] - x[1] || CODES.indexOf(x[0]) - CODES.indexOf(y[0])).slice(0, 3).flat();
  const e = [b.n, reasons, leftName ? [...b.sides, leftName] : [...b.sides]];
  if (b.n >= GRID_MIN) { const g = []; b.grid.forEach((n, i) => { if (n > 0) g.push(i, n); }); e.push(g); }
  return e;
}

const SIDE_ABBR = { north: 'N', south: 'S', east: 'E', west: 'W', northeast: 'NE', northwest: 'NW', southeast: 'SE', southwest: 'SW' };
const OPP = { N: 'S', S: 'N', E: 'W', W: 'E', NE: 'SW', SW: 'NE', NW: 'SE', SE: 'NW' };
/** cnn → the left side's name (N/S/E/W/NE/NW/SE/SW) from the sweeping rows: its own blockside, else the opposite of the right's. */
export function leftNames(sweepRows) {
  const by = new Map();
  for (const r of sweepRows) {
    const a = SIDE_ABBR[String(r.blockside || '').toLowerCase()], lr = r.cnnrightleft;
    if (!a || (lr !== 'L' && lr !== 'R')) continue;
    const o = by.get(String(r.cnn)) || by.set(String(r.cnn), {}).get(String(r.cnn));
    o[lr] = o[lr] || a;
  }
  return new Map([...by].map(([c, o]) => [c, o.L || OPP[o.R] || '']));
}

// "24TH ST" → "24th St", "O'FARRELL ST" → "O'Farrell St"; '' for "MID BLOCK", "END: EAST" and the like
export const streetWords = (s) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (!t || /^(START|END)\b|MID\W?BLOCK|^UNNAMED/i.test(t)) return '';
  return t.toLowerCase().replace(/\b0+(?=\d)/g, '').replace(/\b[a-z]/g, (c) => c.toUpperCase());
};

// ---- the run -----------------------------------------------------------------------------------------------------------
async function soda(base, params, tries = 5) {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'curb-block-tickets-build' }, signal: AbortSignal.timeout(240000) });
      if (r.ok) return await r.json();
      if (r.status === 429 || r.status >= 500) throw new SourceDown(r.status);
      throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
    } catch (e) {
      if (i === tries - 1) throw e;
      log(`  retry ${i + 1}: ${e.message}`); await sleep(3000 * (i + 1));
    }
  }
}

const q = (s) => `'${s.replace(/'/g, "''")}'`;
const CURB = `violation_desc IS NOT NULL AND violation_desc not in(${EXCLUDE.map(q).join(',')})`;
const clockOf = (t) => {
  const m = String(t || '').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
  return m ? { hh: +m[4], mi: +m[5], dow: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay(), day: `${m[1]}-${m[2]}-${m[3]}` } : null;
};

async function main() {
  const W = windowFor();
  const inWindow = `citation_issued_datetime >= '${W.since}T00:00:00' AND citation_issued_datetime < '${W.until}T00:00:00'`;
  log(`window ${W.since} to ${W.until} (end exclusive)`);

  log('street centerlines (3psu-pn9h)…');
  const segRows = await soda(STREETS, { '$select': 'cnn,street,st_type,lf_fadd,lf_toadd,rt_fadd,rt_toadd,f_st,t_st,analysis_neighborhood,line',
    '$where': 'active = true', '$limit': 40000 });
  const idx = segmentIndex(segRows);
  log(`  ${segRows.length} segments, ${idx.byName.size} street names`);

  log('sweeping rows (yhqp-riqs)…');
  const sweepRows = await soda(SWEEP, { '$select': 'cnn,cnnrightleft,blockside,weekday,fromhour,tohour,line', '$limit': 60000 });
  const swept = new Set(sweepRows.map((r) => String(r.cnn)));
  const sweeps = sweepIndex(sweepRows);
  const names = leftNames(sweepRows);
  log(`  ${sweepRows.length} rows, ${swept.size} swept blocks, ${[...swept].filter((c) => !idx.byCnn.has(c)).length} not among the active centerlines`);
  // posted windows per side, for the side check: cnn|L → Map(dow → [[fromMin, toMin]])
  const DAY = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const sideWin = new Map();
  for (const r of sweepRows) {
    const dow = DAY[String(r.weekday || '').trim().toLowerCase().slice(0, 3)], fr = Math.trunc(+r.fromhour), to = Math.trunc(+r.tohour);
    if (dow === undefined || !Number.isFinite(fr) || !Number.isFinite(to) || (r.cnnrightleft !== 'L' && r.cnnrightleft !== 'R')) continue;
    const k = `${r.cnn}|${r.cnnrightleft}`, m = sideWin.get(k) || sideWin.set(k, new Map()).get(k);
    (m.get(dow) || m.set(dow, []).get(dow)).push([fr * 60, (to > fr ? to : to + 24) * 60]);
  }
  const sweptAt = (cnn, lr, dow, h) => {
    const at = (d, m) => (sideWin.get(`${cnn}|${lr}`)?.get(d) || []).some(([a, b]) => a < m + 60 && m < b);
    return at(dow, h * 60) || at((dow + 6) % 7, (h + 24) * 60);
  };

  // The 12 AM guard (midnight-hour.mjs): the bug never leaves a ticket at 00:01 to 00:59, so a day that has one is fixed.
  log('days the feed already has right…');
  sweeps.fixedDays = new Set((await soda(CITES, {
    '$select': 'date_trunc_ymd(citation_issued_datetime) as d', '$group': 'd', '$limit': 5000,
    '$where': `${inWindow} AND date_extract_hh(citation_issued_datetime) = 0 AND date_extract_mm(citation_issued_datetime) > 0`,
  })).map((r) => r.d.slice(0, 10)));
  const days = [];
  for (let t = Date.parse(`${W.since}T00:00:00Z`); t < Date.parse(`${W.until}T00:00:00Z`); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  const unfixed = days.filter((d) => !sweeps.fixedDays.has(d));
  log(`  feed already right on ${days.length - unfixed.length} of ${days.length} days`);

  const keyOf = makeKeyer(idx);
  const blocks = new Map();
  const st = { tickets: 0, keyed: 0, onCurb: 0, unparsed: 0, unmatched: 0, B: 0, C: 0, sided: 0 };
  const check = { parity: 0, other: 0, both: 0, neither: 0 };
  for (const [a, b] of W.months) {
    let rowsSeen = 0;
    for (let offset = 0; ; offset += PAGE) {
      const rows = await soda(CITES, {
        '$select': 'citation_location as l, latitude as y, longitude as x, violation_desc as v, '
          + 'date_extract_dow(citation_issued_datetime) as d, date_extract_hh(citation_issued_datetime) as h, count(*) as n',
        '$where': `citation_issued_datetime >= '${a}T00:00:00' AND citation_issued_datetime < '${b}T00:00:00' AND ${CURB}`,
        '$group': 'l, y, x, v, d, h', '$order': 'l, y, x, v, d, h', '$limit': PAGE, '$offset': offset,
      });
      for (const r of rows) {
        const n = +r.n;
        st.tickets += n;
        const k = keyOf(r.l, r.y, r.x);
        if (!k) { if (parseLocation(r.l)) st.unmatched += n; else st.unparsed += n; continue; }
        st.keyed += n; st[k.how] += n;
        if (k.side >= 0) st.sided += n;
        const code = familyOf(r.v);
        addTickets(blocks.get(k.cnn) || blocks.set(k.cnn, newBlock()).get(k.cnn), code, k.side, +r.d, +r.h, n);
        if (swept.has(k.cnn)) {
          st.onCurb += n;
          if (code === 's' && k.side >= 0) {
            const lr = k.side ? 'R' : 'L', mine = sweptAt(k.cnn, lr, +r.d, +r.h), theirs = sweptAt(k.cnn, k.side ? 'L' : 'R', +r.d, +r.h);
            check[mine && theirs ? 'both' : mine ? 'parity' : theirs ? 'other' : 'neither'] += n;
          }
        }
      }
      rowsSeen += rows.length;
      if (rows.length < PAGE) break;
    }
    log(`  ${a.slice(0, 7)}: ${rowsSeen} groups, ${st.tickets} tickets so far (${(st.keyed / st.tickets * 100).toFixed(1)}% keyed)`);
  }

  // Tickets the old feed showed at the wrong hour: only the lookalike times on days not yet fixed, back to 12 AM
  let moved = 0;
  const HH = 'date_extract_hh(citation_issued_datetime)', MM = 'date_extract_mm(citation_issued_datetime)';
  const LOOKALIKE = `((${HH} between 1 and 5 AND ${MM} between ${HH}*10 and ${HH}*10+9) OR (${HH} between 1 and 9 AND ${MM} = ${HH}))`;
  for (let i = 0; i < unfixed.length; i += 30) {
    const span = unfixed.slice(i, i + 30).map((d) => {
      const next = new Date(Date.parse(`${d}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
      return `(citation_issued_datetime >= '${d}T00:00:00' AND citation_issued_datetime < '${next}T00:00:00')`;
    }).join(' OR ');
    for (let offset = 0; ; offset += PAGE) {
      const rows = await soda(CITES, {
        '$select': 'citation_location as l, latitude as y, longitude as x, citation_issued_datetime as t',
        '$where': `(${span}) AND ${CURB} AND ${LOOKALIKE}`, '$order': ':id', '$limit': PAGE, '$offset': offset,
      });
      for (const r of rows) {
        const c = clockOf(r.t), k = c && looksMisdated(c.hh, c.mi) && keyOf(r.l, r.y, r.x), b = k && blocks.get(k.cnn);
        if (!b || fixHour(sweeps, c.hh, c.mi, r.y, r.x, c.dow, c.day) !== 0 || !b.grid[c.dow * 24 + c.hh]) continue;
        b.grid[c.dow * 24 + c.hh]--; b.grid[c.dow * 24]++; moved++;
      }
      if (rows.length < PAGE) break;
    }
  }
  if (unfixed.length) log(`  ${moved} tickets moved back to 12 AM on ${unfixed.length} days the feed hasn't fixed`);

  // ---- write ----
  const b = {};
  for (const [cnn, a] of blocks) if (swept.has(cnn)) b[cnn] = entryOf(a, names.get(cnn) || '');
  // The /n/ lists rank every block; one CURB doesn't sweep can't be linked, so it's named here (its hood from the centerline).
  const hoodOf = (cnn) => idx.byCnn.get(cnn)?.r.analysis_neighborhood || '';
  let sched = null;
  try { sched = JSON.parse(readFileSync(new URL('data/schedules.json', ROOT), 'utf8')); } catch { /* the centerline's hood then */ }
  const schedHood = (cnn) => { const e = sched?.b?.[cnn]; return e && e[3] >= 0 ? sched.hoods[e[3]][0] : hoodOf(cnn); };
  const byHood = new Map();
  for (const [cnn, a] of blocks) {
    const h = swept.has(cnn) ? schedHood(cnn) : hoodOf(cnn);
    if (h) (byHood.get(h) || byHood.set(h, []).get(h)).push([cnn, a]);
  }
  const u = {};
  for (const [hood, list] of byHood) {
    for (const [cnn, a] of list.sort((x, y) => y[1].n - x[1].n).slice(0, TOP_UNSWEPT)) {
      if (swept.has(cnn)) continue;
      const r = idx.byCnn.get(cnn).r, street = streetWords(`${r.street} ${r.st_type || ''}`);
      if (street) u[cnn] = [a.n, entryOf(a)[1], street, streetWords(r.f_st), streetWords(r.t_st), hood];
    }
  }

  const pct = (x, of) => Math.round(x / of * 1000) / 10;
  const sideKnown = check.parity + check.other;
  const out = {
    _meta: {
      generated: new Date().toISOString(),
      source: 'DataSF ab4h-6ztd (SFMTA parking citations) keyed to 3psu-pn9h (street centerlines) by address; yhqp-riqs (sweeping) for the blocks and sides',
      since: W.since, until: W.until,
      note: 'b[cnn] = [n, [code, n x3], [left, right, leftName], grid?]; grid = [dow*24+hour, n, ...] (SF wall time, JS dow) for blocks with grid_min+ tickets; u[cnn] = [n, [code, n x3], street, from, to, hood] for unswept blocks in a hood top 15',
      grid_min: GRID_MIN, excluded: EXCLUDE, reasons: REASONS,
      tickets: st.tickets, keyed_pct: pct(st.keyed, st.tickets), on_curb_blocks_pct: pct(st.onCurb, st.tickets),
      by_nearest_same_street_pct: pct(st.B, st.keyed), by_address_range_pct: pct(st.C, st.keyed), sided_pct: pct(st.sided, st.keyed),
      unparsed_pct: pct(st.unparsed, st.tickets), unmatched_pct: pct(st.unmatched, st.tickets),
      blocks: Object.keys(b).length, grid_blocks: Object.values(b).filter((e) => e[3]).length, unswept_listed: Object.keys(u).length,
      // street cleaning tickets on a side with one side swept at that hour: how often the parity side is it (research: 96.6%)
      side_check: { parity_pct: sideKnown ? pct(check.parity, sideKnown) : null, one_side_swept: sideKnown, both: check.both, neither: check.neither },
      fixed_days: days.length - unfixed.length, unfixed_days: unfixed.length, moved_to_midnight: moved,
    },
    b, u,
  };
  const url = new URL('data/tickets.json', ROOT);
  writeFileSync(url, JSON.stringify(out));
  const { gzipSync } = await import('node:zlib');
  const raw = readFileSync(url);
  log(`done: ${(raw.length / 1024).toFixed(0)} KB (${(gzipSync(raw).length / 1024).toFixed(0)} KB gzipped), ${out._meta.blocks} blocks, `
    + `${out._meta.keyed_pct}% keyed, ${out._meta.on_curb_blocks_pct}% on CURB's blocks, side check ${out._meta.side_check.parity_pct}%`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  await main().catch((e) => keepSnapshot(new URL('data/tickets.json', ROOT), 'build:blocktickets', e));
}
