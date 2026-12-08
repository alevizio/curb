#!/usr/bin/env node
// Ottawa, Ontario for CURB (built 2026-12-08, by docs/multi-city/city-build.md). Writes data/ottawa/ from the City of
// Ottawa's open data (open.ottawa.ca, maps.ottawa.ca ArcGIS, Open Data Licence Version 2.0: "Open Government Licence - City
// of Ottawa"):
//
//   1. Road Centrelines (Road_Detail MapServer layer 3): every road segment, with its id (RD_SEGMENT_ID, the block id), name,
//      class, owner, status, address ranges and line. The Winter Weather Parking Ban covers every City street, so every public
//      local, collector and arterial road with a curb is a block.
//   2. Municipal Address Points (Address_Information MapServer layer 0): house numbers and the street's id, to check the
//      address ranges' odd side (no names of people).
//   3. Ottawa Neighbourhood Study (ONS) Neighbourhood Boundaries Gen 3: a block's neighbourhood.
//   For report.json only: the City's own posts on Bluesky (@en.ottawa.ca, its public API), which announce every ban and its
//   hours, last winter's bans read from them.
//
// The ban applies only while the City declares one (ottawa.ca/winterparking says "No winter weather parking restrictions in
// effect" when there is none): overnight, 7 PM to 7 AM, or daytime, 10 AM to 7 PM. It follows CURB's switch
// (data/ottawa/winter.json, scripts/cities/winter.mjs), like Calgary's snow routes (city.json `winter.declared`). Each side
// carries both windows as rules with their own hours (Calgary's night routes), and per night (city.json `winter.nightly`) a
// window applies only on the dates the City declares it for: see docs/multi-city/ottawa.md.
//
// Run: node scripts/cities/ottawa.mjs [--refresh]   (Node 18+; inputs cached in private/cache/ottawa/, about 60 MB)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { banPost } from '../../lib/winter-sources.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/ottawa/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/ottawa/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[ottawa]', ...a);

// The licence's attribution statement names it "Open Government Licence - City of Ottawa" (with a hyphen for its en dash:
// CURB's copy has none); its page calls it the Open Data Licence Version 2.0
export const LICENCE = 'Open Government Licence - City of Ottawa';
export const LICENCE_URL = 'https://open.ottawa.ca/pages/open-data-licence';
export const MAPS = 'https://maps.ottawa.ca/arcgis/rest/services/';
export const INPUTS = {
  roads: { url: MAPS + 'Road_Detail/MapServer/3', file: 'roads.json', what: 'Road Centrelines', page: 'https://open.ottawa.ca/datasets/ottawa::road-centrelines',
    fields: 'OBJECTID,RD_SEGMENT_ID,SUBTYPE_TEXT,SUBCLASS,OWNERSHIP,CURRENT_STATUS,FULL_ROADNAME_EN,LEFT_FROM,LEFT_TO,RIGHT_FROM,RIGHT_TO,FROM_RD_NAME,TO_RD_NAME,OT_ROAD_NAME_ID' },
  addresses: { url: MAPS + 'Address_Information/MapServer/0', file: 'addresses.json', what: 'Municipal Address Points', page: 'https://open.ottawa.ca/datasets/ottawa::municipal-address-points',
    // one in five Main address points (by id): plenty for the check, a fifth of the City server's slow pages
    fields: 'OBJECTID,ADDRNUM,OT_ROAD_NAME_ID', where: "ADDRTYPE='Main' AND MOD(OBJECTID, 5) = 0" },
  hoods: { url: 'https://services.arcgis.com/G6F8XLCl5KtAlZ2G/arcgis/rest/services/GEN3_OTT_1_3_3/FeatureServer/0', file: 'neighbourhoods.json',
    what: 'Ottawa Neighbourhood Study (ONS) Neighbourhood Boundaries Gen 3', page: 'https://open.ottawa.ca/datasets/ottawa::ottawa-neighbourhood-study-ons-neighbourhood-boundaries-gen-3', fields: 'FID,ONS_Name' },
};
export const BAN_PAGE = 'https://ottawa.ca/en/parking-roads-and-travel/parking/winter-parking/winter-weather-parking-bans';
export const SHORT_URL = 'https://ottawa.ca/winterparking';
// The City's list of parking infractions and fines: "Park vehicle on highway during time period prescribed by the General
// Manager $105 $125" (s. 16(6)(b), the ban: $105 within 15 days, set fine $125). Read in a browser (the site answers a server
// with a browser check).
export const FINES_PAGE = 'https://ottawa.ca/en/parking-roads-and-travel/parking/regulations-and-restrictions/parking-infractions-and-associated-fines';
// The by-law (office consolidation): s. 16(6) to (9), the ban and the permit exemption; its definition of "holiday"
export const BYLAW = 'https://documents.ottawa.ca/sites/default/files/1.%20Traffic%20and%20Parking%20By-law%202017-%20301%20-%20Consolidation%20%28EN%29.pdf';
// The City's own posts, which announce each ban with its hours ("A winter weather parking ban will be in effect tonight, January
// 15, between 7 pm until 7 am tomorrow morning.") and its end ("The winter weather parking ban is now lifted.")
export const BLUESKY = 'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed';
export const BLUESKY_ACTOR = 'en.ottawa.ca';
// Residential permit parking (exempt from the ban): not on the open data portal, so not read (see the doc)
export const PERMIT_LAYERS = [MAPS + 'Parking/MapServer/14', MAPS + 'Parking/MapServer/3'];

