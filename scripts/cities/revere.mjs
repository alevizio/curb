#!/usr/bin/env node
// Revere, MA for CURB (built 2026-11-30 as a preview; the spec is docs/multi-city/city-build.md, the research page
// docs/multi-city/revere.md). Builds data/revere/ from:
//
//   1. The City's street sweeping map (Revere GIS, Street_Sweeping MapServer layer 1 "Street Cleaning"): 1,836 street
//      lines with a weekday (sweepday), the weeks ("1st & 2nd", "3rd & 4th", "2nd & 4th", "Every") and a note that names
//      sides and hours on the main streets. Edited up to May 2024. No license stated.
//   2. The City's ordinance, Schedule XXI "Tow-Away Zones: Street Sweeping" (Revised Ordinances 10.99.210, T.C.R. 2019-04),
//      the same table the Parking Clerk's page shows today. It says "Unless otherwise noted, even side of street is done
//      during first assigned week. Odd side of street is done during second assigned week", and gives the hours of the
//      main streets. Read from the Parking Clerk's page (revere.org), whose table matches the ordinance row for row.
//   3. MassGIS Roads (the state's NG911 centerlines) for the block lines and MassGIS Master Address Points for which side
//      holds the odd house numbers.
//
// The rule: on most streets the even side is swept on the first of its two days a month and the odd side on the
// second; main streets weekly. Tow zones (10.32.240), $50 ticket (10.99.010, group D). April 1 to December 31. Most
// streets have no hours in any City source (the ordinance, the Parking Clerk's and DPW's pages, the DPW schedule of
// October 2024, the 311 answers and the reminder tool give none), so those streets get 8 to 2 (UNPOSTED_HOURS): every
// posted sign read so far says 8 AM to 2 PM, on 10 streets (Agawam St in June 2025, then 9 more in Google Street View on
// 2026-12-01, STREET_VIEW below), the window the ordinance gives Nahant Ave.
//
// The shared part (MassGIS streets, sides, walks between cross streets) is exported for Malden and Everett.
//
// Run: node scripts/cities/revere.mjs [--refresh] [--spot-check]   (Node 18+; downloads in private/cache/revere/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// =================================================================================================================
// Shared: MassGIS streets for one town (Revere, Malden, Everett)
// =================================================================================================================

export const ROADS = 'https://services1.arcgis.com/hGdibHYSPO59RG1h/arcgis/rest/services/MassGIS_Roads_Hosted_Feature_Layer/FeatureServer/0';
export const POINTS = 'https://arcgisserver.digital.mass.gov/arcgisserver/rest/services/AGOL/MassGIS_Master_Address_Points/FeatureServer/0';
export const MASSGIS_LICENSE = 'MassGIS (Bureau of Geographic Information), Commonwealth of Massachusetts EOTSS: "a public resource and may be used by anyone for their purposes", credit requested';
export const POINT_FIELDS = 'OBJECTID,ADDRESS_NUMBER,ADDRESS_NUMBER_SUFFIX,STREET_NAME,STR_NAME_BASE,POST_TYPE,PRE_DIR,POST_DIR,POINT_TYPE,UNIT,MASTER_ADDRESS_ID';

const TYPE = { STREET: 'ST', ST: 'ST', STS: 'ST', AVENUE: 'AVE', AVE: 'AVE', AV: 'AVE', ROAD: 'RD', RD: 'RD', PLACE: 'PL', PL: 'PL',
  TERRACE: 'TER', TER: 'TER', TERR: 'TER', COURT: 'CT', CT: 'CT', DRIVE: 'DR', DR: 'DR', LANE: 'LN', LN: 'LN', PARK: 'PARK', SQUARE: 'SQ', SQ: 'SQ',
  CIRCLE: 'CIR', CIR: 'CIR', HIGHWAY: 'HWY', HWY: 'HWY', BOULEVARD: 'BLVD', BLVD: 'BLVD', PARKWAY: 'PKWY', PKWY: 'PKWY', WAY: 'WAY',
  ROW: 'ROW', EXTENSION: 'EXT', EXT: 'EXT' };
