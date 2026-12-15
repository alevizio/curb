#!/usr/bin/env node
// Camden (London Borough of Camden) for CURB: a LOCAL PREVIEW, not public (research in docs/multi-city/camden.md).
//
// What the Council publishes, and what this build reads (opendata.camden.gov.uk, Open Government Licence v3.0,
// attribution "London Borough of Camden"):
//
//   1. Parking Bays (7hiv-3r9k): 8,861 bays, each with its outline, `restriction_type` ("permit holders only",
//      "resident permit holders only", "paid-for", "paid-for / permit holders", "loading", "disabled (blue badge)", ...),
//      `times_of_operation` as the sign gives it ("mon-fri 08:30-18:30, sat 08:30-13:30", "at any time"), the tariff, the road
//      and the controlled parking zone (CPZ). Its maximum stay is never read: it disagreed with 2 of the 6 pay signs read in
//      Street View (owner, 2026-12-15: leave it out; the page sends people to the sign).
//   2. Camden Controlled Parking Zones (vf6e-iymu): the zones and their hours (single yellow lines follow them).
//   3. Parking Services Penalty Charge Notices, current financial year (4k7m-4gkk): every PCN since 1 April, with the
//      officer's GPS fix and the time, for the cross-check in the report.
//   The suspensions (av3b-8trg) are read live by the page (lib/camden-suspensions.js), never by this build.
//
// The streets are OpenStreetMap's (ODbL 1.0, Overpass API): named highways, cut into blocks where another street meets
// them. Each bay goes on the block of its road nearest to it, on the side it lies (left or right looking along the
// block), over the stretch of kerb it covers. A side takes the rule of most of its bays, quarter hour by quarter hour
// (sideWeek), for a car without a permit: permit holders only (rules flagged 32 | 256), loading only or another bay a car
// can't use (32), pay by phone (128), free, or never. Yellow lines are not in the Council's data: a side is drawn
// only where bays cover enough of its kerb, and a street with none stays blank, never free.
//
// Run: node scripts/cities/camden.mjs [--refresh]   (inputs cached in private/cache/camden/)

import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compass } from './santa-monica.mjs';
import { SLOT, SLOTS, windowSlots, weekRules } from './austin.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/camden/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/camden/';
const log = (...a) => console.error('[camden]', ...a);
const UA = 'curb-city-build (+https://curb.guide)';

const PORTAL = 'https://opendata.camden.gov.uk/';
// The streets: named highways around the bays (51.505 to 51.580 N, 0.225 to 0.097 W), from a public Overpass instance
// (overpass-api.de refuses this address; the map's own planet build is also OpenStreetMap's)
const OSM_BOX = [51.505, -0.225, 51.58, -0.097];
const OSM_QUERY = `[out:json][timeout:120];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|pedestrian|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]["name"](${OSM_BOX.join(',')});out geom;`;
export const SOURCES = {
  bays: { id: '7hiv-3r9k', name: 'Parking Bays', file: 'bays.json', page: PORTAL + 'd/7hiv-3r9k' },
  zones: { id: 'vf6e-iymu', name: 'Camden Controlled Parking Zones', file: 'cpz.json', page: PORTAL + 'd/vf6e-iymu' },
  pcns: { id: '4k7m-4gkk', name: 'Parking Services Penalty Charge Notices Current Financial Year', file: 'pcns.json', page: PORTAL + 'd/4k7m-4gkk' },
  // last financial year's, counted by day: the bank holiday check (does the Council enforce its bays on them, and on 24 December?)
  pcnDays: { id: 'fpzn-r8uh', name: 'Parking Services Penalty Charge Notices 2025-26', file: 'pcn-days-2025.json', page: PORTAL + 'd/fpzn-r8uh' },
  suspensions: { id: 'av3b-8trg', name: 'Camden Parking Suspensions', page: PORTAL + 'd/av3b-8trg' },
  osm: { url: 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', file: 'osm-ways.json', query: OSM_QUERY, page: 'https://www.openstreetmap.org/copyright' },
  holidays: { url: 'https://www.gov.uk/bank-holidays.json', file: 'bank-holidays.json', page: 'https://www.gov.uk/bank-holidays' },
};

// ---------- hours ------------------------------------------------------------------------------------

const DAY = { sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6 };
const TOKEN = /(thurs|thur|thu|tues|tue|mon|wed|fri|sat|sun)|(at any time)|(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})|(-)/g;

/**
 * The Council's hours as the bay's sign gives them → { windows: [{ days, from, to }] } in minutes after midnight (`to` 1440
 * for a window ending at midnight, below `from` for one past it), or { why } when it can't be read:
 *   "mon-fri 08:30-18:30, sat 08:30-13:30", "at any time", "mon-fri 08:30-23:00 & sat-sun at any time",
 *   "mon, tue, wed & fri 09:00 -11:00 & thurs, sat 08:30 -11:00", "Mon-Wed, Fri & Sun at any time and Thur & Sat 18:00-07:00".
 * Days run until the hours that follow them; hours with no days of their own take the days before them; "at any time" with
 * no days is every day.
 */
export function parseHours(text) {
  const s = String(text ?? '').toLowerCase().trim();
  if (!s) return { why: 'no hours' };
  const windows = [];
  let days = [], fresh = true, range = false;   // the day group being read; a group ends once hours follow it
  for (const m of s.matchAll(TOKEN)) {
    if (m[1]) {
      const d = DAY[m[1]];
      if (fresh) { days = []; fresh = false; }
      if (range && days.length) { for (let x = days[days.length - 1]; x !== d; x = (x + 1) % 7) days.push((x + 1) % 7); }
      else days.push(d);
      range = false;
      continue;
    }
    if (m[7]) { range = !fresh && days.length > 0; continue; }
    const on = days.length ? [...new Set(days)].sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
    fresh = true; range = false;
    if (m[2]) { windows.push({ days: on, from: 0, to: 1440 }); continue; }
    const from = +m[3] * 60 + +m[4], to0 = +m[5] * 60 + +m[6];
    if (+m[3] > 24 || +m[5] > 24 || +m[4] > 59 || +m[6] > 59) return { why: `hours "${m[0]}"` };
    const to = to0 === 0 ? 1440 : to0;
    if (from === to) return { why: `empty window "${m[0]}"` };
    windows.push({ days: on, from, to });
  }
  return windows.length ? { windows } : { why: `hours "${String(text).trim()}"` };
}

// ---------- what each bay means for a car without a permit ---------------------------------------------------------

