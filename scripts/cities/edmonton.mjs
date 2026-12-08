#!/usr/bin/env node
// Edmonton, Alberta for CURB (built 2026-12-08, by docs/multi-city/city-build.md). Writes data/edmonton/ from the City of
// Edmonton's open data (data.edmonton.ca, Socrata, Open Government Licence - City of Edmonton):
//
//   1. Snow and Ice Clearing Route Status (8pdx-hfxi): the City's snow clearing routes as lines, each with its priority. The
//      Major Roadways (Phase 1) parking ban covers the Priority 1 and 2 roads (arterials, collectors, business districts and
//      bus routes: the City's snow and ice policy C409L and its service levels mailer). No layer of the roads that carry
//      the white "Seasonal No Parking" signs is published (checked 2026-12-08: the portal, gis.edmonton.ca).
//   2. Road Network (9j8t-zm52): every street segment between intersections, with its id (the block id), name, class,
//      address ranges and line. The Priority 1 and 2 lines are placed on it by geometry.
//   3. Parcel Addresses (ut27-nrpn): address points (house number and street, no names of people), to check the address
//      ranges' odd side.
//   4. City of Edmonton - Neighbourhoods (65fr-66s6): a block's neighbourhood.
//   Cross checks, report.json only: the snow clearing map's own centreline table (which centreline is which priority), the
//   ETS bus routes (GTFS shapes), Business Improvement Areas, the City's parking ban news releases (Media Releases,
//   r9z6-7mh8) and Parking Tickets Issued (xb8m-zs67, "SEASONAL PARKING BAN", dated, no place).
//
// The Phase 1 ban applies only while the City declares it (edmonton.ca's ban page says "There is no parking ban in effect at
// this time." when there is none). It follows CURB's switch (data/edmonton/winter.json, scripts/cities/winter.mjs), like
// Calgary's snow routes: city.json `winter.declared`, both sides at all hours on the days the switch is on. The Residential
// (Phase 2) ban is not mapped: see docs/multi-city/edmonton.md.
//
// Run: node scripts/cities/edmonton.mjs [--refresh]   (Node 18+; inputs cached in private/cache/edmonton/, about 90 MB)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/edmonton/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/edmonton/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[edmonton]', ...a);

export const SODA = 'https://data.edmonton.ca/resource/';
// The licence's own name, with a hyphen for its en dash (CURB's copy has no en dashes); every dataset below says "See Terms of
// Use", which is this licence (version 1.0, July 2022)
export const LICENCE = 'Open Government Licence - City of Edmonton';
export const LICENCE_URL = 'https://data.edmonton.ca/stories/s/City-of-Edmonton-Open-Data-Terms-of-Use/msh8-if28/';
export const INPUTS = {
  routes: { id: '8pdx-hfxi', file: 'route-status.json', what: 'Snow and Ice Clearing Route Status', page: 'https://data.edmonton.ca/d/8pdx-hfxi' },
  roads: { id: '9j8t-zm52', file: 'roads.json', what: 'Road Network', page: 'https://data.edmonton.ca/d/9j8t-zm52',
    select: 'centerlineid,road_segment_type_description,functional_class_code,responsible_party_description,street_name_full_abbrev,street_name_full,address_left_from,address_left_to,address_right_from,address_right_to,from_intersectionid,to_intersectionid,geometry',
    where: "centerline_type='Road'" },
  addresses: { id: 'ut27-nrpn', file: 'addresses.json', what: 'Parcel Addresses', page: 'https://data.edmonton.ca/d/ut27-nrpn',
    select: 'house_number,street_name,longitude,latitude', where: "object_type='PARCEL'" },
  hoods: { id: '65fr-66s6', file: 'neighbourhoods.json', what: 'City of Edmonton - Neighbourhoods', page: 'https://data.edmonton.ca/d/65fr-66s6',
    select: 'descriptive_name,geometry_multipolygon' },
  shapes: { id: '7f8n-igfx', file: 'bus-shapes.json', what: 'ETS Bus Schedule GTFS Data Feed - Route Shapes', page: 'https://data.edmonton.ca/d/7f8n-igfx' },
  busRoutes: { id: 'd577-xky7', file: 'bus-routes.json', what: 'ETS Bus Schedule GTFS Data Feed - Routes', page: 'https://data.edmonton.ca/d/d577-xky7',
    select: 'route_id,route_short_name,route_type' },
  bias: { id: '5yn6-xfv3', file: 'bias.json', what: 'Business Improvement Areas', page: 'https://data.edmonton.ca/d/5yn6-xfv3' },
  releases: { id: 'r9z6-7mh8', file: 'releases.json', what: 'Media Releases', page: 'https://data.edmonton.ca/d/r9z6-7mh8' },
  tickets: { id: 'xb8m-zs67', file: 'tickets-by-day.json', what: 'Parking Tickets Issued', page: 'https://data.edmonton.ca/d/xb8m-zs67' },
};
// The snow clearing map (gis.edmonton.ca SnowAndIceControl) reads this service; its table (layer 2, V_SNIC_ROUTES) says
// which centreline is on which route and priority. Read for the cross check only (no licence stated on the service).
export const SNIC_TABLE = 'https://gis.edmonton.ca/arcgisintegration/rest/services/SNIC/Public_SNIC_Map_SNICRouting_View/FeatureServer/2';
// The spring sweep's schedule layer (maps of edmonton.ca/streetsweeping): its dates, for the report only
export const SWEEP_LAYER = 'https://gis.edmonton.ca/arcgishosting/rest/services/Hosted/Sweep_Routes_view/FeatureServer/0';
export const BAN_PAGE = 'https://www.edmonton.ca/transportation/on_your_streets/seasonal-parking-ban';
// The City's mailout: "Vehicles left on the street during a ban may be ticketed $250 or towed."
export const MAILOUT = 'https://www.edmonton.ca/sites/default/files/public-files/documents/snic-parking-bans-mailout-english.pdf';
export const POLICY = 'https://www.edmonton.ca/sites/default/files/public-files/documents/procedure-c409l.pdf';
export const LEVELS = 'https://www.edmonton.ca/sites/default/files/public-files/assets/PDF/Snow-and-Ice-Service-Levels-Mailer.pdf';
// An unofficial JSON the ban page's address tool reads: the Phase 2 schedule by maintenance area (recorded, not built on)
export const AREAS_JSON = 'https://www.edmonton.ca/open-data/9130?queryParams=$select=*';

// ---------- facts (checked 2026-12-08; sources in city.json and docs/multi-city/edmonton.md) ------------------------------

