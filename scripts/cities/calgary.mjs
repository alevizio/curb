#!/usr/bin/env node
// Calgary, Alberta for CURB (built 2026-11-30, by docs/multi-city/city-build.md). Writes data/calgary/ from The City of
// Calgary's open data (data.calgary.ca, Socrata, Open Government Licence - City of Calgary):
//
//   1. Snow Route Parking Bans (a84c-t6j3): the snow routes as lines, typed "72 hr" (no parking while a ban lasts) or
//      "Night" (Downtown and Business Improvement Area routes: no parking 9 PM to 6 AM while a ban lasts). No street names
//      or ids: the same lines as the City's snow route map and its address look-up (two ArcGIS layers, read here for the
//      cross check only).
//   2. Street Centreline (4dx8-rtm5): every street segment between intersections, with its id (the block id), name, class
//      and line. The snow route lines are placed on it by geometry.
//   3. Parcel Address (9zvu-p8uz): address points (house number and street, no names of people), for each block's house
//      numbers and the side with odd numbers.
//   4. Community District Boundaries (surr-xmvs): a block's community.
//
// The rule applies only while the City declares a snow route parking ban (calgary.ca/snow shows "Current status: Parking
// ban not declared" when there is none). It follows CURB's switch (data/calgary/winter.json, scripts/cities/winter.mjs),
// like Toronto's snow routes: city.json `winter.declared`, both sides at all hours on the days the switch is on.
// statusCard() below reads the City's status card, for a watcher (see docs/multi-city/calgary.md).
//
// Run: node scripts/cities/calgary.mjs [--refresh]   (Node 18+; inputs cached in private/cache/calgary/, about 75 MB)

import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = ROOT + 'data/calgary/';
const CACHE = process.env.CURB_CACHE_DIR || ROOT + 'private/cache/calgary/';
const REFRESH = process.argv.includes('--refresh');
const log = (...a) => console.error('[calgary]', ...a);

export const SODA = 'https://data.calgary.ca/resource/';
// The licence's own name, with the hyphen the City's licence page heading uses
export const LICENCE = 'Open Government Licence - City of Calgary';
export const LICENCE_URL = 'https://data.calgary.ca/stories/s/u45n-7awa/';
export const INPUTS = {
  routes: { id: 'a84c-t6j3', file: 'snow-routes.json', what: 'Snow Route Parking Bans', page: 'https://data.calgary.ca/d/a84c-t6j3' },
  centreline: { id: '4dx8-rtm5', file: 'centreline.json', what: 'Street Centreline', page: 'https://data.calgary.ca/d/4dx8-rtm5',
    select: 'segment_id,name,street_type,octant,ctp_class,ownership,line' },
  addresses: { id: '9zvu-p8uz', file: 'addresses.json', what: 'Parcel Address', page: 'https://data.calgary.ca/d/9zvu-p8uz',
    select: 'house_number,street_name,street_type,street_quad,longitude,latitude' },
  communities: { id: 'surr-xmvs', file: 'communities.json', what: 'Community District Boundaries', page: 'https://data.calgary.ca/d/surr-xmvs',
    select: 'name,multipolygon' },
};
// The City's snow route map (maps.calgary.ca/SnowRouteParkingBans) and the address look-up on calgary.ca/snow read these two
// layers ("Subject to The City of Calgary Open Data Terms of Use"): the cross check.
export const MAP_LAYERS = {
  '72 hr': 'https://services1.arcgis.com/AVP60cs0Q9PEA8rH/arcgis/rest/services/Snow_Route_72_Hour/FeatureServer/0',
  night: 'https://services1.arcgis.com/AVP60cs0Q9PEA8rH/arcgis/rest/services/Snow_Route_Night/FeatureServer/0',
};
export const SNOW_PAGE = 'https://www.calgary.ca/roads/conditions/snow-route-parking-bans.html';
export const SNOW_MAP = 'https://maps.calgary.ca/SnowRouteParkingBans/';
export const FINES_PAGE = 'https://www.calgaryparking.com/parking-enforcement/bylaws-fines.html';
export const NEWS_RSS = 'https://newsroom.calgary.ca/tagfeed/en/tags/transportation,city__news';

// ---------- facts (checked 2026-11-30; sources in city.json and docs/multi-city/calgary.md) ------------------------------

// The snow route rule is CURB's switch rule (city.json `winter` with `declared`: lib/city.js, lib/winter-ui.js,
// lib/notify-core.js winterPlan): both sides closed at all hours on the days the switch is on. The City has called bans in
// October (2018, 2019) as well as in winter, so the dates run October 1 to May 31, in three lists of under 96 dates (a saved
// alert keeps 96 dates a rule: api/_spot.js), each day a window from midnight to midnight.
export const SNOW = { from: '2026-10-01', to: '2027-05-31', start: 0, end: 24, declared: true };
// Downtown and Business Improvement Area routes (the open data's "Night" lines): during a ban, "Parking is not permitted ...
// overnight, from 9 p.m. to 6 a.m." (SNOW_PAGE). Their rule carries that window, from the night of each listed date to the
// next morning; lib/winter-ui.js and lib/notify-core.js read a declared rule's own hours when they differ from SNOW's.
export const NIGHT = { start: 21, end: 6 };
// Flags (docs/multi-city/city-build.md): 1 = runs on holidays (a ban has no holiday exception), 2 = towable ("Calgary Parking
// can ticket and/or tow"), 4 = applies only while the switch is on (the ban), 8 = closes both sides.
export const SNOW_FLAGS = 15;
// Lanes and pedestrian bridges carry no snow route; everything else on the centreline may.
export const NOT_STREET = new Set(['Lanes (Alleys)', 'PedestrianBridge']);
// Placing the routes: a block is on a snow route when half its length or more lies within TOL metres of a route line running
// the same way (within ANGLE degrees). The open data's lines sit 1 to 4 m off the centreline.
export const TOL = 10, ANGLE = 25, HALF = 0.5, STEP = 5;

export const CITY = { id: 'calgary', name: 'Calgary', region: 'Alberta', tz: 'America/Edmonton',
  center: [51.0453, -114.0705], zoom: 14 };   // downtown and the Beltline: the night only routes, and 72 hour routes around