// permit: permit holders only in its hours (residents' or any Camden permit for the zone)
// paid: pay by phone in its hours (every pay sign read says so); shared use bays are paid for a car without a permit
// loading: loading only in its hours; no: a doctors' or market trader bay, not for a car in its hours
// held: a bay a car can't use in its hours that the Council enforces on bank holidays too (its public holiday page, read
//   15 December 2026: Blue Badge, green badge and dedicated disabled bays, car club, electric charging, diplomatic and coach
//   bays), and the ones that page doesn't name (taxi ranks, ambulance, police, bike and cycle hire, bicycles), kept enforced:
//   CURB stricter, never looser; moto: solo motorcycles only, never a car, bank holidays too
// free: free parking; other: not said. Outside its hours a bay is free (the general rule: a bay's sign governs only its hours).
// On bank holidays the Council enforces neither resident, shared use and paid bays nor loading, doctors' and trader bays.
export const USE = {
  'permit holders only': 'permit', 'resident permit holders only': 'permit', '(off-street) permit holders only': 'permit',
  '(off-street) protected permit holders only': 'permit',
  'paid-for': 'paid', 'paid-for / permit holders': 'paid', 'paid-for / resident permit holders': 'paid', 'loading / paid-for': 'paid',
  'trader / paid-for': 'paid', 'trader / permit holders / paid-for': 'paid',
  loading: 'loading', 'loading / resident permit holders': 'loading',
  doctor: 'no', trader: 'no', 'trader / permit holders': 'no', 'trader / resident permit holders': 'no',
  'disabled (blue badge)': 'held', 'disabled (dedicated)': 'held', 'disabled (green permit)': 'held', 'loading / disabled (blue badge)': 'held',
  'electric vehicle recharging': 'held', 'permit holders ev charging only': 'held', 'car club': 'held', diplomatic: 'held',
  'free (buses)': 'held', 'paid-for (buses)': 'held', 'free (buses)  / loading': 'held',
  'dockless bike hire': 'held', 'cycle hire': 'held', 'taxi rank': 'held', ambulance: 'held', police: 'held', 'free (bicycles)': 'held',
  'solo motorcycles': 'moto', 'paid-for (solo motorcycles only)': 'moto',
  free: 'free',
  'loading / parking': 'other',
};
// A quarter hour's state for a car without a permit, ranked: where two bays of one stretch disagree, the stricter wins.
// HELD: no parking that bank holidays don't stop (the `held` bays).
export const ST = { UNKNOWN: 0, FREE: 1, PAID: 2, PERMIT: 3, NO: 4, HELD: 5, OTHER: 6 };
const IN_HOURS = { permit: ST.PERMIT, paid: ST.PAID, loading: ST.NO, no: ST.NO, held: ST.HELD, free: ST.FREE, other: ST.OTHER };

/** One bay's week → { slots: Uint8Array(672) of ST } or { why }. A motorcycle bay is never a car's; a free bay is free. */
export function bayWeek(bay) {
  const use = USE[String(bay.restriction_type || '').trim()];
  if (!use) return { why: `type "${bay.restriction_type}"` };
  const slots = new Uint8Array(SLOTS);
  if (use === 'moto') return { slots: slots.fill(ST.HELD), use };
  if (use === 'free') return { slots: slots.fill(ST.FREE), use };
  const h = parseHours(bay.times_of_operation);
  if (h.why) return { why: h.why };
  slots.fill(ST.FREE);
  for (const i of new Set(h.windows.flatMap(windowSlots))) slots[i] = IN_HOURS[use];
  return { slots, use };
}

// ---------- the price an hour --------------------------------------------------------------------------

/**
 * A pay by phone bay's tariff as the Council writes it → the span a car pays an hour, from the cheapest band to the dearest with
 * its air quality surcharge: "EV: £4.05 / 1: £4.87 (AQ surcharge: Petrol: £1.21 / Diesel: £2.43) / 2: £6.33(AQ surcharge: Petrol:
 * £1.58 / Diesel: £3.17)" → ['£4.05', '£9.50'] (an electric car £4.05, a band 2 diesel £6.33 + £3.17). null when it isn't a car's
 * tariff by band (a motorcycle's by the day, a coach's).
 */
export function tariffSpan(text) {
  const bands = [...String(text || '').matchAll(/(?:^|\/)\s*(EV|\d):\s*£(\d+\.\d{2})\s*(?:\(AQ surcharge: Petrol: £(\d+\.\d{2}) \/ Diesel: £(\d+\.\d{2})\))?/g)]
    .map((m) => ({ base: +m[2], most: +m[2] + Math.max(+(m[3] || 0), +(m[4] || 0)) }));
  if (bands.length < 2) return null;
  const pounds = (v) => '£' + v.toFixed(2);
  return [pounds(Math.min(...bands.map((x) => x.base))), pounds(Math.max(...bands.map((x) => x.most)))];
}

// ---------- a side's rule ------------------------------------------------------------------------------

export const FLAG = { NOT_SUSPENDED: 1, NO_PARKING: 32, PAID: 128, PERMIT: 256 };

/**
 * A block side's rule from its bays (`bays` = [{ len (m of kerb), slots }]), quarter hour by quarter hour: restricted where
 * more than half the bays' kerb is restricted (permit holders, or loading and bays a car can't use: the larger of the two
 * names it); held, so bank holidays don't stop it, where the bays the Council enforces on them alone are more than half
 * (on a bank holiday those are the side's only restriction, the rule of most of its bays still); else paid or free as most
 * of the kerb open to parking is (a tie: paid). A side paid at some hours and restricted at others is left out (CURB draws
 * one kind a side), and so is one where "other" bays lead.
 * → { kind: 'free' | 'paid' | 'never' | 'timed', week: Uint8Array(672) of ST } or { skip: why }.
 */
export function sideWeek(bays) {
  const total = bays.reduce((s, b) => s + b.len, 0), week = new Uint8Array(SLOTS);
  if (!total) return { skip: 'no kerb' };
  for (let i = 0; i < SLOTS; i++) {
    const by = [0, 0, 0, 0, 0, 0, 0];
    for (const b of bays) by[b.slots[i]] += b.len;
    if (by[ST.OTHER] >= total / 2) return { skip: 'other' };
    const no = by[ST.NO] + by[ST.HELD];
    if (by[ST.HELD] > total / 2) week[i] = ST.HELD;
    else if (by[ST.PERMIT] + no > total / 2) week[i] = by[ST.PERMIT] >= no ? ST.PERMIT : ST.NO;
    else week[i] = by[ST.PAID] >= by[ST.FREE] && by[ST.PAID] > 0 ? ST.PAID : ST.FREE;
  }
  const shutAt = (s) => s === ST.PERMIT || s === ST.NO || s === ST.HELD, shut = week.some(shutAt);
  if (week.includes(ST.PAID) && shut) return { skip: 'paid and restricted' };
  const kind = week.includes(ST.PAID) ? 'paid' : !shut ? 'free' : week.every(shutAt) ? 'never' : 'timed';
  return { kind, week };
}

/** A side's CURB rules: paid runs (flag 128), permit runs (32 | 256), other no parking runs (32) and held ones (1 | 32: bank
 *  holidays don't stop them), seven all-day rules for a side restricted at every hour (the never kind: 1 | 32, or 1 | 32 | 256
 *  when it is permit holders only at every hour, which the page words as its sign: "Permit holders only / Any time"), none for a
 *  free side. Bank holidays stop every rule without flag 1: the paid, permit and loading hours (city.json holidayRule 'all'). */