// ---------- facts (checked 2026-12-08; sources in city.json and docs/multi-city/ottawa.md) ------------------------------

// The ban is CURB's switch rule (city.json `winter` with `declared`). "Between November 15 and April 1" (the City's page; the
// by-law's s. 16(6) "from November 15 to April 1, inclusive"), in two lists of under 96 dates (a saved alert keeps 96 dates a
// rule: api/_spot.js). The switch's window is the whole day (start 0, end 24); each rule carries its own hours, as Calgary's
// night routes do (lib/winter-ui.js ownHours).
export const BAN = { from: '2026-11-15', to: '2027-04-01', start: 0, end: 24, declared: true };
// "overnight parking bans will be from 7 pm to 7 am", "daytime parking bans will be from 10 am to 7 pm" (BAN_PAGE)
export const WINDOWS = { overnight: { start: 19, end: 7 }, daytime: { start: 10, end: 19 } };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays, 2 = towable ("may be ticketed and towed"), 4 = applies only
// while the switch is on, 8 = closes both sides.
export const BAN_FLAGS = 15;
// The City's streets: public local, collector, major collector and arterial roads, open to traffic. Not provincial highways,
// federal (NCC) roads, the Transitway, bus-only lanes, City freeways, ramps, roundabouts, channelized turn lanes or private
// roads (the by-law governs City highways).
export const KEEP_TYPES = new Set(['Local Road', 'Collector Road', 'Major Collector Road', 'Arterial Road']);
export const KEEP_SUBCLASS = new Set(['Local', 'Collector', 'Majcollector', 'Arterial']);
export const KEEP_STATUS = new Set(['Operational', 'Open to Traffic']);
// A block here is a run of a street's blocks of up to RUN_M metres (mergeRuns): see the report and the doc
export const RUN_M = 500;

export const CITY = { id: 'ottawa', name: 'Ottawa', region: 'Ontario', tz: 'America/Toronto',
  center: [45.4112, -75.6981], zoom: 14 };   // Centretown and the Glebe, the permit streets around Bank Street
// The by-law's own holidays (BYLAW, s. 1 "holiday": Sunday aside, New Year's Day, Family Day, Good Friday, Easter Monday,
// Victoria Day, Canada Day, the Civic Holiday, Labour Day, Thanksgiving, Remembrance Day, Christmas, Boxing Day, and the next
// day when one falls on a Sunday, except Remembrance Day). A ban has no holiday exception (flag 1); listed for the time core.
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-02-16': 'Family Day', '2026-04-03': 'Good Friday', '2026-04-06': 'Easter Monday',
  '2026-05-18': 'Victoria Day', '2026-07-01': 'Canada Day', '2026-08-03': 'Civic Holiday', '2026-09-07': 'Labour Day',
  '2026-10-12': 'Thanksgiving Day', '2026-11-11': 'Remembrance Day', '2026-12-25': 'Christmas Day', '2026-12-26': 'Boxing Day',
  '2027-01-01': "New Year's Day", '2027-02-15': 'Family Day', '2027-03-26': 'Good Friday', '2027-03-29': 'Easter Monday',
  '2027-05-24': 'Victoria Day', '2027-07-01': 'Canada Day', '2027-08-02': 'Civic Holiday', '2027-09-06': 'Labour Day',
  '2027-10-11': 'Thanksgiving Day', '2027-11-11': 'Remembrance Day', '2027-12-25': 'Christmas Day', '2027-12-26': 'Boxing Day',
  '2027-12-27': 'Boxing Day (observed)',
};

// ---------- the City's words --------------------------------------------------------------------------------------------------

const plain = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();

/** An ONS neighbourhood's name as people write it: "CARSON GROVE - CARSON MEADOWS" → "Carson Grove/Carson Meadows" (a slash,
 *  as Calgary's communities: " - " separates cross streets on the page), "OVERBROOK - MCARTHUR" → "Overbrook/McArthur",
 *  "VANIER SOUTH" → "Vanier South", "CENTRETOWN" → "Centretown". */