// One spelling per street: "Mt. Vernon Street" and "MOUNT VERNON ST" → "MOUNT VERNON ST". `alias` maps a city's own
// spellings to MassGIS's.
export function streetKey(s, alias = {}) {
  const w = String(s || '').toUpperCase().replace(/[.,']/g, '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (w.length > 1 && w[0] === 'MT') w[0] = 'MOUNT';
  if (w.length > 1 && w[0] === 'ST' && !TYPE[w[1]]) w[0] = 'SAINT';
  if (w.length > 1 && TYPE[w[w.length - 1]]) w[w.length - 1] = TYPE[w[w.length - 1]];
  const k = w.join(' ');
  return alias[k] || k;
}
export const baseName = (key) => key.replace(/ (ST|AVE|RD|PL|TER|CT|DR|LN|PARK|SQ|CIR|HWY|BLVD|PKWY|WAY|ROW|EXT)$/, '');
// "FRANKLIN ST" → "Franklin St"
export const nice = (key) => key.toLowerCase().replace(/\b[a-z]/g, (x) => x.toUpperCase()).replace(/\bMc([a-z])/g, (m, x) => 'Mc' + x.toUpperCase());

// Local projection (meters east and north of a point between the three towns).
const LAT0 = 42.415, LON0 = -71.03, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export const lineLen = (c) => { let s = 0; for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); } return s; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
// The compass word for side L or R of a line looking from its first point to its last.
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
// Which side of a line (first → last point) a point is on, its distance from it and how far along it lies (0..1).
export function sideOfPoint(c, pt) {
  const [px, py] = xy(pt);
  let best = null, run = 0;
  const total = lineLen(c) || 1;
  for (let i = 1; i < c.length; i++) {
    const [x1, y1] = xy(c[i - 1]), [x2, y2] = xy(c[i]), dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy, len = Math.sqrt(l2);
    const t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0, tc = Math.max(0, Math.min(1, t));
    const d = Math.hypot(px - x1 - tc * dx, py - y1 - tc * dy);
    if (!best || d < best.d) best = { d, side: dx * (py - y1) - dy * (px - x1) > 0 ? 'L' : 'R', along: (run + t * len) / total };
    run += len;
  }
  return best;
}
export const flip = (s) => (s === 'L' ? 'R' : 'L');
// Points every `step` meters along a line, leaving out the ends (`trim` of its length at each end).
export function samples(c, step = 8, trim = 0.15) {
  const total = lineLen(c), out = [];
  if (!total) return out;
  const n = Math.max(1, Math.floor(total * (1 - 2 * trim) / step));
  for (let k = 0; k <= n; k++) {
    let want = total * (trim + (1 - 2 * trim) * (n ? k / n : 0.5)), run = 0;
    for (let i = 1; i < c.length; i++) {
      const a = xy(c[i - 1]), b = xy(c[i]), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (run + len >= want || i === c.length - 1) {
        const t = len ? Math.min(1, (want - run) / len) : 0;
        out.push([c[i - 1][0] + t * (c[i][0] - c[i - 1][0]), c[i - 1][1] + t * (c[i][1] - c[i - 1][1])]);
        break;
      }
      run += len;
    }
  }
  return out;
}
// The distance in meters from a point to a line.
export const distTo = (c, pt) => sideOfPoint(c, pt).d;

// An ArcGIS layer, every feature, cached as one JSON file (paged by `oid`).
export async function arcgisLayer({ base, where = '1=1', fields = '*', file, oid = 'OBJECTID', pageSize = 2000, refresh, log = () => {}, ua = {} }) {
  if (!refresh && fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  log(`fetching ${file.split('/').pop()}…`);
  const out = [];
  for (let off = 0; ; off += pageSize) {
    const q = new URLSearchParams({ where, outFields: fields, outSR: '4326', f: 'json', resultOffset: off, resultRecordCount: pageSize, orderByFields: oid });
    const d = await (await fetch(`${base}/query?${q}`, { headers: ua })).json();
    if (d.error) throw new Error(`${file}: ${JSON.stringify(d.error)}`);
    out.push(...d.features);
    if (!d.exceededTransferLimit && d.features.length < pageSize) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  fs.mkdirSync(file.replace(/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out));
  return out;
}
// A web page, cached.
export async function cachedText(url, file, { refresh, ua = {}, log = () => {} } = {}) {
  if (!refresh && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  log(`fetching ${url}…`);
  const r = await fetch(url, { headers: ua, redirect: 'follow' });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  const t = await r.text();
  fs.mkdirSync(file.replace(/[^/]+$/, ''), { recursive: true });
  fs.writeFileSync(file, t);
  return t;
}

const NEAR = 35;   // meters
const distToLine = (c, pt) => sideOfPoint(c, pt).d;
// The town's streets from MassGIS Roads and its address points: the street graph, which side of each block is odd,
// walks between cross streets and the cross streets of each block. `town` is MassGIS's MUNI name ("REVERE").
export function streetNet(roads, points, town, { alias = {}, snap = 15 } = {}) {
  const nid = nodeId;
  const segs = [], byStreet = new Map(), nodeStreets = new Map(), nodeAt = new Map();
  for (const f of roads) {
    const p = f.attributes, c = f.geometry && f.geometry.paths && f.geometry.paths[0];
    if (!c || c.length < 2 || !p.ST_NAME_STD) continue;
    const id = String(p.RCL_UNQ_ID || '').replace(/[{}]/g, '');
    if (!id) continue;
    const s = { id, p, c, key: streetKey(p.ST_NAME_STD, alias), name: '', a: nid(c[0]), b: nid(c[c.length - 1]), len: lineLen(c),
      inL: p.MUNI_L === town, inR: p.MUNI_R === town, cls: String(p.ROAD_CLASS || '') };
    segs.push(s);
    if (!byStreet.has(s.key)) byStreet.set(s.key, []);
    byStreet.get(s.key).push(s);
    for (const [n, pt] of [[s.a, c[0]], [s.b, c[c.length - 1]]]) { if (!nodeStreets.has(n)) nodeStreets.set(n, new Set()); nodeStreets.get(n).add(s.key); nodeAt.set(n, pt); }
  }
  for (const s of segs) s.name = nice(s.key);
  // a schedule's street → MassGIS's: the same key, or the one street with the same name and another type
  const resolve = (key) => {
    if (byStreet.has(key)) return key;
    const hits = [...byStreet.keys()].filter((k) => baseName(k) === baseName(key));
    return hits.length === 1 ? hits[0] : null;
  };
  const apart = (n, m) => { const [x1, y1] = xy(nodeAt.get(n)), [x2, y2] = xy(nodeAt.get(m)); return Math.hypot(x2 - x1, y2 - y1); };
  const adjOf = new Map();
  // one street's graph; ends of two pieces of it within `snap` meters are one corner (`gap`: a longer reach, for a walk
  // that crosses where a street is broken by a rotary or a highway ramp)
  const adjacency = (key, gap = snap) => {
    if (adjOf.has(key + '|' + gap)) return adjOf.get(key + '|' + gap);
    const adj = new Map(), link = (n, m, s, len) => { if (!adj.has(n)) adj.set(n, []); adj.get(n).push([m, s, len]); };
    for (const s of byStreet.get(key) || []) { link(s.a, s.b, s, s.len); link(s.b, s.a, s, s.len); }
    const ends = [...adj.keys()], part = new Map();
    for (const n of ends) {
      if (part.has(n)) continue;
      const stack = [n]; part.set(n, n);
      while (stack.length) for (const [m] of adj.get(stack.pop())) if (!part.has(m)) { part.set(m, n); stack.push(m); }
    }
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      if (part.get(ends[i]) === part.get(ends[j])) continue;
      const d = apart(ends[i], ends[j]);
      if (d <= gap) { link(ends[i], ends[j], null, d); link(ends[j], ends[i], null, d); }
    }
    adjOf.set(key + '|' + gap, adj);
    return adj;
  };
  const degree = (adj, n) => adj.get(n).filter(([, s]) => s).length;
  // the street's loose ends: an end that meets no other street (a dead end, or where it leaves town)
  const looseEnds = (key) => { const adj = adjacency(key); return [...adj.keys()].filter((n) => degree(adj, n) === 1 && nodeStreets.get(n).size === 1); };
  // the street's dead ends: loose ends with no other street within 20 m (a street drawn short of its cross street is not
  // a dead end)
  const deadEnds = (key) => looseEnds(key).filter((n) => { const pt = nodeAt.get(n); return !segs.some((s) => s.key !== key && distToLine(s.c, pt) <= 20); });
  // the ends of the street (any end of degree 1, whatever meets it)
  const streetEnds = (key) => { const adj = adjacency(key); return [...adj.keys()].filter((n) => degree(adj, n) === 1); };
  // where a cross street meets the street: its exact name, else the same name with another type
  function crossNodes(key, cross, crossAlias = {}) {
    const adj = adjacency(key);
    const ck = streetKey(cross, { ...alias, ...crossAlias });
    const exact = [...adj.keys()].filter((n) => nodeStreets.get(n).has(ck));
    if (exact.length) return exact;
    const named = [...adj.keys()].filter((n) => [...nodeStreets.get(n)].some((k) => k !== key && (baseName(k) === baseName(ck) || baseName(k) === ck)));
    if (named.length) return named;
    // no shared corner: the street's corners within NEAR m of the cross street (two lines drawn a few meters apart)
    const lines = byStreet.get(ck) || [...byStreet.keys()].filter((k) => k !== key && baseName(k) === baseName(ck)).flatMap((k) => byStreet.get(k));
    if (!lines || !lines.length) return [];
    return [...adj.keys()].filter((n) => lines.some((s) => distToLine(s.c, nodeAt.get(n)) <= NEAR));
  }
  // the shortest walk along the street from any node of A to any node of B: { len, path: [segments] }
  function walk(key, A, B, gap = snap) {
    const adj = adjacency(key, gap);
    let best = null;
    for (const f of A) {
      const dist = new Map([[f, 0]]), prev = new Map(), queue = [[0, f]];
      while (queue.length) {
        queue.sort((x, y) => x[0] - y[0]);
        const [d, n] = queue.shift();
        if (d > dist.get(n)) continue;
        for (const [m, s, len] of adj.get(n) || []) {
          const nd = d + len;
          if (nd < (dist.get(m) ?? Infinity)) { dist.set(m, nd); prev.set(m, [n, s]); queue.push([nd, m]); }
        }
      }
      for (const t of B) {
        if (t === f || !dist.has(t) || (best && dist.get(t) >= best.len)) continue;
        const path = [];
        for (let n = t; n !== f;) { const [pn, s] = prev.get(n); if (s) path.unshift(s); n = pn; }
        if (path.length) best = { len: dist.get(t), path };
      }
    }
    return best;
  }

  // the odd side of each block: address points of the same street within 45 m (at least 2, and 3 to 1), else MassGIS's
  // range parity, else the next block of the same street (house numbers keep their side along a street)
  const ptsByStreet = new Map(), seenPt = new Set();
  for (const f of points) {
    const a = f.attributes, n = a.ADDRESS_NUMBER;
    if (!(n > 0) || !f.geometry) continue;
    const key = streetKey(a.STREET_NAME, alias), id = key + '|' + n + '|' + f.geometry.x.toFixed(5) + ',' + f.geometry.y.toFixed(5);
    if (seenPt.has(id)) continue;                                          // one point per address and place (units share one)
    seenPt.add(id);
    if (!ptsByStreet.has(key)) ptsByStreet.set(key, []);
    ptsByStreet.get(key).push({ n, pt: [f.geometry.x, f.geometry.y] });
  }
  const rangeOdd = (p) => (p.PARITY_L === 'O' && p.PARITY_R !== 'O' ? 'L' : p.PARITY_R === 'O' && p.PARITY_L !== 'O' ? 'R' : null);
  const oddCheck = { fromPoints: 0, fromRanges: 0, fromNeighbors: 0, unknown: 0, pointsAgreeWithRanges: 0, pointsDisagreeWithRanges: 0, disagreeExamples: [] };
  const oddOf = new Map();
  for (const s of segs) {
    let l = 0, r = 0;
    for (const { n, pt } of ptsByStreet.get(s.key) || []) {
      const h = sideOfPoint(s.c, pt);
      if (!h || h.d > 45 || h.along < -0.05 || h.along > 1.05) continue;
      if ((n % 2 === 1) === (h.side === 'L')) l++; else r++;
    }
    const byPts = l >= 2 && l >= 3 * r ? 'L' : r >= 2 && r >= 3 * l ? 'R' : null, byRange = rangeOdd(s.p);
    if (byPts && byRange) {
      if (byPts === byRange) oddCheck.pointsAgreeWithRanges++;
      else { oddCheck.pointsDisagreeWithRanges++; if (oddCheck.disagreeExamples.length < 5) oddCheck.disagreeExamples.push({ id: s.id, street: s.name, points: { oddLeft: l, oddRight: r } }); }
    }
    const odd = byPts || byRange;
    byPts ? oddCheck.fromPoints++ : byRange ? oddCheck.fromRanges++ : 0;
    if (odd) oddOf.set(s.id, odd);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const s of segs) {
      if (oddOf.has(s.id)) continue;
      for (const t of byStreet.get(s.key)) {
        if (t === s || !oddOf.has(t.id)) continue;
        const same = s.a === t.b || s.b === t.a, opposite = s.a === t.a || s.b === t.b;
        if (!same && !opposite) continue;
        oddOf.set(s.id, same ? oddOf.get(t.id) : flip(oddOf.get(t.id)));
        oddCheck.fromNeighbors++;
        changed = true;
        break;
      }
    }
  }
  oddCheck.unknown = segs.filter((s) => !oddOf.has(s.id)).length;

  // the cross streets of a block: the other street at each end, walking on past ends that meet none
  const limitsOf = (s) => {
    const at = (n, from) => {
      for (let hop = 0, cur = n, prev = from; hop < 12; hop++) {
        const all = [...nodeStreets.get(cur)].filter((k) => k !== s.key), named = all.filter((k) => !/^(ROUTE|RAMP) /.test(k));   // "Route 99" only when nothing else meets
        const other = (named.length ? named : all).map(nice).sort()[0];
        if (other) return other;
        const next = (adjacency(s.key).get(cur) || []).find(([m, sg]) => sg && m !== prev);
        if (!next) return '';
        [prev, cur] = [cur, next[0]];
      }
      return '';
    };
    const a = at(s.a, s.b), b = at(s.b, s.a);
    return a && b && a !== b ? `${a} - ${b}` : a || b;
  };

  return { segs, byStreet, nodeStreets, nodeAt, resolve, adjacency, looseEnds, deadEnds, streetEnds, crossNodes, walk, oddOf, oddCheck, limitsOf,
    addressPlaces: seenPt.size, ptsByStreet };
}

// A stretch "X TO Y" (the schedules' words for its ends) → the blocks of `key` between them. Ends that are not streets:
// a town line ("MEDFORD LINE") walks to where the street leaves town (`lineNodes`: the end points of the same street's
// segments in the next town), the street's end ("DEAD END", "END", "CUL-DE-SAC") to the nearest dead end (else loose
// end, else end) that is not a town line. When several ends qualify, the shortest walk wins.
const LOOSE = /(\bLINE$|DEAD ?END|^END$|\bEND$|CUL.?DE.?SAC)/i;
export const BRIDGE = 150;   // meters: a stretch may cross a break in its street this long (Bellvale St at Route 60)
export function stretchBlocks(net, key, from, to, crossAlias = {}, lineNodes = null) {
  const kind = (x) => (/\bLINE$/i.test(String(x).trim()) ? 'line' : LOOSE.test(String(x).trim()) ? 'end' : null);
  const notLine = (l) => (lineNodes ? l.filter((n) => !lineNodes.has(n)) : l);
  const nodes = (x) => {
    const k = kind(x);
    if (!k) return net.crossNodes(key, x, crossAlias);
    if (k === 'line' && lineNodes) { const l = net.streetEnds(key).filter((n) => lineNodes.has(n)); if (l.length) return l; }
    for (const l of [net.deadEnds(key), net.looseEnds(key), net.streetEnds(key)]) if (notLine(l).length) return notLine(l);
    return [];
  };
  const A = nodes(from), B = nodes(to);
  if (!A.length) return { skip: `cross street "${from}" not found on the street` };
  if (!B.length) return { skip: `cross street "${to}" not found on the street` };
  const w = net.walk(key, A, B), b = w ? null : net.walk(key, A, B, BRIDGE);
  if (!w && !b) return { skip: `no walk from "${from}" to "${to}"` };
  return { path: (w || b).path, bridged: !w };
}
// A node's id in streetNet (an end point, to 6 decimals)
export const nodeId = ([lo, la]) => lo.toFixed(6) + ',' + la.toFixed(6);

// The block rows: segments.json `b` from blocks Map(segment id → { s, sides: Map(side → [rules]) }).
export function blockRows(net, blocks) {
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const out = [];
  for (const { s, sides } of blocks.values()) {
    const d = [...sides.entries()].filter(([, rules]) => rules.length).sort().map(([side, rules]) => [side, compass(s.c, side),
      dedupe(rules).sort((x, y) => x[0] - y[0] || x[3] - y[3] || hourOf(x[1]) - hourOf(y[1]))]);
    if (!d.length) continue;
    const nums = ['L_FROM', 'L_TO', 'R_FROM', 'R_TO'].map((k) => parseInt(s.p[k], 10)).filter((v) => v > 0);
    const odd = net.oddOf.get(s.id);
    out.push({ c: s.id, s: s.name, l: net.limitsOf(s) || s.name, ...(nums.length ? { n: [Math.min(...nums), Math.max(...nums)] } : {}), ...(odd ? { o: odd } : {}),
      g: s.c.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out.sort((x, y) => x.s.localeCompare(y.s) || x.c.localeCompare(y.c));
  return out;
}
const hourOf = (v) => (typeof v === 'number' ? v : +String(v).split(':')[0] + +String(v).split(':')[1] / 60);
function dedupe(rules) {
  const seen = new Map();
  for (const r of rules) seen.set(JSON.stringify(r), r);
  return [...seen.values()];
}
// The weeks mask of the Nth weekdays: weeksMask(1, 3) = 5
export const weeksMask = (...n) => n.reduce((m, k) => m | (1 << (k - 1)), 0);
export const monthsMask = (from, to) => { let m = 0; for (let k = from; k <= to; k++) m |= 1 << (k - 1); return m; };
// The data's box, for city.json bounds
export function boundsOf(rows) {
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const bb = rows.flatMap((b) => b.g).reduce((b, [lo, la]) => [Math.min(b[0], la), Math.min(b[1], lo), Math.max(b[2], la), Math.max(b[3], lo)], [90, 180, -90, -180]);
  return [[r4(bb[0]), r4(bb[1])], [r4(bb[2]), r4(bb[3])]];
}
// HTML → lines of text
export function htmlText(html) {
  return String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&mdash;|&#8212;/g, '—').replace(/&ndash;|&#8211;/g, '–').replace(/&[a-z]+;/g, ' ')
    .split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// =================================================================================================================
// Revere
// =================================================================================================================

export const SWEEP_LAYER = 'https://gis.revere.org/arcgis/rest/services/Street_Sweeping/MapServer/1';
export const PARKING_CLERK = 'https://www.revere.org/departments/parking-clerk';
export const SWEEPING_PAGE = 'https://www.revere.org/street-sweeping';
export const ORDINANCE_TABLE = 'https://ecode360.com/45388062';      // 10.99.210 Schedule XXI (in chapter 10.99)
export const ORDINANCE_TOW = 'https://ecode360.com/45387824';        // 10.32.240 street sweeping, tow
export const ORDINANCE_FINES = 'https://ecode360.com/45388021';      // 10.99.010 Schedule I, group D $50
export const RECOLLECT = 'https://api.recollect.net/api';

export const MONTHS = monthsMask(4, 12), TOW = 2;                      // April 1 to December 31 (4088); towable
// Streets the ordinance gives no hours for: the posted signs (all 8 AM to 2 PM, STREET_VIEW) and Nahant Ave's window.
export const UNPOSTED_HOURS = [8, 14];
// The posted signs read in Google Street View (by hand, not part of the build): Agawam St (2025-06, read 2026-11-30), then
// 16 blocks spread across the city read 2026-12-01 (~/Documents/curb-revere-streetview/: blocks.json, results.json, crops/).
// A sign was read on 9 of them, every one "8 AM - 2 PM" (imagery 2019 to 2026); 3 more had a sweeping sign too far or too
// oblique to read, 4 none (a new subdivision, a frontage road, two commercial blocks). Day, week and side agree with the map
// on 8 of the 9; Winthrop Ave (Crescent Ave to Pearl Ave) is posted "4th Tuesday" on its west side, where the map has 3rd and
// 4th on both.
export const STREET_VIEW = {
  read: '2026-12-01', blocks: 16, signsRead: 9, unreadable: 3, noSign: 4, hours: '8 AM - 2 PM on every sign read (10 streets with Agawam St)',
  streets: ['Agawam St', 'Haskell Ave', 'Winthrop Ave', 'Bosson St', 'Taft St', 'Dana St', 'Cataldo Dr', 'Vera St', 'Amelia Pl', 'Washburn Ave'],
  dayWeekSideAgree: 8, differs: 'Winthrop Ave (Crescent Ave - Pearl Ave), west side: "4th TUESDAY"; the map has 3rd and 4th Tuesday on both sides',
  alsoSeen: 'Two newer signs carry a resident permit plate ("Sticker required, Residential parking only, 12 AM - 6 AM, Holidays excluded"): the holiday line is the permit\'s, not the sweep\'s. Vera St\'s 2019 sign read "April 1 to Nov 30" (replaced by Apr 1st - Dec 31st by 2024). The other side of Haskell Ave and Bosson St is posted "No parking this side".',
};

// The layer's and the ordinance's spellings → MassGIS's.
export const ALIAS = { 'HITCHBORN ST': 'HICHBORN ST', 'BROAD SOUND AVE': 'BROADSOUND AVE', 'BAYVIEW ST': 'BAY VIEW ST',
  'CECELIAN AVE': 'CECILIAN AVE', 'ABBRUZZI ST': 'ABRUZZI ST', 'GORDEN RD': 'GORDON RD', 'GENESSEE ST': 'GENESEE ST', 'EMMANUEL ST': 'EMANUEL ST',
  'EMMETT TER': 'EMMET TER', 'ELMWOOD PL': 'ELWOOD PL', 'SEA VIEW AVE': 'SEAVIEW AVE', 'GAROFOLO WAY': 'GAROFALO ST', 'WASHINGTON SQUARE': 'WASHINGTON SQ',
  'FITZHENRY SQUARE': 'FITZHENRY SQ', 'STREET MARYS WAY': 'SAINT MARYS WAY', 'HYDE PL': 'HYDE STREET PL',
  'T CARROLL WAY': 'THOMAS F CARROLL WAY', 'CARROLL WAY': 'THOMAS F CARROLL WAY', 'MICHAEL DELLARUSSO WAY': 'MICHAEL DELLA RUSSO WAY',
  'ALGER AVE': 'ALGER RD', 'WHITIN AVENUE EXT': 'WHITIN AVE', 'SOUTH GENESSEE ST': 'SOUTH GENESEE ST' };

const DOW = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, THUR: 4, FRI: 5, SAT: 6, SUNDAY: 0, MONDAY: 1, TUESDAY: 2, WEDNESDAY: 3, THURSDAY: 4, FRIDAY: 5, SATURDAY: 6 };
const DAYS_RE = /\b(Mon|Tue|Wed|Thu|Thur|Fri|Sat|Sun)(?:day|sday|nesday|rsday|urday)?\b\.?/gi;
export const daysIn = (s) => [...String(s || '').matchAll(DAYS_RE)].map((m) => DOW[m[1].toUpperCase()]);
// "5:00 a.m.—6:30 a.m." / "5 -8AM" / "7 – 8AM" / "8:00 a.m.—2:00 p.m." → [from, to]
export function parseWindow(s) {
  const m = /(\d{1,2})(?::(\d\d))?\s*([ap])?\.?\s*m?\.?\s*[-–—]\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?\s*m\.?/i.exec(String(s || ''));
  if (!m) return null;
  const h = (hh, mm, ap) => { const v = (+hh % 12) + (/p/i.test(ap) ? 12 : 0); return mm && +mm ? `${v}:${mm}` : v; };
  return [h(m[1], m[2], m[3] || m[6]), h(m[4], m[5], m[6])];
}

// One row of the ordinance's table (Street | Side | From | To | Schedule) → its days, weeks, side, hours and notes.
// Week pairs keep both weeks (the side split happens in sideRules). Returns null for "cannot sweep" rows.
export function parseTableRow([street, side, from, to, schedule]) {
  const sch = String(schedule || '').trim();
  if (/cannot sweep|won't fit|don't/i.test(sch)) return null;
  const pair = /(1st and 2nd|3rd and 4th|2nd and 4th)\s+(Mon|Tue|Wed|Thur|Thu|Fri)\b/i.exec(sch);
  // "Every Mon., Wed. and Fri., 5:00 a.m.—8:00 a.m.": the days before the hours (and before a week pair)
  const every = /\bEvery\b([^0-9]*)/i.exec(sch);
  const out = { street, side: (side || '').toLowerCase() || null, from: from || null, to: to || null, rules: [], notes: sch };
  // hours belong to the days written before them: "Every Mon., 7:00 a.m.—8:00 a.m., 3rd and 4th Tue." gives Monday its
  // hours and the Tuesdays none
  const before = pair ? sch.slice(0, pair.index) : sch, after = pair ? sch.slice(pair.index) : '';
  if (every) for (const d of daysIn(every[1].replace(/\b(1st|2nd|3rd|4th)\b[\s\S]*$/i, ''))) out.rules.push({ dow: d, weeks: 31, hours: parseWindow(before) });
  if (pair) out.rules.push({ dow: DOW[pair[2].toUpperCase()], weeks: pair[1] === '1st and 2nd' ? 3 : pair[1] === '3rd and 4th' ? 12 : 10, hours: parseWindow(after) });
  if (!every && !pair) for (const d of daysIn(sch)) out.rules.push({ dow: d, weeks: 31, hours: parseWindow(sch) });   // "Thur., 8:00 a.m.—2:00 p.m." (Nahant Ave)
  out.tow = !/no tow/i.test(sch);
  return out;
}

// The table's rows (from the Parking Clerk's page), read out of the HTML table that has the Schedule column.
export function parseClerkTable(html) {
  const tables = String(html).match(/<table[\s\S]*?<\/table>/gi) || [];
  for (const tb of tables) {
    const rows = (tb.match(/<tr[\s\S]*?<\/tr>/gi) || []).map((r) => (r.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || [])
      .map((c) => htmlText(c).join(' ')));
    if (!rows.length || rows[0].join('|') !== 'Street|Side|From|To|Schedule') continue;
    return rows.slice(1).map((r) => (r.length === 5 ? r : r.length === 4 ? [r[0], r[1], r[2], '', r[3]] : null)).filter(Boolean);
  }
  throw new Error("Revere: the Parking Clerk's page has no Street | Side | From | To | Schedule table (the page changed)");
}

// One layer row (sweepday, sweepfreq, notes) → [{ dow, weeks, side: 'even'|'odd'|'both'|'split', hours, tow }].
// "split" is a week pair whose first week is the even side and second the odd side (the ordinance's rule).
export function parseLayerRow(day, freq, notes) {
  const f = String(freq || '').trim(), n = String(notes || '').trim();
  if (!day || day === 'None' || !f || f === 'None') return [];
  const tow = !/no tow/i.test(n);
  const pair = { '1st & 2nd': 3, '3rd & 4th': 12, '2nd & 4th': 10 }[f];
  if (pair) return daysIn(day).map((dow) => ({ dow, weeks: pair, side: /both sides/i.test(n) ? 'both' : 'split', hours: null, tow }));
  if (f !== 'Every') return null;
  // "Every Monday, Wednesday and Friday EVEN side 5 -8AM, Every Tuesday and Thursday ODD side from 5 – 8AM"
  const clauses = n.split(/,\s*(?=Every\b)/i).filter((c) => daysIn(c).length);
  const out = [];
  if (clauses.length) {
    for (const c of clauses) {
      const side = /\beven\b/i.test(c) ? 'even' : /\bodd\b/i.test(c) ? 'odd' : 'both';
      const hrs = /(\d{1,2})\s*[-–]\s*(\d{1,2})\s*AM/i.exec(c);
      for (const dow of daysIn(c)) out.push({ dow, weeks: 31, side, hours: hrs ? [+hrs[1], +hrs[2]] : null, tow });
    }
  } else for (const dow of daysIn(day)) out.push({ dow, weeks: 31, side: 'both', hours: null, tow });
  return out;
}

// The ordinance's rows for a street the map lacks → rules in parseLayerRow's shape, when every row covers the whole
// street; null otherwise. A week pair with no side is the ordinance's even-first, odd-second split.
export function tableOnlyRules(rows) {
  if (!rows || !rows.length || rows.some((t) => t.from || t.to)) return null;
  const out = [];
  for (const t of rows) for (const r of t.rules) {
    const side = t.side === 'even' || t.side === 'odd' ? t.side : r.weeks === 31 || t.side === 'both' ? 'both' : 'split';
    out.push({ dow: r.dow, weeks: r.weeks, side, hours: r.hours || null, tow: t.tow });
  }
  return out.length ? out : null;
}

// A parsed layer rule → [side ('odd'|'even'), rule] pairs. Hours: the layer's own (`hours`), overridden by the
// ordinance's for that street, side and day (`tableHours`), else UNPOSTED_HOURS.
export function sideRules(r, tableHours = null, months = MONTHS) {
  const [from, to] = tableHours || r.hours || UNPOSTED_HOURS;
  const flags = r.tow ? TOW : 0;
  if (r.side === 'split') {
    const first = r.weeks & -r.weeks, second = r.weeks & ~first;
    return [['even', [r.dow, from, to, first, months, flags]], ['odd', [r.dow, from, to, second, months, flags]]];
  }
  const sides = r.side === 'both' ? ['odd', 'even'] : [r.side];
  return sides.map((s) => [s, [r.dow, from, to, r.weeks, months, flags]]);
}

async function main() {
  const ROOT = fileURLToPath(new URL('../../', import.meta.url));
  const OUT = ROOT + 'data/revere/', CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/revere/';
  const REFRESH = process.argv.includes('--refresh'), SPOT = process.argv.includes('--spot-check');
  const log = (...a) => console.error('[revere]', ...a);
  const UA = { 'User-Agent': 'curb-revere-build (+https://curb.guide)' };
  fs.mkdirSync(CACHE, { recursive: true });

  // 1. inputs
  const layer = await arcgisLayer({ base: SWEEP_LAYER, file: CACHE + 'street-cleaning.json', oid: 'objectid', pageSize: 1000, refresh: REFRESH, log, ua: UA,
    fields: 'objectid,street_nam,streetname,sweepday,sweepfreq,notes,last_edited_date' });   // no editor names
  if (layer.length < 1500 || !('sweepfreq' in layer[0].attributes)) throw new Error(`Revere layer: ${layer.length} rows or no sweepfreq (the layer changed)`);
  const clerkHtml = await cachedText(PARKING_CLERK, CACHE + 'parking-clerk.html', { refresh: REFRESH, ua: UA, log });
  const table = parseClerkTable(clerkHtml);
  if (table.length < 400) throw new Error(`Revere table: ${table.length} rows (the page changed)`);
  const pageText = htmlText(clerkHtml).join(' ');
  if (!/April 1st to December 31st/i.test(pageText)) throw new Error("Revere: the Parking Clerk's page no longer says April 1st to December 31st (season changed?)");
  const roads = await arcgisLayer({ base: ROADS, where: "MUNI_L='REVERE' OR MUNI_R='REVERE'", file: CACHE + 'massgis-roads.json', refresh: REFRESH, log, ua: UA });
  const points = await arcgisLayer({ base: POINTS, where: "GEOGRAPHIC_TOWN='REVERE'", fields: POINT_FIELDS, file: CACHE + 'massgis-address-points.json', refresh: REFRESH, log, ua: UA });
  log(`${layer.length} sweeping lines, ${table.length} ordinance rows, ${roads.length} MassGIS road segments, ${points.length} address points`);

  const net = streetNet(roads, points, 'REVERE', { alias: ALIAS });

  // 2. the ordinance's hours and "Both" sides, by street (and side and day)
  // A source's street → MassGIS's: never onto another street that source also names (Carleton Ave is not Carleton St)
  const keyIn = (names) => {
    const raw = new Set(names.map((n) => streetKey(n, ALIAS)));
    return (n) => { const k = streetKey(n, ALIAS), r = net.byStreet.has(k) ? k : net.resolve(k); return r && (r === k || !raw.has(r)) ? r : k; };
  };
  const tableKey = keyIn(table.map((r) => r[0]));
  const tableBy = new Map();
  for (const row of table) {
    const t = parseTableRow(row);
    if (!t) continue;
    const key = tableKey(row[0]);
    if (!tableBy.has(key)) tableBy.set(key, []);
    tableBy.get(key).push(t);
  }
  const hoursFor = (key, side, dow, weeks) => {
    for (const t of tableBy.get(key) || []) {
      if (t.side && t.side !== 'both' && t.side !== side) continue;
      const r = t.rules.find((x) => x.dow === dow && x.hours && (x.weeks === 31) === (weeks === 31));
      if (r) return r.hours;
    }
    return null;
  };
  const bothOnTable = (key) => (tableBy.get(key) || []).some((t) => t.side === 'both');

  // 3. layer rows → rules, by layer line
  const lines = [], unread = [], noSchedule = {};
  const layerKey = keyIn(layer.map((f) => f.attributes.streetname || f.attributes.street_nam || ''));
  for (const f of layer) {
    const a = f.attributes, c = f.geometry && f.geometry.paths && f.geometry.paths[0];
    if (!c || c.length < 2) continue;
    const key = layerKey(a.streetname || a.street_nam || '');
    const parsed = parseLayerRow(a.sweepday, a.sweepfreq, a.notes);
    if (parsed === null) { unread.push({ id: a.objectid, street: a.streetname, day: a.sweepday, freq: a.sweepfreq, notes: a.notes }); continue; }
    if (!parsed.length) { const why = String(a.notes || '').trim() || 'no schedule'; noSchedule[why] = (noSchedule[why] || 0) + 1; }
    lines.push({ id: a.objectid, key, c, parsed, notes: String(a.notes || '').trim(), day: a.sweepday, freq: a.sweepfreq });
  }
  const linesBy = new Map();
  for (const l of lines) { if (!linesBy.has(l.key)) linesBy.set(l.key, []); linesBy.get(l.key).push(l); }

  // 4. MassGIS blocks ← the layer line of the same street under most of the block (samples within 20 m)
  const blocks = new Map();
  const unmatched = { noLayerStreet: new Set(), noLayerLineNear: 0 }, matchStats = { blocks: 0, split: 0, scheduleless: 0 };
  const hoursUsed = { table: 0, layer: 0, unposted: 0 };
  let sidesUnknown = 0, notInRevere = 0;
  const usedLines = new Set(), fromTableOnly = new Set(), undecided = [];
  // the map's lines of a set under most of a block (samples within `maxD` m): { line, share } or null
  const under = (s, cands, maxD) => {
    const votes = new Map(), pts = samples(s.c);
    for (const pt of pts) {
      let best = null;
      for (const l of cands) { const d = distTo(l.c, pt); if (d <= maxD && (!best || d < best.d)) best = { l, d }; }
      if (best) votes.set(best.l, (votes.get(best.l) || 0) + 1);
    }
    if (!votes.size) return null;
    const ranked = [...votes.entries()].sort((x, y) => y[1] - x[1]);
    return { line: ranked[0][0], share: ranked[0][1] / pts.length, voters: [...votes.keys()],
      split: ranked.length > 1 && JSON.stringify(ranked[1][0].parsed) !== JSON.stringify(ranked[0][0].parsed) };
  };
  for (const s of net.segs) {
    if (!s.inL && !s.inR) continue;
    const cands = linesBy.get(s.key);
    let parsed;
    if (!cands) {
      // a street the map lacks but the ordinance lists (whole street, no stretch): the ordinance's rule
      parsed = tableOnlyRules(tableBy.get(s.key));
      if (!parsed) { unmatched.noLayerStreet.add(s.name); undecided.push(s); continue; }
      fromTableOnly.add(s.name);
    } else {
      const u = under(s, cands, 20);
      if (!u) { unmatched.noLayerLineNear++; undecided.push(s); continue; }
      for (const l of u.voters) usedLines.add(l);
      if (u.split) matchStats.split++;
      matchStats.blocks++;
      if (!u.line.parsed.length) { matchStats.scheduleless++; continue; }
      parsed = u.line.parsed;
    }
    place(s, parsed);
  }
  // A block no line of its own name covers, under a map line with a schedule that no block of its own name took (the
  // map's 2013 names: Walnut Street Ext is MassGIS's Concord St, South Genessee St its South Genesee St): that line,
  // when it lies within 10 m of at least 70% of the block.
  const renamed = [];
  const orphans = lines.filter((l) => l.parsed.length && !usedLines.has(l));
  const MAIN_ROAD = /^(ROUTE|RAMP) |\b(HWY|PKWY|EXPRESSWAY|CIR)$|^LYNNWAY$/;   // numbered routes, ramps, parkways, rotaries
  for (const s of undecided) {
    if (MAIN_ROAD.test(s.key)) continue;
    const u = under(s, orphans, 10);
    if (!u || u.share < 0.7) continue;
    renamed.push({ block: s.name, map: nice(u.line.key) });
    usedLines.add(u.line);
    place(s, u.line.parsed);
  }
  function place(s, parsed) {
    const odd = net.oddOf.get(s.id);
    const both = bothOnTable(s.key);
    if (!odd && parsed.some((r) => r.side !== 'both')) sidesUnknown++;
    for (const r0 of parsed) {
      // a block whose odd side is unknown: both sides get every sweep of the street (the safe reading)
      const r = (both && r0.side === 'split') || !odd ? { ...r0, side: 'both' } : r0;
      for (const [cls, rule] of sideRules(r)) {
        const th = hoursFor(s.key, cls, r.dow, r.weeks);
        if (th) { rule[1] = th[0]; rule[2] = th[1]; hoursUsed.table++; } else if (r.hours) hoursUsed.layer++; else hoursUsed.unposted++;
        const side = !odd ? (cls === 'odd' ? 'L' : 'R') : cls === 'odd' ? odd : flip(odd);
        if (!(side === 'L' ? s.inL : s.inR)) { notInRevere++; continue; }
        if (!blocks.has(s.id)) blocks.set(s.id, { s, sides: new Map() });
        const m = blocks.get(s.id).sides;
        if (!m.has(side)) m.set(side, []);
        m.get(side).push(rule);
      }
    }
  }

  const out = blockRows(net, blocks);
  const sideCount = out.reduce((n, b) => n + b.d.length, 0), ruleCount = out.reduce((n, b) => n + b.d.reduce((m, x) => m + x[2].length, 0), 0);
  log(`${out.length} blocks, ${sideCount} sides, ${ruleCount} rules; ${sidesUnknown} blocks with no odd side, ${notInRevere} sides outside Revere`);
  // map lines with a schedule that no MassGIS block took (a street MassGIS names otherwise, or no centerline there)
  const unplaced = {};
  for (const l of lines) if (l.parsed.length && !usedLines.has(l)) unplaced[nice(l.key)] = (unplaced[nice(l.key)] || 0) + 1;

  // 5. cross check: the City's map against its ordinance, street by street (single-schedule streets)
  const crossCheck = { streets: 0, agree: 0, differ: [], tableOnly: [], layerOnly: [] };
  const layerSet = new Map();
  for (const l of lines) {
    if (!layerSet.has(l.key)) layerSet.set(l.key, new Set());
    for (const r of l.parsed) layerSet.get(l.key).add(`${r.dow}|${r.weeks}`);
  }
  for (const [key, rows] of tableBy) {
    if (rows.some((t) => t.from)) continue;                                  // stretches: placed by the map, not checked here
    const want = new Set(rows.flatMap((t) => t.rules.map((r) => `${r.dow}|${r.weeks}`)));
    const got = layerSet.get(key);
    if (!got) { crossCheck.tableOnly.push(nice(key)); continue; }
    crossCheck.streets++;
    if ([...want].every((k) => got.has(k)) && [...got].every((k) => want.has(k))) crossCheck.agree++;
    else crossCheck.differ.push({ street: nice(key), ordinance: [...want].map(dayWords), map: [...got].map(dayWords) });
  }
  for (const [key, set] of layerSet) if (set.size && !tableBy.has(key)) crossCheck.layerOnly.push(nice(key));

  // 6. spot check: the City's reminder tool (ReCollect) at a few addresses, cached; --spot-check asks it again
  const spot = await spotCheck({ CACHE, SPOT, UA, log, net, out, points });

  // 7. write
  const today = new Date().toISOString().slice(0, 10);
  const sources = [
    { name: 'Street Cleaning (Revere GIS, Street_Sweeping map)', url: SWEEP_LAYER, license: 'City of Revere public map service (no license stated)', fetched: today },
    { name: 'Street sweeping schedule, Office of the Parking Clerk (Revised Ordinances 10.99.210, Schedule XXI)', url: PARKING_CLERK, license: 'City of Revere public web page and ordinance (no license stated)', fetched: today },
    { name: 'MassGIS Roads (NG911 road centerlines)', url: ROADS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
    { name: 'MassGIS Master Address Points', url: POINTS.replace(/\/0$/, ''), license: MASSGIS_LICENSE, fetched: today },
  ];
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({ _meta: { city: 'revere', time_zone: 'America/New_York', generated: new Date().toISOString(), sources,
    blocks: out.length, sides: sideCount, format: 'b[] = {c: MassGIS road centerline id (RCL_UNQ_ID), s: street, l: cross streets, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centerline [[lng,lat]], d: [[side L|R, compass label, rules]]}; rule = [jsDow, fromH, toH, weeksMask (bit i = week i+1), monthsMask (bit m-1), flags (2 = towable)]' }, b: out }));
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({
    id: 'revere', name: 'Revere', region: 'Massachusetts', tz: 'America/New_York',
    center: [42.4085, -71.0120], zoom: 15, bounds: boundsOf(out),
    holidays: {}, holidaysSource: null, holidayRule: 'all',
    fine: '$50', tow: 'yes', fineSource: ORDINANCE_FINES,
    agency: 'Revere Department of Public Works', scheduleUrl: SWEEPING_PAGE,
    sources,
    words: {
      rule: 'Most streets are swept on two days a month, the even side on the first and the odd side on the second; main streets are swept every week, some early in the morning.',
      afterpass: 'April 1 to December 31. $50 ticket, and the car can be towed. The City names no sweeping holidays, so a sweep on a holiday still shows.',
      dataNotes: "Days come from the City's street sweeping map, placed on MassGIS street centerlines; MassGIS address points tell which side of each block is even. Sides and the main streets' hours follow the City's ordinance (Schedule XXI). Most streets have no hours in any City source: they show 8 AM to 2 PM, the hours on every posted sign read so far (10 streets, Google Street View), so check the sign on your block.",
    },
  }, null, 1));
  const kinds = {};
  for (const b of out) for (const [, , rules] of b.d) for (const r of rules) { const k = `${r[3] === 31 ? 'weekly' : 'monthly'} ${r[1]}-${r[2]}`; kinds[k] = (kinds[k] || 0) + 1; }
  fs.writeFileSync(OUT + 'report.json', JSON.stringify({
    generated: new Date().toISOString(),
    inputs: { layerLines: layer.length, ordinanceRows: table.length, massgisRoadSegments: roads.length, addressPoints: points.length, uniqueAddressPlaces: net.addressPlaces,
      layerSchedules: Object.fromEntries(Object.entries(lines.reduce((m, l) => { const k = l.parsed.length ? `${l.day} / ${l.freq}` : 'none'; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((x, y) => y[1] - x[1])) },
    output: { blocks: out.length, sides: sideCount, rules: ruleCount, rulesByKind: kinds, sizeBytes: fs.statSync(OUT + 'segments.json').size,
      blocksMatchedToTheMap: matchStats.blocks, blocksWhereTheMapSplits: matchStats.split, blocksTheMapGivesNoSchedule: matchStats.scheduleless,
      blocksWithNoOddSideGivenEverySweepOnBothSides: sidesUnknown, sidesOutsideRevere: notInRevere, hoursFrom: hoursUsed },
    left: {
      what: "Lines the City's map gives no schedule (not swept by the City, or unknown), by its note",
      byNote: Object.fromEntries(Object.entries(noSchedule).sort((x, y) => y[1] - x[1])),
      unreadRows: unread,
      streetsNotOnTheMap: [...unmatched.noLayerStreet].sort(),
      blocksWithNoMapLineNear: unmatched.noLayerLineNear,
      mapLinesWithAScheduleOnNoBlock: unplaced,
    },
    renamed: { what: "Blocks no map line of their own name covers, placed from the map line under them (the map's names are MassDOT's of 2013; MassGIS has renamed some streets since).", blocks: renamed },
    fromTheOrdinanceOnly: { what: "Streets the City's map lacks but the ordinance lists for the whole street: placed from the ordinance's row.", streets: [...fromTableOnly].sort() },
    season: "April 1 to December 31 (months mask 4088): the Parking Clerk's page (\"Street sweeping in effect from April 1st to December 31st\") and the sign on Agawam St (\"Apr 1st - Dec 31st\").",
    sides: { rule: 'Ordinance 10.99.210 (Schedule XXI): "Unless otherwise noted, even side of street is done during first assigned week. Odd side of street is done during second assigned week." Weekly streets: the map\'s note names the side for each day (Broadway, Shirley Ave, Bennington St, State Rd, Winthrop Ave, Adams St, Constitution Ave, Cooledge St, Raymond Rd); otherwise both sides. A street the ordinance marks "Both" (Park Ave) has both sides on both of its days.',
      reminderTool: "The City's reminder tool (ReCollect) lists a street's two days with no side (\"Your neighborhood is scheduled for sweeping\"); the map follows the ordinance, which a posted sign confirms (Agawam St, odd side: \"4th Wednesday\").",
      oddSide: { ...net.oddCheck, method: 'Address points of the same street within 45 m of a block, by side: odd decided when at least 2 points and 3 to 1 agree; else MassGIS PARITY_L/PARITY_R; else the next block of the same street.' } },
    hours: { posted: 'From the ordinance for Broadway (5 to 6:30 AM), Shirley Ave and Revere St (5 to 8 AM), Bennington St, State Rd and Winthrop Ave (Monday and Friday 7 to 8 AM) and Nahant Ave (8 AM to 2 PM). Revere St: the map\'s note says 6 to 8 AM, the ordinance 5 to 8 AM (the map uses 5).',
      unposted: `Every other street: ${UNPOSTED_HOURS[0]} to ${UNPOSTED_HOURS[1]} (8 AM to 2 PM), from the posted signs: no City page, the map, the ordinance or the DPW schedule of October 2024 gives their hours, and every sign read in Street View says 8 AM to 2 PM (10 streets, signCheck). The same window the ordinance gives Nahant Ave.`,
      dpwSchedule2024: 'The DPW "Street Sweeping Schedule" (updated 2024-10-23, linked from the Public Works page) gives hours only on four main streets: Revere St both sides every Thursday 6 to 8 AM, Shirley Ave 5 to 8 AM, State Rd and Winthrop Ave (Donnley Sq to Crescent Ave) 7 to 8 AM. Revere St stays 5 to 8 AM, the earlier start, until a sign is read.',
      checkedWithoutHours: "revere.org/street-sweeping, the Public Works and Parking Clerk pages, the 311 answer on street sweeping, the City's news posts, and the reminder tool (ReCollect: \"Your neighborhood is scheduled for sweeping.\", a day with no time), 2026-12-01." },
    tow: 'Ordinance 10.32.240: parking on a street on its Schedule XXI day is unlawful and the car "shall be removed or towed away". Hichborn St from the Parkway to Lee Burbank Hwy is "(no tow)": its rules have no tow flag.',
    fine: 'Ordinance 10.99.010 Schedule I, group D, $50: "Parking to obstruct street sweeping or catch basin cleaning".',
    holidays: { rule: 'none', note: "No City page or ordinance names a holiday without sweeping, and the City's reminder tool lists sweeps on Patriots' Day, Memorial Day, Labor Day, Indigenous Peoples' Day, Veterans Day and Thanksgiving 2026 (addresses on Broadway, Allston St and Arnold St). So the map shows sweeps on holidays (the safe reading)." },
    crossCheck: { what: "The City's map against its ordinance (the Parking Clerk's table), street by street, for streets with one schedule and no stretch: the same days and weeks.", ...crossCheck,
      parkAve: 'Park Ave: the ordinance (2019) says both sides every Tuesday; the map and the DPW schedule of October 2024 say 2nd and 4th Tuesday, both sides. The map wins (newer).' },
    signCheck: { what: 'By hand, Google Street View, not part of the build.', agawamSt: 'Odd (north) side at the corner of Agawam St, June 2025: "No Parking, Tow Zone. Street cleaning, 4th Wednesday of each month, 8 AM - 2 PM, Apr 1st - Dec 31st." The map: Agawam St is "3rd & 4th Wednesday", so the odd side is the 4th (the ordinance\'s second assigned week).',
      streetView: STREET_VIEW },
    spotCheck: spot,
    ticketCheck: 'none: Revere publishes no parking tickets.',
  }, null, 1));
  log(`wrote data/revere/segments.json (${Math.round(fs.statSync(OUT + 'segments.json').size / 1024)} KB), city.json, report.json`);
}
const DAYW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayWords = (k) => { const [d, w] = k.split('|').map(Number); return `${w === 31 ? 'every' : [1, 2, 3, 4, 5].filter((i) => w & (1 << (i - 1))).join(' & ')} ${DAYW[d]}`; };

// The City's reminder tool at a few addresses (one per street, chosen below), cached in private/cache/revere/recollect/:
// does it list sweeps on the days the map gives that block? The tool gives no side, so a block counts as agreeing when
// the tool's dates are exactly the dates of the block's two sides together.
export const SPOT_ADDRESSES = ['15 Bradstreet Ave', '5 Agawam St', '22 Allston St', '21 Arnold St', '281 Broadway'];
async function spotCheck({ CACHE, SPOT, UA, log, net, out, points }) {
  const dir = CACHE + 'recollect/';
  fs.mkdirSync(dir, { recursive: true });
  const results = [];
  for (const addr of SPOT_ADDRESSES) {
    const file = dir + addr.replace(/\W+/g, '-') + '.json';
    let ev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
    if (!ev && SPOT) {
      const sug = await (await fetch(`${RECOLLECT}/areas/RevereMA/services/waste/address-suggest?q=${encodeURIComponent(addr)}&locale=en-US`, { headers: UA })).json();
      const hit = sug.find((x) => x.area_name === 'RevereMA' && /, Revere$/.test(x.name));
      await new Promise((r) => setTimeout(r, 2000));
      if (hit) {
        ev = await (await fetch(`${RECOLLECT}/places/${hit.place_id}/services/${hit.service_id}/events?nomerge=1&hide=reminder_only&after=2026-04-01&before=2026-12-31&locale=en-US`, { headers: UA })).json();
        fs.writeFileSync(file, JSON.stringify({ events: ev.events.map((e) => ({ day: e.day, flags: e.flags.map((f) => f.name) })) }));
        ev = JSON.parse(fs.readFileSync(file, 'utf8'));
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    if (!ev) { results.push({ address: addr, result: 'not asked (run with --spot-check)' }); continue; }
    const toolDates = ev.events.filter((e) => e.flags.some((f) => /sweep/.test(f))).map((e) => e.day).sort();
    // the block of that address: its street's address point, nearest block of the same street
    const [num, ...st] = addr.split(' '), key = streetKey(st.join(' '), ALIAS);
    const pt = (net.ptsByStreet.get(key) || []).find((p) => p.n === +num);
    const cands = out.filter((b) => streetKey(b.s) === key);
    let blk = null;
    if (pt) for (const b of cands) { const d = distTo(b.g, pt.pt); if (d < 60 && (!blk || d < blk.d)) blk = { b, d }; }
    if (!blk) { results.push({ address: addr, result: 'no block on the map', toolDates: toolDates.length }); continue; }
    const mapDates = datesOf(blk.b.d.flatMap((x) => x[2]), '2026-04-01', '2026-12-30');
    const same = mapDates.length === toolDates.length && mapDates.every((d, i) => d === toolDates[i]);
    results.push({ address: addr.replace(/^\d+ /, ''), block: blk.b.c, agree: same, toolDates: toolDates.length, mapDates: mapDates.length,
      ...(same ? {} : { onlyTool: toolDates.filter((d) => !mapDates.includes(d)).slice(0, 8), onlyMap: mapDates.filter((d) => !toolDates.includes(d)).slice(0, 8) }) });
  }
  return { what: "The City's reminder tool (ReCollect, the app on revere.org/street-sweeping) at a few addresses, April to December 2026; answers cached, asked again only with --spot-check. House numbers are left out here.", results };
}
// Every date a set of rules sweeps between two dates (holidays not applied).
export function datesOf(rules, from, to) {
  const out = new Set();
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) {
    const d = new Date(t), dow = d.getUTCDay(), nth = Math.floor((d.getUTCDate() - 1) / 7), mo = d.getUTCMonth();
    const iso = d.toISOString().slice(0, 10);
    for (const r of rules) {
      if (r[0] === -1) { if (Array.isArray(r[6]) && r[6].includes(iso)) out.add(iso); continue; }
      if (r[0] === dow && (r[3] & (1 << nth)) && (!r[4] || (r[4] & (1 << mo)))) out.add(iso);
    }
  }
  return [...out].sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