// The Phase 1 rule is CURB's switch rule (city.json `winter` with `declared`): both sides closed at all hours on the days the
// switch is on. The City has called bans from November 8 (2022) to early March (2022, 2018); the season runs October 15 to
// April 15, in two lists of under 96 dates (a saved alert keeps 96 dates a rule: api/_spot.js).
export const BAN = { from: '2026-10-15', to: '2027-04-15', start: 0, end: 24, declared: true };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays (a ban has no holiday exception), 2 = towable ("may be ticketed
// $250 and/or towed"), 4 = applies only while the switch is on, 8 = closes both sides.
export const BAN_FLAGS = 15;
// Phase 1: the snow clearing routes of priority 1 ("Essential Roads": main freeways, bus routes, the downtown business district
// and hills) and 2 ("Arterial and Collector Roads": arterials, business districts, collectors, transit park and ride access).
// Policy C409L 2.8.2: "During Major Roadways (Phase 1) parking ban, no parking is permitted on arterial roadways, roadways within
// business districts and roadways marked with seasonal no parking signage (collector roadways)." Priority 3 (industrial and
// rural) and 4 (residential) roads are Phase 2's.
export const PHASE1 = new Set([1, 2]);
// The ban page and the City's releases name "arterial roads, collector roads, bus routes and roads within business improvement
// areas" without the priorities: the Road Network's arterial and collector classes, the bus routes and the BIA roads that no
// priority 1 or 2 line covers are added (the safe reading; how many of each is in report.json).
export const PHASE1_CLASS = /^(Arterial|Collector)/;
// Not streets anyone parks on: ramps, turn cutoffs and collector-distributor lanes (they stay in the list for placing the
// routes, so a ramp beside a road can claim its own stretch)
export const NOT_CURB = /ramp|cutoff|collector.?distributor/i;
// Transit centre loops ("Northgate TC NW") and parking lot roads carry buses or cars but no curb parking
export const NOT_STREET = /\bTC\b|parking lot/i;
// The bus shapes are placed on the streets like the routes, a little wider (they are drawn less closely to the centreline)
export const BUS_TOL = 12;
// Placing the routes: a segment is on a route when half its length or more lies within TOL metres of a route line running the
// same way (within ANGLE degrees). The route lines are drawn from the same centreline, so most lie on it.
export const TOL = 8, ANGLE = 25, HALF = 0.5, STEP = 5;

export const CITY = { id: 'edmonton', name: 'Edmonton', region: 'Alberta', tz: 'America/Edmonton',
  center: [53.5422, -113.4947], zoom: 14 };   // downtown, Jasper Avenue and 104 Street: Phase 1 roads all around
// Alberta's general holidays (HOLIDAYS_URL), as Calgary's. A ban has no holiday exception (flag 1); listed for the time core.
export const HOLIDAYS_URL = 'https://www.alberta.ca/alberta-general-holidays';
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-02-16': 'Alberta Family Day', '2026-04-03': 'Good Friday', '2026-05-18': 'Victoria Day',
  '2026-07-01': 'Canada Day', '2026-09-07': 'Labour Day', '2026-10-12': 'Thanksgiving Day', '2026-11-11': 'Remembrance Day',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-02-15': 'Alberta Family Day', '2027-03-26': 'Good Friday', '2027-05-24': 'Victoria Day',
  '2027-07-01': 'Canada Day', '2027-09-06': 'Labour Day', '2027-10-11': 'Thanksgiving Day', '2027-11-11': 'Remembrance Day',
  '2027-12-25': 'Christmas Day',
};

// ---------- the City's words --------------------------------------------------------------------------------------------------

const plain = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();

/** A snow clearing route's priority, 1 to 4, from the route status data; null when missing. */
export function priorityOf(r) {
  const p = Number(r && r.priority);
  return p >= 1 && p <= 4 && Math.floor(p) === p ? p : null;
}

/** The status line on the ban page (BAN_PAGE): the first alert box of the page's content. On 2026-12-08: { text: "There is
 *  no parking ban in effect at this time.", phase: 0 }. phase 1 or 2 when the box says that phase's ban is on or coming;
 *  null when the box is missing or says something else (a watcher then emails rather than guesses). */
export function statusLine(html) {
  const s = String(html);
  const m = /<div class="flex-alert[^"]*"[^>]*role="alert"[^>]*>([\s\S]*?)<\/div>/.exec(s);
  const text = m ? plain(m[1]) || null : null;
  let phase = null;
  if (text && /\bno (citywide )?parking ban\b|\bnot in effect\b|\b(ended|lifted|has ended)\b/i.test(text)) phase = 0;
  else if (text && /phase 2|residential/i.test(text) && /\b(in effect|begin\w*|declared|takes? effect|starting|start\w*)\b/i.test(text)) phase = 2;
  else if (text && /phase 1|major road|parking ban/i.test(text) && /\b(in effect|begin\w*|declared|takes? effect|starting|start\w*)\b/i.test(text)) phase = 1;
  return { text, phase };
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const isoOf = (t) => new Date(t).toISOString().slice(0, 10);
/** A parking ban news release, from its headline and the day it was issued: { phase: 1|2, kind: 'start'|'end', date, time }
 *  (time "HH:MM" when the headline says it), or null when the headline is not about a winter parking ban (the spring sweep's
 *  are skipped). "Citywide Phase 1 parking ban (major roads and bus routes) takes effect December 17 at 7 p.m." is
 *  { phase: 1, kind: 'start', date: '2025-12-17', time: '19:00' }. */