export function rulesOf({ kind, week }) {
  if (kind === 'free') return [];
  if (kind === 'never') {
    const flags = FLAG.NOT_SUSPENDED | FLAG.NO_PARKING | (week.every((s) => s === ST.PERMIT) ? FLAG.PERMIT : 0);
    return [0, 1, 2, 3, 4, 5, 6].map((d) => [d, 0, 24, 31, 0, flags]);
  }
  if (kind === 'paid') return weekRules(week, ST.PAID, FLAG.PAID);
  return [...weekRules(week, ST.PERMIT, FLAG.NO_PARKING | FLAG.PERMIT), ...weekRules(week, ST.NO, FLAG.NO_PARKING),
    ...weekRules(week, ST.HELD, FLAG.NOT_SUSPENDED | FLAG.NO_PARKING)]
    .sort((a, b) => a[0] - b[0] || String(a[1]).localeCompare(String(b[1]), 'en', { numeric: true }));
}

// ---------- geometry (metres around Camden) -----------------------------------------------------------------

const LAT0 = 51.54, LON0 = -0.16, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111250;
export const xy = ([lon, lat]) => [(lon - LON0) * KX, (lat - LAT0) * KY];
export function lineLen(c) {
  let s = 0;
  for (let i = 1; i < c.length; i++) { const a = xy(c[i - 1]), b = xy(c[i]); s += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return s;
}
/** A point against a line: the distance to it, how far along it the nearest point is (m), and which side ('L' or 'R'
 *  looking from the line's first point to its last). */
export function along(pt, coords) {
  const [px, py] = xy(pt);
  let best = null, run = 0;
  for (let k = 1; k < coords.length; k++) {
    const [ax, ay] = xy(coords[k - 1]), [bx, by] = xy(coords[k]), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    if (l2) {
      const s = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)), d = Math.hypot(px - ax - s * dx, py - ay - s * dy);
      if (!best || d < best.d) best = { d, t: run + s * l, side: dx * (py - ay) - dy * (px - ax) > 0 ? 'L' : 'R' };
    }
    run += l;
  }
  return best;
}
/** Every [lon, lat] of a GeoJSON geometry (a bay's outline is a LineString, sometimes a multi part or a polygon). */
export function pointsOf(g) {
  const out = [];
  const walk = (c) => { if (typeof c[0] === 'number') out.push(c); else for (const x of c) walk(x); };
  if (!g) return out;
  if (g.type === 'GeometryCollection') for (const x of g.geometries || []) out.push(...pointsOf(x));
  else if (g.coordinates) walk(g.coordinates);
  return out;
}

/**
 * The bay on a block: every point of its outline against the block's line. → { d (m from the line, the median of its
 * points), side ('L' | 'R', most of its points), t0, t1 (the stretch of kerb it covers, m along the block) } or null when
 * most of it lies past the block's ends (around the corner, or on a part of the street the block doesn't reach).
 */
export function placeBay(points, coords) {
  const hits = points.map((p) => along(p, coords)).filter(Boolean);
  if (!hits.length) return null;
  const len = lineLen(coords), inside = hits.filter((h) => h.t > 0.5 && h.t < len - 0.5).length;
  if (inside * 2 < hits.length) return null;
  const ds = hits.map((h) => h.d).sort((a, b) => a - b), L = hits.filter((h) => h.side === 'L').length;
  return { d: ds[Math.floor(ds.length / 2)], side: L * 2 >= hits.length ? 'L' : 'R', t0: Math.min(...hits.map((h) => h.t)), t1: Math.max(...hits.map((h) => h.t)) };
}
/** The length of the union of [t0, t1] stretches, clipped to [0, len]. */
export function covered(stretches, len) {
  const s = stretches.map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let sum = 0, cur = null;
  for (const [a, b] of s) { if (!cur || a > cur[1]) { if (cur) sum += cur[1] - cur[0]; cur = [a, b]; } else cur[1] = Math.max(cur[1], b); }
  return sum + (cur ? cur[1] - cur[0] : 0);
}
/** How much of a side's kerb the bays cover: their stretches over the block less 10 m at each end, where the junction takes
 *  the kerb (no parking within 10 m of a junction; at least half the block). A side is drawn from MIN_COVER: under it most of
 *  its kerb is yellow line or dropped kerb, which the Council's data doesn't list. */
export const MIN_COVER = 0.4;
export const cover = (bayM, blockM) => bayM / Math.max(blockM - 20, blockM / 2);

// ---------- streets: OpenStreetMap ways cut into blocks -----------------------------------------------------------

const RANK = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, unclassified: 4, residential: 3, living_street: 2, road: 2, service: 1, pedestrian: 0 };
const rankOf = (hw) => RANK[String(hw || '').replace(/_link$/, '')] ?? 0;
/** A street name to compare the Council's with OpenStreetMap's: "King’s Cross Road" = "Kings Cross Road", "St. John's" = "St Johns". */
export const normName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'.,]/g, '').replace(/\s+/g, ' ').trim();

/**
 * Named ways ([{ id, name, highway, nodes: [node ids], coords: [[lon, lat]] }]) → blocks: each street from one junction to
 * the next (a node where three way ends meet, or where the name changes), the ways of one street drawn end to end joined.
 * → [{ id: 'o<node>-<node>', name, highway, nodes, coords, ends: [cross street at the first point, at the last] }]
 */