// Alberta's nine general holidays (HOLIDAYS_URL). A ban has no holiday exception (flag 1); listed for the time core.
export const HOLIDAYS_URL = 'https://www.alberta.ca/alberta-general-holidays';
export const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-02-16': 'Alberta Family Day', '2026-04-03': 'Good Friday', '2026-05-18': 'Victoria Day',
  '2026-07-01': 'Canada Day', '2026-09-07': 'Labour Day', '2026-10-12': 'Thanksgiving Day', '2026-11-11': 'Remembrance Day',
  '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-02-15': 'Alberta Family Day', '2027-03-26': 'Good Friday', '2027-05-24': 'Victoria Day',
  '2027-07-01': 'Canada Day', '2027-09-06': 'Labour Day', '2027-10-11': 'Thanksgiving Day', '2027-11-11': 'Remembrance Day',
  '2027-12-25': 'Christmas Day',
};

// ---------- the data's words ------------------------------------------------------------------------------------------------

/** A snow route line's type: '72 hr' or 'night' (the open data's "Snow Route Parking Bans - 72 hr" / "- Night", the map
 *  layers' PERMANENT / TEMPORARY). Throws on anything else: the City's data changed shape. */
export function banType(s) {
  const t = String(s || '').trim();
  if (/- *72 *hr$/i.test(t) || t === 'PERMANENT') return '72 hr';
  if (/- *Night$/i.test(t) || t === 'TEMPORARY') return 'night';
  throw new Error(`snow routes: unknown parking_ban_type "${t}": the City's data changed shape`);
}

// The City's street types (Parcel Address's list), as people write them
const TYPES = { AL: 'Alley', AV: 'Ave', BA: 'Bay', BV: 'Blvd', CA: 'Cape', CE: 'Centre', CI: 'Circle', CL: 'Close', CM: 'Common',
  CO: 'Court', CR: 'Cres', CV: 'Cove', DR: 'Dr', GA: 'Gate', GD: 'Gardens', GR: 'Green', GV: 'Grove', HE: 'Heath', HI: 'Hwy',
  HL: 'Hill', HT: 'Heights', IS: 'Island', LD: 'Landing', LI: 'Link', LN: 'Lane', ME: 'Mews', MR: 'Manor', MT: 'Mount', PA: 'Park',
  PH: 'Path', PL: 'Pl', PR: 'Parade', PS: 'Passage', PT: 'Point', PY: 'Pkwy', PZ: 'Plaza', RD: 'Rd', RI: 'Rise', RO: 'Row',
  SQ: 'Square', ST: 'St', TC: 'Terrace', TR: 'Trail', VI: 'Villas', VW: 'View', WK: 'Walk', WY: 'Way' };
const titleWord = (w) => (/^\d+[A-Z]?$/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase()).replace(/^Mc([a-z])/, (m, c) => 'Mc' + c.toUpperCase());
/** A centreline street as people write it: "16 AV NW" → "16 Ave NW", "MACLEOD TR SE" → "Macleod Trail SE". '' unnamed. */
export function streetName(name, type, quad) {
  const n = String(name || '').trim().toUpperCase();
  if (!n) return '';
  const t = String(type || '').trim().toUpperCase(), q = String(quad || '').trim().toUpperCase();
  return [n.split(/\s+/).map(titleWord).join(' '), t ? TYPES[t] || titleWord(t) : '', q].filter(Boolean).join(' ');
}
/** The key a street is matched on, the centreline's and the address points' alike: "16 AV NW". */
export const streetKey = (name, type, quad) => [name, type, quad].map((x) => String(x || '').trim().toUpperCase()).filter(Boolean).join(' ');
/** A community's name as people write it: "BELTLINE" → "Beltline", "MCKENZIE TOWNE" → "McKenzie Towne",
 *  "HOUNSFIELD HEIGHTS/BRIAR HILL" → "Hounsfield Heights/Briar Hill", "UNIVERSITY OF CALGARY" → "University of Calgary". */
export const placeName = (s) => String(s || '').trim().toUpperCase().split(/\s+/)
  .map((w, i) => (i && ['OF', 'THE', 'AND'].includes(w) ? w.toLowerCase() : w.split('/').map(titleWord).join('/'))).join(' ');

// ---------- geometry (metres around Calgary) --------------------------------------------------------------------------------

const LAT0 = 51.05, KX = Math.cos(LAT0 * Math.PI / 180) * 111320, KY = 111132;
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
    // how far past the line's first or last point (along it) the point lies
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
// Drop points within 0.25 m of the straight line between their neighbours (invisible at any zoom), 6 decimals.
export function simplify(c, tol = 0.25) {
  if (c.length <= 2) return c.map(r6p);
  const keep = [c[0]];
  for (let i = 1; i < c.length - 1; i++) {
    const a = xy(keep[keep.length - 1]), b = xy(c[i]), z = xy(c[i + 1]), dx = z[0] - a[0], dy = z[1] - a[1], l = Math.hypot(dx, dy);
    if (!l || Math.abs((b[0] - a[0]) * dy - (b[1] - a[1]) * dx) / l > tol) keep.push(c[i]);
  }
  keep.push(c[c.length - 1]);
  return keep.map(r6p);
}
// A MultiLineString's parts joined end to end where they touch (the centreline's are one part, a few have two), else the
// longest part.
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
export function pieceGrid(lines) {
  const grid = new Map();
  for (const ln of lines) {
    const p = ln.c.map(xy);
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!len) continue;
      const piece = { a, b, len, ux: (b[0] - a[0]) / len, uy: (b[1] - a[1]) / len, ln };
      const x0 = Math.floor((Math.min(a[0], b[0]) - TOL) / CELL), x1 = Math.floor((Math.max(a[0], b[0]) + TOL) / CELL);
      const y0 = Math.floor((Math.min(a[1], b[1]) - TOL) / CELL), y1 = Math.floor((Math.max(a[1], b[1]) + TOL) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(piece); }
    }
  }
  return grid;
}
// The nearest piece within TOL of point q (metres) running within ANGLE degrees of the direction (ux, uy), either way.
const COS = Math.cos(ANGLE * Math.PI / 180);
function nearPiece(grid, q, ux, uy) {
  const l = grid.get(Math.floor(q[0] / CELL) + ',' + Math.floor(q[1] / CELL));
  if (!l) return null;
  let best = null, bd = TOL;
  for (const s of l) {
    if (Math.abs(s.ux * ux + s.uy * uy) < COS) continue;
    const t = Math.max(0, Math.min(s.len, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy));
    const d = Math.hypot(q[0] - s.a[0] - t * s.ux, q[1] - s.a[1] - t * s.uy);
    if (d <= bd) { bd = d; best = s; }
  }
  return best;
}
// The point of a piece nearest q, and its distance
function onPiece(s, q) {
  const t = Math.max(0, Math.min(s.len, (q[0] - s.a[0]) * s.ux + (q[1] - s.a[1]) * s.uy)), r = [s.a[0] + t * s.ux, s.a[1] + t * s.uy];
  return { r, d: Math.hypot(q[0] - r[0], q[1] - r[1]) };
}
/** How much of a line (metres) lies along the grid's lines: { len, near, by: { <the near line's type>: metres } }, sampled
 *  every STEP metres (the middle of each step). `keep(q, piece, ux, uy)`, when given, can refuse a sample's near piece. */