export function banRelease(headline, issued) {
  const h = plain(headline), day = String(issued || '').slice(0, 10);
  if (!/parking ban/i.test(h) || /sweep|spring|valley line|operational update|update on|media availability|input/i.test(h)) return null;
  const phase = /phase 2|residential/i.test(h) ? 2 : /phase 1|major road|priority 1|citywide parking ban|seasonal parking ban/i.test(h) ? 1 : null;
  const kind = /\b(ends?|ending|ended|lifted|conclu\w*)\b/i.test(h) ? 'end'
    : /\b(takes? effect|begins?|declared|starting|starts?|in effect|resumes?)\b/i.test(h) ? 'start' : null;
  if (!phase || !kind || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  // the date: "December 17", or a weekday ("ends Friday at 7 a.m.": the next one on or after the day issued), else the day
  let date = day;
  const md = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})\\b`, 'i').exec(h);
  if (md) {
    const y = Number(day.slice(0, 4)), mo = MONTHS.indexOf(md[1].toLowerCase()) + 1;
    // a January date in a December release is next year's
    date = `${mo < Number(day.slice(5, 7)) - 6 ? y + 1 : y}-${String(mo).padStart(2, '0')}-${md[2].padStart(2, '0')}`;
  } else {
    const wd = new RegExp(`\\b(${WEEKDAYS.join('|')})\\b`, 'i').exec(h);
    if (wd) { const want = WEEKDAYS.indexOf(wd[1].toLowerCase()); let t = Date.parse(day + 'T12:00:00Z'); while (new Date(t).getUTCDay() !== want) t += 864e5; date = isoOf(t); }
  }
  let time = null;
  const tm = /\bat (\d{1,2})(?::(\d{2}))? ?(a\.?m\.?|p\.?m\.?)/i.exec(h);
  if (tm) { let hr = Number(tm[1]) % 12; if (/^p/i.test(tm[3])) hr += 12; time = `${String(hr).padStart(2, '0')}:${tm[2] || '00'}`; }
  else if (/\bat noon\b/i.test(h)) time = '12:00';
  return { phase, kind, date, time };
}
/** The bans the releases describe: each start paired with the next end of the same phase within MAX_DAYS (Phase 2 has paused
 *  for cold for weeks). A start with no end runs DEFAULT_DAYS (Phase 1: the City's "three-to-five days"; Phase 2: "up to 14
 *  days"), and a second start after that closes it. [{ phase, from, to, fromTime, toTime, assumed? }], dates inclusive. */
export const DEFAULT_DAYS = { 1: 5, 2: 14 }, MAX_DAYS = { 1: 21, 2: 60 };
export function banWindows(releases) {
  const ev = releases.map((r) => ({ ...banRelease(r.headline, r.date_issued), headline: r.headline })).filter((x) => x.phase)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.kind === 'start' ? -1 : 1));
  const days = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const out = [], open = {};
  const assume = (s) => out.push({ phase: s.phase, from: s.date, to: isoOf(Date.parse(s.date + 'T12:00:00Z') + (DEFAULT_DAYS[s.phase] - 1) * 864e5), fromTime: s.time, toTime: null, assumed: true });
  for (const e of ev) {
    const s = open[e.phase];
    if (e.kind === 'start') {
      if (s && days(s.date, e.date) >= DEFAULT_DAYS[e.phase]) { assume(s); open[e.phase] = e; }
      else if (!s) open[e.phase] = e;
      continue;
    }
    if (!s) continue;   // an end with no start (its start release missing): skipped
    if (days(s.date, e.date) > MAX_DAYS[e.phase]) { assume(s); open[e.phase] = null; continue; }
    out.push({ phase: e.phase, from: s.date, to: e.date, fromTime: s.time, toTime: e.time });
    open[e.phase] = null;
  }
  for (const s of Object.values(open)) if (s && s.date) assume(s);
  return out.sort((a, b) => a.from.localeCompare(b.from));
}

// ---------- geometry (metres around Edmonton) -------------------------------------------------------------------------------

const LAT0 = 53.55, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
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
export function sideOf(c, p, max = 50, slack = 5) {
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
/** The point halfway along a line. */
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
// Drop points within `tol` metres of the straight line between their neighbours (invisible at street zoom), 6 decimals.
export function simplify(c, tol = 0.5) {
  if (c.length <= 2) return c.map(r6p);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(r6p);
}
// A (Multi)LineString as one line: its parts joined end to end where they touch, else the longest part.
export function oneLine(g) {
  const parts = (g && g.type === 'MultiLineString' ? g.coordinates : g && g.type === 'LineString' ? [g.coordinates] : []).filter((p) => p.length >= 2);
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

// A grid of line pieces in metres, for "what is near this point".
const CELL = 25;
export function pieceGrid(lines, tol = TOL) {
  const grid = new Map();
  for (const ln of lines) {
    const p = ln.c.map(xy);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!len) continue;
      const piece = { a, b, len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, ln };
      const x0 = Math.floor((Math.min(a[0], b[0]) - tol) / CELL), x1 = Math.floor((Math.max(a[0], b[0]) + tol) / CELL);
      const y0 = Math.floor((Math.min(a[1], b[1]) - tol) / CELL), y1 = Math.floor((Math.max(a[1], b[1]) + tol) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(piece); }
    }
  }
  return grid;
}
const COS = Math.cos(ANGLE * Math.PI / 180);
// The nearest piece within tol of point q (metres) running within ANGLE degrees of the direction (ux, uy), either way.
function nearPiece(grid, q, ux, uy, tol = TOL) {
  const l = grid.get(Math.floor(q[0] / CELL) + ',' + Math.floor(q[1] / CELL));
  if (!l) return null;
  let best = null, bd = tol;
  for (const s of l) {
    if (Math.abs(s.ux * ux + s.uy * uy) < COS) continue;
    const t = Math.max(0, Math.min(s.len, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy));
    const d = Math.hypot(q[0] - s.a[0] - t * s.ux, q[1] - s.a[1] - t * s.uy);
    if (d <= bd) { bd = d; best = s; }
  }
  return best;
}
function onPiece(s, q) {
  const t = Math.max(0, Math.min(s.len, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy)), r = [s.a[0] + t * s.ux, s.a[1] + t * s.uy];
  return { r, d: Math.hypot(q[0] - r[0], q[1] - r[1]) };
}
/** How much of a line (metres) lies along the grid's lines: { len, near, by: { <the near line's type>: metres } }, sampled
 *  every STEP metres. `keep(q, piece, ux, uy)`, when given, can refuse a sample's near piece. */
export function alongness(c, grid, keep, tol = TOL) {
  const p = c.map(xy);
  let len = 0, near = 0;
  const by = {};
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!l) continue;
    const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, n = Math.max(1, Math.ceil(l / STEP)), w = l / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * w, q = [a[0] + ux * t, a[1] + uy * t], s = nearPiece(grid, q, ux, uy, tol);
      if (s && (!keep || keep(q, s, ux, uy))) { near += w; by[s.ln.type] = (by[s.ln.type] || 0) + w; }
    }
    len += l;
  }
  return { len, near, by };
}

// ---------- the build -------------------------------------------------------------------------------------------------------

/** The Phase 1 route lines (priority 1 and 2), once each: [{ type: 1|2, c, route }]. */
export function routeLines(rows) {
  const seen = new Set(), out = [];
  let other = 0;
  for (const r of rows) {
    const p = priorityOf(r);
    if (!PHASE1.has(p)) { other++; continue; }
    const g = r.geometry_line, parts = g && g.type === 'MultiLineString' ? g.coordinates : g && g.type === 'LineString' ? [g.coordinates] : [];
    for (const c of parts) {
      if (!c || c.length < 2) continue;
      const k = c.map(([x, y]) => x.toFixed(6) + ',' + y.toFixed(6)).join(' ');
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ type: p, c, route: r.route_id || null });
    }
  }
  return { lines: out, other };
}

/** The Phase 1 lines on the Road Network: each segment whose length lies half or more along a route line (within TOL metres,
 *  running the same way), with the priority it lies along most. Where two roads run side by side, the route belongs to the
 *  closer one (a sample is refused when another road's segment lies more than a metre closer there). Also how much of the
 *  routes' own length the chosen segments cover, and where not. */
export function placeRoutes(segs, lines, { tol = TOL, cover: doCover = true } = {}) {
  const grid = pieceGrid(lines, tol), roads = pieceGrid(segs.map((s) => ({ c: s.c, type: s.key })), tol);
  const chosen = new Map(), partial = [];
  for (const s of segs) {
    const keep = (q, piece, ux, uy) => {
      const { r, d } = onPiece(piece, q), rival = nearPiece(roads, r, ux, uy, tol);
      return !rival || rival.ln.type === s.key || onPiece(rival, r).d > d - 1;
    };
    const a = alongness(s.c, grid, keep, tol);
    if (!a.len || !a.near) continue;
    const frac = a.near / a.len;
    // its type: the one it lies along most (the higher priority on a tie)
    if (frac >= HALF) chosen.set(s.id, { type: Object.entries(a.by).sort((x, y) => y[1] - x[1] || String(x[0]).localeCompare(String(y[0])))[0][0], frac });
    else if (a.near >= 20) partial.push({ id: s.id, name: s.name, frac: Math.round(frac * 100) / 100, metres: Math.round(a.near) });
  }
  if (!doCover) return { chosen, partial };
  const segGrid = pieceGrid(segs.filter((s) => chosen.has(s.id)).map((s) => ({ c: s.c, type: 'block' })));
  const cover = {}, gaps = [];
  for (const ln of lines) {
    const a = alongness(ln.c, segGrid), cv = (cover[ln.type] = cover[ln.type] || { len: 0, near: 0 });
    cv.len += a.len; cv.near += a.near;
    if (a.len - a.near > 30) gaps.push({ priority: ln.type, route: ln.route, metres: Math.round(a.len - a.near), at: r6p(midpoint(ln.c)) });
  }
  return { chosen, partial, cover, gaps };
}

/** The ETS bus shapes (GTFS, buses only: route_type 3), once each, as lines of type 'bus'. */
export function busLines(shapeRows, routeRows) {
  const types = new Map(routeRows.map((r) => [String(r.route_id), Number(r.route_type)]));
  const seen = new Set(), out = [];
  for (const r of shapeRows) {
    if (types.get(String(r.route_id)) !== 3) continue;
    for (const c of (r.geometry_line && r.geometry_line.coordinates) || []) {
      if (!c || c.length < 2) continue;
      const k = c.map(([x, y]) => x.toFixed(6) + ',' + y.toFixed(6)).join(' ');
      if (!seen.has(k)) { seen.add(k); out.push({ type: 'bus', c }); }
    }
  }
  return out;
}

/** The Road Network breaks a street at every intersection, alleys included, so a block between two cross streets is often two
 *  or three segments. Chosen segments of the same street are joined end to end where no other road meets them (alleys may;
 *  they are not in `roads`): one block between cross streets, its `c` the first segment's id along it. Nodes are the lines'
 *  end points (the City's intersection ids name the wrong end on about a sixth of its segments). Each joined block keeps which
 *  of its segments run against it (`rev`), for their address ranges' sides. */
export function joinAtNodes(chosen, roads) {
  const at = new Map();
  for (const s of roads) for (const k of [s.a, s.b]) { if (!k) continue; let l = at.get(k); if (!l) at.set(k, l = []); l.push(s); }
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
    if (used.has(s.id) || !s.a || !s.b) continue;
    // walk back to the chain's start (the end of `first` at node k), then forward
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
    // one segment keeps the City's direction, so L and R stay its own
    if (ids.length === 1) out.push({ ...first, ids, rev: [false], c: first.c });
    else out.push({ ...first, ids, rev, c: line });
  }
  // a chosen segment without both intersection ids, once
  for (const s of chosen) if (!used.has(s.id) && (!s.a || !s.b)) { used.add(s.id); out.push({ ...s, ids: [s.id], rev: [false] }); }
  return out;
}

/** Cross streets: at each end of a block, the other named road meeting there (by intersection id; the highest class first),
 *  following the block's own street through a node where nothing else meets, up to six segments. */
export function crossNames(roads) {
  const at = new Map();
  for (const s of roads) for (const k of [s.a, s.b]) { if (!k) continue; let l = at.get(k); if (!l) at.set(k, l = []); l.push(s); }
  const rank = (cls) => (/Arterial-Class A/.test(cls) ? 6 : /Arterial-Class B/.test(cls) ? 5 : /Arterial/.test(cls) ? 4 : /Collector/.test(cls) ? 3 : /Local/.test(cls) ? 1 : 0);
  return function crossAt(b, end) {
    const mine = new Set(b.ids || [b.id]);
    // the block's end node: its line's first or last point is its first or last segment's end
    const segEnd = (segId, wantLast, reversed) => { const s = roads.byId.get(segId); return s ? ((wantLast !== reversed) ? s.b : s.a) : null; };
    let node = end ? segEnd(b.ids[b.ids.length - 1], true, b.rev[b.rev.length - 1]) : segEnd(b.ids[0], false, b.rev[0]);
    let cur = roads.byId.get(end ? b.ids[b.ids.length - 1] : b.ids[0]);
    for (let hop = 0; node && hop < 6; hop++) {
      const here = (at.get(node) || []).filter((x) => x !== cur && !mine.has(x.id));
      const others = here.filter((x) => x.name && x.key !== b.key).sort((p, q) => rank(q.cls) - rank(p.cls) || p.name.localeCompare(q.name));
      if (others.length) return others[0].name;
      const same = here.filter((x) => x.key === b.key);
      if (same.length !== 1) return null;
      cur = same[0];
      node = cur.a === node ? cur.b : cur.a;
    }
    return null;
  };
}

/** A block's house numbers and odd side from its segments' address ranges (left and right of each segment as drawn; a segment
 *  joined against the block's direction has them swapped): { n: [lo, hi], o: 'L'|'R'|undefined, votes }. */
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

/** The season's dates, in lists of under 96 (a saved alert keeps 96 dates a rule): { ban1, ban2 }. */
export function banDates(from = BAN.from, to = BAN.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(isoOf(t));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['ban' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
/** A Phase 1 side's rules: all day on the listed dates, while the switch is on. */
export const banRules = (lists = Object.keys(banDates())) => lists.map((k) => [-1, BAN.start, BAN.end, 0, 0, BAN_FLAGS, k]);

// city.json's words: what a resident reads on the page (the welcome card, the line under a sheet's schedule, the data notes)
export const WORDS = {
  what: 'parking ban',   // the page's title and descriptions (scripts/cities/city-page.mjs): not a sweeping map
  tagline: 'major roads and bus routes and their Phase 1 parking bans',
  alerts: 'Alerts run on Edmonton time: a Phase 1 road gets one alert when the City declares a Phase 1 parking ban.',
  rule: 'No parking at any hour on arterial and collector roads, bus routes and roads in business improvement areas while the City declares a Phase 1 parking ban, until it ends. The City gives at least 8 hours\' notice.',
  afterpass: 'During a ban: a $250 ticket, and the car can be towed. Phase 1 roads have white "Seasonal No Parking" signs. Residential roads close in a Phase 2 ban, which this map does not show.',
  dataNotes: 'Phase 1 roads are the City\'s priority 1 and 2 snow clearing routes, from its Snow and Ice Clearing Route Status open data, placed on its Road Network. The City publishes no list of the roads that carry Seasonal No Parking signs. Both sides close during a ban.',
};

// ---------- inputs ----------------------------------------------------------------------------------------------------------

async function getJSON(url, tries = 4) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'CURB city build (curb.guide)' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((res) => setTimeout(res, 2000 * i));
    }
  }
}
async function getText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (CURB city build; curb.guide)' } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}
/** Every row of a Socrata dataset, in pages. */
async function soda(id, { select, where, group, order = ':id' } = {}) {
  const out = [], PAGE = 50000;
  for (let off = 0; ; off += PAGE) {
    const q = new URLSearchParams({ $limit: String(PAGE), $offset: String(off), $order: order, ...(select ? { $select: select } : {}), ...(where ? { $where: where } : {}), ...(group ? { $group: group } : {}) });
    const page = await getJSON(`${SODA}${id}.json?${q}`);
    out.push(...page);
    log(`  ${id}: ${out.length} rows`);
    if (page.length < PAGE) return out;
  }
}
/** Every row of an ArcGIS layer (attributes only), in pages. */
async function arcgisRows(url, outFields) {
  const out = [];
  for (let off = 0; ; ) {
    const q = new URLSearchParams({ where: '1=1', outFields, returnGeometry: 'false', orderByFields: 'OBJECTID', resultOffset: String(off), resultRecordCount: '2000', f: 'json' });
    const j = await getJSON(`${url}/query?${q}`);
    const page = (j.features || []).map((f) => f.attributes);
    out.push(...page);
    if (!page.length || (page.length < 2000 && !j.exceededTransferLimit)) return out;
    off += page.length;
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
async function cachedText(name, fetcher) {
  const f = CACHE + name;
  if (!REFRESH && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const v = await fetcher();
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(f, v);
  return v;
}
const fetchedOn = (name) => new Date(fs.statSync(CACHE + name).mtimeMs).toISOString().slice(0, 10);
const expect = (rows, fields, what) => {
  const r = rows.find((x) => fields.every((f) => f in x));
  if (!r) throw new Error(`${what}: no row with ${fields.join(', ')}: the City's data changed shape`);
};