export const hoodName = (s) => plain(s).toLowerCase().replace(/\s*[-–]\s*/g, '/').replace(/(^|[\s/(.'])([a-zà-ÿ])/g, (m, p, c) => p + c.toUpperCase())
  .replace(/\bMc([a-z])/g, (m, c) => 'Mc' + c.toUpperCase()).replace(/\b(Of|And|The|De|Du|La|Le)\b/g, (w, x, i) => (i ? w.toLowerCase() : w));

/** Is a road segment one of the City's streets with a curb (KEEP_*)? */
export const isCityStreet = (r) => r.OWNERSHIP === 'Public' && KEEP_TYPES.has(r.SUBTYPE_TEXT) && KEEP_SUBCLASS.has(r.SUBCLASS)
  && KEEP_STATUS.has(r.CURRENT_STATUS) && !!String(r.FULL_ROADNAME_EN || '').trim() && !/\bTransitway\b/i.test(r.FULL_ROADNAME_EN);
/** A street's name as the City writes it on a sign, without the period after a direction: "Somerset St W." → "Somerset St W"
 *  ("St. Laurent Blvd" keeps its own). */
export const streetName = (s) => String(s || '').trim().replace(/\s+/g, ' ').replace(/ ([NSEW])\.$/, ' $1');

// A City post about the ban (banPost: declared with its date and window, lifted, or a mention): the reader the night parking
// refresh uses too (lib/winter-sources.js)
export { banPost };
/** Last winter's bans from the City's posts: each declared window once (a reminder repeats it), [{ date, window, posted }],
 *  the first post's time. */
export function bansFromPosts(posts) {
  const seen = new Map();
  for (const p of [...posts].sort((a, b) => a.at.localeCompare(b.at))) {
    const b = banPost(p.text, p.local);
    if (!b || b.kind !== 'declared') continue;
    const k = b.date + ' ' + (b.window || '?');
    if (!seen.has(k)) seen.set(k, { date: b.date, window: b.window, posted: p.at });
  }
  // a post that doesn't say its window, on a date one that does names
  for (const [k, v] of seen) if (!v.window && [...seen.values()].some((x) => x.date === v.date && x.window)) seen.delete(k);
  return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date) || String(a.window).localeCompare(String(b.window)));
}

// ---------- geometry (metres around Ottawa) ---------------------------------------------------------------------------------

const LAT0 = 45.35, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
export const xy = ([lo, la]) => [lo * KX, la * KY];
const dist = (a, b) => Math.hypot((a[0] - b[0]) * KX, (a[1] - b[1]) * KY);
export const lineLength = (c) => { let l = 0; for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]); return l; };
const COMPASS = ['East', 'Northeast', 'North', 'Northwest', 'West', 'Southwest', 'South', 'Southeast'];
/** The side of a street looking from its first point to its last: its compass name ("North", "Southeast"). */
export function compass(c, side) {
  const a = xy(c[0]), b = xy(c[c.length - 1]), dx = b[0] - a[0], dy = b[1] - a[1];
  const ang = Math.atan2(side === 'L' ? dx : -dx, side === 'L' ? -dy : dy) * 180 / Math.PI;
  return COMPASS[((Math.round(ang / 45) % 8) + 8) % 8];
}
/** Which side of a line (first point to last) a point is on, by the nearest piece of the line: 'L', 'R', or null when it is
 *  past either end by more than `slack` metres or farther than `max`. Also its distance. */