export function buildBlocks(ways) {
  const deg = new Map(), names = new Map(), rankAt = new Map();
  for (const w of ways) w.nodes.forEach((n, i) => {
    const end = i === 0 || i === w.nodes.length - 1;
    deg.set(n, (deg.get(n) || 0) + (end ? 1 : 2));
    if (!names.has(n)) names.set(n, new Map());
    const m = names.get(n); m.set(w.name, Math.max(m.get(w.name) ?? -1, rankOf(w.highway)));
  });
  const cut = (n) => deg.get(n) !== 2 || names.get(n).size > 1;
  // 1. each way cut at the junctions inside it
  const pieces = [];
  for (const w of ways) {
    let start = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (i < w.nodes.length - 1 && !cut(w.nodes[i])) continue;
      pieces.push({ name: w.name, highway: w.highway, way: w.id, nodes: w.nodes.slice(start, i + 1), coords: w.coords.slice(start, i + 1) });
      start = i;
    }
  }
  // 2. pieces of one street that meet at a node no other street touches are one block
  const at = new Map();
  pieces.forEach((p, i) => { for (const n of [p.nodes[0], p.nodes[p.nodes.length - 1]]) { if (!at.has(n)) at.set(n, []); at.get(n).push(i); } });
  const used = new Uint8Array(pieces.length), blocks = [];
  const nextAt = (n, from) => (cut(n) ? null : (at.get(n) || []).find((j) => j !== from && !used[j] && pieces[j].name === pieces[from].name) ?? null);
  // the cross street at a node: the other street there, the biggest road first
  const crossAt = (n, own) => [...(names.get(n) || new Map()).entries()].filter(([nm]) => nm !== own)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || '';
  for (let i = 0; i < pieces.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    let nodes = pieces[i].nodes.slice(), coords = pieces[i].coords.slice(), hw = pieces[i].highway;
    for (const forward of [true, false]) {
      for (let guard = 0; guard < 500; guard++) {
        const n = forward ? nodes[nodes.length - 1] : nodes[0], j = nextAt(n, i);
        if (j == null) break;
        used[j] = 1;
        let pn = pieces[j].nodes, pc = pieces[j].coords;
        const startsHere = pn[0] === n;
        if (forward !== startsHere) { pn = pn.slice().reverse(); pc = pc.slice().reverse(); }
        if (forward) { nodes = nodes.concat(pn.slice(1)); coords = coords.concat(pc.slice(1)); }
        else { nodes = pn.slice(0, -1).concat(nodes); coords = pc.slice(0, -1).concat(coords); }
        if (rankOf(pieces[j].highway) > rankOf(hw)) hw = pieces[j].highway;
      }
    }
    blocks.push({ name: pieces[i].name, highway: hw, nodes, coords, ends: [crossAt(nodes[0], pieces[i].name), crossAt(nodes[nodes.length - 1], pieces[i].name)] });
  }
  // ids from the end nodes, stable while those junctions stay in OpenStreetMap
  const seen = new Map();
  for (const b of blocks) {
    const a = b.nodes[0], z = b.nodes[b.nodes.length - 1], base = 'o' + Math.min(a, z) + '-' + Math.max(a, z);
    const k = (seen.get(base) || 0) + 1;
    seen.set(base, k);
    b.id = k === 1 ? base : base + '-' + k;
  }
  return blocks;
}

/** OpenStreetMap's ways (Overpass `out geom`) → [{ id, name, highway, nodes, coords }], without driveways, parking aisles,
 *  footways inside estates and other service ways no one parks along. */
export function waysOf(osm) {
  const SKIP_SERVICE = new Set(['driveway', 'parking_aisle', 'parking', 'emergency_access', 'garages', 'drive-through']);
  return (osm.elements || []).filter((e) => e.type === 'way' && e.tags && e.tags.name && e.geometry && e.nodes && e.nodes.length === e.geometry.length
    && !(e.tags.highway === 'service' && SKIP_SERVICE.has(e.tags.service)) && e.tags.area !== 'yes')
    .map((e) => ({ id: e.id, name: e.tags.name.trim(), highway: e.tags.highway, nodes: e.nodes, coords: e.geometry.map((g) => [g.lon, g.lat]) }));
}

// ---------- the Council's facts and words --------------------------------------------------------------------------

export const PAGES = {
  cpz: 'https://www.camden.gov.uk/controlled-parking-zones',
  holidays: 'https://www.camden.gov.uk/parking-public-holidays',
  suspensions: 'https://www.camden.gov.uk/parking-bay-suspensions',
  pcnLevels: 'https://www.london.gov.uk/md3328-london-councils-request-approval-increase-parking-and-traffic-enforcement-penalty-charges-and',
  pcnPage: 'https://www.camden.gov.uk/changes-to-penalty-charge-fees',   // the Council's own page on the April 2025 levels (found by search)
  ogl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
};
// The zones by their code, in the Council's names (vf6e-iymu); CA-L has none there
export const ZONE_NAMES = { 'CA-B': 'Belsize', 'CA-C': 'Holborn and Covent Garden', 'CA-D': "King's Cross", 'CA-E': 'Bloomsbury', 'CA-F': 'Camden Town',
  'CA-G': 'Somers Town', 'CA-H': 'Hampstead', 'CA-J': 'Primrose Hill', 'CA-K': 'Kilburn Priory', 'CA-L': 'Kentish Town West', 'CA-M': 'East Kentish Town',
  'CA-N': 'Camden Square', 'CA-P': 'Fortune Green and West End', 'CA-Q': 'Kilburn', 'CA-R': 'Swiss Cottage', 'CA-S': 'Redington and Frognal',
  'CA-U': 'Highgate', 'CA-V': 'North End', 'CA-X': 'Elm Village' };

/** England and Wales bank holidays (GOV.UK, OGL) for the given years → { "2026-12-25": "Christmas Day", ... } */
export function bankHolidays(govuk, years) {
  const ev = (govuk && govuk['england-and-wales'] && govuk['england-and-wales'].events) || [];
  const out = {};
  for (const e of ev) if (years.includes(+e.date.slice(0, 4))) out[e.date] = e.title.replace(/’/g, "'") + (/substitute/i.test(e.notes || '') ? ' (substitute day)' : '');
  return out;
}
export const HOLIDAY_NOTE = 'England and Wales bank holidays from GOV.UK. On them the Council doesn\'t enforce resident and shared use bays, single yellow lines, paid for, business permit, doctors\', loading and market trader bays; it still enforces double yellow lines, loading bans, bus stops, car club, coach and diplomatic bays, Blue Badge, green badge and dedicated disabled bays, electric charging bays and suspended bays (its public holiday page, read 15 December 2026): those hours carry flag 1. Its PCNs agree (pcnCheck). Its Christmas table for 2026-27: 23 and 24 December enforced, 25 December no enforcement at all, 28 December and 1 January bank holidays.';

/** Whether the Council enforces its permit and pay by phone bays on bank holidays, from last year's PCNs (codes 11, 05, 12, 16,
 *  19) by day: an ordinary weekday's average against each bank holiday, and the days around Christmas. */
export function holidayCheck(days, hols) {
  const n = Object.fromEntries((days || []).map((x) => [String(x.d).slice(0, 10), +x.n]));
  const dates = Object.keys(n), inRange = Object.keys(hols).filter((d) => d >= dates[0] && d <= dates[dates.length - 1]);
  const weekdays = dates.filter((d) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6 && !hols[d]; });
  const avg = Math.round(weekdays.reduce((t, d) => t + n[d], 0) / (weekdays.length || 1));
  const christmas = Object.fromEntries(['2025-12-23', '2025-12-24', '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-02'].map((d) => [d, n[d] || 0]));
  return { codes: '11, 05, 12, 16, 19 (pay by phone, permit and shared use bays)', ordinaryWeekday: avg, bankHolidays: Object.fromEntries(inRange.map((d) => [d, n[d] || 0])), christmas,
    reading: `On the ${inRange.length} bank holidays the Council wrote ${inRange.reduce((t, d) => t + (n[d] || 0), 0)} such PCNs in all, against ${avg} on an ordinary weekday: it doesn't enforce these bays on bank holidays. On 24 December 2025 it wrote ${n['2025-12-24'] || 0}: Christmas Eve is enforced, so it is not a holiday here.` };
}