// ---------- the build -------------------------------------------------------------------------------------------------------

export async function run() {
  const today = new Date().toISOString().slice(0, 10);
  log('inputs (cached in private/cache/edmonton/; --refresh fetches again)');
  const routeRows = await cached(INPUTS.routes.file, () => soda(INPUTS.routes.id));
  expect(routeRows, ['priority', 'geometry_line'], INPUTS.routes.what);
  // the road network and the address points cached as arrays (the fields used, in this order)
  const roadRows = await cached(INPUTS.roads.file, async () => {
    const rows = await soda(INPUTS.roads.id, { select: INPUTS.roads.select, where: INPUTS.roads.where });
    expect(rows, ['centerlineid', 'street_name_full_abbrev', 'geometry', 'from_intersectionid'], INPUTS.roads.what);
    return rows.map((r) => [r.centerlineid, r.street_name_full_abbrev || '', (r.street_name_full || '').toUpperCase(), r.road_segment_type_description || '',
      r.functional_class_code || '', r.responsible_party_description || '', Number(r.address_left_from) || 0, Number(r.address_left_to) || 0,
      Number(r.address_right_from) || 0, Number(r.address_right_to) || 0, r.from_intersectionid || null, r.to_intersectionid || null, r.geometry || null]);
  });
  const addrs = await cached(INPUTS.addresses.file, async () => {
    const rows = await soda(INPUTS.addresses.id, { select: INPUTS.addresses.select, where: INPUTS.addresses.where });
    expect(rows, ['house_number', 'street_name', 'longitude', 'latitude'], INPUTS.addresses.what);
    return rows.map((r) => [Number(r.house_number), String(r.street_name || '').toUpperCase(), Number(r.longitude), Number(r.latitude)]);
  });
  const hoodRows = await cached(INPUTS.hoods.file, () => soda(INPUTS.hoods.id, { select: INPUTS.hoods.select }));
  expect(hoodRows, ['descriptive_name', 'geometry_multipolygon'], INPUTS.hoods.what);
  const shapeRows = await cached(INPUTS.shapes.file, () => soda(INPUTS.shapes.id));
  const busRouteRows = await cached(INPUTS.busRoutes.file, () => soda(INPUTS.busRoutes.id, { select: INPUTS.busRoutes.select }));
  const biaRows = await cached(INPUTS.bias.file, () => soda(INPUTS.bias.id));
  // only the dates and headlines of the City's releases about parking bans (their bodies name staff: not kept)
  const releases = await cached(INPUTS.releases.file, () => soda(INPUTS.releases.id, { select: 'date_issued,type_of_release,headline',
    where: "upper(headline) like '%PARKING BAN%' and date_issued >= '2018-10-01' and type_of_release != 'Media Advisory'", order: 'date_issued' }));
  const ticketDays = await cached(INPUTS.tickets.file, () => soda(INPUTS.tickets.id, { select: 'date_trunc_ymd(issue_date) as day,count(*) as n',
    where: "bylaw_description='SEASONAL PARKING BAN'", group: 'day', order: 'day' }).then((rows) => rows.map((r) => [String(r.day).slice(0, 10), Number(r.n)])));
  const snicTable = await cached('snic-centerlines.json', () => arcgisRows(SNIC_TABLE, 'OBJECTID,centerlineid,priority,route_id'));
  const sweepStats = await cached('sweep-dates.json', async () => {
    const q = new URLSearchParams({ where: '1=1', f: 'json', outStatistics: JSON.stringify([
      { statisticType: 'min', onStatisticField: 'earliest_scheduled_start_date', outStatisticFieldName: 'first' },
      { statisticType: 'max', onStatisticField: 'latest_scheduled_start_date', outStatisticFieldName: 'last' },
      { statisticType: 'count', onStatisticField: 'objectid', outStatisticFieldName: 'n' }]) });
    return (((await getJSON(`${SWEEP_LAYER}/query?${q}`)).features || [])[0] || {}).attributes || {};
  });
  const banHtml = await cachedText('seasonal-parking-ban.html', () => getText(BAN_PAGE));
  const areas = await cached('areas-9130.json', () => getJSON(AREAS_JSON));

  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);

  // ---- the road segments ----
  const key6 = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const roads = [];
  const skipped = { noLine: 0 };
  for (const [id, name, full, segType, cls, party, lf, lt, rf, rt, , , g] of roadRows) {
    const c = oneLine(g);
    if (!c) { skipped.noLine++; continue; }
    roads.push({ id: String(id), name: name.trim(), key: full || name.trim().toUpperCase(), segType, cls, party, lf, lt, rf, rt,
      a: key6(c[0]), b: key6(c[c.length - 1]), c });
  }
  roads.byId = new Map(roads.map((s) => [s.id, s]));
  // a street with a curb: the City's, named, not a ramp, a transit centre's loop or a parking lot's road
  const curbable = (s) => s.party === 'City of Edmonton' && !!s.name && !NOT_CURB.test(s.segType) && !NOT_STREET.test(s.name);
  const cityRoads = roads.filter(curbable);
  log(`road network: ${roadRows.length} road segments, ${cityRoads.length} City streets with a curb`);

  // ---- Phase 1: the priority 1 and 2 routes, then what the City names that they miss: other arterial and collector roads,
  // bus routes and the roads in business improvement areas ----
  const { lines, other } = routeLines(routeRows);
  const placed = placeRoutes(roads, lines);
  const buses = busLines(shapeRows, busRouteRows);
  const onBus = placeRoutes(roads, buses, { tol: BUS_TOL, cover: false });
  const biaRings = [];
  for (const r of biaRows) { const g = r.geometry_multipolygon || r.the_geom; for (const poly of (g && g.coordinates) || []) biaRings.push({ name: plain(r.name), ring: poly[0] }); }
  const biaOf = (c) => { const m = midpoint(c); const hit = biaRings.find((x) => inRing(x.ring, m)); return hit ? hit.name : null; };
  // segment id → '1' | '2' (its priority), 'class' (an arterial or collector otherwise), 'bus' (a bus route only), 'bia' (a BIA road only)
  const source = new Map();
  for (const [id, v] of placed.chosen) source.set(id, String(v.type));
  for (const s of cityRoads) if (!source.has(s.id) && PHASE1_CLASS.test(s.cls)) source.set(s.id, 'class');
  for (const id of onBus.chosen.keys()) if (!source.has(id)) source.set(id, 'bus');
  for (const s of cityRoads) if (!source.has(s.id) && biaOf(s.c)) source.set(s.id, 'bia');
  const leftOut = { notCity: {}, rampsAndCutoffs: 0, transitCentresAndLots: 0, unnamed: 0 };
  const onRoutes = [];
  for (const [id, type] of source) {
    const s = roads.byId.get(id);
    if (s.party !== 'City of Edmonton') { leftOut.notCity[s.party || '(none)'] = (leftOut.notCity[s.party || '(none)'] || 0) + 1; continue; }
    if (!s.name) { leftOut.unnamed++; continue; }
    if (NOT_CURB.test(s.segType)) { leftOut.rampsAndCutoffs++; continue; }
    if (NOT_STREET.test(s.name)) { leftOut.transitCentresAndLots++; continue; }
    onRoutes.push({ ...s, type });
  }
  const chosen = joinAtNodes(onRoutes, roads);
  const typeOf = new Map(onRoutes.map((s) => [s.id, s.type]));

  // ---- house numbers, neighbourhoods, cross streets ----
  const rings = [];
  for (const r of hoodRows) for (const poly of (r.geometry_multipolygon && r.geometry_multipolygon.coordinates) || []) rings.push({ name: plain(r.descriptive_name), ring: poly[0] });
  const hoodOf = (c) => { const m = midpoint(c); const hit = rings.find((x) => inRing(x.ring, m)); return hit ? hit.name : null; };
  const crossAt = crossNames(roads);
  const lists = Object.keys(banDates());
  const blocks = chosen.map((s) => {
    const r = rangeSides(s, roads.byId), h = hoodOf(s.c), cross = [crossAt(s, 0), crossAt(s, 1)].filter(Boolean);
    return { c: s.id, s: s.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), ...(r ? { n: r.n } : {}), ...(r && r.o ? { o: r.o } : {}),
      g: simplify(s.c), d: ['L', 'R'].map((sd) => [sd, compass(s.c, sd), banRules(lists)]) };
  });
  blocks.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true }));
  // which of the three a block comes from: its segments' highest (a priority route, else a bus route, else a BIA road)
  const blockSource = (b) => { const t = b.ids.map((id) => typeOf.get(id)); return ['1', '2', 'class', 'bus', 'bia'].find((x) => t.includes(x)); };
  const sourceOfBlock = new Map(chosen.map((b) => [b.id, blockSource(b)]));

  // ---- check: the odd side the ranges say, against the address points beside each block ----
  const parity = (() => {
    const withO = chosen.map((s) => ({ s, o: (rangeSides(s, roads.byId) || {}).o })).filter((x) => x.o);
    const byKey = new Map();
    for (const x of withO) { let l = byKey.get(x.s.key); if (!l) byKey.set(x.s.key, l = []); l.push(x); }
    let agree = 0, disagree = 0;
    for (const [num, street, lo, la] of addrs) {
      const l = byKey.get(street);
      if (!l || !(num > 0) || !Number.isFinite(lo)) continue;
      let best = null;
      for (const x of l) { const hit = sideOf(x.s.c, [lo, la]); if (hit && (!best || hit.d < best.hit.d)) best = { x, hit }; }
      if (!best) continue;
      if ((best.hit.side === best.x.o) === (num % 2 === 1)) agree++; else disagree++;
    }
    return { addressPointsChecked: agree + disagree, onTheSideTheRangesSay: agree, pct: agree + disagree ? Math.round(1000 * agree / (agree + disagree)) / 10 : null };
  })();

  // ---- cross check 1: the snow clearing map's own centreline table ----
  // Its priorities run one lower than the open data's: 0 (public_priority Yes) is the public priority 1, 1 and 2 are priority 2
  // (checked route by route: 1,764 of 1,764 rows at 0 are on priority 1 routes, 12,299 of 12,330 at 1 or 2 on priority 2 routes).
  const table = new Map();
  for (const r of snicTable) if (r.centerlineid && r.priority != null) { const p = Number(r.priority); const had = table.get(r.centerlineid); if (had == null || p < had) table.set(r.centerlineid, p); }
  const inTable12 = new Set([...table].filter(([, p]) => p <= 2).map(([k]) => k));
  const placedIds = new Set(onRoutes.filter((s) => s.type === '1' || s.type === '2').map((s) => s.id));
  const cityIds = new Set(cityRoads.map((s) => s.id));
  const tableOnly = [...inTable12].filter((id) => cityIds.has(id) && !placedIds.has(id));
  const placedOnly = [...placedIds].filter((id) => !inTable12.has(id));
  const km = (m) => Math.round(m / 100) / 10;
  const lenOf = (ids) => km(ids.reduce((n, id) => n + (roads.byId.has(id) ? lineLength(roads.byId.get(id).c) : 0), 0));
  const tablePriority = (ids) => ids.reduce((o, id) => { const p = table.has(id) ? 'table ' + table.get(id) : 'not in table'; o[p] = (o[p] || 0) + 1; return o; }, {});
  const tableCheck = { tableRows: snicTable.length, centrelinesInTable: table.size, phase1InTable: inTable12.size,
    placedPriority1or2: placedIds.size, bothSay: [...placedIds].filter((id) => inTable12.has(id)).length,
    tableOnly: tableOnly.length, tableOnlyKm: lenOf(tableOnly), placedOnly: placedOnly.length, placedOnlyKm: lenOf(placedOnly),
    placedOnlyInTable: tablePriority(placedOnly),
    arterialOrCollectorOnlyInTable: tablePriority(onRoutes.filter((s) => s.type === 'class').map((s) => s.id)),
    busOnlyInTable: tablePriority(onRoutes.filter((s) => s.type === 'bus').map((s) => s.id)),
    biaOnlyInTable: tablePriority(onRoutes.filter((s) => s.type === 'bia').map((s) => s.id)),
    tableOnlyExamples: tableOnly.slice(0, 15).map((id) => ({ id, street: roads.byId.get(id).name, class: roads.byId.get(id).cls, tablePriority: table.get(id) })),
    placedOnlyExamples: placedOnly.slice(0, 15).map((id) => ({ id, street: roads.byId.get(id).name, class: roads.byId.get(id).cls, tablePriority: table.has(id) ? table.get(id) : null })),
    note: 'The snow clearing map\'s own table (V_SNIC_ROUTES, layer 2 of the service the map reads, 2026-12-08) names each route segment\'s centrelines. Its priority 0 is the public priority 1 and its 1 and 2 the public priority 2. bothSay: segments placed by geometry on a priority 1 or 2 line that the table also puts there. Read for this check only; nothing from it is in segments.json.' };

  // ---- cross check 2: the bus routes ----
  const p12Grid = pieceGrid(onRoutes.filter((s) => s.type === '1' || s.type === '2').map((s) => ({ c: s.c, type: 'p' })), BUS_TOL);
  const allGrid = pieceGrid(onRoutes.map((s) => ({ c: s.c, type: 'p' })), BUS_TOL);
  const roadGrid = pieceGrid(cityRoads.map((s) => ({ c: s.c, type: s.name })), BUS_TOL);
  let onCity = 0, onP12 = 0, onAll = 0;
  const offP12 = new Map();
  for (const ln of buses) {
    const p = ln.c.map(xy);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!l) continue;
      const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, n = Math.max(1, Math.ceil(l / STEP)), w = l / n;
      for (let j = 0; j < n; j++) {
        const q = [a[0] + ux * (j + 0.5) * w, a[1] + uy * (j + 0.5) * w], rd = nearPiece(roadGrid, q, ux, uy, BUS_TOL);
        if (!rd) continue;   // outside the city, or on a freeway or ramp
        onCity += w;
        if (nearPiece(allGrid, q, ux, uy, BUS_TOL)) onAll += w;
        if (nearPiece(p12Grid, q, ux, uy, BUS_TOL)) onP12 += w; else offP12.set(rd.ln.type, (offP12.get(rd.ln.type) || 0) + w);
      }
    }
  }
  const busCheck = { busShapes: buses.length, kmOnCityStreets: km(onCity), alongPriority1or2Pct: pct(onP12, onCity), alongPhase1Pct: pct(onAll, onCity),
    busOnlySegments: onRoutes.filter((s) => s.type === 'bus').length,
    offPriority1or2ByStreet: [...offP12].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([st, m]) => ({ street: st, km: km(m) })),
    note: `Every distinct ETS bus shape (route_type 3), sampled every 5 m where it runs along a City street (within ${BUS_TOL} m, the same way): how much of it runs along a priority 1 or 2 block, and along any block on the map once the bus routes are added. By shape length (a street served by several patterns counts once each), not street length. Transit centre loops and parking lot roads are left out of the map.` };

  // ---- cross check 3: Business Improvement Areas ----
  const bia = {};
  for (const s of cityRoads) {
    const n = biaOf(s.c);
    if (!n) continue;
    const o = (bia[n] = bia[n] || { segments: 0, priority1or2: 0, arterialOrCollectorOnly: 0, busOnly: 0, biaOnly: 0, biaOnlyStreets: {} });
    o.segments++;
    const t = typeOf.get(s.id);
    if (t === '1' || t === '2') o.priority1or2++; else if (t === 'class') o.arterialOrCollectorOnly++; else if (t === 'bus') o.busOnly++;
    else if (t === 'bia') { o.biaOnly++; o.biaOnlyStreets[s.name] = (o.biaOnlyStreets[s.name] || 0) + 1; }
  }
  for (const o of Object.values(bia)) o.biaOnlyStreets = Object.entries(o.biaOnlyStreets).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([st, n]) => `${st} (${n})`);

  // ---- cross check 4: the tickets by day against the bans the City announced ----
  const wins = banWindows(releases);
  const inWin = (d, ph) => wins.some((w) => w.phase === ph && d >= w.from && d <= w.to);
  const seasonOf = (d) => { const y = +d.slice(0, 4), m = +d.slice(5, 7); return m >= 7 ? `${y}-${String(y + 1).slice(2)}` : `${y - 1}-${String(y).slice(2)}`; };
  const tix = {};
  for (const [d, n] of ticketDays) {
    if (d < '2018-10-01') continue;
    const m = +d.slice(5, 7), s = seasonOf(d);
    const t = (tix[s] = tix[s] || { winterTickets: 0, inPhase1: 0, inPhase2: 0, outside: 0, outsideDays: [], springSweep: 0 });
    if (m >= 4 && m <= 6) { t.springSweep += n; continue; }
    t.winterTickets += n;
    if (inWin(d, 1)) t.inPhase1 += n; else if (inWin(d, 2)) t.inPhase2 += n;
    else { t.outside += n; if (n >= 20) t.outsideDays.push(`${d} (${n})`); }
  }
  for (const t of Object.values(tix)) t.inABanPct = t.winterTickets ? Math.round(1000 * (t.inPhase1 + t.inPhase2) / t.winterTickets) / 10 : null;

  // ---- report ----
  const dates = banDates();
  const sideCount = blocks.reduce((n, b) => n + b.d.length, 0);
  const bySource = { priority1: 0, priority2: 0, arterialOrCollectorOnly: 0, busRouteOnly: 0, biaOnly: 0 }, byClass = {};
  const NAMES = { 1: 'priority1', 2: 'priority2', class: 'arterialOrCollectorOnly', bus: 'busRouteOnly', bia: 'biaOnly' };
  for (const s of chosen) { bySource[NAMES[sourceOfBlock.get(s.id)]]++; byClass[s.cls || '(none)'] = (byClass[s.cls || '(none)'] || 0) + 1; }
  const segBySource = { priority1: 0, priority2: 0, arterialOrCollectorOnly: 0, busRouteOnly: 0, biaOnly: 0 };
  for (const s of onRoutes) segBySource[NAMES[s.type]]++;
  const status = statusLine(banHtml);
  const sources = [
    { name: INPUTS.routes.what + ' (priority 1 and 2 routes: the Phase 1 roads)', url: INPUTS.routes.page, license: LICENCE, fetched: fetchedOn(INPUTS.routes.file) },
    { name: INPUTS.roads.what, url: INPUTS.roads.page, license: LICENCE, fetched: fetchedOn(INPUTS.roads.file) },
    { name: INPUTS.addresses.what + ' (the odd side check)', url: INPUTS.addresses.page, license: LICENCE, fetched: fetchedOn(INPUTS.addresses.file) },
    { name: INPUTS.hoods.what, url: INPUTS.hoods.page, license: LICENCE, fetched: fetchedOn(INPUTS.hoods.file) },
    { name: 'ETS GTFS Route Shapes and Routes, Business Improvement Areas (cross checks in report.json)', url: INPUTS.shapes.page, license: LICENCE, fetched: fetchedOn(INPUTS.shapes.file) },
    { name: 'Media Releases (the parking ban releases: cross check in report.json)', url: INPUTS.releases.page, license: LICENCE, fetched: fetchedOn(INPUTS.releases.file) },
    { name: 'Parking Tickets Issued, "SEASONAL PARKING BAN" by day (cross check in report.json)', url: INPUTS.tickets.page, license: LICENCE, fetched: fetchedOn(INPUTS.tickets.file) },
    { name: 'Seasonal parking ban (the rule, the status line)', url: BAN_PAGE, license: 'City page', fetched: fetchedOn('seasonal-parking-ban.html') },
    { name: 'Snow and Ice Control Procedure C409L (Phase 1 roads, 8 hours\' notice)', url: POLICY, license: 'City page', fetched: today },
    { name: 'Welcome to Winter in Edmonton mailout ("may be ticketed $250 or towed")', url: MAILOUT, license: 'City page', fetched: today },
  ];
  const report = {
    generated: new Date().toISOString(),
    phase1: {
      rule: 'Major Roadways (Phase 1) parking ban (Traffic Bylaw 5590, s. 36, "SEASONAL PARKING BAN" in the tickets): when the City declares one, at least 8 hours ahead, no parking at any hour on arterial roads, collector roads, bus routes and roads within business improvement areas, marked with white "Seasonal No Parking" signs, until the City ends it (about three to five days). Both sides. $250 and/or tow. Switch: data/edmonton/winter.json.',
      season: `${BAN.from} to ${BAN.to} (the dates a ban can switch on; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(' and ')} dates)`,
      input: { rows: routeRows.length, phase1Lines: lines.length, otherPriorityRows: other, kmPriority1: km(lines.filter((l) => l.type === 1).reduce((n, l) => n + lineLength(l.c), 0)),
        kmPriority2: km(lines.filter((l) => l.type === 2).reduce((n, l) => n + lineLength(l.c), 0)) },
      howPlaced: `Four parts, from what the City names ("arterial roads, collector roads, bus routes and roads within business improvement areas"). (1) Priority 1 and 2 snow clearing routes: a Road Network segment is on one when ${HALF * 100}% or more of its length lies within ${TOL} m of a priority 1 or 2 line running the same way (within ${ANGLE} degrees), sampled every ${STEP} m; where another road lies more than a metre closer, that stretch is the other road's. (2) Every other arterial and collector in the Road Network's classes. (3) Bus routes: the ETS bus shapes placed the same way, within ${BUS_TOL} m. (4) Every other City street whose middle lies in a Business Improvement Area. City streets only (not the Province's, the counties' or private roads), no ramps, turn cutoffs, collector-distributor lanes, transit centre loops or parking lot roads. Segments of the same street are then joined where only alleys meet them: a block runs between cross streets, its id the first segment's centerlineid.`,
      segments: onRoutes.length, blocks: blocks.length, blockSides: sideCount, segmentsBySource: segBySource, blocksBySource: bySource, blocksByClass: byClass,
      routeLengthOnBlocks: { priority1: pct(placed.cover[1].near, placed.cover[1].len), priority2: pct(placed.cover[2].near, placed.cover[2].len),
        note: 'Of the routes\' own length, how much lies along a placed segment (before leaving out ramps and roads that are not the City\'s).' },
      gapsOver30m: { count: placed.gaps.length, km: km(placed.gaps.reduce((n, g) => n + g.metres, 0)), largest: placed.gaps.sort((a, b) => b.metres - a.metres).slice(0, 20) },
      partlyAlongNotPlaced: { count: placed.partial.length, examples: placed.partial.sort((a, b) => b.metres - a.metres).slice(0, 15) },
      leftOut: { ...skipped, ...leftOut },
    },
    houseNumbers: { blocksWithNumbers: blocks.filter((b) => b.n).length, oddSideKnown: blocks.filter((b) => b.o).length, addressCheck: parity,
      note: 'House numbers and the odd side come from the Road Network\'s left and right address ranges. addressCheck: parcel address points of the block\'s street within 50 m and beside it, on the side the ranges say (by their number\'s parity). A ban closes both sides, so the odd side only helps the address search.' },
    snicTableCheck: tableCheck,
    busRouteCheck: busCheck,
    businessImprovementAreas: { note: 'City road segments (no ramps) whose middle is inside each BIA: how many are Phase 1 here, and the streets that are not, with their segment counts. The policy says "roadways within business districts".', ...bia },
    tickets: { note: 'Parking Tickets Issued, "SEASONAL PARKING BAN" (Traffic Bylaw s. 36), by issue date (no time, no place). Tickets dated July to March are matched to the ban windows the City\'s own news releases announce (Media Releases, r9z6-7mh8, headlines since October 2018: each start paired with the next end of the same phase); April to June tickets are the spring sweep\'s.', bans: wins, bySeason: tix },
    status: { page: BAN_PAGE, fetched: fetchedOn('seasonal-parking-ban.html'), ...status },
    phase2: { note: 'Not mapped. The Residential (Phase 2) ban covers every residential and industrial road (priority 3 and 4) at all hours until lifted, enforced where crews are scheduled. The ban page\'s address tool reads the schedule from an unofficial City JSON (AREAS_JSON), not published as open data: ask the City before building on it.',
      areasJson: { url: AREAS_JSON, fetched: fetchedOn('areas-9130.json'), rows: Array.isArray(areas) ? areas.length : null,
        fields: Array.isArray(areas) ? [...new Set(areas.flatMap((r) => Object.keys(r)))] : null,
        statusValues: Array.isArray(areas) ? areas.reduce((o, r) => ({ ...o, [r.set_maint_area_status]: (o[r.set_maint_area_status] || 0) + 1 }), {}) : null,
        sample: Array.isArray(areas) ? areas[0] : null,
        pageReads: 'maintenance_area, set_maint_area_status, date_scheduled, date_rescheduled, date_finished, last_updated (the date fields appear only during a Phase 2 ban)' } },
    springSweep: { note: 'Not built: the same $250 ban, 7 AM to 7 PM on weekdays in the area\'s week, from April. Its schedule layer holds 2026 dates only; the Residential Street Cleaning Schedule dataset (5557-j2mr) was last updated 2025-07-01.',
      layer: SWEEP_LAYER, segments: sweepStats.n ?? null,
      firstScheduledStart: sweepStats.first ? isoOf(sweepStats.first) : null, lastScheduledStart: sweepStats.last ? isoOf(sweepStats.last) : null },
    output: { blocks: blocks.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: 'edmonton', time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: blocks.length, sides: sideCount,
      format: 'b[] = {c: Road Network centerlineid (the first along the block, which joins the segments between cross streets), s: street, l: cross streets, h: neighbourhood, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centreline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, 0, 24, 0, 0, ${BAN_FLAGS}, "ban1"|"ban2"] (all day on the dates of that list in \`dates\`, applied only while data/edmonton/winter.json says a Phase 1 parking ban is declared); `
        + 'flags 1 = holidays too, 2 = towable, 4 = applies only while the switch is on, 8 = both sides close' },
    dates,
    b: blocks });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', body);
  report.output.bytes = body.length;
  report.output.gzipBytes = zlib.gzipSync(body).length;
  if (body.length > 6e6) report.output.note = 'Over the 6 MB guide (docs/multi-city/city-build.md): every Phase 1 block, both sides, two date lists a side. Nothing dropped to fit.';
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  // city.json: the facts, the map's frame (the City's roads), the switch rule's season, the words
  let w = 180, so = 90, e = -180, n = -90;
  for (const s of cityRoads) for (const [lo, la] of s.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: HOLIDAYS_URL, holidayRule: 'all',
    // the ban page and the City's mailout: "may be ticketed $250 or towed"
    fine: '$250', tow: 'sometimes', fineSource: MAILOUT,
    agency: 'City of Edmonton Parks and Roads Services', scheduleUrl: BAN_PAGE, portal: 'https://data.edmonton.ca/',
    credit: `Contains information licensed under the ${LICENCE}.`, creditUrl: LICENCE_URL,
    // the ban's own words on the page and in the push (lib/winter-ui.js DNAME / DEND / DWHILE), not Toronto's
    winter: { from: BAN.from, to: BAN.to, start: BAN.start, end: BAN.end, declared: true,
      name: 'Phase 1 Parking Ban', ends: 'the Phase 1 parking ban', while: 'a Phase 1 parking ban is on',
      // what the page and the push call its streets and the event (lib/winter-ui.js, lib/notify-core.js), not "snow route"
      route: 'Phase 1 road', routes: 'Phase 1 roads', event: 'Phase 1 parking ban' },
    words: WORDS, sources }, null, 1) + '\n');
  // The switch (data/edmonton/winter.json): written once, then only by scripts/cities/winter.mjs
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'waiting' }, null, 1) + '\n');
  log(`routes: ${lines.length} priority 1 and 2 lines; ${onRoutes.length} segments, ${blocks.length} blocks, ${sideCount} sides; route length on blocks: P1 ${report.phase1.routeLengthOnBlocks.priority1}%, P2 ${report.phase1.routeLengthOnBlocks.priority2}%`);
  log(`table check: ${JSON.stringify({ both: tableCheck.bothSay, tableOnly: tableCheck.tableOnly, placedOnly: tableCheck.placedOnly })}; buses along P1-P2 ${busCheck.alongPriority1or2Pct}%, along the map ${busCheck.alongPhase1Pct}%`);
  log(`house numbers on ${report.houseNumbers.blocksWithNumbers} blocks (odd side on ${report.houseNumbers.oddSideKnown}); address check ${parity.pct}% of ${parity.addressPointsChecked}`);
  log(`status line: ${status.text} (phase ${status.phase})`);
  log(`wrote segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