export function sideOf(c, p, max = 60, slack = 5) {
  const q = xy(p);
  let best = null;
  for (let i = 1; i < c.length; i++) {
    const a = xy(c[i - 1]), b = xy(c[i]), dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (!l2) continue;
    const l = Math.sqrt(l2), t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l2;
    const tc = Math.max(0, Math.min(1, t)), d = Math.hypot(q[0] - a[0] - tc * dx, q[1] - a[1] - tc * dy);
    const past = (i === 1 && t < 0 ? -t * l : 0) + (i === c.length - 1 && t > 1 ? (t - 1) * l : 0);
    if (!best || d < best.d) best = { d, cross: dx * (q[1] - a[1]) - dy * (q[0] - a[0]), past };
  }
  if (!best || best.d > max || best.past > slack || !best.cross) return null;
  return { side: best.cross > 0 ? 'L' : 'R', d: best.d };
}
export function inRing(ring, [x, y]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function midpoint(c) {
  let half = lineLength(c) / 2;
  for (let i = 1; i < c.length; i++) {
    const d = dist(c[i - 1], c[i]);
    if (d && half <= d) { const t = half / d; return [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t]; }
    half -= d;
  }
  return c[c.length - 1];
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r6p = ([lo, la]) => [r6(lo), r6(la)];
// Drop points within `tol` metres of the straight line between their neighbours, 6 decimals. Ottawa's rural roads curve
// through many points; a metre is still under a curb line's width at street zoom.
export function simplify(c, tol = 1) {
  if (c.length <= 2) return c.map(r6p);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(r6p);
}
export function oneLine(paths) {
  const parts = (paths || []).filter((p) => p && p.length >= 2);
  if (parts.length <= 1) return parts[0] || null;
  let line = parts[0].slice();
  const rest = parts.slice(1);
  for (let guard = 0; rest.length && guard < 10; guard++) {
    const i = rest.findIndex((p) => dist(p[0], line[line.length - 1]) < 0.5 || dist(p[p.length - 1], line[0]) < 0.5);
    if (i < 0) break;
    const p = rest.splice(i, 1)[0];
    line = dist(p[0], line[line.length - 1]) < 0.5 ? line.concat(p.slice(1)) : p.concat(line.slice(1));
  }
  return rest.length ? parts.slice().sort((a, b) => lineLength(b) - lineLength(a))[0] : line;
}

// ---------- the build -------------------------------------------------------------------------------------------------------

/** Segments of the same street are joined end to end where nothing else meets them (a segment broken at a ward line or an
 *  address range): one block between cross streets, its `c` the first segment's id along it. Nodes are the lines' end points.
 *  `all` is every road segment (to see what meets a node, private roads and ramps included). Each block keeps which of its
 *  segments run against it (`rev`), for their address ranges' sides. */
export function joinAtNodes(chosen, all) {
  const at = new Map();
  for (const s of all) for (const k of [s.a, s.b]) { let l = at.get(k); if (!l) at.set(k, l = []); l.push(s); }
  const isChosen = new Map(chosen.map((s) => [s.id, s]));
  const next = (s, k) => {
    const here = (at.get(k) || []).filter((x) => x.id !== s.id);
    if (here.length !== 1) return null;
    const x = isChosen.get(here[0].id);
    return x && x.key === s.key && x.a !== x.b ? x : null;
  };
  const other = (s, k) => (s.a === k ? s.b : s.a);
  const used = new Set(), out = [];
  for (const s of chosen) {
    if (used.has(s.id)) continue;
    let first = s, k = s.a;
    for (let p = next(first, k), guard = 0; p && !used.has(p.id) && p !== s && guard < 500; p = next(first, k), guard++) { k = other(p, k); first = p; }
    const ids = [first.id], rev = [first.a !== k];
    let line = first.a === k ? first.c.slice() : first.c.slice().reverse();
    used.add(first.id);
    let cur = first, end = other(first, k);
    for (let n = next(cur, end); n && !used.has(n.id); n = next(cur, end)) {
      const fwd = n.a === end;
      line = line.concat((fwd ? n.c : n.c.slice().reverse()).slice(1));
      ids.push(n.id); rev.push(!fwd); used.add(n.id); cur = n; end = other(n, end);
    }
    out.push(ids.length === 1 ? { ...first, ids, rev: [false], c: first.c } : { ...first, ids, rev, c: line });
  }
  return out;
}
/** One rule covers every street here, so the City's 25,000 street segments would make a file twice the others' (every side
 *  carries both windows on two date lists). Blocks of the same street are joined on across their cross streets, into runs of
 *  up to `maxLen` metres (urban blocks of 100 to 200 m make runs of two to four; a long rural segment stays as it is). A run
 *  stops where the street splits or ends (a node with other than one more block of the same street). Each run keeps its
 *  segments in order with their direction (`ids`, `rev`), so its cross streets, house numbers and odd side read as a block's. */
export function mergeRuns(units, maxLen = RUN_M) {
  const k = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const xs = units.map((u) => ({ u, s: k(u.c[0]), e: k(u.c[u.c.length - 1]), len: lineLength(u.c) }));
  const at = new Map();
  for (const x of xs) for (const n of [x.s, x.e]) { const key = x.u.key + '|' + n; let l = at.get(key); if (!l) at.set(key, l = []); l.push(x); }
  const cont = (x, n) => { const l = at.get(x.u.key + '|' + n) || []; return l.length === 2 && x.s !== x.e ? l.find((y) => y !== x && y.s !== y.e) || null : null; };
  const used = new Set(), out = [];
  for (const x0 of xs) {
    if (used.has(x0)) continue;
    // back to the chain's start: from x0's start node, while one more block of the street continues
    let first = x0, node = x0.s;
    for (let guard = 0, y = cont(first, node); y && !used.has(y) && y !== x0 && guard < 2000; y = cont(first, node), guard++) { node = y.s === node ? y.e : y.s; first = y; }
    // forward from there, each block oriented along the chain
    const chain = [];
    for (let x = first, n = node, guard = 0; x && !used.has(x) && guard < 2000; guard++) {
      const fwd = x.s === n;
      used.add(x); chain.push({ x, fwd });
      n = fwd ? x.e : x.s;
      x = cont(x, n);
    }
    // cut it into runs of up to maxLen
    let run = [], len = 0;
    const flush = () => {
      if (!run.length) return;
      let ids = [], rev = [], c = [];
      for (const { x, fwd } of run) {
        const u = x.u, line = fwd ? u.c : u.c.slice().reverse();
        ids = ids.concat(fwd ? u.ids : u.ids.slice().reverse());
        rev = rev.concat(fwd ? u.rev : u.rev.slice().reverse().map((r) => !r));
        c = c.length ? c.concat(line.slice(1)) : line.slice();
      }
      const head = run[0].x.u;
      out.push(run.length === 1 && run[0].fwd ? head : { ...head, id: ids[0], ids, rev, c });
      run = []; len = 0;
    };
    for (const step of chain) {
      if (run.length && len + step.x.len > maxLen) flush();
      run.push(step); len += step.x.len;
    }
    flush();
  }
  return out;
}

/** Cross streets: at each end of a block, the other named City street meeting there (the higher class first), following the
 *  block's own street through a node where nothing else meets, up to six segments; else the segment's own FROM/TO name. */
export function crossNames(all) {
  const at = new Map();
  for (const s of all) for (const k of [s.a, s.b]) { let l = at.get(k); if (!l) at.set(k, l = []); l.push(s); }
  const RANK = { 'Arterial Road': 4, 'Major Collector Road': 3, 'Collector Road': 2, 'Local Road': 1 };
  const byId = new Map(all.map((s) => [s.id, s]));
  return function crossAt(b, which) {
    const end = !!which, mine = new Set(b.ids);
    const i = end ? b.ids.length - 1 : 0, seg = byId.get(b.ids[i]), reversed = b.rev[i];
    let node = (end !== reversed) ? seg.b : seg.a, cur = seg;
    for (let hop = 0; node && hop < 6; hop++) {
      const here = (at.get(node) || []).filter((x) => x !== cur && !mine.has(x.id));
      const others = here.filter((x) => x.name && x.key !== b.key).sort((p, q) => (RANK[q.type] || 0) - (RANK[p.type] || 0) || p.name.localeCompare(q.name));
      if (others.length) return others[0].name;
      const same = here.filter((x) => x.key === b.key);
      if (same.length !== 1) break;
      cur = same[0];
      node = cur.a === node ? cur.b : cur.a;
    }
    // the City's own from/to road names for that end of the segment
    const nm = (end !== reversed) ? seg.toName : seg.fromName;
    return nm && nm.toUpperCase() !== b.key ? nm : null;
  };
}
/** A block's house numbers and odd side from its segments' address ranges (left and right of each segment as drawn; a
 *  segment joined against the block's direction has them swapped): { n: [lo, hi], o: 'L'|'R'|undefined }. */
export function rangeSides(b, byId) {
  let lo = Infinity, hi = -Infinity;
  const odd = { L: 0, R: 0 }, even = { L: 0, R: 0 };
  b.ids.forEach((id, i) => {
    const s = byId.get(id);
    if (!s) return;
    for (const [side, from, to] of [['L', s.lf, s.lt], ['R', s.rf, s.rt]]) {
      const nums = [from, to].filter((v) => v > 0);
      if (!nums.length) continue;
      lo = Math.min(lo, ...nums); hi = Math.max(hi, ...nums);
      const sd = b.rev[i] ? (side === 'L' ? 'R' : 'L') : side;
      for (const v of nums) (v % 2 ? odd : even)[sd]++;
    }
  });
  if (!(lo <= hi)) return null;
  let o;
  if (odd.L && !odd.R && !even.L) o = 'L';
  else if (odd.R && !odd.L && !even.R) o = 'R';
  return { n: [lo, hi], ...(o ? { o } : {}) };
}

/** The season's dates, in lists of under 96 (a saved alert keeps 96 dates a rule): { w1, w2 } (short names: every side names
 *  them four times). */
export function banDates(from = BAN.from, to = BAN.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['w' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
/** A side's rules: the overnight window (7 PM on each listed date to 7 AM the next morning) and the daytime window (10 AM to
 *  7 PM), on the same lists, applied while the switch is on. */
export const banRules = (lists = Object.keys(banDates())) => [WINDOWS.overnight, WINDOWS.daytime]
  .flatMap((w) => lists.map((k) => [-1, w.start, w.end, 0, 0, BAN_FLAGS, k]));

// city.json winter.nightly (docs/multi-city/city-build.md): no ban unless the City declares one, each window by its hours, and
// the plate's words from the City's page ("No winter weather parking restrictions in effect" is its status line)
export const NIGHTLY = { default: 'off', windows: { overnight: [WINDOWS.overnight.start, WINDOWS.overnight.end], daytime: [WINDOWS.daytime.start, WINDOWS.daytime.end] },
  call: 'The City declares a ban by 9 AM for an overnight ban and by 3:30 PM for a daytime ban.',
  none: 'No winter weather parking restrictions in effect.' };

// city.json's words: what a resident reads on the page (the welcome card, the line under a sheet's schedule, the data notes)
export const WORDS = {
  what: 'winter parking',
  tagline: 'every City street and its winter weather parking bans',
  alerts: 'Alerts run on Ottawa time: a street gets one alert for each winter weather parking ban the City declares, with its hours.',
  rule: 'No parking on any City street while the City declares a winter weather parking ban, November 15 to April 1: overnight bans run 7 PM to 7 AM, daytime bans 10 AM to 7 PM. Cars with a residential parking permit are exempt in their permit area.',
  afterpass: 'During a ban: a $125 ticket, $105 if paid within 15 days, and the car may be towed. The City declares a ban when 7 cm or more of snow is forecast, or for freezing rain, usually by 9 AM for an overnight ban and by 3:30 PM for a daytime ban.',
  dataNotes: 'The ban covers every City street, so every public road in the City\'s Road Centrelines open data is on this map, both sides. Each side shows the window the City declares, overnight or daytime, from the City\'s posts. Residential permit holders are exempt in their permit area, which this map does not show.',
};

// ---------- inputs ----------------------------------------------------------------------------------------------------------

async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'CURB city build (curb.guide)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (j && j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
/** Every feature of an ArcGIS layer (attributes and WGS84 geometry), in pages by id (`order` > the last one seen: deep offsets
 *  take seconds a page on the City's server). */
async function layer(url, fields, where = '1=1', page = 1000, order = 'OBJECTID') {
  const out = [];
  for (let last = -1; ; ) {
    const q = new URLSearchParams({ where: `(${where}) AND ${order} > ${last}`, outFields: fields, outSR: '4326', geometryPrecision: '6',
      orderByFields: order, resultRecordCount: String(page), f: 'json' });
    const j = await getJSON(`${url}/query?${q}`);
    const feats = j.features || [];
    out.push(...feats);
    if (out.length % 10000 < feats.length) log(`  ${url.split('/services/')[1]}: ${out.length}`);
    if (!feats.length) return out;
    last = feats[feats.length - 1].attributes[order];
    if (feats.length < page && !j.exceededTransferLimit) return out;
  }
}
async function cached(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
const fetchedOn = (name) => new Date(fs.statSync(CACHE + name).mtimeMs).toISOString().slice(0, 10);
/** The City's posts on Bluesky back to `since` (text, time, local date in Ottawa). */
async function blueskyPosts(since) {
  const out = [];
  const day = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: CITY.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  for (let cursor = null, i = 0; i < 60; i++) {
    const q = new URLSearchParams({ actor: BLUESKY_ACTOR, limit: '100', filter: 'posts_no_replies', ...(cursor ? { cursor } : {}) });
    const j = await getJSON(`${BLUESKY}?${q}`);
    for (const x of j.feed || []) {
      if (x.reason) continue;   // a repost
      const r = x.post && x.post.record;
      if (r && r.createdAt) out.push({ at: r.createdAt, local: day(r.createdAt), text: r.text || '' });
    }
    cursor = j.cursor;
    if (!cursor || !out.length || out[out.length - 1].at < since) break;
  }
  return out.filter((p) => /parking ban/i.test(p.text));
}

// ---------- the build -------------------------------------------------------------------------------------------------------

export async function run() {
  const today = new Date().toISOString().slice(0, 10);
  log('inputs (cached in private/cache/ottawa/; --refresh fetches again)');
  const roadFeats = await cached(INPUTS.roads.file, async () => (await layer(INPUTS.roads.url, INPUTS.roads.fields))
    .map((f) => ({ ...f.attributes, paths: (f.geometry && f.geometry.paths) || null })));
  if (!roadFeats.some((r) => r.RD_SEGMENT_ID && r.SUBTYPE_TEXT && r.paths)) throw new Error('Road Centrelines: no RD_SEGMENT_ID, SUBTYPE_TEXT or line: the City\'s data changed shape');
  const addrs = await cached(INPUTS.addresses.file, async () => (await layer(INPUTS.addresses.url, INPUTS.addresses.fields, INPUTS.addresses.where))
    .map((f) => [Number(f.attributes.ADDRNUM), f.attributes.OT_ROAD_NAME_ID || '', f.geometry ? f.geometry.x : null, f.geometry ? f.geometry.y : null]));
  const hoodFeats = await cached(INPUTS.hoods.file, async () => (await layer(INPUTS.hoods.url, INPUTS.hoods.fields, '1=1', 200, 'FID'))
    .map((f) => ({ name: f.attributes.ONS_Name, rings: (f.geometry && f.geometry.rings) || [] })));
  const posts = await cached('bluesky-ban-posts.json', () => blueskyPosts('2025-09-01'));

  // ---- the road segments ----
  const key6 = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const all = [], skipped = { noLine: 0, byClass: {} };
  for (const r of roadFeats) {
    const c = oneLine(r.paths);
    if (!c) { skipped.noLine++; continue; }
    const name = streetName(r.FULL_ROADNAME_EN);
    all.push({ id: String(r.RD_SEGMENT_ID || 'OBJ' + r.OBJECTID), name, key: name.toUpperCase(), type: r.SUBTYPE_TEXT, sub: r.SUBCLASS, own: r.OWNERSHIP,
      status: r.CURRENT_STATUS, keep: isCityStreet(r), lf: Number(r.LEFT_FROM) || 0, lt: Number(r.LEFT_TO) || 0, rf: Number(r.RIGHT_FROM) || 0,
      rt: Number(r.RIGHT_TO) || 0, fromName: streetName(r.FROM_RD_NAME), toName: streetName(r.TO_RD_NAME), road: r.OT_ROAD_NAME_ID || '',
      a: key6(c[0]), b: key6(c[c.length - 1]), c });
  }
  const byId = new Map(all.map((s) => [s.id, s]));
  const streets = all.filter((s) => s.keep);
  for (const s of all) if (!s.keep) { const k = `${s.type} / ${s.sub} / ${s.own}${KEEP_STATUS.has(s.status) ? '' : ' / ' + s.status}`; skipped.byClass[k] = (skipped.byClass[k] || 0) + 1; }
  const dupIds = all.length - byId.size;
  log(`road centrelines: ${roadFeats.length} segments, ${streets.length} City streets`);

  const joined = joinAtNodes(streets, all);
  const blocksIn = mergeRuns(joined);
  const rings = [];
  for (const h of hoodFeats) for (const ring of h.rings) rings.push({ name: hoodName(h.name), ring });
  const hoodOf = (c) => { const m = midpoint(c); const hit = rings.find((x) => inRing(x.ring, m)); return hit ? hit.name : null; };
  const crossAt = crossNames(all);
  const lists = Object.keys(banDates());
  const rules = banRules(lists);
  const blocks = blocksIn.map((s) => {
    const r = rangeSides(s, byId), h = hoodOf(s.c), cross = [crossAt(s, 0), crossAt(s, 1)].filter(Boolean);
    return { c: s.id, s: s.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), ...(r ? { n: r.n } : {}), ...(r && r.o ? { o: r.o } : {}),
      g: simplify(s.c), d: ['L', 'R'].map((sd) => [sd, compass(s.c, sd), rules]) };
  });
  blocks.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true }));

  // ---- check: the odd side the ranges say, against the address points beside each block (matched on the City's street id) ----
  const parity = (() => {
    const byRoad = new Map();
    for (const b of blocksIn) {
      const o = (rangeSides(b, byId) || {}).o;
      if (!o) continue;
      for (const id of new Set(b.ids.map((x) => byId.get(x).road).filter(Boolean))) { let l = byRoad.get(id); if (!l) byRoad.set(id, l = []); l.push({ b, o }); }
    }
    let agree = 0, disagree = 0;
    for (const [num, road, lo, la] of addrs) {
      const l = byRoad.get(road);
      if (!l || !(num > 0) || !Number.isFinite(lo)) continue;
      let best = null;
      for (const x of l) { const hit = sideOf(x.b.c, [lo, la]); if (hit && (!best || hit.d < best.hit.d)) best = { x, hit }; }
      if (!best) continue;
      if ((best.hit.side === best.x.o) === (num % 2 === 1)) agree++; else disagree++;
    }
    return { addressPointsChecked: agree + disagree, onTheSideTheRangesSay: agree, pct: agree + disagree ? Math.round(1000 * agree / (agree + disagree)) / 10 : null };
  })();

  // ---- last winter's bans, as the City posted them ----
  const bans = bansFromPosts(posts.filter((p) => p.at >= '2025-11-01' && p.at < '2026-05-01'));
  const lifted = posts.filter((p) => p.at >= '2025-11-01' && p.at < '2026-05-01').map((p) => ({ ...banPost(p.text, p.local), at: p.at })).filter((x) => x.kind === 'lifted').map((x) => x.at);

  // ---- report ----
  const km = (m) => Math.round(m / 100) / 10;
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const dates = banDates();
  const sideCount = blocks.reduce((n, b) => n + b.d.length, 0);
  const byType = {};
  for (const s of streets) { const t = (byType[s.type] = byType[s.type] || { segments: 0, km: 0 }); t.segments++; t.km += lineLength(s.c) / 1000; }
  for (const t of Object.values(byType)) t.km = Math.round(t.km);
  const pointsIn = streets.reduce((n, s) => n + s.c.length, 0), pointsOut = blocks.reduce((n, b) => n + b.g.length, 0);
  const sources = [
    { name: INPUTS.roads.what, url: INPUTS.roads.page, license: LICENCE, fetched: fetchedOn(INPUTS.roads.file) },
    { name: INPUTS.addresses.what + ' (the odd side check)', url: INPUTS.addresses.page, license: LICENCE, fetched: fetchedOn(INPUTS.addresses.file) },
    { name: INPUTS.hoods.what, url: INPUTS.hoods.page, license: LICENCE, fetched: fetchedOn(INPUTS.hoods.file) },
    { name: 'Winter Weather Parking Bans (the rule, the hours, the exemption, the status line)', url: BAN_PAGE, license: 'City page', fetched: today },
    { name: 'Traffic and Parking By-law 2017-301, office consolidation (s. 16(6) to (9); holidays)', url: BYLAW, license: 'City page', fetched: today },
    { name: 'Parking infractions and associated fines (the ban: $105 within 15 days, $125)', url: FINES_PAGE, license: 'City page', fetched: today },
    { name: 'City of Ottawa on Bluesky (@en.ottawa.ca): last winter\'s bans, in report.json', url: 'https://bsky.app/profile/en.ottawa.ca', license: 'City posts', fetched: fetchedOn('bluesky-ban-posts.json') },
  ];
  const report = {
    generated: new Date().toISOString(),
    ban: {
      rule: 'Winter Weather Parking Ban (Traffic and Parking By-law 2017-301, s. 16(6)(b)): between November 15 and April 1 the City may declare one when Environment Canada forecasts 7 cm or more of snow, or for freezing rain or other weather; no parking on any City street: overnight bans 7 PM to 7 AM, daytime bans 10 AM to 7 PM, until the City lifts it. Both sides. $125 ($105 within 15 days), and a tow. Vehicles with a valid residential parking permit are exempt in their permit area (s. 16(9)). Switch: data/ottawa/winter.json.',
      season: `${BAN.from} to ${BAN.to} (the dates a ban can switch on; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(' and ')} dates)`,
      windows: { overnight: '[-1, 19, 7, 0, 0, 15, list]: 7 PM on each listed date to 7 AM the next morning', daytime: '[-1, 10, 19, 0, 0, 15, list]: 10 AM to 7 PM',
        note: 'Every side carries both windows. CURB\'s switch is one on/off per city, so while it is on both windows show; the City\'s announcement says which applies. See docs/multi-city/ottawa.md for the shared code that would show only the declared one.' },
      howMapped: `Every Road Centrelines segment that is a public local, collector, major collector or arterial road, operational or open to traffic, with a name. Segments of the same street are joined where nothing else meets them, then on across cross streets into runs of up to ${RUN_M} m.`,
      segments: streets.length, blocks: blocks.length, blockSides: sideCount, byType,
      runs: { maxMetres: RUN_M, blocksBetweenCrossStreets: joined.length, runs: blocksIn.length,
        segmentsPerRun: Math.round(100 * streets.length / blocksIn.length) / 100,
        note: `A block on this map is a run of up to ${RUN_M} m of one street (its blocks between cross streets joined on across them, mergeRuns), so that every City street fits in a file the size of the other cities'. Its id is its first segment's RD_SEGMENT_ID, its cross streets the run's two ends. A street that splits or ends stops a run.` },
      leftOut: { ...skipped, duplicateIds: dupIds,
        note: 'Provincial highways and ramps, federal (NCC) roads, the Transitway and bus-only roads, City freeways and their ramps, roundabouts, channelized turn lanes, private roads, roads not yet open, and unnamed segments.' },
      geometry: { pointsIn, pointsOut, note: 'Lines simplified to within 1 m of the City\'s, 6 decimals.' },
    },
    houseNumbers: { blocksWithNumbers: blocks.filter((b) => b.n).length, oddSideKnown: blocks.filter((b) => b.o).length, addressCheck: parity,
      note: 'House numbers and the odd side come from the centreline\'s left and right address ranges. addressCheck: one in five Municipal Address Points (Main addresses, the OBJECTIDs divisible by 5) of the same street (the City\'s road name id) within 60 m and beside the block, on the side the ranges say (by their number\'s parity). A ban closes both sides, so the odd side only helps the address search.' },
    lastWinter: { source: 'https://bsky.app/profile/en.ottawa.ca', bans, liftedPosts: lifted,
      note: 'The City\'s English Bluesky posts from November 2025 to April 2026 that declared a ban, once per date and window (reminders repeat them), and the times it posted that a ban was lifted. Read through the public Bluesky API.' },
    tickets: 'Ottawa publishes no parking tickets as open data, so there is no ticket check.',
    status: { page: BAN_PAGE, note: 'The page says "No winter weather parking restrictions in effect" (read 2026-12-08 through a fetch tool; ottawa.ca answers a server\'s plain request with 403 and a browser check, so the build does not fetch it).' },
    permitParking: { layers: PERMIT_LAYERS, note: 'Residential Permit Parking Roads (layer 14, 1,240 lines) and Zones (layer 3, 58 areas) on the City\'s Parking map service: permit holders are exempt from the ban there. Not on the open data portal and no licence on the service, so not read; the exemption is in words only.' },
    output: { blocks: blocks.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: 'ottawa', time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: blocks.length, sides: sideCount,
      format: 'b[] = {c: Road Centrelines RD_SEGMENT_ID (the first along the block, which joins the segments between cross streets), s: street, l: cross streets, h: ONS neighbourhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centreline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rules = [-1, 19, 7, 0, 0, ${BAN_FLAGS}, "w1"|"w2"] (overnight: 7 PM on each date of that list in \`dates\` to 7 AM the next morning) and [-1, 10, 19, 0, 0, ${BAN_FLAGS}, "w1"|"w2"] (daytime), applied only while data/ottawa/winter.json says a winter weather parking ban is declared; `
        + 'flags 1 = holidays too, 2 = towable, 4 = applies only while the switch is on, 8 = both sides close' },
    dates,
    b: blocks });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', body);
  report.output.bytes = body.length;
  report.output.gzipBytes = zlib.gzipSync(body).length;
  if (body.length > 6e6) report.output.note = 'Over the 6 MB guide (docs/multi-city/city-build.md): every City street, both sides, two windows on two date lists a side. Nothing dropped to fit.';
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  let w = 180, so = 90, e = -180, n = -90;
  for (const s of streets) for (const [lo, la] of s.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: BYLAW, holidayRule: 'all',
    // the set fine for parking "during time period prescribed by the General Manager" (s. 16(6)(b)): $125, $105 within 15 days;
    // the ban page: "may be ticketed and towed"
    fine: '$125', tow: 'sometimes', fineSource: FINES_PAGE,
    agency: 'City of Ottawa Public Works', scheduleUrl: SHORT_URL, portal: 'https://open.ottawa.ca/',
    credit: `Contains information licensed under the ${LICENCE}.`, creditUrl: LICENCE_URL,
    // the ban's own words on the page and in the push (lib/winter-ui.js DNAME / DEND / DWHILE), and the plate's hours
    winter: { from: BAN.from, to: BAN.to, start: BAN.start, end: BAN.end, declared: true,
      name: 'Winter Weather Parking Ban', ends: 'the parking ban', while: 'a winter weather parking ban is on',
      span: '7 PM to 7 AM overnight, or 10 AM to 7 PM in the day, as the City declares',
      // per night (lib/city.js nightApplies): a ban applies only on the date and in the window the City declares, read from
      // its posts every 15 minutes (api/winter-refresh.js); a date with no ban declared has none
      nightly: NIGHTLY },
    words: WORDS, sources }, null, 1) + '\n');
  // The City's calls by night (data/ottawa/winter.json): written once, then only by scripts/cities/winter.mjs (by hand)
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ nights: {} }, null, 1) + '\n');
  log(`${streets.length} City street segments → ${blocks.length} blocks, ${sideCount} sides; ${JSON.stringify(byType)}`);
  log(`house numbers on ${report.houseNumbers.blocksWithNumbers} blocks (odd side on ${report.houseNumbers.oddSideKnown}); address check ${parity.pct}% of ${parity.addressPointsChecked}`);
  log(`last winter's bans from the City's posts: ${bans.map((b) => b.date + ' ' + b.window).join(', ')}`);
  log(`wrote segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