export function alongness(c, grid, keep) {
  const p = c.map(xy);
  let len = 0, near = 0;
  const by = {};
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!l) continue;
    const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, n = Math.max(1, Math.ceil(l / STEP)), w = l / n;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * w, q = [a[0] + ux * t, a[1] + uy * t], s = nearPiece(grid, q, ux, uy);
      if (s && (!keep || keep(q, s, ux, uy))) { near += w; by[s.ln.type] = (by[s.ln.type] || 0) + w; }
    }
    len += l;
  }
  return { len, near, by };
}

// ---------- the switch, as the City says it ---------------------------------------------------------------------------------

const plain = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/&#0?39;|&apos;|&#8217;|&rsquo;/g, "'").replace(/&quot;/g, '"')
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
/** The status card on calgary.ca/snow (an AEM experience fragment under /content/experience-fragments/www/snow/
 *  snow-route-parking-ban-alert/): { fragment, title, status, declared }. On 2026-11-30: fragment "no-snow-ban", title
 *  "Parking is allowed on Snow Routes", status "Current status: Parking ban not declared", declared false. `declared` is
 *  true only when the status line says a ban is declared or in effect and not "not declared"; null when the card is
 *  missing or says something else (a watcher then emails rather than guesses). */
export function statusCard(html) {
  const s = String(html);
  const frag = (/experience-fragments\/www\/snow\/snow-route-parking-ban-alert\/([a-z0-9-]+)\//i.exec(s) || [])[1] || null;
  const i = s.indexOf('snow-route-parking-ban-alert/');
  const card = i >= 0 ? s.slice(i, i + 4000) : '';
  const title = plain((/<h3 class="card-title">([\s\S]*?)<\/h3>/.exec(card) || [])[1] || '') || null;
  const status = plain((/<span class="card-context-title">([\s\S]*?)<\/span>/.exec(card) || [])[1] || '') || null;
  let declared = null;
  if (status && /\bnot declared\b|\bno (parking )?ban\b|\blifted\b/i.test(status)) declared = false;
  else if (status && /\b(declared|in effect)\b/i.test(status)) declared = true;
  return { fragment: frag, title, status, declared };
}
/** A City news release title about a snow route parking ban: 'declared' (announced or in effect), 'lifted', 'mentions'
 *  (an update or a reminder), or null (not about a ban). For the newsroom RSS (NEWS_RSS). */
export function banNews(title) {
  const t = plain(title);
  if (!/snow route|parking ban/i.test(t)) return null;
  if (/\b(lift(ed|s|ing)?|end(s|ed)?|cancel+ed)\b/i.test(t)) return 'lifted';
  if (/\b(announc\w*|declar\w*|call(ed|s)?|issued|begin\w*|come into effect|go(es)? into effect|take(s)? effect|in effect)\b/i.test(t)) return 'declared';
  return 'mentions';
}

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
async function soda(id, select) {
  const out = [], PAGE = 50000;
  for (let off = 0; ; off += PAGE) {
    const q = new URLSearchParams({ $limit: String(PAGE), $offset: String(off), $order: ':id', ...(select ? { $select: select } : {}) });
    const page = await getJSON(`${SODA}${id}.json?${q}`);
    out.push(...page);
    log(`  ${id}: ${out.length} rows`);
    if (page.length < PAGE) return out;
  }
}
/** Every feature of an ArcGIS layer, as GeoJSON features. */
async function layer(url) {
  const out = [];
  for (let off = 0; ; ) {
    const q = new URLSearchParams({ where: '1=1', outFields: 'PARKING_BAN_TYPE', outSR: '4326', orderByFields: 'OBJECTID',
      resultOffset: String(off), resultRecordCount: '2000', f: 'geojson' });
    const j = await getJSON(`${url}/query?${q}`);
    const page = j.features || [];
    out.push(...page);
    if (!page.length || (page.length < 2000 && !(j.properties && j.properties.exceededTransferLimit))) return out;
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
  const r = rows[0] || {};
  for (const f of fields) if (!(f in r)) throw new Error(`${what}: no ${f} field: the City's data changed shape`);
};

// ---------- the build -------------------------------------------------------------------------------------------------------

/** The snow route lines, once each: the open data has 15,129 rows, 811 of them the same line again (every night line twice). */
export function routeLines(rows) {
  const seen = new Map(), out = [];
  let dupes = 0, both = 0;
  for (const r of rows) {
    const type = banType(r.parking_ban_type);
    const parts = r.multiline && r.multiline.type === 'MultiLineString' ? r.multiline.coordinates : r.multiline ? [r.multiline.coordinates] : [];
    for (const c of parts) {
      if (!c || c.length < 2) continue;
      const k = c.map(([x, y]) => x.toFixed(6) + ',' + y.toFixed(6)).join(' ');
      const had = seen.get(k);
      if (had) { dupes++; if (had.type !== type) { both++; had.type = 'night'; } continue; }   // both types: the stricter words
      const ln = { type, c };
      seen.set(k, ln);
      out.push(ln);
    }
  }
  return { lines: out, dupes, both };
}

/** The snow route lines on the centreline: each street segment whose length lies half or more along a route line (within
 *  TOL metres, running the same way), with the type it lies along most. Where two streets run side by side (a service road
 *  beside an arterial, two roads meeting at an interchange), the route belongs to the closer one: a sample of a segment is
 *  refused when another street's segment lies more than a metre closer to the route there. The carriageways of a divided
 *  road share a name, so both keep the route. Also how much of the routes' own length the chosen segments cover (the other
 *  way round), and where not. */
export function placeRoutes(segs, lines) {
  const grid = pieceGrid(lines), streets = pieceGrid(segs.map((s) => ({ c: s.c, type: s.key })));
  const chosen = new Map(), partial = [];
  for (const s of segs) {
    const keep = (q, piece, ux, uy) => {
      const { r, d } = onPiece(piece, q), rival = nearPiece(streets, r, ux, uy);
      return !rival || rival.ln.type === s.key || onPiece(rival, r).d > d - 1;
    };
    const a = alongness(s.c, grid, keep);
    if (!a.len || !a.near) continue;
    const frac = a.near / a.len;
    if (frac >= HALF) chosen.set(s.id, { type: (a.by.night || 0) > (a.by['72 hr'] || 0) ? 'night' : '72 hr', frac });
    else if (a.near >= 20) partial.push({ id: s.id, name: s.name, frac: Math.round(frac * 100) / 100, metres: Math.round(a.near) });
  }
  // the other way: the routes' length near a chosen segment
  const segGrid = pieceGrid(segs.filter((s) => chosen.has(s.id)).map((s) => ({ c: s.c, type: 'block' })));
  const cover = { '72 hr': { len: 0, near: 0 }, night: { len: 0, near: 0 } }, gaps = [];
  for (const ln of lines) {
    const a = alongness(ln.c, segGrid);
    cover[ln.type].len += a.len; cover[ln.type].near += a.near;
    if (a.len - a.near > 30) gaps.push({ type: ln.type, metres: Math.round(a.len - a.near), at: r6p(midpoint(ln.c)) });
  }
  return { chosen, partial, cover, gaps };
}

/** The street segment nearest a point, within `max` metres: { name, cls, d } or null (for the report's gaps). */
export function nearestStreet(segs, p, max = 60) {
  let best = null;
  const [lo, la] = p, dLo = max / KX, dLa = max / KY;
  for (const s of segs) {
    if (!s.bb) { let w = 180, so = 90, e = -180, n = -90; for (const [x, y] of s.c) { if (x < w) w = x; if (x > e) e = x; if (y < so) so = y; if (y > n) n = y; } s.bb = [w, so, e, n]; }
    if (lo < s.bb[0] - dLo || lo > s.bb[2] + dLo || la < s.bb[1] - dLa || la > s.bb[3] + dLa) continue;
    const hit = sideOf(s.c, p, max, Infinity);
    if (hit && (!best || hit.d < best.d)) best = { name: s.name, cls: s.cls, d: Math.round(hit.d) };
  }
  return best;
}

/** Cross streets: at each end of a block, the other streets meeting there (following the block's own street through a
 *  node where nothing else meets, up to six segments). */
export function crossNames(segs) {
  const nodes = new Map(), key = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  for (const s of segs) for (const e of [0, 1]) {
    const k = key(e ? s.c[s.c.length - 1] : s.c[0]);
    let l = nodes.get(k); if (!l) nodes.set(k, l = []); l.push(s);
  }
  const RANK = { 'Skeletal Road': 6, 'Urban Boulevard': 5, 'Arterial Street': 5, 'Industrial Arterial': 4, Parkway: 4, 'Primary Collector': 3,
    'Neighbourhood Boulevard': 3, 'Activity Center Street': 3, Collector: 2, 'Local Arterial': 2 };
  return function crossAt(s, end) {
    const mine = new Set(s.ids || [s.id]);
    let cur = s, at = end ? s.c[s.c.length - 1] : s.c[0];
    for (let hop = 0; hop < 6; hop++) {
      const here = (nodes.get(key(at)) || []).filter((x) => x !== cur && !mine.has(x.id));
      const other = here.filter((x) => x.name && x.key !== s.key).sort((a, b) => (RANK[b.cls] || 0) - (RANK[a.cls] || 0) || a.name.localeCompare(b.name));
      if (other.length) return other[0].name;
      const same = here.filter((x) => x.key === s.key);
      if (same.length !== 1) return null;
      cur = same[0];
      at = key(cur.c[0]) === key(at) ? cur.c[cur.c.length - 1] : cur.c[0];
    }
    return null;
  };
}

/** The centreline breaks a street at every lane ("broken at the intersection of two or more streets or alleyways"), so a
 *  block between two cross streets is often three or four segments. Chosen segments of the same street and type are joined
 *  end to end where no other street meets them (lanes may): one block between cross streets, its `c` the first segment's
 *  id along it. `segs` are the chosen street segments ({ id, key, c, type }); `others` every street segment (to see what
 *  meets a node). */
export function joinAtLanes(chosen, streets) {
  const key = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
  const at = new Map();
  for (const s of streets) for (const e of [0, 1]) { const k = key(e ? s.c[s.c.length - 1] : s.c[0]); let l = at.get(k); if (!l) at.set(k, l = []); l.push(s); }
  const isChosen = new Map(chosen.map((s) => [s.id, s]));
  // the one chosen segment continuing s at node k: the same street and type, and nothing else meeting there
  const next = (s, k) => {
    const here = (at.get(k) || []).filter((x) => x.id !== s.id);
    if (here.length !== 1) return null;
    const x = isChosen.get(here[0].id);
    return x && x.key === s.key && x.type === s.type && key(x.c[0]) !== key(x.c[x.c.length - 1]) ? x : null;
  };
  const used = new Set(), out = [];
  for (const s of chosen) {
    if (used.has(s.id)) continue;
    // walk back to the chain's start, then forward along it
    let first = s, k = key(s.c[0]), guard = 0;
    for (let p = next(first, k); p && !used.has(p.id) && p !== s && guard < 500; p = next(first, k), guard++) {
      k = key(p.c[0]) === k ? key(p.c[p.c.length - 1]) : key(p.c[0]);
      first = p;
    }
    // orient the start so its far end leads on: the end not at k
    let line = key(first.c[0]) === k ? first.c.slice() : first.c.slice().reverse();
    const ids = [first.id];
    used.add(first.id);
    let cur = first;
    for (let n = next(cur, key(line[line.length - 1])); n && !used.has(n.id); n = next(cur, key(line[line.length - 1]))) {
      const end = key(line[line.length - 1]);
      line = line.concat((key(n.c[0]) === end ? n.c : n.c.slice().reverse()).slice(1));
      ids.push(n.id); used.add(n.id); cur = n;
    }
    // keep the centreline's direction when it is one segment, so L and R stay the City's
    out.push({ ...first, id: first.id, ids, c: ids.length === 1 ? first.c : line });
  }
  return out;
}

/** House numbers on each chosen block, by side: address points of the block's street within 50 m of it, beside it. Returns
 *  per block { n: [lo, hi], o: 'L'|'R'|undefined, clean } and counts. */
export function addressSides(blocks, addrs) {
  const byKey = new Map();
  for (const b of blocks) { let l = byKey.get(b.key); if (!l) byKey.set(b.key, l = []); l.push(b); }
  const G = 200, grid = new Map();
  for (const b of blocks) {
    const p = b.c.map(xy), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    for (let x = Math.floor((Math.min(...xs) - 50) / G); x <= Math.floor((Math.max(...xs) + 50) / G); x++)
      for (let y = Math.floor((Math.min(...ys) - 50) / G); y <= Math.floor((Math.max(...ys) + 50) / G); y++) {
        const k = x + ',' + y; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(b);
      }
  }
  const acc = new Map();
  let used = 0;
  for (const [num, name, type, quad, lo, la] of addrs) {
    const n = Math.round(Number(num)), key = streetKey(name, type, quad);
    if (!(n > 0) || !byKey.has(key) || !Number.isFinite(lo) || !Number.isFinite(la)) continue;
    const q = xy([lo, la]), cell = grid.get(Math.floor(q[0] / G) + ',' + Math.floor(q[1] / G));
    if (!cell) continue;
    let best = null;
    for (const b of cell) {
      if (b.key !== key) continue;
      const hit = sideOf(b.c, [lo, la]);
      if (hit && (!best || hit.d < best.hit.d)) best = { b, hit };
    }
    if (!best) continue;
    used++;
    let a = acc.get(best.b.id);
    if (!a) acc.set(best.b.id, a = { lo: Infinity, hi: -Infinity, L: [0, 0], R: [0, 0] });
    a.lo = Math.min(a.lo, n); a.hi = Math.max(a.hi, n);
    a[best.hit.side][n % 2]++;
  }
  const out = new Map();
  let clean = 0, mixed = 0, oneSided = 0;
  for (const [id, a] of acc) {
    // the odd side: odd numbers on one side and none (or even) on the other, by a clear majority
    const oddL = a.L[1] / ((a.L[0] + a.L[1]) || 1), oddR = a.R[1] / ((a.R[0] + a.R[1]) || 1);
    const nL = a.L[0] + a.L[1], nR = a.R[0] + a.R[1];
    let o;
    if (nL && nR) { if (oddL >= 0.8 && oddR <= 0.2) o = 'L'; else if (oddR >= 0.8 && oddL <= 0.2) o = 'R'; }
    else if (nL) { if (oddL >= 0.8) o = 'L'; else if (oddL <= 0.2) o = 'R'; }
    else if (nR) { if (oddR >= 0.8) o = 'R'; else if (oddR <= 0.2) o = 'L'; }
    if (nL && nR) { if ((a.L[0] === 0 || a.L[1] === 0) && (a.R[0] === 0 || a.R[1] === 0) && o) clean++; else mixed++; } else oneSided++;
    out.set(id, { n: [a.lo, a.hi], ...(o ? { o } : {}) });
  }
  return { sides: out, used, clean, mixed, oneSided };
}

/** The season's dates, in lists of under 96 (a saved alert keeps 96 dates a rule): { snow1, snow2, snow3 }. */
export function snowDates(from = SNOW.from, to = SNOW.to) {
  const all = [];
  for (let t = Date.parse(from + 'T12:00:00Z'); t <= Date.parse(to + 'T12:00:00Z'); t += 864e5) all.push(new Date(t).toISOString().slice(0, 10));
  const n = Math.ceil(all.length / 95), size = Math.ceil(all.length / n), out = {};
  for (let i = 0; i < n; i++) out['snow' + (i + 1)] = all.slice(i * size, (i + 1) * size);
  return out;
}
/** A block's rules: all day on a 72 hour route, 9 PM to 6 AM on a night route ('night'). */
export const snowRules = (lists = Object.keys(snowDates()), type = '72 hr') => {
  const { start, end } = type === 'night' ? NIGHT : SNOW;
  return lists.map((k) => [-1, start, end, 0, 0, SNOW_FLAGS, k]);
};

// city.json's words: what a resident reads on the page (the welcome card, the line under a sheet's schedule, the data notes)
export const WORDS = {
  what: 'snow route parking',   // the page's title and descriptions (scripts/cities/city-page.mjs): not a sweeping map
  tagline: 'snow routes and their parking bans',
  alerts: 'Alerts run on Calgary time: a snow route gets one alert when the City declares a snow route parking ban.',
  rule: 'No parking on snow routes while the City declares a snow route parking ban, for up to 72 hours or until the City lifts it. Downtown and Business Improvement Area snow routes close only from 9 PM to 6 AM.',
  afterpass: 'During a ban: a ticket of $80 if paid within 10 days, up to $120, and the car can be towed. Snow routes have blue signs with a white snowflake.',
  dataNotes: 'Snow routes come from the City\'s Snow Route Parking Bans open data, the same lines as its snow route map, placed on the City\'s street centreline. Both sides of a snow route close during a ban.',
};

export async function run() {
  const today = new Date().toISOString().slice(0, 10);
  log('inputs (cached in private/cache/calgary/; --refresh fetches again)');
  const routeRows = await cached(INPUTS.routes.file, () => soda(INPUTS.routes.id));
  expect(routeRows, ['parking_ban_type', 'multiline'], INPUTS.routes.what);
  // the centreline and the address points cached as arrays (the fields used, in this order)
  const clRows = await cached(INPUTS.centreline.file, async () => {
    const rows = await soda(INPUTS.centreline.id, INPUTS.centreline.select);
    expect(rows, ['segment_id', 'ctp_class', 'line'], INPUTS.centreline.what);
    return rows.map((r) => [r.segment_id, r.name || '', r.street_type || '', r.octant || '', r.ctp_class || '', r.ownership || '', r.line || null]);
  });
  const addrs = await cached(INPUTS.addresses.file, async () => {
    const rows = await soda(INPUTS.addresses.id, INPUTS.addresses.select);
    expect(rows, ['house_number', 'street_name', 'longitude', 'latitude'], INPUTS.addresses.what);
    return rows.map((r) => [r.house_number, r.street_name, r.street_type, r.street_quad, Number(r.longitude), Number(r.latitude)]);
  });
  const comms = await cached(INPUTS.communities.file, () => soda(INPUTS.communities.id, INPUTS.communities.select));
  expect(comms, ['name', 'multipolygon'], INPUTS.communities.what);
  const mapLayers = await cached('map-layers.json', async () => ({ '72 hr': await layer(MAP_LAYERS['72 hr']), night: await layer(MAP_LAYERS.night) }));
  const statusHtml = await cachedText('snow-route-parking-bans.html', () => getText(SNOW_PAGE));

  // ---- the street segments ----
  const segs = [], skipped = { lanesAndBridges: 0, unnamed: 0, noLine: 0 };
  for (const [id, name, type, quad, cls, own, g] of clRows) {
    if (NOT_STREET.has(cls)) { skipped.lanesAndBridges++; continue; }
    const c = oneLine(g);
    if (!c) { skipped.noLine++; continue; }
    segs.push({ id: String(id), name: streetName(name, type, quad), key: streetKey(name, type, quad), cls, own, c });
  }
  log(`centreline: ${clRows.length} segments, ${segs.length} streets (lanes and pedestrian bridges left out)`);

  // ---- the routes on the centreline ----
  const { lines, dupes, both } = routeLines(routeRows);
  const placed = placeRoutes(segs, lines);
  const bySeg = new Map(segs.map((s) => [s.id, s]));
  const chosenAll = [...placed.chosen.keys()].map((id) => bySeg.get(id));
  const unnamed = chosenAll.filter((s) => !s.name);
  skipped.unnamed = unnamed.length;
  const segsOnRoutes = chosenAll.filter((s) => s.name).map((s) => ({ ...s, type: placed.chosen.get(s.id).type }));
  // one block between cross streets: segments joined where only lanes meet them
  const chosen = joinAtLanes(segsOnRoutes, segs);

  // ---- house numbers, communities, cross streets ----
  const addr = addressSides(chosen, addrs);
  const rings = [];
  for (const r of comms) for (const poly of (r.multipolygon && r.multipolygon.coordinates) || []) rings.push({ name: placeName(r.name), ring: poly[0] });
  const commOf = (c) => { const m = midpoint(c); const hit = rings.find((x) => inRing(x.ring, m)); return hit ? hit.name : null; };
  const crossAt = crossNames(segs);
  const lists = Object.keys(snowDates());
  const blocks = chosen.map((s) => {
    const a = addr.sides.get(s.id), h = commOf(s.c), cross = [crossAt(s, 0), crossAt(s, 1)].filter(Boolean);
    return { c: s.id, s: s.name, l: [...new Set(cross)].join(' - '), ...(h ? { h } : {}), ...(a ? { n: a.n } : {}), ...(a && a.o ? { o: a.o } : {}),
      g: simplify(s.c), d: ['L', 'R'].map((sd) => [sd, compass(s.c, sd), snowRules(lists, s.type)]) };
  });
  blocks.sort((x, y) => x.s.localeCompare(y.s, 'en', { numeric: true }) || (x.n ? x.n[0] : 0) - (y.n ? y.n[0] : 0) || x.c.localeCompare(y.c, 'en', { numeric: true }));

  // ---- the cross check: the open data against the City's own snow route map (its two layers) ----
  const mapCheck = compareMap(lines, mapLayers);
  const status = statusCard(statusHtml);
  // the routes' length not on a block: which street is nearest each stretch over 30 m
  const gapBy = {};
  for (const g of placed.gaps) {
    g.nearest = nearestStreet(segs, g.at);
    const k = g.nearest ? g.nearest.cls : 'no street within 60 m';
    gapBy[k] = (gapBy[k] || 0) + g.metres;
  }

  // ---- report ----
  const km = (m) => Math.round(m / 100) / 10;
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const nightIds = chosen.filter((s) => s.type === 'night').map((s) => s.id);
  const classes = {};
  for (const s of chosen) classes[s.cls] = (classes[s.cls] || 0) + 1;
  const dates = snowDates();
  const sideCount = blocks.reduce((n, b) => n + b.d.length, 0);
  const sources = [
    { name: INPUTS.routes.what, url: INPUTS.routes.page, license: LICENCE, fetched: fetchedOn(INPUTS.routes.file) },
    { name: INPUTS.centreline.what, url: INPUTS.centreline.page, license: LICENCE, fetched: fetchedOn(INPUTS.centreline.file) },
    { name: INPUTS.addresses.what + ' (house numbers on each block)', url: INPUTS.addresses.page, license: LICENCE, fetched: fetchedOn(INPUTS.addresses.file) },
    { name: INPUTS.communities.what, url: INPUTS.communities.page, license: LICENCE, fetched: fetchedOn(INPUTS.communities.file) },
    { name: 'Snow route map, its two layers (the cross check in report.json)', url: SNOW_MAP, license: LICENCE, fetched: fetchedOn('map-layers.json') },
    { name: 'Snow route parking bans (the rule, the status card)', url: SNOW_PAGE, license: 'City page', fetched: fetchedOn('snow-route-parking-bans.html') },
    { name: 'Calgary Parking, bylaws and fines (snow route: $80, $90, $120)', url: FINES_PAGE, license: 'City page', fetched: today },
  ];
  const report = {
    generated: new Date().toISOString(),
    snowRoutes: {
      rule: 'Snow route parking ban (Calgary Traffic Bylaw 26M96, s. 37): no parking on a designated snow route while the City declares a ban, for up to 72 hours or until lifted; both sides. Downtown and Business Improvement Area routes (the open data\'s "Night" lines, ParkPlus zones on snow routes): no parking 9 PM to 6 AM during a ban, parking allowed 6 AM to 9 PM. Switch: data/calgary/winter.json.',
      season: `${SNOW.from} to ${SNOW.to} (the dates a ban can switch on; ${lists.length} lists, ${lists.map((k) => dates[k].length).join(', ')} dates)`,
      input: { rows: routeRows.length, lines: lines.length, duplicateLines: dupes, linesWithBothTypes: both,
        lines72hr: lines.filter((l) => l.type === '72 hr').length, linesNight: lines.filter((l) => l.type === 'night').length,
        km72hr: km(lines.filter((l) => l.type === '72 hr').reduce((n, l) => n + lineLength(l.c), 0)),
        kmNight: km(lines.filter((l) => l.type === 'night').reduce((n, l) => n + lineLength(l.c), 0)) },
      howPlaced: `A centreline segment is on a snow route when ${HALF * 100}% or more of its length lies within ${TOL} m of a route line running the same way (within ${ANGLE} degrees), sampled every ${STEP} m; its type is the one it lies along most. Lanes and pedestrian bridges left out. Segments of the same street and type are then joined where only lanes meet them (the centreline breaks a street at every lane): a block runs between cross streets, its id the first segment's.`,
      segments: segsOnRoutes.length, blocks: blocks.length, blockSides: sideCount, blocksNight: nightIds.length, blocks72hr: blocks.length - nightIds.length,
      nightOnlyBlocks: { note: `Downtown and Business Improvement Area routes close only 9 PM to 6 AM during a ban: their rule is [-1, ${NIGHT.start}, ${NIGHT.end}, 0, 0, ${SNOW_FLAGS}, list], the night of each listed date into the next morning (the other routes all day).`, ids: nightIds },
      byClass: classes,
      routeLengthOnBlocks: { '72 hr': pct(placed.cover['72 hr'].near, placed.cover['72 hr'].len), night: pct(placed.cover.night.near, placed.cover.night.len),
        note: 'Of the routes\' own length, how much lies along a block on the map (within the same distance and angle).' },
      gapsOver30m: { count: placed.gaps.length, km: km(placed.gaps.reduce((n, g) => n + g.metres, 0)),
        kmByNearestStreetClass: Object.fromEntries(Object.entries(gapBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, km(v)])),
        note: 'Stretches of a route line over 30 m with no block along them, by the class of the nearest street. Most are the ring road (Stoney Trail, Tsuut\'ina Trail), a freeway rebuilt since the lines were drawn, where no one parks.',
        largest: placed.gaps.sort((a, b) => b.metres - a.metres).slice(0, 25) },
      partlyAlongNotPlaced: { count: placed.partial.length, examples: placed.partial.sort((a, b) => b.metres - a.metres).slice(0, 25) },
      leftOut: { ...skipped, unnamedExamples: unnamed.slice(0, 10).map((s) => ({ id: s.id, class: s.cls, ownership: s.own })) },
    },
    houseNumbers: { addressPointsUsed: addr.used, blocksWithNumbers: addr.sides.size, oddSideKnown: blocks.filter((b) => b.o).length,
      bothSidesClean: addr.clean, bothSidesMixed: addr.mixed, oneSideOnly: addr.oneSided,
      note: 'Parcel address points of the block\'s street, within 50 m and beside it. A ban closes both sides, so the odd side only helps the address search.' },
    cityMapCheck: mapCheck,
    tickets: 'Calgary publishes no parking tickets as open data, so there is no ticket check. The City called no snow route ban that the newsroom reports since 2019.',
    status: { page: SNOW_PAGE, fetched: fetchedOn('snow-route-parking-bans.html'), ...status },
    springSweep: 'Not built: the spring street sweeping schedule (gis.calgary.ca SweepRoutes MapServer layer 0, 155,471 segments with SCHEDULED_DT, PARK_BAN_YN, DAY_NIGHT) held 2026 dates from April 20 to July 16 and returns about April 2027. See docs/multi-city/calgary.md.',
    output: { blocks: blocks.length, blockSides: sideCount },
  };

  // ---- write ----
  const body = JSON.stringify({
    _meta: { city: 'calgary', time_zone: CITY.tz, generated: new Date().toISOString(), sources, blocks: blocks.length, sides: sideCount,
      format: 'b[] = {c: Street Centreline segment_id (the first along the block, which joins the segments between cross streets), s: street, l: cross streets, h: community, n: [lowest, highest house number], o: the side with odd numbers (L|R), g: centreline [[lng,lat]], d: [[side L|R, compass label, rules]]}; '
        + `rule = [-1, 0, 24, 0, 0, ${SNOW_FLAGS}, "snow1"|"snow2"|"snow3"] (all day on the dates of that list in \`dates\`, applied only while data/calgary/winter.json says a snow route parking ban is declared), `
        + `or on a Downtown or Business Improvement Area route [-1, ${NIGHT.start}, ${NIGHT.end}, 0, 0, ${SNOW_FLAGS}, list] (9 PM on each date to 6 AM the next morning); `
        + 'flags 1 = holidays too, 2 = towable, 4 = applies only while the switch is on, 8 = both sides close' },
    dates,
    b: blocks });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(OUT + 'segments.json', body);
  report.output.bytes = body.length;
  report.output.gzipBytes = zlib.gzipSync(body).length;
  if (body.length > 6e6) report.output.note = 'Over the 6 MB guide (docs/multi-city/city-build.md): every snow route block, both sides, three date lists a side (October to May). Nothing dropped to fit; it gzips to under 1 MB.';
  fs.writeFileSync(OUT + 'report.json', JSON.stringify(report, null, 1) + '\n');
  // city.json: the facts, the map's frame (every centreline street), the switch rule's season, the words
  let w = 180, so = 90, e = -180, n = -90;
  for (const s of segs) if (s.own === 'Corporate') for (const [lo, la] of s.c) { if (lo < w) w = lo; if (lo > e) e = lo; if (la < so) so = la; if (la > n) n = la; }
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  fs.writeFileSync(OUT + 'city.json', JSON.stringify({ ...CITY, bounds: [[r4(so), r4(w)], [r4(n), r4(e)]], holidays: HOLIDAYS,
    holidaysSource: HOLIDAYS_URL, holidayRule: 'all',
    // Calgary Parking's fine for a snow route ban: $80 within 10 days, $90 within 30, $120 after; "ticket and/or tow"
    fine: '$120', tow: 'sometimes', fineSource: FINES_PAGE,
    agency: 'The City of Calgary Mobility', scheduleUrl: SNOW_PAGE, portal: 'https://data.calgary.ca/',
    credit: `Contains information licensed under the ${LICENCE}.`, creditUrl: LICENCE_URL,
    // the ban's own words on the page and in the push (lib/winter-ui.js DECL / DEND / DWHILE), not Toronto's
    winter: { from: SNOW.from, to: SNOW.to, start: SNOW.start, end: SNOW.end, declared: true,
      name: 'Snow Route Parking Ban', ends: 'the parking ban', while: 'a snow route parking ban is on',
      // the plate's hours, citywide (a block's own come from its rule: the night routes' 9 PM to 6 AM)
      span: 'all day, or 9 PM to 6 AM downtown and in business areas' },
    words: WORDS, sources }, null, 1) + '\n');
  // The switch (data/calgary/winter.json): written once, then only by scripts/cities/winter.mjs
  if (!fs.existsSync(OUT + 'winter.json')) fs.writeFileSync(OUT + 'winter.json', JSON.stringify({ state: 'waiting' }, null, 1) + '\n');
  log(`routes: ${lines.length} lines (${dupes} duplicates dropped); ${blocks.length} blocks, ${sideCount} sides (${nightIds.length} night only); route length on blocks: 72 hr ${report.snowRoutes.routeLengthOnBlocks['72 hr']}%, night ${report.snowRoutes.routeLengthOnBlocks.night}%`);
  log(`house numbers on ${addr.sides.size} blocks (odd side known on ${report.houseNumbers.oddSideKnown}); the City's map: ${JSON.stringify(mapCheck.summary)}`);
  log(`status card: ${status.status} (${status.fragment})`);
  log(`wrote segments.json ${Math.round(body.length / 1024)} KB (${Math.round(report.output.gzipBytes / 1024)} KB gzip)`);
  return report;
}

/** The open data's lines against the City's map layers: each line matched to a map line with as many points, every point
 *  within 3 m, and the same type. */
export function compareMap(lines, layers) {
  const map = [];
  for (const [t, feats] of Object.entries(layers)) for (const f of feats) {
    const g = f.geometry, parts = g && g.type === 'MultiLineString' ? g.coordinates : g ? [g.coordinates] : [];
    for (const c of parts) if (c && c.length >= 2) map.push({ type: banType(f.properties && f.properties.PARKING_BAN_TYPE), layer: t, c });
  }
  const G = 30, grid = new Map(), cell = (p) => { const q = xy(p); return Math.floor(q[0] / G) + ',' + Math.floor(q[1] / G); };
  const uniq = new Map();
  for (const m of map) { const k = m.c.map(([x, y]) => x.toFixed(6) + ',' + y.toFixed(6)).join(' '); if (!uniq.has(k)) uniq.set(k, m); }
  for (const m of uniq.values()) { const k = cell(m.c[0]); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(m); }
  let same = 0, typeDiffers = 0, none = 0;
  const shifts = [], misses = [], hit = new Set();
  for (const ln of lines) {
    const q = xy(ln.c[0]), cx = Math.floor(q[0] / G), cy = Math.floor(q[1] / G);
    let best = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const m of grid.get((cx + dx) + ',' + (cy + dy)) || []) {
      if (m.c.length !== ln.c.length) continue;
      let d = 0;
      for (let i = 0; i < m.c.length; i++) d = Math.max(d, dist(m.c[i], ln.c[i]));
      if (d <= 3 && (!best || d < best.d)) best = { d, m };
    }
    if (!best) { none++; if (misses.length < 10) misses.push({ type: ln.type, at: r6p(midpoint(ln.c)), metres: Math.round(lineLength(ln.c)) }); continue; }
    hit.add(best.m);
    shifts.push(best.d);
    if (best.m.type === ln.type) same++; else typeDiffers++;
  }
  shifts.sort((a, b) => a - b);
  const r2 = (v) => Math.round(v * 100) / 100;
  return { summary: { openDataLines: lines.length, mapLines: uniq.size, matched: same + typeDiffers, sameType: same, typeDiffers, openDataOnly: none, mapOnly: uniq.size - hit.size },
    mapFeatures: { '72 hr': (layers['72 hr'] || []).length, night: (layers.night || []).length },
    shiftMetres: shifts.length ? { median: r2(shifts[Math.floor(shifts.length / 2)]), max: r2(shifts[shifts.length - 1]) } : null,
    openDataOnlyExamples: misses,
    note: 'The City\'s snow route map and its address look-up on calgary.ca/snow read two ArcGIS layers (Snow_Route_72_Hour, PERMANENT; Snow_Route_Night, TEMPORARY). Matched line for line: same points within 3 m (a uniform shift of about 1.25 m, a datum difference) and the same type.' };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await run();