/** data/camden/city.json: the facts the page and the alert server read; `bounds`, `fetched` and `holidays` from the build. */
/** The welcome card's neighbourhoods: each zone, framed by its outline (vf6e-iymu's polygons, sub-zones together). */
export function zoneHoods(rows) {
  const box = {};
  for (const r of rows || []) {
    const code = String(r.controlled_parking_zone_code || '').replace(/^CA([A-Z])$/, 'CA-$1');
    if (!ZONE_NAMES[code] || !r.location) continue;
    const b = (box[code] = box[code] || [180, 90, -180, -90]);
    for (const [lo, la] of pointsOf(r.location)) { b[0] = Math.min(b[0], lo); b[1] = Math.min(b[1], la); b[2] = Math.max(b[2], lo); b[3] = Math.max(b[3], la); }
  }
  return Object.entries(box).map(([code, b]) => ({ name: `${ZONE_NAMES[code]} (${code})`, bbox: b.map((v) => v.toFixed(4)).join(',') }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function cityJson({ bounds, fetched, holidays, neighborhoods = [] }) {
  const read = '2026-12-14';
  return {
    id: 'camden', name: 'Camden', region: 'United Kingdom', tz: 'Europe/London',
    center: [51.5418, -0.1468], zoom: 15, bounds,   // Camden Town, where the pay by phone bays, the resident bays and the evening hours meet
    languages: ['en-GB'],
    neighborhoods,   // the zones, framed by their outlines
    holidays, holidaysSource: SOURCES.holidays.page, holidayRule: 'all',
    fine: '£160', tow: 'sometimes', fineSource: PAGES.pcnPage,
    fineNote: 'Camden is a band A borough: parking in a permit bay without a permit is a £160 penalty charge notice (PCN), £80 if paid within 14 days; not paying or overstaying in a pay by phone bay is £110, £55 within 14 days. A car in a suspended bay can be moved or removed to the car pound',
    agency: 'Camden Council, Parking Services', scheduleUrl: PAGES.cpz,
    kinds: true,   // pay by phone, never and free sides, as in Austin (lib/city.js, index.html KIND)
    currency: 'GBP',   // the JSON-LD's (scripts/cities/city-page.mjs)
    // the page reads the Council's parking bay suspensions live (lib/camden-suspensions.js, the SF tow line's place)
    suspensions: { dataset: SOURCES.suspensions.id, page: SOURCES.suspensions.page, license: 'OGL v3.0' },
    sources: [
      { name: 'Parking Bays (Camden Council)', url: SOURCES.bays.page, license: 'Open Government Licence v3.0', fetched: fetched.bays },
      { name: 'Camden Controlled Parking Zones (Camden Council)', url: SOURCES.zones.page, license: 'Open Government Licence v3.0', fetched: fetched.zones },
      { name: 'Camden Parking Suspensions (Camden Council), read live by the page', url: SOURCES.suspensions.page, license: 'Open Government Licence v3.0', fetched: read },
      { name: 'Parking Services Penalty Charge Notices, current financial year (Camden Council): the cross-check', url: SOURCES.pcns.page, license: 'Open Government Licence v3.0', fetched: fetched.pcns },
      // derived: segments.json's blocks are this source's ways, so the file is offered under its licence (its _meta.license)
      { name: 'Streets: OpenStreetMap contributors (Overpass API)', url: SOURCES.osm.page, license: 'ODbL 1.0', derived: true, fetched: fetched.osm },
      { name: 'UK bank holidays, England and Wales (GOV.UK)', url: SOURCES.holidays.page, license: 'Open Government Licence v3.0', fetched: fetched.holidays },
      { name: 'London penalty charge levels from 7 April 2025 (Mayor\'s decision MD3328)', url: PAGES.pcnLevels, license: 'GLA page', fetched: read },
    ],
    // The Open Government Licence asks for this statement; the Council's datasets name "London Borough of Camden"
    credit: 'Parking data from Camden Council, under the Open Government Licence v3.0. Streets © OpenStreetMap contributors (ODbL).',
    creditUrl: SOURCES.bays.page,
    // every pay plate read in Street View (6 of 6, 15 December 2026) says "Pay by phone ... quoting location NNNNN" and a maximum
    // stay; the data's maximum stay disagreed with 2 of them, so it is left out and the page sends people to the sign for it
    paidNote: 'Quote the location number on the bay\'s sign · check the sign for the maximum stay',
    paidAfterpass: 'Not paying or overstaying: a £110 penalty charge notice, £55 if paid within 14 days.',
    // the line under the facts of a side with no permit hours (a Blue Badge, car club or loading bay), where the permit line
    // (words.afterpass) would be wrong: about 300 of the 2,595 sides
    noPermitAfterpass: 'Parking against the sign: a £160 penalty charge notice, £80 if paid within 14 days.',
    words: {
      what: 'parking rules', tagline: 'the permit, pay by phone and loading bays of every street',
      // the about pages' word for the Council (scripts/cities/city-pages.mjs): "the Council's holidays", not "the City's"
      owner: 'Council',
      source: 'Camden Council\'s open data',
      rule: 'Most Camden streets are permit holders only in the zone\'s hours, usually Monday to Friday 8.30am to 6.30pm: without a permit, park in a pay by phone bay or come back after the hours on the sign.',
      afterpass: 'Permit holders only: a car without the zone\'s permit can be given a £160 penalty charge notice, £80 if paid within 14 days. Outside the hours anyone can park.',
      dataNotes: 'The bays come from Camden Council\'s parking bay data; each bay was put on the side of the street it lies on, and a side shows the rule of most of its bays, hour by hour. Yellow lines aren\'t in the data: a single yellow line follows the zone\'s hours on its entry sign, a double yellow line is no waiting at any time. A street the map leaves blank is missing from the data, not free.',
      alerts: 'Alerts and calendar reminders run on London time. They come before a side\'s permit or loading hours start. Pay by phone and free sides have none.',
      holidays: 'The Council doesn\'t enforce permit, resident, shared use, pay by phone and loading bays on bank holidays. Double yellow lines, loading bans, Blue Badge and car club bays still apply. CURB\'s colours and alerts already know.',
      faq: [
        ['Where can I park without a permit?', 'In a pay by phone bay or a shared use bay, quoting the location number on its sign, up to the maximum stay the sign gives. Outside a zone\'s hours, also in permit bays and on single yellow lines. Never on a double yellow line, in a Blue Badge, car club or electric charging bay.'],
        ['What are the zones?', 'Camden is split into controlled parking zones (CPZ), CA-B Belsize to CA-X Elm Village. Each has its hours on the signs where you drive in; a bay\'s own sign can give other hours, and the bay\'s sign wins.'],
        ['What is a bay suspension?', 'The Council suspends bays for removals, building and road works, filming and events, with yellow signs on the bay. CURB shows a suspension on the street\'s card while it\'s on or starts within 3 days. Parking in a suspended bay gets a penalty charge notice, and the car can be moved.'],
      ],
    },
    og: { h1: 'Know where to<br>park in Camden', sub: 'Camden parking rules, street by street: the permit, pay by phone and loading bays, with alerts.',
      from: 'from Camden Council open data', no: 'PERMIT HOLDERS', days: 'MON TO FRI', time: '8.30 <small>AM</small> <span class="to">to</span> 6.30 <small>PM</small>',
      tow: '', plate: 'Free until <em>Mon 8.30am</em>' },
  };
}

// ---------- build --------------------------------------------------------------------------------------

async function fetchRetry(url, opts = {}, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const text = await r.text();
      if (!/^\s*[[{]/.test(text)) throw new Error(`not JSON from ${url}: ${text.slice(0, 120)}`);
      return JSON.parse(text);
    } catch (e) {
      if (i >= tries) throw e;
      log(`retry ${i} (${e.message})`);
      await new Promise((res) => setTimeout(res, 3000 * i));
    }
  }
}
const soda = (id, q) => PORTAL + 'resource/' + id + '.json?' + Object.entries(q).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
async function cached(name, fetcher, refresh) {
  const f = CACHE + name;
  if (!refresh && fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  log('fetching', name, '…');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}
// The PCNs the cross-check reads: parking in a permit, shared use or pay by phone bay, a loading bay or a suspended one, with
// the officer's GPS fix, a page at a time (never the vehicle, the case or anything about the person)
async function fetchPcns() {
  const out = [];
  for (let off = 0; ; off += 50000) {
    const page = await fetchRetry(soda(SOURCES.pcns.id, { $select: 'contravention_date,contravention_code,street,latitude,longitude',
      $where: "spatial_accuracy='Civil Enforcement Officer GPS Location' AND (starts_with(contravention_code,'11') OR starts_with(contravention_code,'05') OR starts_with(contravention_code,'12') OR starts_with(contravention_code,'16') OR starts_with(contravention_code,'19') OR starts_with(contravention_code,'25') OR starts_with(contravention_code,'21'))",
      $order: 'contravention_date', $limit: 50000, $offset: off }));
    out.push(...page);
    if (page.length < 50000) return out;
  }
}
const tally = (arr, key) => arr.reduce((o, x) => { const k = key(x); o[k] = (o[k] || 0) + 1; return o; }, {});
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r1 = (v) => Math.round(v * 10) / 10;
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// a London wall time "2026-08-17T11:24:33.000" → the quarter hour of the week it falls in
const slotOf = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s); if (!m) return null;
  const dow = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay(); return { iso: `${m[1]}-${m[2]}-${m[3]}`, slot: dow * 96 + Math.floor((+m[4] * 60 + +m[5]) / SLOT) }; };

async function main() {
  const refresh = process.argv.includes('--refresh');
  const bays = await cached(SOURCES.bays.file, () => fetchRetry(soda(SOURCES.bays.id, { $limit: 50000, $order: 'unique_identifier' })), refresh);
  if (bays.length < 8000 || !('restriction_type' in bays[0]) || !('times_of_operation' in bays[0]) || !('epsg_4326_geojson_geometry' in bays[0]))
    throw new Error(`bays: ${bays.length} rows or a missing field (the dataset changed)`);
  const zones = await cached(SOURCES.zones.file, () => fetchRetry(soda(SOURCES.zones.id, { $limit: 200 })), refresh);
  const osm = await cached(SOURCES.osm.file, () => fetchRetry(SOURCES.osm.url, { method: 'POST', body: new URLSearchParams({ data: SOURCES.osm.query }) }), refresh);
  const govuk = await cached(SOURCES.holidays.file, () => fetchRetry(SOURCES.holidays.url), refresh);
  const pcns = await cached(SOURCES.pcns.file, fetchPcns, refresh);
  const pcnDays = await cached(SOURCES.pcnDays.file, () => fetchRetry(soda(SOURCES.pcnDays.id, { $select: 'date_trunc_ymd(contravention_date) as d, count(*) as n',
    $where: "(starts_with(contravention_code,'12') OR starts_with(contravention_code,'16') OR starts_with(contravention_code,'19') OR starts_with(contravention_code,'11') OR starts_with(contravention_code,'05')) AND contravention_date >= '2025-04-01T00:00:00' AND contravention_date < '2026-04-01T00:00:00'",
    $group: 'd', $order: 'd', $limit: 400 })), refresh);
  log(`${bays.length} bays, ${zones.length} zone rows, ${(osm.elements || []).length} OpenStreetMap ways, ${pcns.length} PCNs`);

  // 1. the streets
  const ways = waysOf(osm), blocks = buildBlocks(ways);
  const byName = new Map();
  for (const b of blocks) { const k = normName(b.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(b); b.len = lineLen(b.coords); }
  log(`${ways.length} named ways → ${blocks.length} blocks`);

  // 2. each bay on its block side
  const sides = new Map(), out = { noWeek: [], noBlock: [] }, types = tally(bays, (x) => x.restriction_type);
  const zoneOf = new Map();   // block id → { zone: count }
  for (const bay of bays) {
    const w = bayWeek(bay);
    if (w.why) { out.noWeek.push(`${bay.road_name}: ${bay.restriction_type}, ${w.why}`); continue; }
    let geo = null;
    try { geo = JSON.parse(bay.epsg_4326_geojson_geometry); } catch { /* no outline */ }
    const pts = pointsOf(geo);
    if (!pts.length) { out.noBlock.push(`${bay.road_name} (${bay.unique_identifier}): no outline`); continue; }
    // the block of its own road nearest to it; a bay whose road has no named way there (a private road, an estate) is left
    // out rather than put on another street
    let hit = null;
    for (const b of byName.get(normName(bay.road_name)) || []) { const p = placeBay(pts, b.coords); if (p && p.d <= 30 && (!hit || p.d < hit.p.d)) hit = { b, p }; }
    if (!hit) { out.noBlock.push(`${bay.road_name} (${bay.restriction_type})`); continue; }
    const key = hit.b.id + '|' + hit.p.side;
    if (!sides.has(key)) sides.set(key, []);
    sides.get(key).push({ len: Math.max(hit.p.t1 - hit.p.t0, 1), t0: hit.p.t0, t1: hit.p.t1, slots: w.slots, use: w.use, type: bay.restriction_type,
      zone: bay.controlled_parking_zone, hours: bay.times_of_operation, tariff: bay.tariff });
    const z = zoneOf.get(hit.b.id) || {}; z[bay.controlled_parking_zone] = (z[bay.controlled_parking_zone] || 0) + 1; zoneOf.set(hit.b.id, z);
  }
  log(`bays placed on ${sides.size} sides`, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));

  // 3. each side's rule: enough of its kerb in bays, then quarter hour by quarter hour
  const blockById = new Map(blocks.map((b) => [b.id, b]));
  const kept = new Map(), skipped = [], lens = { paid: 0, never: 0, timed: 0, free: 0 }, mainUse = {}, paidFacts = [], rates = {};
  for (const [key, bs] of sides) {
    const [id, lr] = key.split('|'), b = blockById.get(id), c = cover(covered(bs.map((x) => [x.t0, x.t1]), b.len), b.len);
    const r = c < MIN_COVER ? { skip: 'bays cover under 40% of its kerb' } : sideWeek(bs);
    const uses = tally(bs, (x) => x.type);
    if (r.skip) { skipped.push({ c: id, side: lr, s: b.name, why: r.skip, cover: r1(c * 100), uses: Object.keys(uses) }); continue; }
    const rules = rulesOf(r);
    const want = { paid: ['paid'], free: ['free'] }[r.kind] || ['permit', 'no', 'held', 'moto', 'loading'];
    const top = Object.entries(tally(bs.filter((x) => want.includes(x.use)), (x) => x.type)).sort((p, q) => q[1] - p[1])[0];
    lens[r.kind] += Math.min(bs.reduce((s, x) => s + x.len, 0), b.len);
    mainUse[r.kind] = mainUse[r.kind] || {}; if (top) mainUse[r.kind][top[0]] = (mainUse[r.kind][top[0]] || 0) + 1;
    // a paid side's tariff, the most common among its paid bays (for the paid card, once it shows prices; never a maximum stay)
    // a pay by phone side's price an hour (its paid bays' most common tariff, as a span by the car's band), named in segments.json's
    // `paid` table for the shared paid card; never a maximum stay (owner, 2026-12-15: the data's was wrong on 2 of 6 signs)
    if (r.kind === 'paid') {
      const paid = bs.filter((x) => x.use === 'paid'), most = (f) => Object.entries(tally(paid, f)).sort((p, q) => q[1] - p[1])[0]?.[0];
      const tariff = most((x) => x.tariff), span = tariffSpan(tariff);
      paidFacts.push({ c: id, side: lr, tariff, span });
      if (span) { const key = span.join('-').replace(/£/g, ''); rates[key] = { rate: span }; for (const rule of rules) rule.push(0, key); }
    }
    if (!kept.has(id)) kept.set(id, { b, sides: {} });
    kept.get(id).sides[lr] = { rules, kind: r.kind, week: r.week };
  }

  // 4. blocks: the street, its cross streets, its zone, both sides' labels
  const out2 = [], kinds = { paid: 0, never: 0, timed: 0, free: 0 };
  let ruleCount = 0;
  for (const [id, { b, sides: sd }] of kept) {
    const z = Object.entries(zoneOf.get(id) || {}).sort((p, q) => q[1] - p[1])[0]?.[0] || '';
    const code = z.replace(/^(CA-[A-Z]).*/, '$1'), hood = ZONE_NAMES[code] ? `${ZONE_NAMES[code]} (${code})` : '';
    const label = { L: compass(b.coords, 'L', xy) + ' side', R: compass(b.coords, 'R', xy) + ' side' };
    const d = ['L', 'R'].filter((lr) => sd[lr]).map((lr) => { kinds[sd[lr].kind]++; ruleCount += sd[lr].rules.length; return [lr, label[lr], sd[lr].rules]; });
    out2.push({ c: id, s: b.name, l: b.ends.filter(Boolean).join(' - '), ...(hood ? { h: hood } : {}), g: b.coords.map(([lo, la]) => [r6(lo), r6(la)]), d });
  }
  out2.sort((x, y) => x.c.localeCompare(y.c, 'en', { numeric: true }));
  const sideCount = Object.values(kinds).reduce((t, v) => t + v, 0);
  log(`${out2.length} blocks, ${sideCount} sides`, kinds, `${ruleCount} rules; skipped ${skipped.length} sides`, tally(skipped, (x) => x.why));

  // 5. the cross-check: each PCN with the officer's GPS fix against the block it was written on (the nearest drawn block within
  // 15 m; the side of its line the fix lies, which GPS gets wrong now and then): at that time the side should be restricted for a
  // car without a permit (permit, paid or no parking), never free. A permit or shared use bay PCN (12, 16, 19) reads "as the
  // sign" on a permit side, a pay by phone one (11, 05) on a paid side, a loading bay one (25) on a no parking side. Bank
  // holidays and PCNs on blocks CURB doesn't draw are counted apart.
  const drawn = out2.map((x) => ({ x, sides: Object.fromEntries(x.d.map(([lr]) => [lr, kept.get(x.c).sides[lr]])) }));
  const grid = new Map(), CELL = 150;
  const cellOf = ([lo, la]) => { const [px, py] = xy([lo, la]); return Math.floor(px / CELL) + ',' + Math.floor(py / CELL); };
  for (const d of drawn) { const cells = new Set(d.x.g.map(cellOf)); for (const k of cells) { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(d); } }
  const near = (pt) => { const [px, py] = xy(pt), cx = Math.floor(px / CELL), cy = Math.floor(py / CELL), seen = new Set(); let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of grid.get((cx + i) + ',' + (cy + j)) || []) {
      if (seen.has(d)) continue; seen.add(d); const a = along(pt, d.x.g); if (a && a.d <= 15 && (!best || a.d < best.a.d)) best = { d, a }; } return best; };
  const fam = (code) => (/^(12|16|19)/.test(code) ? 'permit' : /^(11|05)/.test(code) ? 'paid' : /^25/.test(code) ? 'loading' : /^21/.test(code) ? 'suspended' : null);
  const hols = bankHolidays(govuk, [2026, 2027]);
  const check = {};
  for (const p of pcns) {
    const f = fam(String(p.contravention_code || '')), at = slotOf(String(p.contravention_date || ''));
    if (!f || !at || !(+p.latitude) || f === 'suspended') continue;
    const c = (check[f] = check[f] || { pcns: 0, onDrawnBlock: 0, bankHoliday: 0, sideRestricted: 0, otherSideRestricted: 0, bothFree: 0, asTheSign: 0, examples: [] });
    c.pcns++;
    const hit = near([+p.longitude, +p.latitude]);
    if (!hit) continue;
    c.onDrawnBlock++;
    if (hols[at.iso]) { c.bankHoliday++; continue; }
    const st = (s) => (s ? (s.kind === 'never' ? ST.NO : s.week[at.slot]) : null);
    const shut = (s) => { const v = st(s); return v === ST.PAID || v === ST.PERMIT || v === ST.NO || v === ST.HELD; };
    const mine = hit.d.sides[hit.a.side], theirs = hit.d.sides[hit.a.side === 'L' ? 'R' : 'L'];
    if (shut(mine)) c.sideRestricted++;
    else if (shut(theirs)) c.otherSideRestricted++;
    else { c.bothFree++; if (c.examples.length < 12) c.examples.push(`${p.contravention_code} ${p.contravention_date.slice(0, 16)} ${DOW[new Date(at.iso + 'T12:00:00Z').getUTCDay()]} on ${hit.d.x.s} (${hit.d.x.c} ${hit.a.side})`); }
    const want = f === 'paid' ? [ST.PAID] : f === 'loading' ? [ST.NO, ST.HELD] : [ST.PERMIT];
    if ([mine, theirs].some((s) => want.includes(st(s)))) c.asTheSign++;
  }
  for (const c of Object.values(check)) {
    const n = c.onDrawnBlock - c.bankHoliday;
    c.share = n ? `${r1((100 * (c.sideRestricted + c.otherSideRestricted)) / n)}% written while the block reads restricted (${r1((100 * c.sideRestricted) / n)}% on the side the fix lies), ${r1((100 * c.bothFree) / n)}% while it reads free; ${r1((100 * c.asTheSign) / n)}% with a side of the bay's own kind then` : 'none';
  }
  log('PCN cross-check', Object.fromEntries(Object.entries(check).map(([k, v]) => [k, v.share])));

  // 6. write
  fs.mkdirSync(OUT, { recursive: true });
  const generated = new Date().toISOString();
  fs.writeFileSync(OUT + 'segments.json', JSON.stringify({
    _meta: { generated, preview: true, sources: [SOURCES.bays.page, SOURCES.osm.page],
      // the streets are OpenStreetMap's: this file is a derived database, offered under the ODbL (docs/multi-city/europe.md)
      license: 'Bays: Camden Council, Open Government Licence v3.0. Streets: © OpenStreetMap contributors, ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/); this file is offered under the ODbL.',
      format: 'CURB city segments (docs/multi-city/city-build.md): c = OpenStreetMap end node ids; pay by phone sides (flag 128, rule[7] naming the price an hour in `paid`), permit holders only (32 | 256), loading, doctors\' and trader hours (32), held no parking hours bank holidays don\'t stop (1 | 32), never sides (1 | 32, all week), free sides with no rules; a side not listed is not in the data' },
    paid: rates, b: out2 }));
  const fetched = (file) => new Date(fs.statSync(CACHE + file).mtimeMs).toISOString().slice(0, 10);
  const lats = out2.flatMap((x) => x.g.map((q) => q[1])), lngs = out2.flatMap((x) => x.g.map((q) => q[0]));
  const city = cityJson({ bounds: [[Math.min(...lats) - 0.002, Math.min(...lngs) - 0.002], [Math.max(...lats) + 0.002, Math.max(...lngs) + 0.002]].map((q) => q.map((v) => +v.toFixed(4))),
    holidays: bankHolidays(govuk, [2026, 2027]), neighborhoods: zoneHoods(zones),
    fetched: { bays: fetched(SOURCES.bays.file), zones: fetched(SOURCES.zones.file), pcns: fetched(SOURCES.pcns.file), osm: fetched(SOURCES.osm.file), holidays: fetched(SOURCES.holidays.file) } });
  fs.writeFileSync(OUT + 'city.json', JSON.stringify(city, null, 1) + '\n');
  const km = (m) => +(m / 1000).toFixed(1);
  const report = {
    generated, preview: true,
    in: { bays: bays.length, types, zoneRows: zones.length, osmWays: (osm.elements || []).length, namedWays: ways.length, blocks: blocks.length, pcns: pcns.length,
      osmTimestamp: osm.osm3s && osm.osm3s.timestamp_osm_base },
    meaning: { rule: 'What each restriction_type means for a car without a permit (USE in scripts/cities/camden.mjs); outside its hours a bay is free', USE },
    hours: { unreadable: out.noWeek.length, examples: out.noWeek.slice(0, 10) },
    placement: {
      method: 'Each bay on the block of its road (OpenStreetMap, the same name) nearest to it within 30 m, along it (not past its ends); its side is where most points of its outline lie, its stretch of kerb from where they fall along the block.',
      bays: { placed: bays.length - out.noWeek.length - out.noBlock.length, noBlock: out.noBlock.length },
      noBlockExamples: out.noBlock.slice(0, 15),
    },
    sides: { placed: sides.size, drawn: sideCount, skipped: skipped.length, skippedWhy: tally(skipped, (x) => x.why),
      skippedExamples: Object.fromEntries(Object.keys(tally(skipped, (x) => x.why)).map((why) => [why, skipped.filter((x) => x.why === why).slice(0, 8)
        .map((x) => `${x.s} (${x.c} ${x.side}, ${x.cover}% of its kerb): ${x.uses.join(', ')}`)])),
      coverRule: `A side is drawn when its bays cover ${MIN_COVER * 100}% or more of its kerb (the block's length less 10 m at each end, where the junction takes the kerb)` },
    out: { blocks: out2.length, sides: sideCount, bothSides: out2.filter((x) => x.d.length === 2).length, rules: ruleCount, byKind: kinds,
      km: Object.fromEntries(Object.entries(lens).map(([k, v]) => [k, km(v)])), mainUse,
      permitSides: [...kept.values()].reduce((t, k) => t + Object.values(k.sides).filter((s) => s.rules.some((r) => r[5] & 256)).length, 0),
      // timed sides with held hours (1 | 32), which bank holidays no longer stop (the Council's holiday page, 15 December 2026)
      heldSides: [...kept.values()].reduce((t, k) => t + Object.values(k.sides).filter((s) => s.kind === 'timed' && s.rules.some((r) => r[5] === (FLAG.NOT_SUSPENDED | FLAG.NO_PARKING))).length, 0),
      // sides for permit holders at every hour (1 | 32 | 256), "Permit holders only / Any time" on the page, not "No parking"
      allHoursPermitSides: [...kept.values()].reduce((t, k) => t + Object.values(k.sides).filter((s) => s.kind === 'never' && s.rules.every((r) => r[5] & FLAG.PERMIT)).length, 0),
      segmentsMB: +(fs.statSync(OUT + 'segments.json').size / 1e6).toFixed(2) },
    // for the shared paid card (hours and price only for Camden), once it is on main: each pay by phone side's tariff as the Council
    // writes it (by the vehicle's emissions: EV, band 1, band 2, plus an air quality surcharge for petrol and diesel)
    paidFacts: { sides: paidFacts.length, withPrice: paidFacts.filter((x) => x.span).length, spans: tally(paidFacts, (x) => (x.span ? x.span.join(' to ') : 'none')),
      tariffs: tally(paidFacts, (x) => x.tariff), examples: paidFacts.slice(0, 5) },
    holidays: { kept: Object.keys(city.holidays).length, source: city.holidaysSource, rule: HOLIDAY_NOTE, pcnCheck: holidayCheck(pcnDays, bankHolidays(govuk, [2025, 2026])) },
    ticketCheck: { source: SOURCES.pcns.page, period: pcns.length ? `${pcns[0].contravention_date.slice(0, 10)} to ${pcns[pcns.length - 1].contravention_date.slice(0, 10)}` : '',
      method: 'PCNs with the officer\'s GPS fix: the nearest drawn block within 15 m, at the time written. permit = codes 12, 16, 19 (a permit or shared use bay: restricted if permit, paid or no parking then); paid = 11, 05 (paid then); loading = 25 (no parking then).', ...check },
  };
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  for (const f of ['segments.json', 'city.json', 'report.json']) log(`wrote data/camden/${f} (${Math.round(fs.statSync(OUT + f).size / 1024)} KB)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e); process.exit(1); });
